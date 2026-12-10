// Map home: search, pins coloured by how long you could park now, sheet for the selected spot.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { checkInUntil, useCheckInFlow, useRequireAuth } from '../features/actions.ts';
import { Map, MELBOURNE, type LatLng, type MapHandle, type Pin } from '../features/Map.tsx';
import { bboxOf, distanceM } from '../geo.ts';
import { SpotSheet } from '../features/SpotSheet.tsx';
import { useLocation } from '../hooks/useLocation.ts';
import { useNow } from '../hooks/useNow.ts';
import { useMyCheckIn, useSession, useSpot, useSpots, type Bbox, type SpotCard } from '../queries.ts';
import { duration, evaluate, pinLabel, type Verdict } from '../rules.ts';
import { usePresence, useReducedMotion } from '../hooks/motion.ts';
import { colors, family, font, pinColor, radius, space } from '../theme.ts';
import { haptic } from '../haptics.ts';
import { Appear, Button, Card, Chip, IconButton, ICONS, pressedStyle, shared, SpotRow, StateView, T } from '../ui/index.tsx';
import { SymbolView } from 'expo-symbols';
import 'expo-sqlite/localStorage/install';

/** Minutes you could park now for pin colour; null = can't park. Metered with no limit reads as 1 h (white). */
function pinMinutes(v: Verdict, now: Date): number | null {
  if (!v.canPark) return null;
  if (!v.until) return v.metered ? 60 : Infinity;
  return (v.until.getTime() - now.getTime()) / 60_000;
}

/** "How long do you need?" chips: pins with less time than this dim. Metered with no limit counts as unlimited here. */
const NEEDS = [{ label: '30m+', min: 30 }, { label: '1h+', min: 60 }, { label: '2h+', min: 120 }, { label: '4h+', min: 240 }];
const meetsNeed = (v: Verdict, now: Date, need: number | null) =>
  need === null || (v.canPark && (v.until === null || pinMinutes(v, now)! >= need));
