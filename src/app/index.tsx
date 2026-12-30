// Map home: search, kerbs painted by how free they are (sensors, driver reports, stays filling up), sheet for the selected spot.
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, FlatList, Keyboard, PanResponder, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { checkInUntil, useCheckInFlow, useRequireAuth } from '../features/actions.ts';
import { DOT_ZOOM, Map, MELBOURNE, type LatLng, type MapHandle, type Pin } from '../features/Map.tsx';
import { bareMap, bboxOf, cityNamed, distanceM, findPlace, matchPlaces, parsePoint } from '../geo.ts';
import stationRows from '../stations.json';
import { SpotSheet } from '../features/SpotSheet.tsx';
import { useLocation } from '../hooks/useLocation.ts';
import { useNow } from '../hooks/useNow.ts';
import { readSavedSpots, saveSpots, useMyCheckIn, useMySpots, useSession, useSpot, useSpots, useStreetSearch, type Bbox, type SpotCard } from '../queries.ts';
import { confirmedLabel, duration, evaluate, formatUntil, isClock24, mapLabel, nextAt, pinLabel, regionAt, stepArrival, typedTime, type Verdict } from '../rules.ts';
import { compareStay, freeState, longEnough, type Free, type Tone } from '../free.ts';
import { EASE_OUT, usePresence, useReducedMotion } from '../hooks/motion.ts';
import { colors, family, font, paint, PAINT, radius, space, themed, useScheme } from '../theme.ts';
import { haptic } from '../haptics.ts';
import { helpedMilestone } from '../milestones.ts';
import { Appear, Button, Card, Chip, IconButton, ICONS, pressedStyle, Segmented, shared, SIGN, SpotRow, StateView, T } from '../ui/index.tsx';
import { SymbolView } from 'expo-symbols';
import 'expo-sqlite/localStorage/install';
import { allowFor, usePermits } from '../permits.ts';

/** The last place the map was used, on this phone only: opening there saves loading central Melbourne first. */
const LAST_KEY = 'lastPlace';
const saveLast = (c: LatLng) => localStorage.setItem(LAST_KEY, `${c.lat},${c.lng}`);
const NO_RULES = "No rules on file here. That doesn't mean it's free.";

/** Minutes the sign lets you stay from `at`; null = can't park, Infinity = no limit. */
function minutesLeft(v: Verdict, at: Date): number | null {
  if (!v.canPark) return null;
  return v.until ? (v.until.getTime() - at.getTime()) / 60_000 : Infinity;
}

/** "I need N hours": parkable spots that can't give you that long stay on the map in yellow ("Only 1h20"); the list hides them. */
const NEEDS = [1, 2, 3, 4].map((h) => ({ label: h === 4 ? '4 h+' : `${h} h`, min: h * 60 }));
// Bays a regular driver can't use: picking one shows only those, as parkable (permit holders, couriers).
const BAYS = { disabled: 'Accessible bays', loading: 'Loading zones' } as const;
/** Declutter order after the selected pin: parkable spots never hide under full or no-park ones; real counts get the labels first. */
const RANK: Record<Tone, number> = { free: 1, soon: 2, unknown: 2.5, full: 3, no: 4 };
/** Train stations in Greater Melbourne and SE Queensland (OpenStreetMap, ODbL), [name, lat, lng]. */
const STATIONS = (stationRows as [string, number, number][]).map(([name, lat, lng]) => ({ name, lat, lng }));

