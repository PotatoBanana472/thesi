// One map for iOS (Apple Maps) and Android (Google Maps). Web has no map: the share page covers web.
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { PixelRatio, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { Image, type ImageRef } from 'expo-image';
import { bboxOf, declutter, DOT, pickLabels, pillWidth, PILL_H, shareKerbs } from '../geo.ts';
import type { Bbox } from '../queries.ts';
import { colors, scheme, space } from '../theme.ts';
import { T } from '../ui/index.tsx';

export type LatLng = { lat: number; lng: number };
/** A plate on the road: `plate` fill, stencilled `text`, painted `kerb` bar and edge (see paint() in theme.ts). */
export type Pin = LatLng & {
  id: string; label: string; plate: string; text: string; kerb: string;
  /** Painted kerb lines ([lat, lng] endpoints). At street zoom they replace the plate, except on the selected pin. */
  lines?: [number, number][][] | null; selected?: boolean;
  /** Lower = better (0 = selected). Zoomed in, only the best few nearest the centre get a label. */
  rank?: number;
  /** The label is the sign's rule, not a count: it has its own, higher cap. */
  rule?: boolean;
};
export type MapHandle = { moveTo: (c: LatLng, zoom?: number) => void };

export const MELBOURNE: LatLng = { lat: -37.8136, lng: 144.9631 };

type Props = {
  ref?: Ref<MapHandle>;
  pins?: Pin[];
  center?: LatLng;
  zoom?: number;
  showUser?: boolean;
  onPinPress?: (id: string) => void;
  onRegion?: (bbox: Bbox, center: LatLng) => void;
  /** True while the camera moves, false once it settles (same 300 ms debounce as onRegion). */
  onMoving?: (moving: boolean) => void;
  /** A tap on bare map, with the settled zoom. */
  onPress?: (c: LatLng, zoom: number) => void;
  /** Height covered by controls at the top: Google's compass sits below it. */
  topInset?: number;
  /** Height covered at the bottom: Google's logo sits above it, and a centred pin stays clear of it. */
  bottomInset?: number;
  style?: StyleProp<ViewStyle>;
};

type Coordinates = { latitude?: number; longitude?: number };
const toCoords = (c: LatLng) => ({ latitude: c.lat, longitude: c.lng });

const icons = new globalThis.Map<string, ImageRef>();
const loading = new Set<string>();
const iconKey = (p: Pin) => `${scheme}|${p.plate}|${p.text}|${p.kerb}|${p.label}`;
// Calibration knob: if pins look 3x too big/small on the phone, set this to 1 (or raise it).
const PIN_SCALE = PixelRatio.get();
// Calibration knob: below this zoom pins drop their labels and become dots.
export const DOT_ZOOM = 16;
// Calibration knob: labels only from this zoom (a few blocks on screen), and at most this many: a wall of "~N FREE" is noise.
const LABEL_ZOOM = 17.5, MAX_LABELS = 3;
// Calibration knob: sign-rule labels ("2P", "Meter") on top of those. They're short and read before tapping; 8 keeps
// the native marker count low (kerb-lined spots get a marker only when labelled).
const MAX_RULE_LABELS = 8;
// Calibration knob: kerb line width in dp (Google takes pixels, Apple points), plus a dark casing each side.
const KERB_DP = 4, CASING_DP = 1;
const px = (dp: number) => (Platform.OS === 'android' ? dp * PixelRatio.get() : dp);
// Calibration knob: painted dash and gap in metres (about a bay each), so a kerb reads as marked bays, not a bar.
const DASH_M = 10, GAP_M = 6;
// Calibration knob: dashes only from this zoom. Below it a dash is ~5 px, and dashing a CBD view made ~1,300
// native polylines (vs ~400 solid), which lagged every zoom.
const DASH_ZOOM = 17;
/** A kerb line (first to last point) cut into dashes that start and end exactly on its ends. expo-maps has no dash pattern. */
function dashes(l: [number, number][]): [number, number][][] {
  const [a, b] = [l[0], l[l.length - 1]];
  const len = Math.hypot((b[0] - a[0]) * 111320, (b[1] - a[1]) * 111320 * Math.cos((a[0] * Math.PI) / 180));
  const n = Math.max(1, Math.floor((len + GAP_M) / (DASH_M + GAP_M)));
  const f = 1 / (n * (DASH_M + GAP_M) - GAP_M); // stretch so the last dash ends on b
  const at = (t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return Array.from({ length: n }, (_, i) => [at(i * (DASH_M + GAP_M) * f), at((i * (DASH_M + GAP_M) + DASH_M) * f)]);
}
/** A spot's kerb as casing + paint polylines; the selected copy is 2 dp wider and gets its own ids (the part before '#' is still the pin id). */
function kerbLines(p: Pin, dashed: boolean, selected: boolean) {
  const w = KERB_DP + (selected ? 2 : 0), s = selected ? 's' : '';
  return p.lines!.flatMap((l, i) => (dashed ? dashes(l) : [l]).flatMap((d, j) => {
    const coordinates = d.map(([lat, lng]) => ({ latitude: lat, longitude: lng }));
    return [
      { id: `${p.id}#${i}.${j}c${s}`, coordinates, color: colors.casing, width: px(w + 2 * CASING_DP) },
      { id: `${p.id}#${i}.${j}${s}`, coordinates, color: p.kerb, width: px(w) },
    ];
  }));
}
// Paint owns the colour channel: Google's green tram stops and shop icons read as extra pins, so hide them.
const DECLUTTER = [
  { featureType: 'poi', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  // Quiet base map: no route shields, tram lines or coloured place names competing with pins.
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit.line', stylers: [{ visibility: 'off' }] },
];
// Asphalt (dark) or concrete (light) base, so the paint is the only colour on screen.
const quiet = (m: Record<string, string>) => [
  ...DECLUTTER,
  { elementType: 'geometry', stylers: [{ color: m.base }] },
  { elementType: 'labels.text.fill', stylers: [{ color: m.label }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: m.base }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: m.strong }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: m.base }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: m.faint }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: m.park }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: m.road }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ visibility: 'off' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: m.major }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: m.major }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: m.label }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: m.base }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: m.water }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: m.faint }] },
];
const LIGHT_STYLE = JSON.stringify(quiet({
  base: '#E7E5DD', road: '#FAF9F5', major: '#FFFFFF', park: '#CFDCC8', water: '#BCD0D6',
  label: '#5C6166', faint: '#7A7F84', strong: '#1B1C1E',
}));
const DARK_STYLE = JSON.stringify(quiet({
  base: '#14213A', road: '#283A5E', major: '#364C74', park: '#153430', water: '#070E1E', // night navy, matches theme dark
  label: '#93A3C4', faint: '#7686A9', strong: '#DCE2EF',
}));
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function pillSvg(p: Pick<Pin, 'label' | 'plate' | 'text' | 'kerb'> & { more?: number }) {
  if (!p.label) {
    const D = DOT * PIN_SCALE;
    const dot = `<svg xmlns="http://www.w3.org/2000/svg" width="${D}" height="${D}" viewBox="0 0 ${D} ${D}"><g transform="scale(${PIN_SCALE})">`
      + `<rect x="1" y="1" width="${DOT - 2}" height="${DOT - 2}" rx="${(DOT - 2) / 2}" fill="${p.kerb}" stroke="${colors.casing}" stroke-width="${scheme === 'dark' ? 2 : 1.5}"/></g></svg>`;
    return `data:image/svg+xml;base64,${btoa(dot)}`;
  }
  const w = pillWidth(p.label), h = PILL_H, R = h / 2; // a pill, like every chip in the app
  // Android Glide sizes the bitmap from the viewBox, not width/height, so the scale lives in the viewBox + transform.
  const W = w * PIN_SCALE, H = h * PIN_SCALE, y0 = 0;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><g transform="scale(${PIN_SCALE})">`
    + `<clipPath id="c"><rect x="0" y="0" width="${w}" height="${h}" rx="${R}"/></clipPath>`
    + `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${R - 1}" fill="${p.plate}" stroke="${p.kerb}" stroke-width="2"/>`
    + `<rect x="0" y="${y0 + h - 5}" width="${w}" height="5" fill="${p.kerb}" clip-path="url(#c)"/>` // the painted kerb
    // ponytail: Glide's SVG renderer can't load app fonts (and maps unknown families to serif), so the stencil is the system sans bold.
    + `<text x="${w / 2}" y="${y0 + (h - 4) / 2 + 5}" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" letter-spacing="0.6" fill="${p.text}">${esc(p.label.toUpperCase())}</text></g></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`; // Android Glide rejects the ;utf8 form
}

