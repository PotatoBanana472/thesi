// Data layer: TanStack Query hooks over the Supabase RPCs/tables in supabase/migrations/0001_init.sql.
import { createContext, createElement, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { z } from 'zod';
import { importSource, RuleSchema, type Rule } from './rules.ts';
import 'expo-sqlite/localStorage/install';
import { activeGuestStay, extendGuestStay, newGuestStay, nextKept, orKept } from './guestStay.ts';
import { must, supabase } from './supabase.ts';

export const SpotCardSchema = z.object({
  id: z.number(),
  label: z.string(),
  lat: z.number(),
  lng: z.number(),
  approx_bays: z.number(),
  sign_photo_path: z.string().nullable(),
  mine: z.boolean(), // posted by the signed-in user (poster ids are never sent: migration 0008)
  created_at: z.string(),
  official: z.boolean(),
  price_cents_per_hour: z.number().nullable(), // driver-reported meter price
  price_reported_at: z.string().nullable(),
  pay_app: z.string().nullable().default(null), // app that pays the meter; null = coins/card (0012)
  pay_zone: z.string().nullable().default(null), // EasyPark zone code, council spots only (0016)
  rules: z.array(RuleSchema),
  occupied: z.number(),
  accurate: z.number(),
  outdated: z.number(),
  last_confirmed_at: z.string().nullable(),
  // 0009: defaults keep older servers parseable
  kind: z.enum(['kerb', 'car_park']).default('kerb'),
  next_free_at: z.string().nullable().default(null), // earliest planned end, only with 2+ stays, rounded to 15 min
  fullness: z.object({ level: z.number(), at: z.string(), n: z.number().default(1) }).nullable().default(null), // latest report (kerb 30 min, car park 2 h); n agree (0013)
  // 0010: painted kerb, one [[lat, lng], [lat, lng]] line per kerb; null = show a plate pin
  kerb: z.array(z.array(z.tuple([z.number(), z.number()]))).nullable().default(null),
  // 0015: council bay sensors (CBD), only when the feed is under 45 min old
  sensors: z.object({ free: z.number(), total: z.number(), at: z.string() }).nullable().default(null),
});
export type SpotCard = z.infer<typeof SpotCardSchema>;

// Last loaded pins, kept for when the map opens offline. Uses the global localStorage the screens install (expo-sqlite).
const SAVED_SPOTS = 'spots-saved';
export const saveSpots = (spots: SpotCard[]) => localStorage.setItem(SAVED_SPOTS, JSON.stringify({ at: Date.now(), spots }));
/** null when nothing is saved or it no longer fits the schema (an older app version wrote it). */
export function readSavedSpots(): { at: number; spots: SpotCard[] } | null {
  try {
    const v = z.object({ at: z.number(), spots: z.array(SpotCardSchema) }).safeParse(JSON.parse(localStorage.getItem(SAVED_SPOTS) ?? 'null'));
    if (!v.success) return null;
    // Logged stays carry no age, so a saved count would read as now. Reports and sensors do, and free.ts drops old ones.
    return { at: v.data.at, spots: v.data.spots.map((sp) => ({ ...sp, occupied: 0, next_free_at: null })) };
  } catch { return null; }
}

export const CheckInSchema = z.object({
  id: z.number(),
  spot_id: z.number(),
  started_at: z.string(),
  expires_at: z.string(),
  ended_at: z.string().nullable(),
});
export type CheckIn = z.infer<typeof CheckInSchema>;

export type Bbox = { minLng: number; minLat: number; maxLng: number; maxLat: number };
export type Vote = 'accurate' | 'outdated';
export type SpotKind = SpotCard['kind'];
export type ReportReason = 'wrong_rules' | 'wrong_location' | 'not_a_spot' | 'offensive' | 'spam' | 'other';

export const signPhotoUrl = (path: string) =>
  supabase.storage.from('sign-photos').getPublicUrl(path).data.publicUrl;

const touches = (...keys: string[]) => ({ predicate: (q: { queryKey: readonly unknown[] }) => keys.includes(q.queryKey[0] as string) });

// ---------- auth ----------

type SessionState = { session: Session | null; userId: string | null; loading: boolean };
const SessionContext = createContext<SessionState>({ session: null, userId: null, loading: true });

/** One auth listener for the app (root layout); screens read it with useSession(). */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); setLoading(false); });
    return () => data.subscription.unsubscribe();
  }, []);
  const value = useMemo(() => ({ session, userId: session?.user.id ?? null, loading }), [session, loading]);
  return createElement(SessionContext.Provider, { value }, children);
}

