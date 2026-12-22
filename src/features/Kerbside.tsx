// The "Spot posted" street: a car drives in and parks by the P sign, its lights come on, the kerb is painted and the
// street's windows light. A first spot around here or a new milestone also lowers a hanging sign and lights the rest.
// The car is the driver's milestone tier. Plain Views, images for the car; everything moves by transform and opacity
// on the native driver.
import { useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { colors, PAINT, radius, useScheme } from '../theme.ts';
import { SIGN, T } from '../ui/index.tsx';

/** Lengths of the two timelines, ms: the sky from the start, the car from when its tier is known. */
export const SKY_MS = 1500;
export const CAR_MS = 2000;

// Scene-only colours: sky, stone and lamplight have no token.
const DAY = ['#BFDCE8', '#A9CFE0'];
const DUSK = '#5C6F9E';
const STONE = '#E7E2D6';
const LAMP = '#FFF3C4';

// Side views facing left, in car units, y up from the road. One row per tier of carTier(): hot hatch, ute, wagon with a
// board, off-roader, sports sedan, fastback coupe. The art is drawn by scripts/cars.mjs: the numbers here must match it.
// h is the image's height (roof loads included), d the wheel size, lamp the headlamp the night beam starts from.
const CARS = [
  { len: 190, h: 80, d: 35, axles: [37, 154], lamp: [5, 35],
    body: require('../../assets/cars/hatchback.webp'), lit: require('../../assets/cars/hatchback-lamp.webp'), wheel: require('../../assets/cars/hatchback-wheel.webp') },
  { len: 232, h: 98, d: 42, axles: [44, 182], lamp: [8, 51],
    body: require('../../assets/cars/ute.webp'), lit: require('../../assets/cars/ute-lamp.webp'), wheel: require('../../assets/cars/ute-wheel.webp') },
  { len: 222, h: 90, d: 36, axles: [42, 175], lamp: [5, 34.5],
    body: require('../../assets/cars/wagon.webp'), lit: require('../../assets/cars/wagon-lamp.webp'), wheel: require('../../assets/cars/wagon-wheel.webp') },
  { len: 212, h: 99, d: 43, axles: [42, 164], lamp: [5.5, 51],
    body: require('../../assets/cars/suv.webp'), lit: require('../../assets/cars/suv-lamp.webp'), wheel: require('../../assets/cars/suv-wheel.webp') },
  { len: 224, h: 70, d: 39, axles: [43, 176], lamp: [6, 31],
    body: require('../../assets/cars/sports-sedan.webp'), lit: require('../../assets/cars/sports-sedan-lamp.webp'), wheel: require('../../assets/cars/sports-sedan-wheel.webp') },
  { len: 220, h: 68, d: 39, axles: [44, 170], lamp: [9, 31],
    body: require('../../assets/cars/coupe.webp'), lit: require('../../assets/cars/coupe-lamp.webp'), wheel: require('../../assets/cars/coupe-wheel.webp') },
];

// Keyframes: k(value, [at...], [to...]), held at both ends.
const k = <V extends number | string>(v: Animated.Value, inputRange: number[], outputRange: V[]) =>
  v.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
// An eased move from `at` for `ms`, sampled into keyframes (native interpolation is linear between them).
const ease = <V extends number | string>(v: Animated.Value, at: number, ms: number, to: (p: number) => V) => {
  const steps = Array.from({ length: 13 }, (_, i) => i / 12);
  return k(v, steps.map((p) => at + p * ms), steps.map((p) => to(Easing.out(Easing.cubic)(p))));
};
const box = (left: number, top: number, width: number, height: number) => ({ position: 'absolute' as const, left, top, width, height });
const dot = (d: number) => ({ borderRadius: d / 2 });

type Show = { sky: Animated.Value; drive: Animated.Value; drop: Animated.Value; car: number | null; sign: string | null };

export function Kerbside({ minHeight, ...show }: Show & { minHeight: number }) {
  const dark = useScheme() === 'dark';
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    // Decorative: the text under it says it all.
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={(e) => setSize(e.nativeEvent.layout)}
      style={[s.stage, { minHeight, backgroundColor: dark ? DUSK : DAY[0] }]}>
      {size.height > 0 && <Street W={size.width} H={size.height} dark={dark} {...show} />}
    </View>
  );
}

