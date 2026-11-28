// Map home: search, pins coloured by how long you could park now, sheet for the selected spot.
import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { checkInUntil, useCheckInFlow, useRequireAuth } from '../features/actions.ts';
import { Map, type MapHandle, type Pin } from '../features/Map.tsx';
import { SpotSheet } from '../features/SpotSheet.tsx';
import { useLocation } from '../hooks/useLocation.ts';
import { useNow } from '../hooks/useNow.ts';
import { useMyCheckIn, useSession, useSpot, useSpots, type Bbox, type SpotCard } from '../queries.ts';
import { duration, evaluate, pinLabel, type Verdict } from '../rules.ts';
import { colors, font, pinColor, radius, space } from '../theme.ts';
import { IconButton, T } from '../ui/index.tsx';

/** Minutes you could park now for pin colour; null = can't park. Metered with no limit reads as 1 h (white). */
function pinMinutes(v: Verdict, now: Date): number | null {
  if (!v.canPark) return null;
  if (!v.until) return v.metered ? 60 : Infinity;
  return (v.until.getTime() - now.getTime()) / 60_000;
}

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  const now = useNow(60_000);
  const { userId } = useSession();
  const { coords, locate, error: locError } = useLocation();
  const [bbox, setBbox] = useState<Bbox | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const spots = useSpots(bbox);
  const requireAuth = useRequireAuth();
  const checkIn = useCheckInFlow();

  const verdicts = useMemo(() => {
    const m = new globalThis.Map<number, Verdict>();
    for (const sp of spots.data ?? []) m.set(sp.id, evaluate(sp.rules, now));
    return m;
  }, [spots.data, now]);

  const pins: Pin[] = (spots.data ?? []).map((sp) => {
    const v = verdicts.get(sp.id)!;
    const full = sp.occupied >= sp.approx_bays;
    const fill = sp.id === selected ? colors.accent : pinColor(pinMinutes(v, now), full);
    const textColor = sp.id === selected ? colors.onAccent : fill === colors.surface ? colors.text : full && v.canPark ? colors.textMuted : colors.onAccent;
    return { id: String(sp.id), lat: sp.lat, lng: sp.lng, label: pinLabel(v, now) + (full ? ' · full' : ''), color: fill, textColor };
  });

  const spot: SpotCard | undefined = spots.data?.find((sp) => sp.id === selected);

  async function search() {
    const q = query.trim();
    setSearchError(null);
    if (!q) return;
    try {
      const [hit] = await Location.geocodeAsync(`${q}, Melbourne VIC`);
      if (!hit) { setSearchError(`No match for "${q}".`); return; }
      map.current?.moveTo({ lat: hit.latitude, lng: hit.longitude });
    } catch {
      setSearchError("Couldn't search. Check your connection.");
    }
  }

  async function onLocate() {
    const c = await locate();
    if (c) map.current?.moveTo(c);
  }

  async function onCheckIn() {
    if (!spot || !requireAuth()) return;
    if (await checkIn.run(spot)) router.push('/parked');
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.map }}>
      <Map
        ref={map}
        pins={pins}
        showUser={!!coords}
        onRegion={(b) => setBbox(b)}
        onPinPress={(id) => setSelected(Number(id))}
        onPress={() => setSelected(null)}
      />

      <View style={[s.top, { paddingTop: insets.top + space(1) }]} pointerEvents="box-none">
        <View style={s.search}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={search}
            placeholder="Search a street or suburb"
            placeholderTextColor={colors.textMuted}
            returnKeyType="search"
            accessibilityLabel="Search a street or suburb"
            style={s.input}
          />
          <IconButton glyph="≡" label="Settings" onPress={() => router.push('/settings')} />
        </View>
        {(searchError || locError || spots.error) && (
          <View style={s.toast}>
            <T size="sm">{searchError ?? locError ?? "Couldn't load spots. Check your connection."}</T>
          </View>
        )}
        <ParkedChip userId={userId} now={now} />
      </View>

      <View style={s.bottom} pointerEvents="box-none">
        <View style={s.fabs} pointerEvents="box-none">
          <Pressable accessibilityRole="button" accessibilityLabel="Post spot" style={s.pill}
            onPress={() => { if (requireAuth()) router.push('/post'); }}>
            <T bold color={colors.onAccent}>Post spot</T>
          </Pressable>
          <IconButton glyph="◎" label="Show my location" onPress={onLocate} style={s.fab} />
        </View>
        {spot && (
          <SpotSheet
            spot={spot}
            verdict={verdicts.get(spot.id)!}
            now={now}
            here={coords}
            checkingIn={checkIn.busy}
            error={checkIn.error}
            onRules={() => router.push({ pathname: '/spot/[id]', params: { id: String(spot.id) } })}
            onCheckIn={onCheckIn}
          />
        )}
      </View>
    </View>
  );
}

/** "Parked · 1h52 left" when this account has an active check-in. */
function ParkedChip({ userId, now }: { userId: string | null; now: Date }) {
  const ci = useMyCheckIn(userId).data;
  const spot = useSpot(ci?.spot_id ?? 0);
  if (!ci || !spot.data) return null;
  const until = checkInUntil(ci, spot.data.rules);
  return (
    <Pressable accessibilityRole="button" style={s.parked} onPress={() => router.push('/parked')}>
      <T size="sm" bold color={colors.accentInk}>{`Parked · ${duration(until, now)} left`}</T>
    </Pressable>
  );
}

const s = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: space(2), gap: space(1), alignItems: 'flex-start' },
  search: {
    alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface,
    borderRadius: radius.control, paddingLeft: space(2), minHeight: 48,
    shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 4,
  },
  input: { flex: 1, fontSize: font.md, color: colors.text, paddingVertical: space(1.5) },
  toast: { alignSelf: 'stretch', backgroundColor: colors.surface, borderRadius: radius.control, padding: space(1.5) },
  parked: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space(2), borderRadius: 22, backgroundColor: colors.accentTint },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  fabs: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space(2), paddingBottom: space(2) },
  pill: { minHeight: 48, paddingHorizontal: space(3), borderRadius: 24, backgroundColor: colors.accent, justifyContent: 'center' },
  fab: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surface, elevation: 4, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 8 },
});
