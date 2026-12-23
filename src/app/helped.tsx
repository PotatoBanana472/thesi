// Opened by the map when other drivers have parked at the caller's spots and that count passes a milestone
// (helpedMilestone). Same scene as Posted: the car parks, then a hanging sign gives the count.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { CAR_MS, Kerbside, SKY_MS } from '../features/Kerbside.tsx';
import { haptic } from '../haptics.ts';
import { EASE_OUT } from '../hooks/motion.ts';
import { carTier } from '../milestones.ts';
import { useMySpots, useSession } from '../queries.ts';
import { colors, space, useScheme } from '../theme.ts';
import { Button, Footer, Header, T } from '../ui/index.tsx';

// ms after the car sets off: it has parked, then the sign drops.
const PARKED = 1150, SIGN = 1300, SIGN_MS = 600;

const timeline = (v: Animated.Value, ms: number) => Animated.timing(v, { toValue: ms, duration: ms, easing: Easing.linear, useNativeDriver: true });

export default function HelpedScreen() {
  useScheme();
  const { height, fontScale } = useWindowDimensions();
  const z = Math.min(1.4, Math.max(0.64, (height - 52) / 640 - (fontScale - 1))); // as on Posted, so nothing scrolls
  const { userId } = useSession();
  const { data } = useMySpots(userId); // already fetched by the map
  const drivers = data?.drivers ?? 0;
  const line = `${drivers} ${drivers === 1 ? 'driver has' : 'drivers have'} parked at your spots`;
  const [v] = useState(() => ({ sky: new Animated.Value(0), drive: new Animated.Value(0), drop: new Animated.Value(0) }));

  const ready = !!data;
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    AccessibilityInfo.announceForAccessibility(`Your spots got used. ${line}.`);
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (!alive) return;
      if (reduce) {
        v.sky.setValue(SKY_MS); v.drive.setValue(CAR_MS); v.drop.setValue(1);
        return haptic.success();
      }
      timeline(v.sky, SKY_MS).start();
      timeline(v.drive, CAR_MS).start();
      Animated.timing(v.drop, { toValue: 1, delay: SIGN, duration: SIGN_MS, easing: EASE_OUT, useNativeDriver: true }).start();
      timers.push(setTimeout(haptic.success, PARKED), setTimeout(haptic.success, SIGN + SIGN_MS - 150));
    });
    return () => { alive = false; timers.forEach(clearTimeout); Object.values(v).forEach((a) => a.stopAnimation()); };
  }, [ready, v]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} close title="Your spots got used" />
      <ScrollView contentContainerStyle={s.body}>
        <Kerbside sky={v.sky} drive={v.drive} drop={v.drop} car={data ? carTier(data.spots.length) : null}
          sign={data ? `${drivers} ${drivers === 1 ? 'DRIVER' : 'DRIVERS'}` : null} minHeight={200 * z} />
        {data && <T size="lg" bold numberOfLines={1} fit color={colors.accentInk} style={s.center}>{line}</T>}
      </ScrollView>
      <Footer>
        <Button kind="secondary" label="See your spots" onPress={() => router.replace('/your-spots')} />
        <Button label="Back to map" onPress={() => router.back()} />
      </Footer>
    </View>
  );
}

const s = StyleSheet.create({
  body: { flexGrow: 1, gap: space(1), paddingHorizontal: space(2), paddingTop: space(1) },
  center: { textAlign: 'center' },
});