function Street({ W, H, dark, sky, drive, drop, car, sign }: Show & { W: number; H: number; dark: boolean }) {
  const u = Math.min(1.1, Math.max(0.55, Math.min(W / 380, H / 430)));
  const roadH = Math.round(Math.max(62 * u, H * 0.17));
  const kerbH = Math.round(11 * u);
  const ground = H - roadH - kerbH; // top of the kerb
  const base = ground - 30 * u; // where the houses stand

  // The hanging sign's room is always kept clear of roofs, whether or not one arrives.
  const signTop = Math.max(10 * u, base * 0.07);
  const signH = 62 * u;
  const hs = Math.max(0.3, Math.min(1.35, (base * 0.62) / (156 * u), (base - signTop - signH - 6 * u) / (186 * u)));
  const houses = [128, 156, 118, 142].map((h) => h * u * hs);
  const hw = W / 4;
  const orb = 34 * u;

  const pw = 46 * u, ph = 56 * u, poleH = Math.min(132 * u, base * 0.45);
  const carBase = ground + kerbH + Math.min(26 * u, roadH * 0.45); // wheels just off the kerb
  const shape = car === null ? null : CARS[car];
  const len = shape ? shape.len * u : 0;
  const carX = Math.max(4, Math.min(W - len - 8 * u, 10 * u + pw + 16 * u)); // just past the P sign
  const lampY = shape ? carBase - shape.lamp[1] * u : 0;

  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: dark ? colors.sunken : DAY[1], opacity: k(sky, [200, SKY_MS], [0, 1]) }]} />
      {dark && [[0.08, 0.1], [0.34, 0.06], [0.57, 0.15], [0.71, 0.05], [0.93, 0.24]].map(([x, y]) => (
        <Animated.View key={x} style={[box(W * x, base * y, 2, 2), s.star, { opacity: k(sky, [800, SKY_MS], [0, 0.7]) }]} />
      ))}
      <Animated.View style={[box(W - orb - 16 * u, 16 * u, orb, orb), dot(orb), {
        backgroundColor: dark ? PAINT.white : PAINT.yellow,
        opacity: k(sky, [200, 800], [0, 0.9]),
        transform: [{ translateY: ease(sky, 200, 1200, (p) => 24 * u * (1 - p)) }],
      }]} />

      {houses.map((h, i) => {
        const x = i * hw, top = base - h;
        const ww = hw * 0.22, wh = Math.min(32 * u, h * 0.25);
        return (
          <View key={i}>
            {i % 2 ? (
              <View style={{ position: 'absolute', left: x, top: top - 30 * u * hs, borderLeftWidth: hw / 2, borderRightWidth: hw / 2, borderBottomWidth: 30 * u * hs, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: colors.heroTrack }} />
            ) : (
              <View style={[box(x + 2, top - 10 * u * hs, hw - 4, 11 * u * hs), { backgroundColor: colors.heroTrack }]} />
            )}
            <View style={[box(x + 1, top, hw - 2, h), { backgroundColor: dark ? (i % 2 ? colors.hero : colors.surface) : i % 2 ? STONE : colors.surface }]} />
            {[[0.18, 0.14], [0.6, 0.14], [0.18, 0.54]].map(([fx, fy], j) => {
              const order = ((i * 3 + j) * 7) % 12; // scattered, not left to right
              // Seven windows on every post; the other five wait for the sign.
              const lit = order < 7 ? k(drive, [1150 + order * 90, 1450 + order * 90], [0, 1]) : k(drop, [0.35 + (order - 7) * 0.1, 0.6 + (order - 7) * 0.1], [0, 1]);
              return (
                <View key={j} style={[box(x + hw * fx, top + h * fy, ww, wh), s.window, { backgroundColor: dark ? colors.sunken : colors.heroTrack }]}>
                  <Animated.View style={[s.fill, { backgroundColor: dark ? PAINT.yellow : LAMP, opacity: lit }]} />
                </View>
              );
            })}
            <View style={[box(x + hw * 0.6, base - h * 0.46, ww, h * 0.46), s.window, { backgroundColor: dark ? colors.line : colors.heroTrack }]} />
          </View>
        );
      })}

      <View style={[box(0, base, W, ground - base), { backgroundColor: dark ? colors.heroTrack : colors.line }]} />
      <View style={[box(0, ground, W, kerbH), { backgroundColor: PAINT.white }]}>
        <Animated.View style={[s.kerbPaint, { transform: [{ scaleX: ease(drive, 1000, 600, (p) => p) }] }]} />
      </View>
      <View style={[box(0, ground + kerbH, W, roadH), { backgroundColor: dark ? colors.hero : colors.heroTrack }]} />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => <View key={i} style={[box(10 + i * 64 * u, H - 12 * u, 32 * u, 4 * u), s.marking]} />)}

      {/* Headlight beam: starts at the lamp, widens and fades down the street. Stays on at night only. */}
      {shape && (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: k(drive, [1100, 1250, 1700, 2000], [0, 1, 1, dark ? 0.85 : 0]) }]}>
          {[44, 72, 104].map((reach) => (
            <View key={reach} style={[s.beam, { left: carX + (shape.lamp[0] - reach) * u, top: lampY - reach * 0.17 * u, borderTopWidth: reach * 0.17 * u, borderBottomWidth: reach * 0.17 * u, borderLeftWidth: reach * u }]} />
          ))}
        </Animated.View>
      )}

      <View style={box(10 * u, ground - poleH - ph, pw, poleH + ph)}>
        <View style={[box(pw / 2 - 3 * u, ph - 4, 6 * u, poleH + 4), { backgroundColor: dark ? colors.textMuted : colors.border }]} />
        <View style={[box(0, 0, pw, ph), s.plate, { borderWidth: 3 * u }]}>
          <T heavy maxScale={1} color={SIGN.permit} style={{ fontSize: 34 * u, lineHeight: 44 * u }}>P</T>
        </View>
      </View>

      {shape && <Car shape={shape} u={u} x={carX} base={carBase} from={W - carX + 20 * u} drive={drive} />}

      {sign && (
        // Lowered on two wires into the sky that was kept clear for it.
        <Animated.View style={[box(0, 0, W, signTop + signH), s.hanger, {
          opacity: k(drop, [0, 0.05], [0, 1]),
          transform: [{ translateY: k(drop, [0, 1], [-(signTop + signH), 0]) }],
        }]}>
          <View style={[s.board, { top: signTop, height: signH, maxWidth: W - 2 * (orb + 22 * u), padding: 4 * u }]}>
            {['16%', '82%'].map((left) => <View key={left} style={[s.wire, { left: left as `${number}%`, top: -signTop - 4, height: signTop + 4, backgroundColor: dark ? colors.textMuted : colors.heroTrack }]} />)}
            <View style={[s.keyline, { paddingHorizontal: 16 * u }]}>
              <T heavy maxScale={1} numberOfLines={1} fit color={SIGN.permit} style={{ fontSize: 27 * u, lineHeight: 36 * u, letterSpacing: 2 * u }}>{sign}</T>
            </View>
          </View>
        </Animated.View>
      )}
    </>
  );
}