export const useSession = () => useContext(SessionContext);

// ---------- reads ----------

/** `live`: the map is on screen, so poll every 60 s (React Query skips ticks while the app is backgrounded). */
export function useSpots(bbox: Bbox | null, live = false) {
  return useQuery({
    queryKey: ['spots', bbox],
    enabled: !!bbox,
    refetchInterval: live ? 60_000 : false,
    placeholderData: (prev) => prev, // keep old pins while panning
    queryFn: async () => {
      const b = bbox!;
      const data = must(await supabase.rpc('spots_in_bbox', {
        min_lng: b.minLng, min_lat: b.minLat, max_lng: b.maxLng, max_lat: b.maxLat,
      }));
      return z.array(SpotCardSchema).parse(data);
    },
  });
}

const StreetSchema = z.object({ street: z.string(), lat: z.number(), lng: z.number() });
export type StreetHit = z.infer<typeof StreetSchema>;

/** Streets with spots whose name has a word starting with `q` (fetched 250 ms after the last keystroke); `near` ranks the closest first. */
// Street-type short forms -> the spelling in council labels ("smith rd" finds Smith Road). st/ave already prefix-match.
const ABBR: Record<string, string> = { rd: 'road', pde: 'parade', hwy: 'highway', cres: 'crescent', ct: 'court', dr: 'drive', pl: 'place', tce: 'terrace', bvd: 'boulevard', blvd: 'boulevard', esp: 'esplanade', gr: 'grove', cct: 'circuit', ln: 'lane', sq: 'square' };
export const expandStreet = (q: string) => q.trim().toLowerCase().replace(/ ([a-z]+)\.?$/, (w, a: string) => ABBR[a] ? ` ${ABBR[a]}` : w);

export function useStreetSearch(q: string, near: { lat: number; lng: number }) {
  const [term, setTerm] = useState('');
  useEffect(() => { const t = setTimeout(() => setTerm(expandStreet(q)), 250); return () => clearTimeout(t); }, [q]);
  return useQuery({
    queryKey: ['streets', term], // ponytail: centre left out of the key, so results rank by where the map was on the first fetch
    enabled: term.length >= 2,
    placeholderData: (prev) => prev, // no flicker between keystrokes
    staleTime: 5 * 60_000,
    queryFn: async () => z.array(StreetSchema).parse(must(await supabase.rpc('search_streets', { q: term, p_lat: near.lat, p_lng: near.lng }))),
  });
}

/** When this spot's council data was imported; null if not known. */
export function useDataDate(at: { lat: number; lng: number } | undefined) {
  const q = useQuery({
    queryKey: ['officialImports'],
    staleTime: 6 * 3600_000,
    retry: false, // table missing (0020 not applied) = say nothing
    queryFn: async () => z.array(z.object({ source: z.string(), imported_at: z.string() })).parse(must(await supabase.from('official_imports').select('source, imported_at'))),
  });
  const row = at && q.data?.find((r) => r.source === importSource(at));
  return row ? new Date(row.imported_at) : null;
}