/** "Free" chip: no meter active right now. Can't-park pins never match. */
const matches = (v: Verdict, now: Date, need: number | null, freeOnly: boolean) =>
  meetsNeed(v, now, need) && (!freeOnly || (v.canPark && !v.metered));

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  const now = useNow(60_000);
  const { userId } = useSession();
  const { coords, locate, error: locError } = useLocation();
  // Google Maps fires no camera event for the first frame, so seed the starting view (~zoom 16) or no pins load until a pan.
  const [bbox, setBbox] = useState<Bbox | null>(() => bboxOf(MELBOURNE, 0.02, 0.02));
  const [center, setCenter] = useState<LatLng>(MELBOURNE);
  const [listOpen, setListOpen] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [need, setNeed] = useState<number | null>(null); // minutes; null = show all
  const [freeOnly, setFreeOnly] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterLabel = [NEEDS.find((n) => n.min === need)?.label, freeOnly && 'Free'].filter(Boolean).join(' • ');

  // Controls under the search bar fade out while the map pans and come back when it settles.
  const [moving, setMoving] = useState(false);
  const [fade] = useState(() => new Animated.Value(1));
  const movingNow = useRef(false);
  const onMoving = useCallback((m: boolean) => {
    if (movingNow.current === m) return; // camera events stream; act on changes only
    movingNow.current = m;
    setMoving(m);
    Animated.timing(fade, { toValue: m ? 0 : 1, duration: m ? 120 : 220, useNativeDriver: true }).start();
  }, [fade]);
  const [legendSeen, setLegendSeen] = useState(() => !!localStorage.getItem(LEGEND_KEY));
  const dismissLegend = () => { localStorage.setItem(LEGEND_KEY, '1'); setLegendSeen(true); };
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchBottom, setSearchBottom] = useState(0);
  const [topH, setTopH] = useState(0); // top bar incl. toast + parked chip; the list starts below it
  const spots = useSpots(bbox);
  // Last good pins stay up when a fetch fails (an empty map reads as "no parking here").
  const [data, setData] = useState(spots.data);
  if (spots.data && spots.data !== data) setData(spots.data);
  const requireAuth = useRequireAuth();
  const checkIn = useCheckInFlow();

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

  const verdicts = useMemo(() => {
    const m = new globalThis.Map<number, Verdict>();
    for (const sp of data ?? []) m.set(sp.id, evaluate(sp.rules, now));
    return m;
  }, [data, now]);

  // Order = declutter priority: selected first (never hidden), then parkable before can't-park,
  // so a red pill never hides green ones nearby. Stable sort keeps the server's nearest-first order within each.
  // Pins that miss the need/cost filters dim and rank last, so they never hide a match.
  const pins: Pin[] = useMemo(() => {
    const rank = (sp: SpotCard) => {
      const v = verdicts.get(sp.id)!;
      return sp.id === selected ? 0 : !matches(v, now, need, freeOnly) ? 3 : v.canPark ? 1 : 2;
    };
    return [...(data ?? [])].sort((a, b) => rank(a) - rank(b)).map((sp) => {
      const v = verdicts.get(sp.id)!;
      const full = sp.occupied >= sp.approx_bays;
      // Selected is an ink plate: green now means 2 h+, so the accent can't mark selection.
      const c = sp.id === selected ? { fill: colors.text, text: colors.bg }
        : !matches(v, now, need, freeOnly) ? { fill: colors.pinFull, text: colors.textMuted }
        : pinColor(pinMinutes(v, now), full);
      return { id: String(sp.id), lat: sp.lat, lng: sp.lng, label: pinLabel(v, now) + (full ? ' • full' : ''), color: c.fill, textColor: c.text };
    });
  }, [data, verdicts, selected, now, need, freeOnly]);

  // Same spots as the pins, nearest the map centre first: the screen-reader path to every spot.
  const nearby = useMemo(() => [...(data ?? [])].sort((a, b) => distanceM(center, a) - distanceM(center, b)), [data, center]);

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
  const lift = reduce ? (sheetUp ? -rise : 0) : sheet.v.interpolate({ inputRange: [0, 1], outputRange: [0, -rise] });
  const slide = sheet.v.interpolate({ inputRange: [0, 1], outputRange: [sheetH, 0] });
  const panelShown = !listOpen && filterOpen;
  const panel = usePresence(panelShown, 150, 120);

  // Toast hides after 5 s or on tap; a new message shows again.
  const toast = searchError ?? locError ?? (spots.error ? "Couldn't load spots. Check your connection." : null);
  const [hiddenToast, setHiddenToast] = useState<string | null>(null);
  const [lastToast, setLastToast] = useState(toast); // kept while the toast fades out after its error clears
  if (toast && toast !== lastToast) setLastToast(toast);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setHiddenToast(toast), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  async function search() {
    const q = query.trim();
    setSearchError(null);
    setHiddenToast(null);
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
    if (await checkIn.run(spot)) router.push('/parked?new=1');
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.map }}>
      <Map
        ref={map}
        pins={pins}
        showUser={!!coords}
        onRegion={(b, c) => { setBbox(b); setCenter(c); }}
        onMoving={onMoving}
        onPinPress={(id) => { haptic.select(); setSelected(Number(id)); }}
        onPress={() => setSelected(null)}
        topInset={searchBottom}
        bottomInset={insets.bottom + space(2) + 56 + space(1)} // Google logo sits above the Post row (56 dp pill), not under it
      />

      {/* Map ↔ list: a short crossfade, no movement (toggled often). */}
      <Appear show={listOpen} inMs={150} outMs={150} style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, paddingTop: topH }]}>
          <StateView loading={spots.isLoading} empty={!spots.isLoading && nearby.length === 0 && 'No spots in this area. Move the map or search a street.'}>
            <FlatList
              data={nearby}
              keyExtractor={(sp) => String(sp.id)}
              ListHeaderComponent={<View style={{ paddingBottom: space(1.5) }}><Legend compact /></View>}
              contentContainerStyle={{ paddingTop: space(1), paddingBottom: insets.bottom + space(11) }} // clears the 72 dp Post row with room to spare
              renderItem={({ item }) => (
                <SpotRow spot={item} now={now} onPress={() => router.push({ pathname: '/spot/[id]', params: { id: String(item.id) } })} />
              )}
            />
          </StateView>
      </Appear>

      <View style={[s.top, { paddingTop: insets.top + space(1) }]} pointerEvents="box-none"
        onLayout={(e) => setTopH(e.nativeEvent.layout.height)}>
        <View style={[s.search, shared.shadow]} onLayout={(e) => { const l = e.nativeEvent.layout; setSearchBottom(insets.top + space(1) + l.height); }}>
          <IconButton icon="search" label="Search" color={colors.textMuted} onPress={search} />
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
          {!listOpen && (
            <IconButton icon="filter" label={filterLabel ? `Filters: ${filterLabel}` : 'Filters'} color={filterLabel ? colors.accentInk : colors.text}
              onPress={() => setFilterOpen((o) => !o)} />
          )}
          <IconButton icon={listOpen ? 'map' : 'list'} label={listOpen ? 'Show map' : 'Show list of spots'} onPress={() => setListOpen((o) => !o)} />
          <IconButton icon="account" label="Menu: parked car, saved spots, account" onPress={() => router.push('/settings')} />
        </View>
        {/* Grows out of the filter button (top right); exits faster than it enters. */}
        <Appear show={panelShown} presence={panel} scale={0.97} y={-4} style={[s.panel, shared.shadow, { transformOrigin: 'top right' }]}>
            <T size="sm" bold>How long do you need?</T>
            <View style={s.needs}>
              <Chip label="Any" selected={need === null} onPress={() => setNeed(null)} color={need === null ? colors.accentInk : colors.text} />
              {NEEDS.map((n) => (
                <Chip key={n.min} label={n.label} selected={need === n.min} onPress={() => setNeed(n.min)} color={need === n.min ? colors.accentInk : colors.text} />
              ))}
            </View>
            <View style={s.panelFoot}>
              <Chip label="Free only" selected={freeOnly} onPress={() => setFreeOnly((f) => !f)} color={freeOnly ? colors.accentInk : colors.text} />
              <Pressable accessibilityRole="button" hitSlop={8} style={s.link}
                onPress={() => { setFilterOpen(false); setSelected(null); setLegendSeen(false); }}>
                <T size="sm" bold color={colors.accentInk}>Pin colours</T>
              </Pressable>
              <Button label="Done" kind="secondary" onPress={() => setFilterOpen(false)} style={{ paddingHorizontal: space(3) }} />
            </View>
        </Appear>
        {/* Fades while the map moves so the pins underneath stay readable. */}
        <Animated.View style={[s.fading, { opacity: fade }]} pointerEvents={moving ? 'none' : 'box-none'}>
          {/* Waits for the panel's exit, else it shows under the closing panel and jumps up when that unmounts. */}
          {!listOpen && !panel.mounted && filterLabel && (
            <View style={s.needs}>
              <Chip floating selected label={filterLabel} onPress={() => setFilterOpen(true)} />
              <IconButton icon="close" label="Clear filters" onPress={() => { setNeed(null); setFreeOnly(false); }} style={[s.clear, shared.shadow]} />
            </View>
          )}
          <ParkedChip userId={userId} now={now} />
        </Animated.View>
        {/* Status drops in from under the search bar and fades out faster than it came. */}
        <Appear show={spots.isLoading && !listOpen} y={-8}>
          <View style={[s.loading, shared.shadow]} accessibilityRole="progressbar" accessibilityLabel="Loading spots">
            <ActivityIndicator size="small" color={colors.accent} />
            <T size="sm" color={colors.textMuted}>Loading spots…</T>
          </View>
        </Appear>
        <Appear show={!listOpen && !spots.isFetching && !spots.error && data?.length === 0} y={-8}>
          <View style={[s.loading, shared.shadow]} accessibilityLiveRegion="polite">
            <T size="sm" color={colors.textMuted}>No spots in view. Zoom out or search a street.</T>
          </View>
        </Appear>
        <Appear show={!!toast && toast !== hiddenToast} y={-8} style={{ alignSelf: 'stretch' }}>
          <Pressable accessibilityRole="alert" accessibilityLiveRegion="polite" accessibilityHint="Tap to dismiss"
            onPress={() => setHiddenToast(toast)} style={[s.toast, shared.shadow]}>
            <T size="sm">{lastToast}</T>
          </Pressable>
        </Appear>
      </View>

      {/* The whole row moves (not just the buttons): Android drops taps outside a parent's bounds. */}
      {/* Stays up in list view too (Post is the only way in); the sheet covers it while a spot is selected. */}
      {/* Never swap `lift` for a static 0: with the native driver Android keeps the old offset (Post floated mid-list). */}
      <Animated.View style={[s.bottom, { transform: [{ translateY: lift }] }]} pointerEvents="box-none">
        {!legendSeen && !spot && !listOpen && <View style={{ marginBottom: space(1) }}><Legend onDismiss={dismissLegend} /></View>}
        <View style={[s.fabs, { paddingBottom: insets.bottom + space(2) }]} pointerEvents="box-none">
          {(!spot || listOpen) && (
            <Pressable accessibilityRole="button" accessibilityLabel="Post a spot" style={({ pressed }) => [s.pill, shared.shadow, pressedStyle(pressed)]}
              onPress={() => { if (requireAuth()) router.push('/post'); }}>
              <SymbolView name={ICONS.plus} size={22} tintColor={colors.onHighlight} />
              <T bold color={colors.onHighlight}>Post a spot</T>
            </Pressable>
          )}
          {!listOpen && <IconButton icon="locate" label="Show my location" onPress={onLocate} style={[s.fab, shared.shadow, { marginLeft: 'auto' }]} />}
        </View>
      </Animated.View>
      {sheet.mounted && sheetSpot && (
        <Animated.View pointerEvents={spot ? 'box-none' : 'none'} onLayout={(e) => { const h = e.nativeEvent.layout.height; if (h > 0) setSheetH(h); }}
          style={[s.sheet, listOpen && { display: 'none' }, reduce ? { opacity: sheet.v } : { transform: [{ translateY: slide }] }]}>
          <SpotSheet
            spot={sheetSpot}
            verdict={verdicts.get(sheetSpot.id) ?? evaluate(sheetSpot.rules, now)}
            now={now}
            here={coords}
            checkingIn={checkIn.busy}
            error={checkIn.error}
            onRules={() => router.push({ pathname: '/spot/[id]', params: { id: String(sheetSpot.id) } })}
            onCheckIn={onCheckIn}
            onClose={() => setSelected(null)}
          />
        </Animated.View>
      )}
    </View>
  );
}