export default function MapScreen() {
  useScheme();
  const insets = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  const now = useNow(60_000);
  const { userId, session } = useSession();
  const initial = (session?.user.user_metadata?.full_name || session?.user.email || '').trim().charAt(0).toUpperCase();
  const { coords, locate, locating, error: locError } = useLocation();
  // Google Maps fires no camera event for the first frame, so seed the starting view (~zoom 16) or no pins load until a pan.
  const [launch] = useState<LatLng>(() => parsePoint(localStorage.getItem(LAST_KEY)) ?? MELBOURNE);
  const [bbox, setBbox] = useState<Bbox | null>(() => bboxOf(launch, 0.02, 0.02));
  const [center, setCenter] = useState<LatLng>(launch);
  const [listOpen, setListOpen] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [need, setNeed] = useState<number | null>(null); // minutes; null = show all
  const [noMeter, setNoMeter] = useState(false);
  const [freeOnly, setFreeOnly] = useState(false);
  const [carParks, setCarParks] = useState(false);
  const [sort, setSort] = useState<'near' | 'long'>('near'); // list order: nearest the map centre, or the longest stay first
  const [bay, setBay] = useState<'disabled' | 'loading' | null>(null); // only these bays, parkable for the driver
  // "Arriving": the sign is read at that time. Device clock (AU users' phones are on local time). null = now.
  const [arrive, setArrive] = useState<Date | null>(null);
  if (arrive && arrive <= now) setArrive(null); // that time has come: back to Now, or the pins keep showing its answer
  const [typed, setTyped] = useState<string | null>(null); // the time field while editing
  // Map work (rules for every spot, pins, kerb lines) reads deferred filters: a chip tap paints the chip first, and
  // quick taps in a row skip the in-between map redraws.
  const permits = usePermits();
  const f = useDeferredValue(useMemo(() => ({ need, noMeter, freeOnly, carParks, bay, arrive, permits }), [need, noMeter, freeOnly, carParks, bay, arrive, permits]));
  // "Free after 10pm" = arrive at the next 10pm + no meter; selected while both still hold.
  const lateAt = nextAt('22:00', now);
  const late = noMeter && !!arrive && !!lateAt && arrive.getTime() === lateAt.getTime();
  const fAtKey = (f.arrive ?? now).getTime();
  const [filterOpen, setFilterOpen] = useState(false);
  const filterLabel = [late ? 'Free after 10pm' : arrive && `Arrive ${formatUntil(arrive, now)}`, need !== null && `Need ${need / 60} h`, !late && noMeter && 'No meter', freeOnly && 'Free spaces', carParks && 'Car parks', bay && BAYS[bay]].filter(Boolean).join(' • ');

  const [noRules, setNoRules] = useState(false); // tapped bare map

  // Controls under the search bar fade out while the map pans and come back when it settles.
  const [moving, setMoving] = useState(false);
  const [fade] = useState(() => new Animated.Value(1));
  const movingNow = useRef(false);
  const onMoving = useCallback((m: boolean) => {
    if (movingNow.current === m) return; // camera events stream; act on changes only
    movingNow.current = m;
    if (m) setNoRules(false); // "here" has moved on
    setMoving(m);
    Animated.timing(fade, { toValue: m ? 0 : 1, duration: m ? 120 : 200, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [fade]);
  const [legendSeen, setLegendSeen] = useState(() => !!localStorage.getItem(LEGEND_KEY));
  const dismissLegend = () => { localStorage.setItem(LEGEND_KEY, '1'); setLegendSeen(true); };
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchBottom, setSearchBottom] = useState(0);
  const [topH, setTopH] = useState(0); // top bar incl. toast + parked chip; the list starts below it
  const focused = useIsFocused();
  const spots = useSpots(bbox, focused);
  // Offline, React Query pauses the fetch instead of failing it: treat both as "couldn't load".
  const offline = !!spots.error || spots.fetchStatus === 'paused';
  // Last session's pins show at once on launch, until the first fetch replaces them.
  // Last good pins stay up when a fetch fails (an empty map reads as "no parking here").
  const [saved] = useState(readSavedSpots);
  const [data, setData] = useState(saved?.spots);
  const [savedAt, setSavedAt] = useState<Date | null>(null); // set while the pins are last session's, opened offline
  if (spots.data && spots.data !== data) { setData(spots.data); setSavedAt(null); }
  else if (offline && saved && data === saved.spots && !savedAt) setSavedAt(new Date(saved.at));
  // Saved once the viewport has settled for 2 s, not on every pan (it's ~300 spots of JSON).
  useEffect(() => {
    const d = spots.data;
    if (!d) return;
    const t = setTimeout(() => saveSpots(d), 2000);
    return () => clearTimeout(t);
  }, [spots.data]);
  const requireAuth = useRequireAuth();
  const checkIn = useCheckInFlow();

  // Celebrates drivers helped by the caller's spots: looked at once per launch, and only over an idle map.
  // Busy at that moment = wait for the next launch, never pop up mid-task.
  const mine = useMySpots(userId);
  const stay = useMyCheckIn(userId);
  const helpedChecked = useRef(false);
  const idle = focused && !listOpen && selected === null && !query && !searchFocused && !filterOpen && legendSeen;
  useEffect(() => {
    if (helpedChecked.current || !userId || !mine.isFetchedAfterMount || !stay.isFetchedAfterMount) return;
    helpedChecked.current = true;
    const key = `helped:${userId}`;
    const reached = helpedMilestone(mine.data?.drivers ?? 0, Number(localStorage.getItem(key)));
    if (!reached || !idle || stay.data) return;
    localStorage.setItem(key, String(reached));
    router.push('/helped');
  }, [userId, mine.isFetchedAfterMount, mine.data, stay.isFetchedAfterMount, stay.data, idle]);

  // Android Back closes the topmost layer (list, then sheet) before leaving the app.
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (filterOpen) { setFilterOpen(false); return true; }
      if (listOpen) { setListOpen(false); return true; }
      if (selected !== null) { setSelected(null); return true; }
      return false;
    });
    return () => sub.remove();
  }, [filterOpen, listOpen, selected]));

  // Arriving later: live counts say nothing about then, so pins read the sign only (green = can park, label = its limit).
  // short = parkable but under `need` (yellow "Only 1h20"); keep = passes the free/bay filters; ok = passes every filter.
  const h24 = isClock24();
  const states = useMemo(() => {
    const t = new Date(fAtKey), later = f.arrive !== null;
    const m = new globalThis.Map<number, { v: Verdict; f: Free; short: boolean; rule: boolean; keep: boolean; ok: boolean }>();
    for (const sp of data ?? []) {
      const v = evaluate(sp.rules, t, regionAt(sp), allowFor(f.permits, sp.id, f.bay));
      // No sign on file stays slate when arriving later too: green would claim you can park.
      const noSign = !sp.rules.length;
      const fr: Free = later ? { tone: !v.canPark ? 'no' : noSign ? 'unknown' : 'free', label: mapLabel(sp.rules, v, t), count: null, capacity: sp.approx_bays, soonAt: null, unknown: noSign || undefined } : freeState(sp, v.canPark, now);
      const meterOk = !f.noMeter || (v.canPark && !v.metered);
      const long = longEnough(minutesLeft(v, t), f.need);
      const keep = (!f.freeOnly || (fr.tone === 'free' && !fr.unknown)) && (!f.carParks || sp.kind === 'car_park') && (!f.bay || sp.rules.some((r) => r.type === f.bay));
      const short = v.canPark && !long;
      // The label will be the sign's rule (no count to show), so it gets the rule-label cap.
      const rule = !short && !noSign && v.canPark && (later || !!fr.unknown);
      m.set(sp.id, { v, f: fr, short, rule, keep, ok: long && meterOk && keep });
    }
    return m;
  }, [data, now, fAtKey, f, h24]); // eslint-disable-line react-hooks/exhaustive-deps -- pinLabel reads the clock setting

  // Filters hide spots, except too-short ones (yellow) and the selected one (its sheet keeps a pin under it).
  const shown = useMemo(() => (data ?? []).filter((sp) => {
    const st = states.get(sp.id)!;
    return sp.id === selected || st.ok || (st.short && st.keep && (!f.noMeter || !st.v.canPark || !st.v.metered));
  }), [data, states, selected, f.noMeter]);

  // Unselected: a dark plate with the paint as kerb and stencil. Selected: the plate fills with the paint.
  const pins: Pin[] = useMemo(() => {
    const rank = (sp: SpotCard) => { const st = states.get(sp.id)!; return sp.id === selected ? 0 : st.short ? 3.5 : RANK[st.f.tone]; };
    return [...shown].sort((a, b) => rank(a) - rank(b)).map((sp) => {
      const { v, f, short, rule } = states.get(sp.id)!;
      const p = paint(short ? 'soon' : f.tone);
      const sel = sp.id === selected;
      return {
        id: String(sp.id), lat: sp.lat, lng: sp.lng,
        label: short && v.canPark && v.until ? `Only ${duration(v.until, new Date(fAtKey))}` : f.tone === 'no' ? pinLabel(v, new Date(fAtKey)) : f.unknown ? mapLabel(sp.rules, v, new Date(fAtKey)) : f.label, // unknown: the sign's rule, no claim of room
        plate: sel ? p.fill : PAINT.ink, text: sel ? p.text : p.ink, kerb: p.fill,
        lines: sp.kerb, selected: sel, rank: rank(sp), rule,
      };
    });
  }, [shown, states, selected, fAtKey]);

  // Same spots as the pins (too-short ones left out), nearest the map centre first: the screen-reader path to every spot.
  const nearby = useMemo(() => shown.filter((sp) => states.get(sp.id)!.ok || sp.id === selected)
    .sort((a, b) => (sort === 'long' ? compareStay(minutesLeft(states.get(a.id)!.v, new Date(fAtKey)), minutesLeft(states.get(b.id)!.v, new Date(fAtKey))) : 0)
      || distanceM(center, a) - distanceM(center, b)), [shown, states, selected, center, sort, fAtKey]);
  // Spots the "How long do you need?" filter keeps off the list: say so instead of hiding them silently.
  const tooShort = useMemo(() => shown.filter((sp) => states.get(sp.id)!.short && states.get(sp.id)!.keep).length, [shown, states]);
  const allFiltered = !!data?.length && shown.length === 0;
  const filteredText = f.freeOnly ? 'Nothing here is known to be free. Turn off Free spaces to see the rest.' : 'No spots here fit your filters.';
  const noneHere = !spots.isFetching && !offline && data?.length === 0;

  const spot: SpotCard | undefined = data?.find((sp) => sp.id === selected);

  // Sheet slides up from the bottom edge and back down; the Post/locate row rides on top of it.
  // Switching pins swaps the content in place (no motion: it happens many times a session).
  const reduce = useReducedMotion();
  const sheetUp = !!spot && !listOpen; // list view lowers the sheet, so the row's lift animates back to 0
  const sheet = usePresence(sheetUp, 220, 160);
  const [sheetSpot, setSheetSpot] = useState(spot); // last selected spot, kept on screen while the sheet exits
  if (spot && spot !== sheetSpot) setSheetSpot(spot);
  const [sheetH, setSheetH] = useState(360); // measured on layout; the guess only matters for the first open
  const rise = Math.max(0, sheetH - insets.bottom); // the row already pads for the inset
  // Drag down to close: the sheet follows the finger; past a third of its height or on a flick it closes, else it springs back.
  // `drag` is in sheet heights and comes off the open progress, so the sheet and the row riding on it move together.
  const [drag] = useState(() => new Animated.Value(0));
  const sheetV = sheet.v;
  const pan = useMemo(() => {
    const back = () => Animated.spring(drag, { toValue: 0, bounciness: 4, speed: 16, useNativeDriver: true }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && g.dy > Math.abs(g.dx), // downward only: taps and sideways swipes pass through
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy) / sheetH),
      onPanResponderRelease: (_, g) => {
        const frac = Math.max(0, g.dy) / sheetH;
        if (frac < 1 / 3 && g.vy < 0.8) return back();
        // Hand over to the exit from where the finger left it (same spot on screen), so it keeps going instead of jumping.
        if (!reduce) { sheetV.setValue(1 - frac); drag.setValue(0); }
        setSelected(null);
      },
      onPanResponderTerminate: back,
    });
  }, [drag, sheetV, sheetH, reduce]);
  useEffect(() => { if (!sheet.mounted) drag.setValue(0); }, [sheet.mounted, drag]);
  const open = Animated.subtract(sheet.v, drag);
  const lift = reduce ? drag.interpolate({ inputRange: [0, 1], outputRange: sheetUp ? [-rise, 0] : [0, 0] })
    : open.interpolate({ inputRange: [0, 1], outputRange: [0, -rise], extrapolate: 'clamp' });
  const slide = open.interpolate({ inputRange: [0, 1], outputRange: [sheetH, 0], extrapolate: 'clamp' });
  const panelShown = filterOpen;
  const panel = usePresence(panelShown, 150, 120);
  // The bottom row fades out under the filter panel (never unmounted: see the `lift` note below).
  const [rowFade] = useState(() => new Animated.Value(1));
  useEffect(() => {
    Animated.timing(rowFade, { toValue: panelShown ? 0 : 1, duration: panelShown ? 120 : 150, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [panelShown, rowFade]);

  // Toast hides after 5 s or on tap; a new message shows again.
  // The bare-map note outranks an older error, and is cleared (not hidden) so the next tap can show it again.
  const toast = noRules ? NO_RULES : searchError ?? locError ?? (offline && !savedAt ? "Couldn't load spots. Check your connection." : null);
  const dismissToast = () => (noRules ? setNoRules(false) : setHiddenToast(toast));
  const [hiddenToast, setHiddenToast] = useState<string | null>(null);
  const [lastToast, setLastToast] = useState(toast); // kept while the toast fades out after its error clears
  if (toast && toast !== hiddenToast && toast !== lastToast) setLastToast(toast);
  if (!toast && hiddenToast) setHiddenToast(null); // the same error later (offline again) shows again
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(dismissToast, 5000);
    return () => clearTimeout(t);
  }, [toast]); // eslint-disable-line react-hooks/exhaustive-deps -- one timer per message

  const streets = useStreetSearch(query, center);
  const suggestions = [
    ...matchPlaces(query, STATIONS, center).map((p) => ({ key: `s:${p.name}`, icon: 'train' as const, title: `${p.name} Station`, lat: p.lat, lng: p.lng })),
    ...(query.trim().length >= 2 ? streets.data ?? [] : []).map((x) => ({ key: `r:${x.street}`, icon: 'street' as const, title: x.street, lat: x.lat, lng: x.lng })),
  ];

  // The searched place: its name leaves the box once the map has been there and moved on.
  const found = useRef<{ at: LatLng; there: boolean } | null>(null);
  function pick(p: Suggestion) {
    found.current = { at: { lat: p.lat, lng: p.lng }, there: false };
    setQuery(p.title);
    setSearchError(null);
    Keyboard.dismiss();
    setTouched(true);
    map.current?.moveTo({ lat: p.lat, lng: p.lng });
  }

  async function search() {
    const q = query.trim();
    setSearchError(null);
    setHiddenToast(null);
    setNoRules(false);
    if (!q) return;
    if (suggestions[0] && !cityNamed(q)) { pick(suggestions[0]); return; } // Enter takes the top match, like autofill; a city's own name goes to the city
    try {
      const at = await findPlace(q, center, async (address) => {
        const [hit] = await Location.geocodeAsync(address);
        return hit && { lat: hit.latitude, lng: hit.longitude };
      });
      if (!at) { setSearchError(`No match for "${q}".`); return; }
      found.current = { at, there: false };
      setTouched(true);
      map.current?.moveTo(at);
    } catch {
      setSearchError("Couldn't search. Check your connection.");
    }
  }

  // Centre on the driver at launch, unless they've already moved the map or searched.
  // The first fixes can be old: centre again on the fresh one, and on any later fix over 1 km from there.
  const [touched, setTouched] = useState(false);
  const centred = useRef(false);
  const home = useRef(launch); // where the app itself last put the map
  useEffect(() => {
    if (!coords || (centred.current && distanceM(home.current, coords) < 1000)) return;
    centred.current = !locating;
    home.current = coords;
    saveLast(coords);
    if (!touched) map.current?.moveTo(coords, 16); // anywhere: Gold Coast and Brisbane have data too
  }, [coords, touched, locating]);

  function onRegion(b: Bbox, c: LatLng) {
    setBbox(b);
    setCenter(c);
    const p = found.current;
    if (p && distanceM(p.at, c) <= 500) p.there = true;
    else if (p?.there) { found.current = null; setQuery(''); }
    if (distanceM(launch, c) > 500 && distanceM(home.current, c) > 500) { // moved off where the app put it (the map's own settle/insets nudge it a little)
      setTouched(true);
      if (!coords) saveLast(c);
    }
  }

  // Nearest loaded spot showing free spaces, from the driver (or the map centre if no fix).
  function goNearestFree() {
    const from = coords ?? center;
    let best: SpotCard | null = null, bestD = Infinity;
    for (const sp of data ?? []) {
      const fr = states.get(sp.id)?.f;
      if (fr?.tone !== 'free' || fr.unknown) continue;
      const d = distanceM(from, { lat: sp.lat, lng: sp.lng });
      if (d < bestD) { best = sp; bestD = d; }
    }
    setFilterOpen(false);
    if (!best) {
      const mayHave = (data ?? []).some((sp) => states.get(sp.id)?.f.unknown);
      setSearchError(mayHave ? 'Nothing here is known to be free. Spots with no recent count may have room.' : 'No free spaces showing here. Zoom out or move the map.');
      return;
    }
    setListOpen(false);
    setTouched(true);
    map.current?.moveTo({ lat: best.lat, lng: best.lng });
    setSelected(best.id);
  }

  // A tap on bare map closes what's open. With nothing open, say that no rules here isn't the same as free, but only
  // where that's known: street zoom (kerbs painted), this view's spots loaded, and no spot by the tap.
  function onMapPress(tap: LatLng, zoom: number) {
    if (filterOpen || selected !== null || searchFocused) { setFilterOpen(false); setSelected(null); return; }
    if (zoom < DOT_ZOOM || !bbox || !spots.data || spots.isPlaceholderData || offline || !spots.data.length) return;
    if (!bareMap(tap, spots.data, bbox)) return;
    if (!noRules) setHiddenToast(toast); // an older error must not come back when the note clears
    setNoRules(true);
  }

  async function onLocate() {
    const c = await locate();
    if (c) map.current?.moveTo(c);
  }

  async function onCheckIn(minutes: number) {
    if (!spot) return;
    if (await checkIn.run(spot, minutes)) router.push('/parked?new=1');
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.map }}>
      <Map
        ref={map}
        center={launch}
        pins={pins}
        showUser={!!coords}
        onRegion={onRegion}
        onMoving={onMoving}
        onPinPress={(id) => {
          haptic.select(); setFilterOpen(false); setNoRules(false);
          setSelected(Number(id));
        }}
        onPress={onMapPress}
        topInset={searchBottom}
        // Google logo sits in the bottom-left corner, beside the centred Post pill. With the sheet up, pad by the
        // sheet instead, so the padded centre (where a tapped pin lands) sits above it and the logo stays visible.
        bottomInset={sheetUp ? sheetH : insets.bottom + space(1)}
      />

      {/* Map ↔ list: a short crossfade, no movement (toggled often). */}
      <Appear show={listOpen} inMs={150} outMs={180} style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, paddingTop: topH }]}>
          <StateView loading={spots.isLoading} error={offline && nearby.length === 0 && !allFiltered} onRetry={() => spots.refetch()} empty={!spots.isLoading && nearby.length === 0 && (allFiltered ? filteredText : 'No spots here yet. Move the map, or be the first to add one.')}>
            <FlatList
              data={nearby}
              keyExtractor={(sp) => String(sp.id)}
              ListHeaderComponent={
                <View style={{ paddingBottom: space(1.5), gap: space(1) }}>
                  <View style={[s.needs, { paddingHorizontal: space(2) }]}>
                    <Chip label="Nearest" selected={sort === 'near'} onPress={() => setSort('near')} color={sort === 'near' ? colors.accentInk : colors.text} />
                    <Chip label="Longest stay" selected={sort === 'long'} onPress={() => setSort('long')} color={sort === 'long' ? colors.accentInk : colors.text} />
                  </View>
                  <Legend compact />
                </View>}
              ListFooterComponent={need !== null && tooShort > 0
                ? <T size="sm" color={colors.textMuted} style={{ padding: space(2) }}>{`${tooShort} ${tooShort === 1 ? 'spot' : 'spots'} hidden: stay under ${need / 60} h`}</T> : undefined}
              style={{ marginBottom: insets.bottom + space(10) }} // ends above the floating 56 dp Post row, so it never covers a spot
              contentContainerStyle={{ paddingVertical: space(1) }}
              renderItem={({ item }) => (
                <SpotRow spot={item} now={now} at={f.arrive ?? undefined} bay={f.bay} onPress={() => router.push({ pathname: '/spot/[id]', params: { id: String(item.id) } })} />
              )}
            />
          </StateView>
      </Appear>

      <View style={[s.top, { paddingTop: insets.top + space(1) }]} pointerEvents="box-none"
        onLayout={(e) => { if (!panel.mounted) setTopH(e.nativeEvent.layout.height); }}>
        <View style={s.topRow}>
        <View style={[shared.edge, s.search]} onLayout={(e) => { const l = e.nativeEvent.layout; setSearchBottom(insets.top + space(1) + l.height); }}>
          <IconButton icon="search" label="Search" color={colors.textMuted} onPress={search} />
          <TextInput
            value={query}
            onChangeText={(t) => { found.current = null; setQuery(t); }}
            onSubmitEditing={search}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            placeholder="Search"
            placeholderTextColor={colors.textMuted}
            returnKeyType="search"
            accessibilityLabel="Search a street or suburb"
            style={s.input}
          />
          <View>
            <IconButton icon="filter" label={filterLabel ? `Filters: ${filterLabel}` : 'Filters'} color={filterLabel ? colors.accentInk : colors.textMuted}
              onPress={() => { setSelected(null); setFilterOpen((o) => !o); }} />
            {!!filterLabel && <View style={s.dot} pointerEvents="none" />}
          </View>
        </View>
        {initial ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Menu: parked car, saved spots, account" onPress={() => router.push('/settings')}
            style={({ pressed }) => [shared.edge, s.fab, s.avatar, pressedStyle(pressed)]}>
            <T bold size="lg">{initial}</T>
          </Pressable>
        ) : <IconButton icon="account" label="Menu: parked car, saved spots, account" onPress={() => router.push('/settings')} style={[shared.edge, s.fab]} />}
        </View>
        {searchFocused && <Suggestions items={suggestions} onPick={pick} />}
        {/* Grows out of the filter button (top right); exits faster than it enters. */}
        <Appear show={panelShown} presence={panel} scale={0.97} y={-4} style={[shared.edge, s.panel, { transformOrigin: 'top right' }]}>
            <T size="sm" color={colors.textMuted}>Arriving</T>
            <View style={s.needs}>
              <Chip label="Now" selected={arrive === null} onPress={() => setArrive(null)} color={arrive === null ? colors.accentInk : colors.text} />
              <IconButton icon="minus" label="15 minutes earlier" disabled={!arrive} color={arrive ? colors.text : colors.textMuted} onPress={() => setArrive(stepArrival(arrive, now, -1))} />
              <TextInput
                value={typed ?? (arrive ? formatUntil(arrive, now) : '')}
                onFocus={() => setTyped('')}
                onChangeText={(v) => setTyped(typedTime(v))}
                onEndEditing={() => { const d = typed && nextAt(typed, now); if (d) setArrive(d); setTyped(null); }}
                placeholder={formatUntil(now, now)}
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                maxLength={typed === null ? undefined : 5}
                selectTextOnFocus
                accessibilityLabel="Arrival time"
                style={[s.input, s.time, arrive && { color: colors.accentInk }]}
              />
              <IconButton icon="plus" label="15 minutes later" onPress={() => setArrive(stepArrival(arrive, now, 1))} />
            </View>
            <T size="sm" color={colors.textMuted} style={s.sect}>How long do you need?</T>
            <Segmented value={need} onChange={setNeed} options={[{ value: null, label: 'Any time' }, ...NEEDS.map((n) => ({ value: n.min as number | null, label: n.label }))]} />
            <T size="sm" color={colors.textMuted} style={s.sect}>Show only</T>
            {/* Two even columns: the toggles fill the panel's width instead of a ragged wrap. */}
            <View style={s.needs}>
              <Chip label="Free spaces" selected={freeOnly} onPress={() => setFreeOnly((f) => !f)} color={freeOnly ? colors.accentInk : colors.text} style={s.half} />
              <Chip label="No meter" selected={noMeter} onPress={() => setNoMeter((f) => !f)} color={noMeter ? colors.accentInk : colors.text} style={s.half} />
              {(['disabled', 'loading'] as const).map((b) => (
                <Chip key={b} label={BAYS[b]} icon={b === 'disabled' ? 'accessible' : 'truck'} selected={bay === b} onPress={() => setBay(bay === b ? null : b)} color={bay === b ? colors.accentInk : colors.text} style={s.half} />
              ))}
              <Chip label="Free after 10pm" selected={late} onPress={() => { setNoMeter(!late); setArrive(late ? null : lateAt); }} color={late ? colors.accentInk : colors.text} style={s.half} />
              <Chip label="Car parks" selected={carParks} onPress={() => setCarParks((f) => !f)} color={carParks ? colors.accentInk : colors.text} style={s.half} />
            </View>
            <Button small label="Go to nearest free spaces" kind="secondary" onPress={goNearestFree} style={s.sect} />
            <View style={s.panelFoot}>
              <Pressable accessibilityRole="button" hitSlop={8} style={s.link}
                onPress={() => { setFilterOpen(false); setListOpen(false); setSelected(null); setLegendSeen(false); }}>
                <T size="sm" bold color={colors.accentInk}>What the colours mean</T>
              </Pressable>
              <Button small label="Done" onPress={() => setFilterOpen(false)} style={{ paddingHorizontal: space(4) }} />
            </View>
        </Appear>
        {/* Fades while the map moves so the pins underneath stay readable. */}
        <Animated.View style={[s.fading, { opacity: fade }]} pointerEvents={moving ? 'none' : 'box-none'}>
          {/* Waits for the panel's exit, else it shows under the closing panel and jumps up when that unmounts. */}
          {!panel.mounted && filterLabel && (
            <View style={s.needs}>
              <Chip floating selected label={filterLabel} onPress={() => setFilterOpen(true)} />
              <IconButton icon="close" label="Clear filters" onPress={() => { setNeed(null); setNoMeter(false); setArrive(null); setFreeOnly(false); setCarParks(false); setBay(null); }} style={[shared.edge, s.clear]} />
            </View>
          )}
          {!panel.mounted && <ParkedChip userId={userId} now={now} />}
        </Animated.View>
        {/* Status drops in from under the search bar and fades out faster than it came. */}
        <Appear show={spots.isLoading && !listOpen && !panel.mounted} y={-8}>
          <View style={[shared.edge, s.loading]} accessibilityRole="progressbar" accessibilityLabel="Loading spots">
            <ActivityIndicator size="small" color={colors.accent} />
          </View>
        </Appear>
        <Appear show={!listOpen && !panel.mounted && !spots.isFetching && !offline && allFiltered} y={-8}>
          <View style={[shared.edge, s.loading]} accessibilityLiveRegion="polite">
            <T size="sm" color={colors.textMuted} style={{ flexShrink: 1 }}>{filteredText}</T>
          </View>
        </Appear>
        <Appear show={!listOpen && !panel.mounted && noneHere} y={-8} style={{ alignSelf: 'stretch' }}>
          <View style={[shared.edge, s.noneHere]} accessibilityLiveRegion="polite">
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.noneSign}>
              <T heavy maxScale={1} color={SIGN.permit} style={{ fontSize: 28, lineHeight: 34 }}>P</T>
            </View>
            <View style={{ flex: 1 }}>
              <T size="lg" bold>No spots logged here yet</T>
            </View>
          </View>
        </Appear>
        <Appear show={!!savedAt && !listOpen && !panel.mounted} y={-8}>
          <View style={[shared.edge, s.loading]} accessibilityLiveRegion="polite">
            <T size="sm" color={colors.textMuted}>{savedAt && `${confirmedLabel(savedAt, now, 'Offline. Spots saved')}. Check the sign.`}</T>
          </View>
        </Appear>
        <Appear show={!!toast && toast !== hiddenToast} y={-8} style={{ alignSelf: 'stretch' }}>
          <Pressable accessibilityRole={noRules ? undefined : 'alert'} accessibilityLiveRegion="polite" accessibilityHint="Tap to dismiss"
            onPress={dismissToast} style={[shared.edge, s.toast]}>
            <T size="sm">{lastToast}</T>
          </Pressable>
        </Appear>
      </View>

      {/* The whole row moves (not just the buttons): Android drops taps outside a parent's bounds. */}
      {/* Stays up in list view too (Post is the only way in); the sheet covers it while a spot is selected. */}
      {/* Never swap `lift` for a static 0: with the native driver Android keeps the old offset (Post floated mid-list). */}
      {/* Hidden (not unmounted, see above) while the filter panel is open: one thing on screen at a time. */}
      <Animated.View style={[s.bottom, { transform: [{ translateY: lift }], opacity: rowFade }]} pointerEvents={panelShown ? 'none' : 'box-none'}>
        {!legendSeen && !spot && !listOpen && <View style={{ marginBottom: space(1) }}><Legend onDismiss={dismissLegend} /></View>}
        <View style={[s.fabs, { paddingBottom: insets.bottom + space(2) }]} pointerEvents="box-none">
          <View style={s.side} />
          <Appear show={!spot || listOpen} inMs={160} outMs={100}>
            <Pressable accessibilityRole="button" accessibilityLabel={noneHere ? 'Log the first spot' : 'Post a spot'} style={({ pressed }) => [shared.edge, s.pill, pressedStyle(pressed)]}
              onPress={() => { if (requireAuth('post')) router.push('/post'); }}>
              <SymbolView name={ICONS.plus} size={22} tintColor={colors.onAction} />
              <T bold color={colors.onAction}>{noneHere ? 'Log the first spot' : 'Post a spot'}</T>
            </Pressable>
          </Appear>
          <View style={s.side}>
            <Appear show={!spot || listOpen} inMs={160} outMs={100}>
              <IconButton icon={listOpen ? 'map' : 'list'} label={listOpen ? 'Show map' : 'Show list of spots'} onPress={() => setListOpen((o) => !o)} style={[shared.edge, s.fab]} />
            </Appear>
            {!listOpen && <IconButton icon="locate" label="Show my location" color={colors.accentInk} onPress={onLocate} style={[shared.edge, s.fab]} />}
          </View>
        </View>
      </Animated.View>
      {sheet.mounted && sheetSpot && (
        <Animated.View {...pan.panHandlers} pointerEvents={spot ? 'box-none' : 'none'} onLayout={(e) => { const h = e.nativeEvent.layout.height; if (h > 0) setSheetH(h); }}
          style={[s.sheet, listOpen && { display: 'none' }, reduce
            ? { opacity: sheet.v, transform: [{ translateY: drag.interpolate({ inputRange: [0, 1], outputRange: [0, sheetH] }) }] }
            : { transform: [{ translateY: slide }] }]}>
          <SpotSheet
            spot={sheetSpot}
            // Always now: the sheet checks you in, whatever arrival the map is showing.
            verdict={arrive === null && states.get(sheetSpot.id)?.v || evaluate(sheetSpot.rules, now, regionAt(sheetSpot), allowFor(permits, sheetSpot.id))}
            now={now}
            allow={allowFor(permits, sheetSpot.id, arrive === null ? f.bay : null)}
            here={coords}
            locate={locate}
            checkingIn={checkIn.busy}
            error={checkIn.error}
            onRules={() => router.push({ pathname: '/spot/[id]', params: { id: String(sheetSpot.id) } })}
            onCheckIn={onCheckIn}
            onClose={() => setSelected(null)}
            onWrong={() => { if (requireAuth('fix')) router.push({ pathname: '/report', params: { spotId: String(sheetSpot.id), poster: sheetSpot.official || sheetSpot.mine ? undefined : '1' } }); }}
          />
        </Animated.View>
      )}
    </View>
  );
}