// The card of the stay's spot, kept so a parked driver still has the timer after an offline restart.
const CARD_KEY = 'stayCard';
export const keepCard = (card: SpotCard) => localStorage.setItem(CARD_KEY, JSON.stringify(card));
function keptCard(id: number) {
  try {
    const card = SpotCardSchema.safeParse(JSON.parse(localStorage.getItem(CARD_KEY) ?? 'null')).data;
    return card?.id === id ? card : undefined;
  } catch { return undefined; }
}

export function useSpot(id: number) {
  const client = useQueryClient();
  return useQuery({
    queryKey: ['spot', id],
    enabled: id > 0,
    // Opened from the map or a list: show that card at once (no spinner, no pop-in); the fetch refines it.
    // The kept card covers a weak signal, where the fetch hangs.
    placeholderData: () => client.getQueriesData<SpotCard[]>({ queryKey: ['spots'] }).flatMap(([, d]) => d ?? []).find((sp) => sp.id === id) ?? keptCard(id),
    queryFn: () => orKept(async () => SpotCardSchema.nullable().parse(must(await supabase.rpc('get_spot', { p_id: id }))),
      // Not in placeholderData: that runs on every render, and this parses ~300 spots.
      () => keptCard(id) ?? readSavedSpots()?.spots.find((sp) => sp.id === id)),
  });
}

// Signed-out drivers park locally: the stay lives on this phone and the server never hears of it.
// It outlives signing in, and wins while it's there: a signed-in check-in clears it, so it's always the newer one.
const GUEST_KEY = 'guestStay';
const guestStay = (graceMs = 0) => activeGuestStay(localStorage.getItem(GUEST_KEY), new Date(), graceMs);
const saveGuestStay = (s: CheckIn) => localStorage.setItem(GUEST_KEY, JSON.stringify(s));
// The last stay the server told us about. Not keyed by user: offline with an expired token there is no user id.
const STAY_KEY = 'serverStay';
const keptStay = (graceMs = 0) => CheckInSchema.safeParse(activeGuestStay(localStorage.getItem(STAY_KEY), new Date(), graceMs)).data ?? null;
function keepStay(answer: CheckIn | null) {
  const next = nextKept(answer, localStorage.getItem(STAY_KEY), new Date());
  if (next) localStorage.setItem(STAY_KEY, next);
  else localStorage.removeItem(STAY_KEY);
}
/** Forget the stay on this phone: the guest one, the server copy and its spot card. */
export const clearGuestStay = () => [GUEST_KEY, STAY_KEY, CARD_KEY].forEach((k) => localStorage.removeItem(k));

/** The stay still running, or with `graceMs` one that ended up to that long ago (Parked shows time's up). */
export function useMyCheckIn(userId: string | null, graceMs = 0) {
  return useQuery({
    queryKey: ['checkin', userId, graceMs],
    placeholderData: () => guestStay(graceMs) ?? keptStay(graceMs) ?? undefined, // shown while a weak signal hangs
    queryFn: async () => {
      const local = guestStay(graceMs);
      if (local) return local;
      if (!userId) return keptStay(graceMs); // signed out, or offline with an expired token
      return orKept(async () => {
        const data = must(await supabase.from('check_ins')
          .select('id, spot_id, started_at, expires_at, ended_at')
          .is('ended_at', null).gt('expires_at', new Date(Date.now() - graceMs).toISOString())
          .order('expires_at', { ascending: false }).limit(1).maybeSingle());
        const stay = CheckInSchema.nullable().parse(data);
        keepStay(stay);
        return stay;
      }, () => keptStay(graceMs));
    },
  });
}

const spotsKey = (userId: string) => `spots:${userId}`;
/** The spots-posted count from the last answer on this phone, null if there was none. */
export const lastSpots = (userId: string | null) => {
  const n = userId && localStorage.getItem(spotsKey(userId));
  return n ? Number(n) : null;
};

