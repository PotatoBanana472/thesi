// Shown once after posting: the bay gets painted, a car pulls in, the sign lands and the kerb is painted. A first spot
// around here or a new milestone is also lettered on the road. Actions work at once; nothing waits on the show.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { haptic } from '../haptics.ts';
import { EASE_OUT } from '../hooks/motion.ts';
import { MILESTONES, progressLine } from '../milestones.ts';
import { useMyStats, useSession } from '../queries.ts';
import { colors, PAINT, radius, space, useScheme } from '../theme.ts';
import { Button, Footer, Header, MilestoneBays, SIGN, SpotName, T } from '../ui/index.tsx';

// ms after the screen opens. The first waits out the screen's own fade, so none of it plays unseen.
const AT = { lines: 300, car: 450, sign: 1100, impact: 1360, mark: 1550 };

const run = (v: Animated.Value, delay: number, duration: number, easing = EASE_OUT) =>
  Animated.timing(v, { toValue: 1, delay, duration, easing, useNativeDriver: true });
// Keyframes: k(value, [at...], [to...])
const k = <V extends number | string>(v: Animated.Value, inputRange: number[], outputRange: V[]) => v.interpolate({ inputRange, outputRange });

export default function PostedScreen() {
  useScheme();
  const { width, height, fontScale } = useWindowDimensions();
  // The scene grows on a tall phone and gives way to larger text on a short one, so nothing scrolls.
  const z = Math.min(1.4, Math.max(0.64, (height - 52) / 640 - (fontScale - 1)));
  const { id, label = '', first } = useLocalSearchParams<{ id: string; label?: string; first?: string }>();
  const { userId } = useSession();
  const stats = useMyStats(userId);
  // Only a count fetched since this screen opened: a cached one is from before this post.
  const reports = stats.isFetchedAfterMount && !stats.isError ? stats.data?.reports : undefined;
  const counted = !!reports;
  const firstLine = first ? 'First spot logged around here' : null;
  // What gets lettered on the road: the bigger moments only.
  const mark = first ? 'FIRST HERE' : reports && MILESTONES.includes(reports) ? String(reports) : null;

  const [opened] = useState(() => Date.now());
  const [v] = useState(() => ({
    lines: new Animated.Value(0), car: new Animated.Value(0), sign: new Animated.Value(0), hit: new Animated.Value(0),
    mark: new Animated.Value(0), count: new Animated.Value(0),
  }));

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let anim: Animated.CompositeAnimation | undefined;
    AccessibilityInfo.announceForAccessibility(['Spot posted', label, firstLine].filter(Boolean).join('. '));
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (!alive) return;
      if (reduce) {
        [v.lines, v.car, v.sign, v.hit].forEach((x) => x.setValue(1));
        return haptic.success();
      }
      anim = Animated.parallel([
        run(v.lines, AT.lines, 450),
        run(v.car, AT.car, 800, Easing.out(Easing.cubic)),
        run(v.sign, AT.sign, AT.impact - AT.sign, Easing.in(Easing.quad)), // falls: gathers speed until it hits
        run(v.hit, AT.impact, 520, Easing.linear),
      ]);
      anim.start();
      timer = setTimeout(haptic.success, AT.impact);
    });
    return () => { alive = false; clearTimeout(timer); anim?.stop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The count and the lettering play when known, but never before the sign has landed.
  useEffect(() => {
    if (!counted && !mark) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (!alive) return;
      const delay = Math.max(0, AT.mark - (Date.now() - opened));
      const show = (x: Animated.Value, ms: number) => (reduce ? x.setValue(1) : run(x, delay, ms).start());
      if (counted) show(v.count, 450);
      if (mark) {
        show(v.mark, 320);
        // A second knock for the bigger moment. A count arriving after FIRST HERE has landed must not knock again.
        if (!reduce && (delay || !first)) timer = setTimeout(haptic.success, delay + 120);
      }
    });
    return () => { alive = false; clearTimeout(timer); };
  }, [counted, first, mark, opened, v]);

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} close title="Spot posted" />
      <ScrollView contentContainerStyle={s.body}>
        {/* The scene is asphalt in both themes. Decorative: the text under it says it all. */}
        <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={[s.stage, { backgroundColor: colors.hero, transform: [{ translateY: k(v.hit, [0, 0.12, 0.3, 0.5, 0.75, 1], [0, 6, -4, 2, -1, 0]) }] }]}>
          <View style={[s.footpath, { minHeight: 100 * z, backgroundColor: colors.heroTrack }]}>
            {[0.2, 0.4, 0.6, 0.8].map((at) => <View key={at} style={[s.seam, { left: `${at * 100}%`, backgroundColor: colors.hero }]} />)}
            <View style={[s.plot, { transform: [{ scale: z }] }]}>
              <Animated.View style={[s.landing, { opacity: k(v.hit, [0, 0.05, 1], [0, 1, 0]), transform: [{ scaleX: k(v.hit, [0, 1], [0.4, 3]) }, { scaleY: k(v.hit, [0, 1], [0.6, 1.6]) }] }]} />
              <Animated.View style={[s.signPost, {
                opacity: k(v.sign, [0, 0.2, 1], [0, 1, 1]),
                transform: [{ translateY: k(v.sign, [0, 1], [-150, 0]) }, { scaleY: k(v.hit, [0, 0.14, 0.36, 0.6, 1], [1, 0.84, 1.07, 0.98, 1]) }],
              }]}>
                <View style={s.sign}><T heavy maxScale={1} color={SIGN.permit} style={s.p}>P</T></View>
                <View style={s.pole} />
              </Animated.View>
            </View>
          </View>
          <View style={s.kerb}>
            <Animated.View style={[s.kerbPaint, { transform: [{ scaleX: k(v.hit, [0, 0.8, 1], [0, 1, 1]) }] }]} />
          </View>
          <View style={[s.lane, { height: 76 * z }]}>
            <View style={[s.parking, { transform: [{ scale: z }] }]}>
              <View style={s.bay}>
                <Animated.View style={[s.tick, { left: 0, transform: [{ scaleY: k(v.lines, [0, 0.35, 1], [0, 1, 1]) }] }]} />
                <Animated.View style={[s.edge, { transform: [{ scaleX: k(v.lines, [0, 0.2, 1], [0, 0, 1]) }] }]} />
                <Animated.View style={[s.tick, { right: 0, transform: [{ scaleY: k(v.lines, [0, 0.65, 1], [0, 0, 1]) }] }]} />
              </View>
              {/* Pulls in from the lane: nose to the kerb, then straightens. */}
              <Animated.View style={[s.car, {
                transform: [
                  { translateX: k(v.car, [0, 1], [width, 0]) },
                  { translateY: k(v.car, [0, 0.5, 0.85, 1], [50, 36, 4, 0]) },
                  { rotate: k(v.car, [0, 0.45, 0.72, 1], ['0deg', '13deg', '8deg', '0deg']) },
                ],
              }]}>
                <View style={[s.mirror, { top: -4 }]} />
                <View style={[s.mirror, { bottom: -4 }]} />
                <View style={s.carBody}>
                  <View style={[s.lamp, { left: 3, top: 7, backgroundColor: PAINT.yellow }]} />
                  <View style={[s.lamp, { left: 3, bottom: 7, backgroundColor: PAINT.yellow }]} />
                  <View style={[s.glass, s.windscreen, { backgroundColor: colors.hero }]} />
                  <View style={[s.glass, s.rearGlass, { backgroundColor: colors.hero }]} />
                  <View style={[s.lamp, { right: 3, top: 7, backgroundColor: PAINT.red }]} />
                  <View style={[s.lamp, { right: 3, bottom: 7, backgroundColor: PAINT.red }]} />
                </View>
              </Animated.View>
            </View>
          </View>
          <View style={[s.road, { minHeight: 56 * z }]}>
            <Animated.View style={[s.dashes, { opacity: first ? 0 : k(v.mark, [0, 1], [1, 0]), transform: [{ scaleX: v.lines }] }]}>
              {[0, 1, 2, 3, 4, 5, 6].map((i) => <View key={i} style={s.dash} />)}
            </Animated.View>
            {!!mark && (
              <Animated.View style={{ opacity: v.mark, transform: [{ scale: k(v.mark, [0, 1], [1.7, Math.min(z, 1.2)]) }] }}>
                {/* Stretched tall, the way lettering is painted on a road. */}
                <T heavy size="xxl" maxScale={1} color={PAINT.yellow} style={s.lettering}>{mark}</T>
              </Animated.View>
            )}
          </View>
          {!!mark && <Animated.View style={[s.ring, { opacity: v.mark, transform: [{ scale: k(v.mark, [0, 1], [1.08, 1]) }] }]} />}
        </Animated.View>

        <SpotName label={label} big center style={s.name} />
        {firstLine ? <T size="lg" bold numberOfLines={1} fit color={colors.accentInk} style={s.center}>{firstLine}</T>
          : <T color={colors.textMuted} style={s.center}>{"It's on the map for other drivers."}</T>}
        {/* Laid out from the start (unseen until the count arrives), so nothing jumps. */}
        <Animated.View style={[s.progress, { opacity: v.count }]} accessibilityElementsHidden={!counted} importantForAccessibility={counted ? 'auto' : 'no-hide-descendants'}>
          <T bold numberOfLines={1} fit style={s.center}>{progressLine(reports ?? 0)}</T>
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
  stage: { flexGrow: 1, borderRadius: radius.card, overflow: 'hidden', marginBottom: space(1) },
  footpath: { flexGrow: 3, alignItems: 'center', justifyContent: 'flex-end' },
  seam: { position: 'absolute', top: 0, bottom: 0, width: 2, opacity: 0.3 },
  plot: { alignItems: 'center', transformOrigin: 'bottom' },
  signPost: { alignItems: 'center', transformOrigin: 'bottom' },
  sign: { width: 72, height: 84, borderRadius: radius.control, borderWidth: 5, borderColor: SIGN.permit, backgroundColor: PAINT.white, alignItems: 'center', justifyContent: 'center' },
  p: { fontSize: 56, lineHeight: 68 },
  pole: { width: space(1), height: space(2), backgroundColor: PAINT.white },
  landing: { position: 'absolute', bottom: -6, width: 44, height: 16, borderRadius: radius.pill, borderWidth: 3, borderColor: PAINT.white },
  kerb: { height: 12, backgroundColor: PAINT.white },
  kerbPaint: { flex: 1, backgroundColor: PAINT.green, transformOrigin: 'left' },
  lane: { alignItems: 'center' },
  parking: { alignSelf: 'stretch', height: 76, alignItems: 'center', transformOrigin: 'top' },
  bay: { position: 'absolute', top: 0, width: 184, height: 72 },
  tick: { position: 'absolute', top: 0, width: 5, height: 72, backgroundColor: PAINT.white, transformOrigin: 'top' },
  edge: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 5, backgroundColor: PAINT.white, transformOrigin: 'left' },
  car: { marginTop: 7, width: 140, height: 56 },
  carBody: { flex: 1, borderRadius: 18, backgroundColor: PAINT.white, overflow: 'hidden' },
  glass: { position: 'absolute', top: 7, bottom: 7 },
  windscreen: { left: 36, width: 20, borderTopLeftRadius: 12, borderBottomLeftRadius: 12, borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  rearGlass: { left: 100, width: 13, borderTopRightRadius: 9, borderBottomRightRadius: 9, borderTopLeftRadius: 3, borderBottomLeftRadius: 3 },
  lamp: { position: 'absolute', width: 5, height: 12, borderRadius: 3 },
  mirror: { position: 'absolute', left: 36, width: 10, height: 8, borderRadius: 3, backgroundColor: PAINT.white },
  road: { flexGrow: 2, alignItems: 'center', justifyContent: 'center' },
  dashes: { position: 'absolute', flexDirection: 'row', gap: space(3) },
  dash: { width: space(4), height: 5, backgroundColor: PAINT.white, opacity: 0.5 },
  lettering: { transform: [{ scaleY: 1.35 }], letterSpacing: 2 },
  ring: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderWidth: 5, borderColor: PAINT.yellow, borderRadius: radius.card },
  name: { alignItems: 'center' },
  center: { textAlign: 'center' },
  progress: { gap: space(1) },
});
