// Shown once after posting: a car parks by the P sign and the street lights up (features/Kerbside). The car is the
// driver's milestone tier; a first spot around here or a new milestone also gets a hanging sign. Actions work at once.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CAR_MS, Kerbside, SKY_MS } from '../features/Kerbside.tsx';
import { haptic } from '../haptics.ts';
import { EASE_OUT } from '../hooks/motion.ts';
import { carLine, carTier, MILESTONES, progressLine } from '../milestones.ts';
import { lastReports, useMyStats, useSession } from '../queries.ts';
import { colors, space, useScheme } from '../theme.ts';
import { Button, Footer, Header, MilestoneBays, SpotName, T } from '../ui/index.tsx';

// ms: the car has parked `parked` after it sets off, and the hanging sign follows `pause` later. A count still unknown
// after `wait` gets the car for the last count this phone saw, plus this post.
const AT = { parked: 1150, pause: 150, wait: 600 };
const SIGN_MS = 600;

const run = (v: Animated.Value, delay: number, duration: number) =>
  Animated.timing(v, { toValue: 1, delay, duration, easing: EASE_OUT, useNativeDriver: true });
/** A timeline counted in ms; reduced motion jumps to its end. */
const play = (v: Animated.Value, ms: number, reduce: boolean) => {
  if (reduce) return v.setValue(ms);
  Animated.timing(v, { toValue: ms, duration: ms, easing: Easing.linear, useNativeDriver: true }).start();
};
const reducedMotion = () => AccessibilityInfo.isReduceMotionEnabled().catch(() => false);

export default function PostedScreen() {
  useScheme();
  const { height, fontScale } = useWindowDimensions();
  // The scene grows on a tall phone and gives way to larger text on a short one, so nothing scrolls.
  const z = Math.min(1.4, Math.max(0.64, (height - 52) / 640 - (fontScale - 1)));
  const { id, label = '', first } = useLocalSearchParams<{ id: string; label?: string; first?: string }>();
  const { userId } = useSession();
  const stats = useMyStats(userId);
  // Only a count fetched since this screen opened: a cached one is from before this post.
  const reports = stats.isFetchedAfterMount && !stats.isError ? stats.data?.reports : undefined;
  const counted = !!reports;
  const firstLine = first ? 'First spot logged around here' : null;
  // What the hanging sign says: the bigger moments only.
  const mark = first ? 'FIRST HERE' : reports && MILESTONES.includes(reports) ? `${reports} ${reports === 1 ? 'REPORT' : 'REPORTS'}` : null;

  const [opened] = useState(() => Date.now());
  const [v] = useState(() => ({ sky: new Animated.Value(0), drive: new Animated.Value(0), drop: new Animated.Value(0), count: new Animated.Value(0) }));

  // Which car: decided once, so it is never swapped in front of the driver.
  const [car, setCar] = useState<number | null>(null);
  if (car === null && reports !== undefined) setCar(carTier(reports));
  // ponytail: the remembered count misses reports made since it was fetched, so a slow connection can show the car below.
  const [last] = useState(() => lastReports(userId)); // read before this screen's own fetch replaces it
  const failed = stats.isFetchedAfterMount && stats.isError;
  useEffect(() => {
    const timer = setTimeout(() => setCar((c) => c ?? carTier((last ?? 0) + 1)), failed ? 0 : AT.wait);
    return () => clearTimeout(timer);
  }, [failed, last]);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.announceForAccessibility(['Spot posted', label, firstLine].filter(Boolean).join('. '));
    reducedMotion().then((reduce) => { if (alive) play(v.sky, SKY_MS, reduce); });
    return () => { alive = false; v.sky.stopAnimation(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const parksAt = useRef(0); // when the car will have parked: the sign waits for it
  useEffect(() => {
    if (car === null) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    reducedMotion().then((reduce) => {
      if (!alive) return;
      parksAt.current = Date.now() + (reduce ? 0 : AT.parked);
      play(v.drive, CAR_MS, reduce);
      if (reduce) return haptic.success();
      timer = setTimeout(haptic.success, AT.parked);
    });
    return () => { alive = false; clearTimeout(timer); v.drive.stopAnimation(); };
  }, [car, v]);

  // Separate from the car, so a count arriving after FIRST HERE neither replays the sign nor knocks again.
  const parking = car !== null;
  useEffect(() => {
    if (!mark || !parking) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    reducedMotion().then((reduce) => {
      if (!alive) return;
      if (reduce) return v.drop.setValue(1);
      const delay = Math.max(0, parksAt.current + AT.pause - Date.now());
      run(v.drop, delay, SIGN_MS).start();
      timer = setTimeout(haptic.success, delay + SIGN_MS - 150); // a second knock for the bigger moment
    });
    return () => { alive = false; clearTimeout(timer); };
  }, [mark, parking, v]);

  useEffect(() => {
    if (!counted) return;
    let alive = true;
    reducedMotion().then((reduce) => {
      if (!alive) return;
      if (reduce) return v.count.setValue(1);
      run(v.count, Math.max(0, AT.parked - (Date.now() - opened)), 450).start();
    });
    return () => { alive = false; };
  }, [counted, opened, v]);

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} close title="Spot posted" />
      <ScrollView contentContainerStyle={s.body}>
        <Kerbside sky={v.sky} drive={v.drive} drop={v.drop} car={car} sign={mark} minHeight={200 * z} />

        <SpotName label={label} big center style={s.name} />
        {firstLine ? <T size="lg" bold numberOfLines={1} fit color={colors.accentInk} style={s.center}>{firstLine}</T>
          : <T color={colors.textMuted} style={s.center}>{"It's on the map for other drivers."}</T>}
        {/* Laid out from the start (unseen until the count arrives), so nothing jumps. */}
        <Animated.View style={[s.progress, { opacity: v.count }]} accessibilityElementsHidden={!counted} importantForAccessibility={counted ? 'auto' : 'no-hide-descendants'}>
          {/* A late count can be for another car than the one drawn: then name none. */}
          <T bold numberOfLines={1} fit style={s.center}>{(car === carTier(reports ?? 0) ? carLine : progressLine)(reports ?? 0)}</T>
          <MilestoneBays reports={reports ?? 0} fill={v.count} />
        </Animated.View>
      </ScrollView>
      <Footer>
        <Button kind="secondary" label="See the spot" onPress={() => router.replace({ pathname: '/spot/[id]', params: { id } })} />
        <Button label="Log another" onPress={() => router.replace('/post')} />
      </Footer>
    </View>
  );
}

const s = StyleSheet.create({
  body: { flexGrow: 1, gap: space(1), paddingHorizontal: space(2), paddingTop: space(1) },
  name: { alignItems: 'center' },
  center: { textAlign: 'center' },
  progress: { gap: space(1) },
});