type Suggestion = { key: string; icon: 'train' | 'street'; title: string; lat: number; lng: number };

/** Stations, then streets with spots, under the search bar while it has focus. */
function Suggestions({ items, onPick }: { items: Suggestion[]; onPick: (p: Suggestion) => void }) {
  if (!items.length) return null;
  return (
    <View style={[shared.edge, s.panel, s.suggest]} accessibilityRole="list">
      {items.map((p) => (
        <Pressable key={p.key} accessibilityRole="button" onPress={() => onPick(p)}
          style={({ pressed }) => [s.suggestRow, pressedStyle(pressed)]}>
          <SymbolView name={ICONS[p.icon]} size={20} tintColor={colors.textMuted} />
          <T numberOfLines={1} style={{ flex: 1 }}>{p.title}</T>
        </Pressable>
      ))}
    </View>
  );
}

const LEGEND_KEY = 'legendSeen';
const LEGEND: { tone: Tone; sample: string; text: string }[] = [
  { tone: 'free', sample: '~3 FREE', text: 'Spaces free now' },
  // getter: follows the 12/24h clock setting, which can change after import
  { tone: 'soon', get sample() { const d = new Date(2000, 0, 1, 14, 30); return `FREE ${formatUntil(d, d).toUpperCase()}`; }, text: 'Free soon, or only for a short stay' },
  { tone: 'full', sample: 'FULL', text: 'Full for now' },
  { tone: 'unknown', sample: '2P', text: 'Can park but no recent count' },
  { tone: 'no', sample: 'NO STOPPING', text: "Can't park now" },
];