const LEGEND_KEY = 'legendSeen';
const LEGEND = [
  { c: pinColor(120, false), sample: '2P', text: '2 h or more' },
  { c: pinColor(90, false), sample: '15:30', text: '1 to 2 h' },
  { c: pinColor(30, false), sample: '14:30', text: 'Under 1 h' },
  { c: pinColor(120, true), sample: '18:00 • full', text: 'Drivers say it\'s full' },
  { c: pinColor(null, false), sample: 'No stopping', text: 'Can\'t park now' },
];

/** What pin colours mean. Shown once on the map as a card; the list keeps a compact key (its rows already say the time). */
function Legend({ onDismiss, compact }: { onDismiss?: () => void; compact?: boolean }) {
  if (compact) return (
    <View style={s.keyRow} accessibilityLabel={`Pin colours: ${LEGEND.map((l) => l.text).join(', ')}`}>
      {LEGEND.map((l) => (
        <View key={l.text} style={s.keyItem}>
          <View style={[s.keyDot, { backgroundColor: l.c.fill, borderColor: l.c.text }]} />
          <T size="sm" color={colors.textMuted}>{l.text}</T>
        </View>
      ))}
    </View>
  );
  return (
    <Card>
      <T bold>Pins show the time limit, or when you must move by</T>
      {LEGEND.map((l) => (
        <View key={l.text} style={s.legendRow}>
          <View style={[s.swatch, { backgroundColor: l.c.fill, borderColor: l.c.text }]}>
            <T size="sm" bold color={l.c.text}>{l.sample}</T>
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
  const until = checkInUntil(ci, spot.data.rules);
  const over = now >= until;
  return (
    <Pressable accessibilityRole="button" style={({ pressed }) => [s.parked, over && { backgroundColor: colors.pinNo }, pressedStyle(pressed)]} onPress={() => router.push('/parked')}>
      <T size="sm" bold color={over ? colors.onAccent : colors.onParked}>
        {over ? `Overdue ${duration(now, until)} • move your car` : `Parked • ${duration(until, now)} left`}
      </T>
    </Pressable>
  );
}

const s = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: space(2), gap: space(1), alignItems: 'flex-start' },
  search: {
    alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', backgroundColor: colors.float,
    borderWidth: 1, borderColor: colors.floatEdge, borderRadius: radius.control, paddingLeft: space(0.5), minHeight: 48,
  },
  input: { flex: 1, fontSize: font.md, fontFamily: family.regular, color: colors.text, paddingVertical: space(1.5) },
  needs: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1) },
  panelFoot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space(1) },
  fading: { gap: space(1), alignItems: 'flex-start' },
  panel: {
    alignSelf: 'stretch', gap: space(1.5), backgroundColor: colors.float, borderWidth: 1, borderColor: colors.floatEdge,
    borderRadius: radius.control, padding: space(2),
  },
  clear: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.float, borderWidth: 1, borderColor: colors.floatEdge },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  keyRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space(2), rowGap: space(1), paddingHorizontal: space(2) },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: space(0.75) },
  keyDot: { width: 12, height: 12, borderRadius: 3, borderWidth: 1.5 },
  swatch: { minWidth: 96, paddingHorizontal: space(1), paddingVertical: space(0.5), borderRadius: radius.plate, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center' },
  toast: { alignSelf: 'stretch', backgroundColor: colors.float, borderWidth: 1, borderColor: colors.floatEdge, borderRadius: radius.control, padding: space(1.5) },
  link: { minHeight: 44, justifyContent: 'center', marginRight: 'auto' },
  parked: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space(2), borderRadius: radius.plate, backgroundColor: colors.parked },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  fabs: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space(2) },
  pill: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space(1), paddingLeft: space(2), paddingRight: space(2.5), borderRadius: radius.button, backgroundColor: colors.highlight },
  loading: { flexDirection: 'row', alignItems: 'center', gap: space(1), minHeight: 36, paddingHorizontal: space(1.5), borderRadius: radius.plate, backgroundColor: colors.float, borderWidth: 1, borderColor: colors.floatEdge },
  fab: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: colors.float, borderWidth: 1, borderColor: colors.floatEdge },
});
