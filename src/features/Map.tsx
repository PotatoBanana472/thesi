// One map for iOS (Apple Maps) and Android (Google Maps). Web has no map: the share page covers web.
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { bboxOf } from '../geo.ts';
import type { Bbox } from '../queries.ts';
import { colors, space } from '../theme.ts';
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
  onPress?: (c: LatLng) => void;
  style?: StyleProp<ViewStyle>;
};

type Coordinates = { latitude?: number; longitude?: number };
const toCoords = (c: LatLng) => ({ latitude: c.lat, longitude: c.lng });

export function Map({ ref, pins = [], center = MELBOURNE, zoom = 16, showUser, onPinPress, onRegion, onPress, style }: Props) {
  const apple = useRef<AppleMaps.MapView>(null);
  const google = useRef<GoogleMaps.MapView>(null);
  const [camera] = useState(() => ({ coordinates: toCoords(center), zoom })); // initial only; moveTo after that
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  useImperativeHandle(ref, () => ({
    moveTo: (c, z = 17) => {
      const pos = { coordinates: toCoords(c), zoom: z };
      apple.current?.setCameraPosition(pos);
      google.current?.setCameraPosition({ ...pos, duration: 300 });
    },
  }), []);

  // Camera events stream while panning; report the region once it settles.
  const onCameraMove = (e: { coordinates: Coordinates; latitudeDelta?: number; longitudeDelta?: number }) => {
    const { latitude, longitude } = e.coordinates;
    if (!onRegion || latitude === undefined || longitude === undefined) return;
    const c = { lat: latitude, lng: longitude };
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onRegion(bboxOf(c, e.latitudeDelta ?? 0.01, e.longitudeDelta ?? 0.01), c), 300);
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
        onAnnotationClick={(a) => { if (a.id) onPinPress?.(a.id); }}
        onCameraMove={onCameraMove}
        onMapClick={onMapClick}
        properties={{ isMyLocationEnabled: !!showUser }}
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
        // ponytail: default markers with the label as title; draw coloured text icons with expo-image if Android pins need colour.
        markers={pins.map((p) => ({ id: p.id, coordinates: toCoords(p), title: p.label }))}
        onMarkerClick={(m) => { if (m.id) onPinPress?.(m.id); }}
        onCameraMove={onCameraMove}
        onMapClick={onMapClick}
        properties={{ isMyLocationEnabled: !!showUser }}
        uiSettings={{ myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false }}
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