export function useMyStats(userId: string | null) {
  return useQuery({
    queryKey: ['stats', userId],
    enabled: !!userId,
    queryFn: async () => {
      const [stats, mine] = await Promise.all([supabase.rpc('my_stats'), supabase.rpc('my_spots')]);
      const { reports, confirmed } = z.object({ reports: z.number(), confirmed: z.number() }).parse(must(stats));
      const spots = z.object({ spots: z.array(z.unknown()) }).parse(must(mine)).spots.length;
      if (userId) localStorage.setItem(spotsKey(userId), String(spots));
      return { spots, reports, confirmed };
    },
  });
}

/** The caller's own posts, newest first, and how many other signed-in drivers have parked at them. */
export function useMySpots(userId: string | null) {
  return useQuery({
    queryKey: ['my-spots', userId],
    enabled: !!userId,
    queryFn: async () =>
      z.object({ drivers: z.number(), spots: z.array(SpotCardSchema) }).parse(must(await supabase.rpc('my_spots'))),
  });
}

export function useMyVote(spotId: number, userId: string | null) {
  return useQuery({
    queryKey: ['vote', spotId, userId],
    enabled: !!userId,
    queryFn: async () => {
      const data = must(await supabase.from('spot_votes').select('vote').eq('spot_id', spotId).maybeSingle());
      return (data?.vote ?? null) as Vote | null;
    },
  });
}

export function useSavedIds(userId: string | null) {
  return useQuery({
    queryKey: ['saved', userId],
    enabled: !!userId,
    queryFn: async () => {
      const data = must(await supabase.from('saved_spots').select('spot_id').order('created_at', { ascending: false }));
      return (data ?? []).map((r) => r.spot_id as number);
    },
  });
}

// ponytail: one get_spot call per saved spot; add a saved_spots RPC if lists grow past ~20.
export function useSavedSpots(userId: string | null) {
  const ids = useSavedIds(userId).data;
  return useQuery({
    queryKey: ['saved-cards', ids],
    enabled: !!ids,
    queryFn: async () => {
      const cards = await Promise.all(ids!.map(async (id) =>
        SpotCardSchema.nullable().parse(must(await supabase.rpc('get_spot', { p_id: id })))));
      return cards.filter((c): c is SpotCard => c !== null);
    },
  });
}

// ---------- writes ----------

export function useCheckIn() {
  const qc = useQueryClient();
  const { userId } = useSession();
  return useMutation({
    mutationFn: async (v: { spotId: number; lat: number; lng: number; minutes: number }) => {
      if (!userId) { const g = newGuestStay(v.spotId, v.minutes, new Date()); saveGuestStay(g); return g; }
      const ci = CheckInSchema.parse(must(await supabase.rpc('check_in', {
        p_spot_id: v.spotId, p_lat: v.lat, p_lng: v.lng, p_minutes: v.minutes,
      })));
      clearGuestStay();
      keepStay(ci);
      return ci;
    },
    onSuccess: () => qc.invalidateQueries(touches('checkin', 'spot', 'spots')),
  });
}

export function useExtendStay() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (minutes: number) => {
      const g = guestStay();
      if (g) { const next = extendGuestStay(g, minutes); saveGuestStay(next); return next; }
      const next = CheckInSchema.parse(must(await supabase.rpc('extend_stay', { p_minutes: minutes })));
      keepStay(next);
      return next;
    },
    onSuccess: () => qc.invalidateQueries(touches('checkin', 'spot', 'spots')),
  });
}

export function useEstimateCapacity(spotId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (bays: number) => { must(await supabase.rpc('estimate_capacity', { p_spot_id: spotId, p_bays: bays })); },
    onSuccess: () => qc.invalidateQueries(touches('stats', 'spot', 'spots', 'saved-cards', 'my-spots')),
  });
}

export function useReportFullness(spotId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { level: number; lat: number; lng: number }) => {
      must(await supabase.rpc('report_fullness', { p_spot_id: spotId, p_level: v.level, p_lat: v.lat, p_lng: v.lng }));
    },
    onSuccess: () => qc.invalidateQueries(touches('stats', 'spot', 'spots', 'saved-cards', 'my-spots')),
  });
}