/** What pin colours mean. Shown once on the map as a card; the list keeps a compact key (its rows already say the time). */
function Legend({ onDismiss, compact }: { onDismiss?: () => void; compact?: boolean }) {
  if (compact) return (
    <View style={s.keyRow} accessibilityLabel={`Pin colours: ${LEGEND.map((l) => l.text).join(', ')}`}>
      {LEGEND.map((l) => (
        <View key={l.text} style={s.keyItem}>
          <View style={[s.keyDot, { backgroundColor: paint(l.tone).fill }]} />
          <T size="sm" color={colors.textMuted}>{l.text}</T>
        </View>
      ))}
    </View>
  );
  return (
    <Card>
      <T bold>Free spaces, roughly</T>
      {LEGEND.map((l) => (
        <View key={l.text} style={s.legendRow}>
          <View style={[s.swatch, { borderColor: paint(l.tone).fill }]}>
            <T size="sm" heavy color={paint(l.tone).ink}>{l.sample}</T>
          </View>
          <T size="sm" color={colors.textMuted}>{l.text}</T>
        </View>
      ))}
      {onDismiss && <Button label="Got it" kind="secondary" onPress={onDismiss} />}
    </Card>
  );
}

/** "Parked • 1h52 left" when this account has an active check-in. */
function ParkedChip({ userId, now }: { userId: string | null; now: Date }) {
  const ci = useMyCheckIn(userId).data;
  const spot = useSpot(ci?.spot_id ?? 0);
  if (!ci || !spot.data) return null;
  const until = checkInUntil(ci, spot.data);
  const over = now >= until;
  return (
    <Pressable accessibilityRole="button" style={({ pressed }) => [s.parked, over && { backgroundColor: PAINT.red }, pressedStyle(pressed)]} onPress={() => router.push('/parked')}>
      <T size="sm" bold color={over ? PAINT.ink : colors.onParked}>
        {over ? `Overdue ${duration(now, until)} • move your car` : `Parked • ${duration(until, now)} left`}
      </T>
    </Pressable>
  );
}