type CarProps = { shape: (typeof CARS)[number]; u: number; x: number; base: number; from: number; drive: Animated.Value };

function Car({ shape, u, x, base, from, drive }: CarProps) {
  const { len, h, d, axles, body, lit, wheel } = shape;
  const whole = box(0, 0, len * u, h * u);
  const slide = ease(drive, 0, 1100, (p) => from * (1 - p));
  const spin = ease(drive, 0, 1100, (p) => `${(from * (1 - p) * 360) / (Math.PI * d * u)}deg`);
  return (
    <Animated.View style={[box(x, base - h * u, len * u, h * u), { transform: [{ translateX: slide }] }]}>
      <View style={[box(8 * u, (h - 3) * u, (len - 16) * u, 5 * u), s.shadow]} />
      {/* Body only: it noses down as it brakes, then settles. The lit headlamp is its own layer. */}
      <Animated.View style={[whole, { transform: [{ rotate: k(drive, [650, 950, 1150, 1350], ['0deg', '-1.4deg', '0.4deg', '0deg']) }] }]}>
        <Image source={body} fadeDuration={0} style={whole} />
        <Animated.Image source={lit} fadeDuration={0} style={[whole, { opacity: k(drive, [1100, 1220], [0, 1]) }]} />
      </Animated.View>
      {axles.map((cx) => <Animated.Image key={cx} source={wheel} fadeDuration={0} style={[box((cx - d / 2) * u, (h - d) * u, d * u, d * u), { transform: [{ rotate: spin }] }]} />)}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  stage: { flexGrow: 1, borderRadius: radius.card, overflow: 'hidden' },
  fill: { flex: 1 },
  star: { backgroundColor: PAINT.white },
  window: { borderTopLeftRadius: 4, borderTopRightRadius: 4, padding: 2 },
  kerbPaint: { flex: 1, backgroundColor: PAINT.green, transformOrigin: 'left' },
  marking: { backgroundColor: PAINT.white, opacity: 0.4 },
  plate: { borderRadius: radius.plate, borderColor: SIGN.permit, backgroundColor: PAINT.white, alignItems: 'center', justifyContent: 'center' },
  beam: { position: 'absolute', width: 0, height: 0, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: 'rgba(255,236,160,0.2)', transformOrigin: 'right', transform: [{ rotate: '-7deg' }] },
  shadow: { backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: radius.pill },
  hanger: { alignItems: 'center' },
  board: { position: 'absolute', borderRadius: radius.control, backgroundColor: PAINT.white },
  keyline: { flex: 1, justifyContent: 'center', borderWidth: 2, borderColor: SIGN.permit, borderRadius: radius.plate },
  wire: { position: 'absolute', width: 2 },
});