export function useCheckOut() {
  const qc = useQueryClient();
  const { userId } = useSession();
  return useMutation({
    mutationFn: async () => {
      // A server stay but no user id means offline with an expired token: call anyway, so it fails instead of claiming the stay ended.
      if (userId || (!guestStay(Infinity) && keptStay(Infinity))) must(await supabase.rpc('check_out'));
      clearGuestStay();
    },
    onSuccess: () => qc.invalidateQueries(touches('checkin', 'spot', 'spots')),
  });
}

export function useCreateSpot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { label: string; lat: number; lng: number; approxBays: number; signPhotoPath: string | null; rules: Rule[]; kind: SpotKind;
      cents?: number | null; app?: string; kerb?: [number, number][][] | null }) => {
      const id = must(await supabase.rpc('create_spot', {
        p_label: v.label, p_lat: v.lat, p_lng: v.lng, p_approx_bays: v.approxBays,
        p_sign_photo_path: v.signPhotoPath, p_rules: v.rules, p_kind: v.kind,
        ...(v.kerb && { p_kerb: v.kerb }), // only with a line: the server before 0021 has no p_kerb
      })) as number;
      // Meter price/app ride on report_price (0012). The spot already exists, so a failure here only loses the price: don't fail the post.
      if (v.cents != null || v.app) {
        const { error } = await supabase.rpc('report_price', { p_spot_id: id, p_cents: v.cents ?? null, p_app: v.app || null });
        if (error) console.warn('report_price after post', error.message);
      }
      return id;
    },
    onSuccess: () => qc.invalidateQueries(touches('spots', 'stats', 'my-spots')),
  });
}

export function useVote(spotId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vote: Vote) => {
      must(await supabase.from('spot_votes').upsert({ spot_id: spotId, vote }, { onConflict: 'spot_id,user_id' }));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vote', spotId] });
      qc.invalidateQueries({ queryKey: ['spot', spotId] });
    },
  });
}

export function useReportPrice(spotId: number) {
  const qc = useQueryClient();
  return useMutation({
    // cents null = app only; app '' = pays at the meter, undefined = leave as is.
    mutationFn: async (v: { cents: number | null; app?: string }) => {
      must(await supabase.rpc('report_price', { p_spot_id: spotId, p_cents: v.cents, ...(v.app !== undefined && { p_app: v.app }) }));
    },
    onSuccess: () => qc.invalidateQueries(touches('spot', 'spots', 'saved-cards', 'my-spots')),
  });
}

/** Delete a spot you posted (refused once 3 other drivers confirmed it; its rules, votes and stays cascade). */
// ponytail: the sign photo stays in storage; sweep orphans if storage cost matters.
export function useDeleteSpot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => { must(await supabase.rpc('delete_spot', { p_spot_id: id })); },
    onSuccess: () => qc.invalidateQueries(touches('stats', 'checkin', 'spot', 'spots', 'saved-cards', 'my-spots')),
  });
}

export function useToggleSave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { spotId: number; saved: boolean }) => {
      const t = supabase.from('saved_spots');
      must(v.saved ? await t.delete().eq('spot_id', v.spotId) : await t.insert({ spot_id: v.spotId }));
    },
    onSuccess: () => qc.invalidateQueries(touches('saved', 'saved-cards')),
  });
}

export function useReport() {
  return useMutation({
    mutationFn: async (v: { spotId?: number; userId?: string; reason: ReportReason; details?: string }) => {
      must(await supabase.from('reports').insert({
        spot_id: v.spotId ?? null, user_id: v.userId ?? null, reason: v.reason, details: v.details || null,
      }));
    },
  });
}

export function useBlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (spotId: number) => { must(await supabase.rpc('block_spot_poster', { p_spot_id: spotId })); },
    onSuccess: () => qc.invalidateQueries(touches('spot', 'spots', 'saved-cards', 'my-spots')),
  });
}
