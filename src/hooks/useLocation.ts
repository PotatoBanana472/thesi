// Foreground location: last known fix first (fast), then a fresh one, then a 20 m watch while mounted. No background tracking.
import { useCallback, useEffect, useState } from 'react';
import * as Location from 'expo-location';

export type Coords = { lat: number; lng: number; accuracy: number | null };

const toCoords = (l: Location.LocationObject): Coords =>
  ({ lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy ?? null });

/** `locate()` asks for permission if needed and resolves to the fresh fix (or null if denied/failed). */
export function useLocation() {
  const [permission, requestPermission, getPermission] = Location.useForegroundPermissions();
  const [coords, setCoords] = useState<Coords | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const locate = useCallback(async (): Promise<Coords | null> => {
    setError(null);
    // The hook reads the permission once, on mount: ask again, it may have been turned on in Settings since.
    const current = permission?.granted ? permission : await getPermission();
    let granted = current.granted;
    if (!granted) {
      if (!current.canAskAgain) { setError('Location is off for this app. Turn it on in Settings.'); return null; }
      granted = (await requestPermission()).granted;
      if (!granted) { setError('Location permission denied.'); return null; }
    }
    setLocating(true);
    try {
      const last = await Location.getLastKnownPositionAsync({ maxAge: 60_000, requiredAccuracy: 100 });
      if (last) setCoords(toCoords(last));
      // Recent and tight (the watch below keeps it so): use it, don't block on a new GPS fix (was 6 s+ at check-in).
      if (last && Date.now() - last.timestamp < 15_000 && (last.coords.accuracy ?? Infinity) <= 50) return toCoords(last);
      const fresh = toCoords(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
      setCoords(fresh);
      return fresh;
    } catch {
      setError("Couldn't get your location.");
      return null;
    } finally {
      setLocating(false);
    }
  }, [permission, requestPermission, getPermission]);

  // Already granted from a previous run: show the user dot without prompting. Fetching a fix is the external sync this effect exists for.
  // First open: ask once, so the map can open on the driver instead of the CBD.
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  useEffect(() => { if (permission && !coords && (permission.granted || permission.status === 'undetermined')) locate(); }, [permission?.granted, permission?.status]);

  // Keep coords current while the screen is mounted (sheet distance, walk minutes). Foreground only.
  useEffect(() => {
    if (!permission?.granted) return;
    let sub: Location.LocationSubscription | null = null;
    let dead = false;
    Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, distanceInterval: 20 }, (l) => setCoords(toCoords(l)))
      .then((s) => { if (dead) s.remove(); else sub = s; })
      .catch(() => {});
    return () => { dead = true; sub?.remove(); };
  }, [permission?.granted]);

  return { coords, locate, locating, error, granted: !!permission?.granted };
}
