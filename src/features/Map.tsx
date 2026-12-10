// One map for iOS (Apple Maps) and Android (Google Maps). Web has no map: the share page covers web.
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { PixelRatio, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { Image, type ImageRef } from 'expo-image';
import * as Location from 'expo-location';
import { bboxOf, declutter, DOT, pillWidth, PILL_H } from '../geo.ts';
import type { Bbox } from '../queries.ts';
import { colors, scheme, space } from '../theme.ts';
import { T } from '../ui/index.tsx';

export type LatLng = { lat: number; lng: number };
export type Pin = LatLng & { id: string; label: string; color: string; textColor: string };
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
  onPress?: (c: LatLng) => void;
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
const iconKey = (p: Pin & { more?: number }) => `${p.color}|${p.textColor}|${p.label}|${Math.min(p.more ?? 0, 1)}`;
// Calibration knob: if pins look 3x too big/small on the phone, set this to 1 (or raise it).
const PIN_SCALE = PixelRatio.get();
// Calibration knob: below this zoom pins drop their labels and become dots.
const DOT_ZOOM = 15.5;
// Pins own the colour channel: Google's green tram stops and shop icons read as extra pins, so hide them.
const DECLUTTER = [
  { featureType: 'poi', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  // Quiet base map: no route shields, tram lines or coloured place names competing with pins.
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit.line', stylers: [{ visibility: 'off' }] },
];
// Near-monochrome base so the pins are the only colour on screen.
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
  base: '#ECEBE6', road: '#FFFFFF', major: '#F9F8F4', park: '#E0E5DC', water: '#D5DCDF',
  label: '#80858A', faint: '#9CA0A4', strong: '#5C6166',
}));
const DARK_STYLE = JSON.stringify(quiet({
  base: '#1A1D20', road: '#2A2E32', major: '#33383D', park: '#1E2422', water: '#131619',
  label: '#7E858B', faint: '#5F656B', strong: '#A3A9AE',
}));
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function pillSvg(p: Pick<Pin, 'label' | 'color' | 'textColor'> & { more?: number }) {
  if (!p.label) {
    const D = DOT * PIN_SCALE;
    const dot = `<svg xmlns="http://www.w3.org/2000/svg" width="${D}" height="${D}" viewBox="0 0 ${D} ${D}"><g transform="scale(${PIN_SCALE})">`
      + `<circle cx="${DOT / 2}" cy="${DOT / 2}" r="${DOT / 2 - 1}" fill="${p.color}" stroke="${colors.surface}" stroke-width="1.5"/></g></svg>`;
    return `data:image/svg+xml;base64,${btoa(dot)}`;
  }
  // Spots hidden under this one show as sign plates stacked behind it (one or two, offset up-right), not a second number in the label.
  const stack = Math.min(p.more ?? 0, 1), o = 3; // one plate behind = "more here"; two read as texture in the CBD
  const w = pillWidth(p.label), h = PILL_H, ww = w + stack * o, hh = h + stack * o;
  // Android Glide sizes the bitmap from the viewBox, not width/height, so the scale lives in the viewBox + transform.
  const W = ww * PIN_SCALE, H = hh * PIN_SCALE;
  const plate = (dx: number, dy: number, fill: string) =>
    `<rect x="${1.5 + dx}" y="${1 + dy}" width="${w - 3}" height="${h - 3.5}" rx="4" fill="${fill}" stroke="${colors.surface}" stroke-width="1.5"/>`;
  let back = '';
  for (let i = stack; i >= 1; i--) back += plate(i * o, (stack - i) * o, p.color);
  const y0 = stack * o; // front plate sits bottom-left of the stack
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><g transform="scale(${PIN_SCALE})">`
    // Soft drop shadow (offset rect: Android's SVG renderer has no blur filter) + a surface-coloured ring lift the pill off the map.
    + `<rect x="2" y="${2.5 + y0}" width="${w - 4}" height="${h - 4}" rx="4" fill="#000" fill-opacity="0.22"/>`
    + back
    + plate(0, y0, p.color)
    + `<text x="${w / 2}" y="${y0 + h / 2 + 4.5}" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="${p.textColor}">${esc(p.label)}</text></g></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`; // Android Glide rejects the ;utf8 form
}

export function Map({ ref, pins: allPins = [], center = MELBOURNE, zoom = 16, showUser, onPinPress, onRegion, onMoving, onPress, topInset = 0, bottomInset = 0, style }: Props) {
  const apple = useRef<AppleMaps.MapView>(null);
  const google = useRef<GoogleMaps.MapView>(null);
  // Google Maps throws a native SecurityException if my-location is on without the permission.
  const [permission] = Location.useForegroundPermissions();
  const myLocation = !!showUser && !!permission?.granted;
  const [camera] = useState(() => ({ coordinates: toCoords(center), zoom })); // initial only; moveTo after that
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Overlapping pills hide behind the first (input order = priority); zooming in reveals them. Recomputed when zoom settles.
  const [zoomNow, setZoomNow] = useState(zoom);
  // Zoomed out, labels are a wall of identical "2P": show colour-only dots until the driver zooms in.
  // A pill that hides others says so ("Loading zone +1"), else a hidden spot is invisible until the right zoom.
  // Android draws a hidden stack as plates behind the pill; iOS annotations can't, so they keep the "+N" text.
  const pins = useMemo(
    () => declutter(zoomNow < DOT_ZOOM ? allPins.map((p) => ({ ...p, label: '' })) : allPins, zoomNow)
      .map((p) => (Platform.OS === 'ios' && p.label && p.more ? { ...p, label: `${p.label} +${p.more}` } : p)),
    [allPins, zoomNow],
  );

  // Google markers can't show text or colour, so each pin becomes a pill image (loaded once per colour + label).
  const [shown, setShown] = useState(() => new globalThis.Map<string, ImageRef>()); // per pin id: kept while a new label loads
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

  // Any pin opens its sheet at once and pans to the middle of the map, above the sheet (as Google Maps does);
  // a stacked pin also zooms in one level so the spots behind it split apart.
  const pinPress = (id: string | undefined) => {
    const p = pins.find((q) => q.id === id);
    if (!p) return;
    onPinPress?.(p.id);
    if (!onPinPress) return;
    const pos = { coordinates: toCoords(p), zoom: zoomNow + (p.more ? 1 : 0) };
    apple.current?.setCameraPosition(pos);
    google.current?.setCameraPosition({ ...pos, duration: 300 });
  };

  useImperativeHandle(ref, () => ({
    moveTo: (c, z = 17) => {
      const pos = { coordinates: toCoords(c), zoom: z };
      apple.current?.setCameraPosition(pos);
      google.current?.setCameraPosition({ ...pos, duration: 300 });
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
      onRegion?.(bboxOf(c, e.latitudeDelta ?? 0.01, e.longitudeDelta ?? 0.01), c);
    }, 300);
  };
  const onMapClick = (e: { coordinates: Coordinates }) => {
    const { latitude, longitude } = e.coordinates;
    if (onPress && latitude !== undefined && longitude !== undefined) onPress({ lat: latitude, lng: longitude });
  };

  if (Platform.OS === 'ios') {
    return (
      <AppleMaps.View
        ref={apple}
        style={[{ flex: 1 }, style]}
        cameraPosition={camera}
        // Annotations carry the pin text ("1h52") on its colour; plain markers can't.
        annotations={pins.map((p) => ({
          id: p.id, coordinates: toCoords(p), text: p.label, textColor: p.textColor, backgroundColor: p.color,
        }))}
        onAnnotationClick={(a) => pinPress(a.id)}
        onCameraMove={onCameraMove}
        onMapClick={onMapClick}
        properties={{ isMyLocationEnabled: myLocation }}
        uiSettings={{ myLocationButtonEnabled: false, togglePitchEnabled: false, compassEnabled: false }}
      />
    );
  }
  if (Platform.OS === 'android') {
    return (
      <GoogleMaps.View
        ref={google}
        style={[{ flex: 1 }, style]}
        cameraPosition={camera}
        colorScheme={scheme === 'dark' ? GoogleMaps.MapColorScheme.DARK : GoogleMaps.MapColorScheme.LIGHT}
        // A pin waits for its pill icon: the default marker is red, which reads as can't-park.
        markers={pins.flatMap((p) => {
          const icon = icons.get(iconKey(p)) ?? shown.get(p.id);
          if (!icon) return [];
          return [{ id: p.id, coordinates: toCoords(p), icon, anchor: { x: 0.5, y: 0.5 } }];
        })}
        onMarkerClick={(m) => pinPress(m.id)}
        onCameraMove={onCameraMove}
        onMapClick={onMapClick}
        // colorScheme alone is ignored by the legacy renderer, so dark mode also needs an explicit style.
        properties={{ isMyLocationEnabled: myLocation, mapStyleOptions: { json: scheme === 'dark' ? DARK_STYLE : LIGHT_STYLE } }}
        uiSettings={{ myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false }}
        contentPadding={{ top: topInset, bottom: bottomInset }} // compass under the search bar, logo above the bottom controls
      />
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