const s = themed(() => StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: space(2), gap: space(1), alignItems: 'flex-start' },
  topRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: space(1) },
  search: {
    alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', backgroundColor: colors.float,
    paddingLeft: space(0.5), paddingRight: space(0.5), minHeight: 56, borderRadius: radius.pill, flex: 1,
  },
  input: { flex: 1, fontSize: font.md, fontFamily: family.regular, color: colors.text, paddingVertical: space(1.5) },
  needs: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1), alignItems: 'center' },
  time: { flex: 1, minWidth: 64, textAlign: 'center', fontFamily: family.bold, borderBottomWidth: 1, borderColor: colors.border },
  sect: { marginTop: space(0.5) },
  half: { flexBasis: '45%', flexGrow: 1, alignItems: 'center' },
  panelFoot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: space(1) },
  fading: { gap: space(1), alignItems: 'flex-start' },
  panel: {
    alignSelf: 'stretch', gap: space(1), backgroundColor: colors.float, padding: space(2), borderRadius: radius.card,
  },
  suggest: { gap: 0, paddingVertical: space(0.5) },
  suggestRow: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), minHeight: 48, paddingHorizontal: space(0.5) },
  clear: { width: 44, height: 44, backgroundColor: colors.float, borderRadius: radius.pill },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  keyRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space(2), rowGap: space(0.25), paddingHorizontal: space(2) },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: space(0.75) },
  keyDot: { width: 16, height: 8, borderRadius: radius.pill },
  // Same shape as the map pin: pill, kerb-colour outline, thicker painted edge at the bottom.
  swatch: { minWidth: 112, paddingHorizontal: space(1.5), paddingVertical: space(0.5), backgroundColor: PAINT.ink, borderRadius: radius.pill, borderWidth: 2, borderBottomWidth: 5, alignItems: 'center' },
  toast: { alignSelf: 'stretch', backgroundColor: colors.float, padding: space(1.5), borderRadius: radius.card },
  link: { minHeight: 44, justifyContent: 'center', marginRight: 'auto' },
  parked: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space(2), borderRadius: radius.control, backgroundColor: colors.parked },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  fabs: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingHorizontal: space(2) },
  side: { width: 56, gap: space(1) },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accentInk },
  pill: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space(1), paddingLeft: space(2), paddingRight: space(2.5), backgroundColor: colors.action, borderRadius: radius.control },
  noneHere: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: space(1.5), padding: space(2), backgroundColor: colors.float, borderRadius: radius.card },
  noneSign: { width: 40, height: 48, borderRadius: radius.plate, borderWidth: 3, borderColor: SIGN.permit, backgroundColor: PAINT.white, alignItems: 'center', justifyContent: 'center' },
  loading: { flexDirection: 'row', alignItems: 'center', gap: space(1), minHeight: 36, paddingHorizontal: space(1.5), paddingVertical: space(1), maxWidth: '100%', backgroundColor: colors.float, borderRadius: radius.pill },
  fab: { width: 56, height: 56, backgroundColor: colors.float, borderRadius: radius.pill },
}));