export function Map({ ref, pins: allPins = [], center = MELBOURNE, zoom = 16, showUser, onPinPress, onRegion, onMoving, onPress, topInset = 0, bottomInset = 0, style }: Props) {
  const apple = useRef<AppleMaps.MapView>(null);
  const google = useRef<GoogleMaps.MapView>(null);
  // Google Maps throws a native SecurityException if my-location is on without the permission: callers pass showUser only
  // once they hold a fix (which needs the permission). A second useForegroundPermissions here never saw a grant made elsewhere, so the dot went missing.
  const myLocation = !!showUser;
  const [camera] = useState(() => ({ coordinates: toCoords(center), zoom })); // initial only; moveTo after that
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Overlapping pills hide behind the first (input order = priority); zooming in reveals them. Recomputed when zoom settles.
  const [zoomNow, setZoomNow] = useState(zoom);
  // Zoomed out, labels are a wall of identical "2P": show colour-only dots until the driver zooms in.
  // Hidden spots aren't labelled ("+5" read as more free spaces); tapping a stacked pin zooms in to split it.
  // At street zoom a spot with kerb lines is its painted kerb: no plate unless selected (it carries the count).
  // Below LABEL_ZOOM it's paint only (kerb lines + dots); from it, the best on screen (MAX_LABELS counts, MAX_RULE_LABELS rules), nearest the centre first.
  const street = zoomNow >= DOT_ZOOM;
  const [view, setView] = useState<{ c: LatLng; lat: number; lng: number } | null>(null);
  const labelView = zoomNow >= LABEL_ZOOM ? view : null; // zoomed out, panning doesn't change what's drawn
  const pins = useMemo(() => {
    const view = labelView;
    const near = (p: Pin) => (view ? Math.hypot(p.lat - view.c.lat, p.lng - view.c.lng) : 0);
    const onScreen = (p: Pin) => !view || (Math.abs(p.lat - view.c.lat) < view.lat * 0.4 && Math.abs(p.lng - view.c.lng) < view.lng * 0.4); // not at the very edge
    const picked = zoomNow < LABEL_ZOOM ? [] : pickLabels(allPins.filter((p) => p.label && onScreen(p))
      .sort((a, b) => (a.rank ?? 9) - (b.rank ?? 9) || near(a) - near(b)), MAX_LABELS, MAX_RULE_LABELS);
    const labelled = new Set(picked);
    const rest = allPins.flatMap((p) => labelled.has(p) || p.selected || (street && p.lines) ? [] : [{ ...p, label: '' }]);
    // The selected pin, then labels in pick order (the nearest wins an overlap), then dots so a dot never hides one.
    return declutter([...allPins.filter((p) => p.selected && !labelled.has(p)), ...picked, ...rest], zoomNow);
  }, [allPins, zoomNow, street, labelView, scheme]); // eslint-disable-line react-hooks/exhaustive-deps -- pin art depends on the theme
  // Each line is a dark casing under the paint, so white reads on the light map.
  // Base kerbs depend only on geometry, paint and zoom (the 60 s tick and pin taps leave them alone); the selected
  // kerb is a wider copy drawn last on top. Appending it keeps every base line at its index, so Google's
  // positional list doesn't redraw the rest. Dashing stays off-camera-move: zoomNow only changes once a pan settles.
  const dashed = zoomNow >= DASH_ZOOM;
  const baseKey = street ? `${scheme}|${dashed}|` + allPins.filter((p) => p.lines).map((p) => `${p.id}:${p.kerb}:${p.lines!.flat(2).join(',')}`).sort().join(';') : '';
  // Several spots can carry the same kerb (one per sign zone on a segment): each gets its own stretch of it.
  const shared = useMemo(() => shareKerbs(street ? allPins.flatMap((p) => (p.lines ? [{ id: p.id, lines: p.lines }] : [])) : []), [baseKey]); // eslint-disable-line react-hooks/exhaustive-deps -- baseKey covers the lines
  const base = useMemo(() => {
    if (!street) return [];
    const lined = allPins.filter((p) => p.lines).sort((a, b) => (a.kerb < b.kerb ? -1 : a.kerb > b.kerb ? 1 : a.id < b.id ? -1 : 1));
    return lined.flatMap((p) => kerbLines({ ...p, lines: shared.get(p.id) }, dashed, false));
  }, [baseKey]); // eslint-disable-line react-hooks/exhaustive-deps -- baseKey covers what base reads from allPins/street/dashed
  const sel = street ? allPins.find((p) => p.selected && p.lines) : undefined;
  const selKey = sel ? `${sel.id}:${sel.kerb}:${dashed}` : '';
  const polylines = useMemo(() => (sel ? base.concat(kerbLines({ ...sel, lines: shared.get(sel.id) }, dashed, true)) : base), [base, selKey]); // eslint-disable-line react-hooks/exhaustive-deps -- selKey tracks sel

  // Google markers can't show text or colour, so each pin becomes a plate image (loaded once per colour + label).
  const [shown, setShown] = useState(() => new globalThis.Map<string, ImageRef>()); // per pin id: kept while a new label loads
  // Remember cached icons per pin too, or a pin whose look changes (selected, new label) has nothing to show
  // while its next icon loads and drops off the map (the "tapped stacked pin vanishes" bug).
  const [seen, setSeen] = useState(pins);
  if (seen !== pins) {
    setSeen(pins);
    const cached = pins.flatMap((p) => { const img = icons.get(iconKey(p)); return img ? [[p.id, img] as const] : []; });
    if (cached.some(([id, img]) => shown.get(id) !== img)) setShown(new globalThis.Map([...shown, ...cached]));
  }
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    if (icons.size > 500) icons.clear(); // labels tick with time; don't keep every old one
    for (const p of pins) {
      const k = iconKey(p);
      if (icons.has(k) || loading.has(k)) continue;
      loading.add(k);
      Image.loadAsync(pillSvg(p))
        .then((img) => {
          icons.set(k, img);
          if (!live.current) return;
          setShown((m) => { const n = new globalThis.Map(m); for (const q of pins) if (iconKey(q) === k) n.set(q.id, img); return n; });
        })
        .catch((e) => console.warn('pin icon failed', String(e))) // ponytail: a pin whose icon fails stays hidden on the map; the list view still has it
        .finally(() => loading.delete(k));
    }
  }, [pins]);

  // Memoized: the screen re-renders as a pan starts and ends, and a fresh array makes expo-maps rebuild every marker.
  const markers = useMemo(() => pins.flatMap((p) => {
    const icon = icons.get(iconKey(p)) ?? shown.get(p.id);
    if (!icon) return [];
    return [{ id: p.id, coordinates: toCoords(p), icon, anchor: { x: 0.5, y: 0.5 } }];
  }), [pins, shown]);
  // Same for Apple: annotations carry the pin text ("1h52") on its colour; plain markers can't.
  const annotations = useMemo(() => pins.map((p) => ({
    id: p.id, coordinates: toCoords(p), text: p.label.toUpperCase(), textColor: p.text, backgroundColor: p.plate,
  })), [pins]);

  // Any pin opens its sheet at once and pans to the middle of the map, above the sheet (as Google Maps does);
  // a stacked pin also zooms in one level so the spots behind it split apart.
  // A kerb line opens its spot like a pin does (its id is "<pin id>#<n>").
  // The sheet opening raises bottomInset after the move started, and Google keeps the screen still when padding
  // changes, which left the pin under the sheet. So the move is redone once the new padding lands.
  const pending = useRef<{ coordinates: Coordinates; zoom: number } | null>(null);
  const pendingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(pendingTimer.current), []);
  // A move before the Google map has loaded is dropped (the first location fix lands then), so hold it until onMapLoaded.
  const loaded = useRef(Platform.OS !== 'android');
  const early = useRef<{ coordinates: Coordinates; zoom: number } | null>(null);
  // Google shows a cream surface until its styled tiles draw (a white flash in dark mode), so it stays covered until then.
  // onMapLoaded may never come offline, so the cover also lifts on a timer.
  const [covered, setCovered] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setCovered(false), 2000);
    return () => clearTimeout(t);
  }, []);
  const centre = (pos: { coordinates: Coordinates; zoom: number }) => {
    if (!loaded.current) { early.current = pos; return; }
    // A newer move cancels the running one, which rejects its promise: expected, so ignored.
    Promise.resolve(apple.current?.setCameraPosition(pos)).catch(() => {});
    Promise.resolve(google.current?.setCameraPosition({ ...pos, duration: 300 })).catch(() => {});
  };
  useEffect(() => {
    // The native padding lands after this render commits, so wait a beat before moving.
    const t = setTimeout(() => { if (pending.current) centre(pending.current); }, 100);
    return () => clearTimeout(t);
  }, [topInset, bottomInset]);
  const pinPress = (id: string | undefined) => {
    const pinId = id?.split('#')[0];
    const stacked = pins.find((q) => q.id === pinId);
    const p = stacked ?? allPins.find((q) => q.id === pinId);
    if (!p) return;
    onPinPress?.(p.id);
    if (!onPinPress) return;
    const pos = { coordinates: toCoords(p), zoom: zoomNow + (stacked?.more ? 1 : 0) };
    if (allPins.some((q) => q.selected)) centre(pos); // first open: one move, once the sheet's padding lands (effect above)
    // ponytail: 1 s covers the sheet's first measure; a slower layout would need an onLayout signal instead.
    pending.current = pos;
    clearTimeout(pendingTimer.current);
    pendingTimer.current = setTimeout(() => { pending.current = null; }, 1000);
  };

  useImperativeHandle(ref, () => ({
    moveTo: (c, z = LABEL_ZOOM) => { // close enough to read the rules on arrival
      centre({ coordinates: toCoords(c), zoom: z });
    },
  }), []);

  // Camera events stream while panning; report the region once it settles.
  const onCameraMove = (e: { coordinates: Coordinates; zoom?: number; latitudeDelta?: number; longitudeDelta?: number }) => {
    const { latitude, longitude } = e.coordinates;
    if (latitude === undefined || longitude === undefined) return;
    const c = { lat: latitude, lng: longitude };
    clearTimeout(timer.current);
    onMoving?.(true);
    timer.current = setTimeout(() => {
      onMoving?.(false);
      if (e.zoom !== undefined) setZoomNow(Math.round(e.zoom * 4) / 4); // quarter steps: tiny pinches don't re-layout
      if (e.latitudeDelta && e.longitudeDelta) setView({ c, lat: e.latitudeDelta, lng: e.longitudeDelta });
      onRegion?.(bboxOf(c, e.latitudeDelta ?? 0.01, e.longitudeDelta ?? 0.01), c);
    }, 300);
  };
  const onMapClick = (e: { coordinates: Coordinates }) => {
    pending.current = null; // closing the sheet must not re-centre on the pin
    const { latitude, longitude } = e.coordinates;
    if (onPress && latitude !== undefined && longitude !== undefined) onPress({ lat: latitude, lng: longitude }, zoomNow);
  };

  if (Platform.OS === 'ios') {
    return (
      <AppleMaps.View
        ref={apple}
        style={[{ flex: 1 }, style]}
        cameraPosition={camera}
        annotations={annotations}
        onAnnotationClick={(a) => pinPress(a.id)}
        polylines={polylines}
        onPolylineClick={(l) => pinPress(l.id)}
        onCameraMove={onCameraMove}
        onMapClick={onMapClick}
        properties={{ isMyLocationEnabled: myLocation }}
        uiSettings={{ myLocationButtonEnabled: false, togglePitchEnabled: false, compassEnabled: false }}
      />
    );
  }
  if (Platform.OS === 'android') {
    return (
      <View style={[{ flex: 1 }, style]}>
        <GoogleMaps.View
          ref={google}
          style={{ flex: 1 }}
          cameraPosition={camera}
          colorScheme={scheme === 'dark' ? GoogleMaps.MapColorScheme.DARK : GoogleMaps.MapColorScheme.LIGHT}
          // A pin waits for its plate icon: the default marker is red, which reads as can't-park.
          markers={markers}
          onMarkerClick={(m) => pinPress(m.id)}
          polylines={polylines}
          onPolylineClick={(l) => pinPress(l.id)}
          onCameraMove={onCameraMove}
          onMapClick={onMapClick}
          onMapLoaded={() => { loaded.current = true; setCovered(false); if (early.current) centre(early.current); }}
          // colorScheme alone is ignored by the legacy renderer, so dark mode also needs an explicit style.
          properties={{ isMyLocationEnabled: myLocation, mapStyleOptions: { json: scheme === 'dark' ? DARK_STYLE : LIGHT_STYLE } }}
          uiSettings={{ myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false }}
          contentPadding={{ top: topInset, bottom: bottomInset }} // compass under the search bar, logo above the bottom controls
        />
        {covered && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.map }]} />}
      </View>
    );
  }
  return (
    <View style={[s.web, style]}>
      <T color={colors.textMuted}>The map works in the iOS and Android app.</T>
    </View>
  );
}

const s = StyleSheet.create({
  web: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.map, padding: space(2) },
});
