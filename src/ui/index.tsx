// Shared UI primitives. Sizes, colours and spacing come only from src/theme.ts.
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { Image } from 'expo-image';
import type { SpotCard } from '../queries.ts';
import { duration, evaluate, formatRule, PAY_APPS, formatUntil, regionAt, stayLabel, verdictRule, verdictText, type Rule, type RuleType, type Verdict } from '../rules.ts';
import { allowFor, usePermits } from '../permits.ts';
import { freeState } from '../free.ts';
import { colors, PAINT, family, font, leading, radius, rule, space, tracking, type, themed } from '../theme.ts';
import { haptic } from '../haptics.ts';
import { splitLabel } from '../geo.ts';
import { MILESTONES, nextMilestone } from '../milestones.ts';
import { EASE_OUT, usePresence, useReducedMotion, useSwapFade } from '../hooks/motion.ts';

// ---------- motion ----------

/** Fades in with a small move (`y` px) or grow (`scale`), and stays mounted until its exit ends. Reduced motion: fade only.
 *  Pass `presence` (from usePresence) when the parent needs to know the exit has finished. */
export function Appear({ show, presence, y = 0, scale = 1, inMs, outMs, style, children }: {
  show: boolean; presence?: ReturnType<typeof usePresence>; y?: number; scale?: number; inMs?: number; outMs?: number; style?: StyleProp<ViewStyle>; children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const own = usePresence(show, inMs, outMs);
  const { v, mounted } = presence ?? own;
  if (!mounted) return null;
  const transform = reduce ? [] : [
    ...(y ? [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [y, 0] }) }] : []),
    ...(scale !== 1 ? [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [scale, 1] }) }] : []),
  ];
  return <Animated.View pointerEvents={show ? 'auto' : 'none'} style={[style, { opacity: v, transform }]}>{children}</Animated.View>;
}

const rows = new Set<() => void>(); // every mounted Row, so ones in components that didn't re-render slide too

/** A row in a form or card. `show` fades it in and out, and Rows slide to their new place when the layout changes instead of jumping.
 *  (LayoutAnimation does nothing on Android in RN 0.88.) */
export function Row({ show = true, style, children }: { show?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const reduce = useReducedMotion();
  const { v, mounted } = usePresence(show);
  const [slide] = useState(() => new Animated.Value(0));
  const ref = useRef<ComponentRef<typeof Animated.View>>(null);
  const last = useRef<number | null>(null);
  const [box, setBox] = useState<{ top: number; left: number; width: number } | null>(null);
  const [kept, setKept] = useState(children); // a leaving row keeps its last content
  if (show && kept !== children) setKept(children);

  // ponytail: a change mid-slide restarts from the last resting place, not from where the row is on screen.
  const measure = useRef(() => {});
  useLayoutEffect(() => {
    measure.current = () => {
      const y = (ref.current as { offsetTop?: number } | null)?.offsetTop;
      if (y === undefined) return; // another Row's effect can run before this ref is attached: keep the last place
      if (last.current !== null && last.current !== y && !reduce) {
        slide.setValue(last.current - y);
        Animated.timing(slide, { toValue: 0, duration: 200, easing: EASE_OUT, useNativeDriver: true }).start();
      }
      last.current = y;
    };
    if (mounted) measure.current();
    else last.current = null;
  });
  useLayoutEffect(() => {
    const m = () => measure.current();
    rows.add(m);
    return () => { rows.delete(m); };
  }, []);
  useLayoutEffect(() => { rows.forEach((m) => m()); }, [show]);

  if (!mounted) return null;
  return (
    <Animated.View ref={ref} pointerEvents={show ? 'auto' : 'none'}
      onLayout={(e) => { if (show) { const { x, y, width } = e.nativeEvent.layout; setBox({ top: y, left: x, width }); } }}
      style={[style, { opacity: v, transform: [{ translateY: slide }] }, !show && box && { position: 'absolute', ...box }]}>
      {show ? children : kept}
    </Animated.View>
  );
}

// ---------- text ----------

type TProps = {
  type?: keyof typeof type; // the type scale: display, title, body, label, caption. Sets size and weight; `size`/`bold`/`heavy` still override
  size?: keyof typeof font;
  bold?: boolean; // label weight (SemiBold) at sm/md, Bold from lg up
  heavy?: boolean; // counts, countdowns and button labels; headlines use bold
  mono?: boolean; // Overpass Mono: clock times and durations
  color?: string;
  numberOfLines?: number;
  maxScale?: number; // cap on system font scaling
  fit?: boolean; // with numberOfLines: shrink (to 70%) instead of wrapping or truncating
  style?: StyleProp<TextStyle>;
  children: ReactNode;
};

/** The only text component: the type scale (display/title/body/label/caption), 4 weights plus mono, tabular digits. */
export function T({ type: kind, size: sizeProp, bold: boldProp, heavy: heavyProp, mono, color = colors.text, numberOfLines, maxScale, fit, style, children }: TProps) {
  const preset = kind ? type[kind] : null;
  const size = sizeProp ?? preset?.size ?? 'md';
  const heavy = heavyProp ?? preset?.weight === 'heavy';
  const bold = boldProp ?? (preset?.weight === 'bold' || preset?.weight === 'semibold');
  const weight = mono ? 'mono' : heavy ? 'heavy' : bold ? (font[size] >= font.lg ? 'bold' : 'semibold') : 'regular';
  return (
    <Text
      numberOfLines={numberOfLines}
      maxFontSizeMultiplier={maxScale}
      adjustsFontSizeToFit={fit}
      minimumFontScale={fit ? 0.7 : undefined}
      style={[{ fontSize: font[size], lineHeight: Math.round(font[size] * leading[size]), letterSpacing: tracking[size], fontFamily: family[weight], color, fontVariant: ['tabular-nums'] }, style]}
    >
      {children}
    </Text>
  );
}

/** Pressed: a slight shrink plus dim, so every control answers the press the same way. Rows tint instead (see SpotRow). */
export const pressedStyle = (pressed: boolean) => (pressed ? s.pressed : null);

// ---------- button ----------

type ButtonProps = {
  label: string;
  icon?: ReactNode; // drawn left of the label, e.g. a provider logo
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'quiet' | 'destructive'; // primary = filled; secondary = outlined; quiet = text only, for the third action beside them; destructive = quiet in red, for delete
  small?: boolean; // 44 dp, for secondary actions inside a card; full-size 52 dp is for the screen's main action
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  brand?: { bg: string; ink: string }; // a partner's own colours (Pay with EasyPark), in place of the primary yellow
};

export function Button({ label, icon, onPress, kind = 'primary', small, loading, disabled, style, brand }: ButtonProps) {
  const primary = kind === 'primary';
  const ink = brand ? brand.ink : primary ? colors.onAction : kind === 'destructive' ? colors.signNo : colors.text;
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      hitSlop={small ? 4 : undefined}
      style={({ pressed }) => [
        s.button,
        small && s.small,
        primary ? s.primary : kind === 'quiet' || kind === 'destructive' ? s.quiet : s.secondary,
        brand && { backgroundColor: brand.bg, borderColor: brand.bg },
        { opacity: disabled ? 0.4 : 1 },
        pressedStyle(pressed),
        style,
      ]}
    >
      {loading
        ? <ActivityIndicator color={ink} />
        : <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(1), flexShrink: 1, paddingRight: icon ? space(0.5) : 0 }}>
            {icon}
            <T heavy={primary} bold={!primary} type={small && !primary ? 'label' : undefined} color={ink} style={{ flexShrink: 1, textAlign: 'center' }}>{label}</T>
          </View>}
    </Pressable>
  );
}

// Partner pay apps: their Play-listing icon and the colours taken from it, so the button reads as that app at a glance.
const PAY = {
  EasyPark: { icon: require('../../assets/pay/easypark.jpg'), bg: '#FF7EAE', ink: '#57004E' },
  PayStay: { icon: require('../../assets/pay/paystay.png'), bg: '#00B03F', ink: '#FFFFFF' },
  CellOPark: { icon: require('../../assets/pay/cellopark.png'), bg: '#FFE500', ink: '#3A0A00' },
  PayByPhone: { icon: require('../../assets/pay/paybyphone.png'), bg: '#3FC523', ink: '#0B2600' },
} as const;

/** The pay app's logo at link size; nothing for apps without one. */
export function PayIcon({ app }: { app: string }) {
  const p = PAY[app as keyof typeof PAY];
  return p ? <Image source={p.icon} style={s.payIcon} accessible={false} /> : null;
}

/** "Pay with EasyPark" in EasyPark's pink with its logo; unknown apps get the plain primary button. */
export function PayButton({ app, label, onPress, style }: { app: string; label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const p = PAY[app as keyof typeof PAY];
  return <Button label={label} onPress={onPress} style={style} brand={p && { bg: p.bg, ink: p.ink }}
    icon={p && <Image source={p.icon} style={s.payIcon} accessible={false} />} />;
}

// ---------- sign glyph ----------

// Prohibitions draw as a ring with a slash; the rest as text on a plate. The row text beside it names the type.
// The plate is a white sign in both themes, like the real one on the pole, so its inks are the sign's own (>= 6:1 on white).
export const SIGN = { permit: '#17663A', no: '#B3261E', disabled: '#1E5AA8' };
/** Quarter-hour stays as the pole writes them ("¼P", "1½P"), so "15min" doesn't wrap in the 40 px plate. */
const plateStay = (r: Rule) => {
  const m = r.max_stay_min;
  return m && m % 15 === 0 && m % 60 ? `${Math.floor(m / 60) || ''}${'¼½¾'[(m % 60) / 15 - 1]}P` : stayLabel(r);
};
const PLATE: Record<Rule['type'], { color: string; big: (r: Rule) => string; ring?: boolean; filled?: boolean; icon?: keyof typeof ICONS }> = {
  timed: { color: SIGN.permit, big: plateStay },
  metered: { color: SIGN.permit, big: (r) => plateStay(r) || 'P' },
  permit: { color: SIGN.permit, big: () => 'P' },
  disabled: { color: SIGN.disabled, big: () => 'P', filled: true },
  loading: { color: SIGN.no, big: () => '', icon: 'truck' },
  no_parking: { color: SIGN.no, big: () => 'P', ring: true },
  no_stopping: { color: SIGN.no, big: () => 'S', ring: true },
  clearway: { color: SIGN.no, big: () => 'S', ring: true },
};
const FREE = { color: SIGN.permit, big: () => 'P' } as (typeof PLATE)[Rule['type']];

/** 40x48 sign plate, read at a glance in rule lists. Decorative: RuleRow carries the label, which scales. The plate mirrors a physical sign, so its text doesn't. */
export function SignGlyph({ rule }: { rule?: Rule }) {
  const p = rule ? PLATE[rule.type] : FREE;
  const text = rule ? p.big(rule) : 'P';
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[s.plate, { borderColor: p.color, backgroundColor: p.filled ? p.color : PAINT.white }]}
    >
      {p.icon ? (
        <SymbolView name={ICONS[p.icon]} size={28} tintColor={p.color} />
      ) : p.ring ? (
        <View style={[s.ring, { borderColor: p.color }]}>
          <T size="sm" bold maxScale={1} color={PAINT.ink}>{text}</T>
          <View style={[s.slash, { backgroundColor: p.color }]} />
        </View>
      ) : (
        <T size={text.length > 3 ? 'sm' : 'lg'} bold maxScale={1} numberOfLines={1} fit color={p.filled ? PAINT.white : p.color}>{text}</T>
      )}
    </View>
  );
}

// ---------- rule row ----------

/** Glyph + the rule as the sign reads. `active` = the rule deciding the verdict right now; `note` says how ("Ends 07:00 • Loading zone"). */
export function RuleRow({ rule, active, note }: { rule: Rule; active?: boolean; note?: string | null }) {
  return (
    <View style={[s.row, active && { backgroundColor: colors.accentTint }]} accessible
      accessibilityLabel={[note, formatRule(rule)].filter(Boolean).join(', ')}>
      <SignGlyph rule={rule} />
      <View style={{ flex: 1 }}>
        {note && <T size="sm" bold color={colors.accentInk}>{note}</T>}
        <T bold={active}>{formatRule(rule)}</T>
      </View>
    </View>
  );
}

// ---------- chrome ----------

export const DISCLAIMER = 'Posted by users. May be wrong or out of date. Always check the sign.';
// CC BY 4.0 attribution for imported spots (scripts/import-com.ts).
export const OPEN_DATA_CREDIT = 'Contains City of Melbourne open data (CC BY 4.0), City of Gold Coast data (CC BY 3.0), Brisbane City Council data (CC BY 4.0), Public Transport Victoria data (CC BY 4.0) and OpenStreetMap data (© OpenStreetMap contributors, ODbL).';
/** Only worth saying when council data is old. stale: the import date, once it's over 2 weeks old (useStaleDataDate). */
export const spotSource = (sp: { official: boolean; kind: string }, stale?: Date | null) =>
  stale && sp.official && sp.kind !== 'car_park' ? `Council data from ${stale.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}` : null;
export const fineprint = (...of: Parameters<typeof spotSource>) => [spotSource(...of), 'Check the sign.'].filter(Boolean).join('. ');

/** Verdict headline on the sheet and spot detail; lists keep the short verdictText head. */
export const verdictHead = (v: Verdict, now: Date) => {
  if (!v.canPark) return "Don't park here";
  const go = v.metered ? 'Pay to park' : 'Park here';
  return v.until ? `${go} until ${formatUntil(v.until, now)}` : `${go}, no time limit`;
};

/** Verdict card drawn as a sign plate: white with a green edge when you can park, red when you can't (red = can't park). */
export const verdictInk = (canPark: boolean) => canPark
  ? { bg: colors.pinLongTint, edge: colors.signPermit, ink: colors.pinLongInk, muted: colors.pinLongInk }
  : { bg: colors.pinNoTint, edge: colors.signNo, ink: colors.pinNoInk, muted: colors.pinNoInk };

export function Disclaimer({ text = DISCLAIMER }: { text?: string }) {
  return <T size="sm" color={colors.textMuted}>{text}</T>;
}

// SF Symbols on iOS, Material Symbols on Android and web.
const sym = <A extends AndroidSymbol>(ios: SFSymbol, android: A) => ({ ios, android, web: android });
export const ICONS = {
  back: sym('chevron.left', 'arrow_back'),
  close: sym('xmark', 'close'),
  account: sym('person.crop.circle', 'person'),
  search: sym('magnifyingglass', 'search'),
  locate: sym('location', 'my_location'),
  share: sym('square.and.arrow.up', 'share'),
  minus: sym('minus', 'remove'),
  plus: sym('plus', 'add'),
  check: sym('checkmark', 'check'),
  list: sym('list.bullet', 'format_list_bulleted'),
  filter: sym('line.3.horizontal.decrease.circle', 'tune'),
  map: sym('map', 'map'),
  truck: sym('truck.box', 'local_shipping'),
  accessible: sym('figure.roll', 'accessible'),
  chevron: sym('chevron.right', 'chevron_right'),
  coins: sym('dollarsign.circle', 'monetization_on'),
  card: sym('creditcard', 'credit_card'),
  train: sym('tram.fill', 'train'),
  camera: sym('camera', 'photo_camera'),
  walk: sym('figure.walk', 'directions_walk'),
  street: sym('signpost.right', 'signpost'),
  car: sym('car', 'directions_car'),
  bookmark: sym('bookmark', 'bookmark'),
  mail: sym('envelope', 'mail'),
  info: sym('info.circle', 'info'),
  lock: sym('lock', 'lock'),
  directions: sym('arrow.triangle.turn.up.right.diamond', 'directions'),
  copy: sym('doc.on.doc', 'content_copy'),
  error: sym('exclamationmark.circle', 'error'),
  boxOn: sym('checkmark.square.fill', 'check_box'),
  boxOff: sym('square', 'check_box_outline_blank'),
};

/** 48 pt square tap target with a platform icon; `bordered` for stepper − and +. */
export function IconButton({ icon, label, onPress, color = colors.text, disabled, bordered, style }: { icon: keyof typeof ICONS; label: string; onPress: () => void; color?: string; disabled?: boolean; bordered?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={8}
      style={({ pressed }) => [s.icon, bordered && s.iconBordered, pressedStyle(pressed), style]}>
      <SymbolView name={ICONS[icon]} size={24} tintColor={color} />
    </Pressable>
  );
}

/** Bordered text field; callers add size overrides (multiline height, tabular digits). */
export function Input({ style, ...props }: TextInputProps) {
  return <TextInput placeholderTextColor={colors.textMuted} {...props} style={[s.input, style]} />;
}

/** The contribution milestones as numbered painted bays: filled = reached, outlined = next.
 *  `fill` (0→1, just after a post): a milestone just hit stamps down, else the next bay's paint line grows by this report. */
export function MilestoneBays({ reports, fill }: { reports: number; fill?: Animated.Value }) {
  const next = nextMilestone(reports);
  const prev = MILESTONES.filter((m) => m <= reports).pop() ?? 0;
  const part = (n: number) => (next === null ? 0 : n / (next - prev));
  return (
    <View accessible accessibilityLabel={next === null ? 'All milestones reached' : `Next milestone: ${next} ${next === 1 ? 'spot' : 'spots'}`} style={s.bays}>
      {MILESTONES.map((m) => (
        <Animated.View key={m} style={[s.bay, m <= reports ? s.bayDone : m === next && s.bayNext,
          fill && m === reports && { transform: [{ scale: fill.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1.7, 0.92, 1] }) }] }]}>
          <T size="sm" mono maxScale={1.3} color={m <= reports ? colors.onAction : m === next ? colors.text : colors.textMuted}>{String(m)}</T>
          {fill && m === next && reports > prev && (
            <Animated.View style={[s.bayPaint, { transform: [{ scaleX: fill.interpolate({ inputRange: [0, 1], outputRange: [part(reports - prev - 1), part(reports - prev)] }) }] }]} />
          )}
        </Animated.View>
      ))}
    </View>
  );
}

/** Spot label as street (bold) over cross-streets (muted). Screen readers get the full, unabbreviated label. */
export function SpotName({ label, big, center, style }: { label: string; big?: boolean; center?: boolean; style?: StyleProp<ViewStyle> }) {
  const { title, sub } = splitLabel(label);
  return (
    <View accessible accessibilityLabel={label} style={style}>
      <T size={big ? 'lg' : 'md'} bold numberOfLines={big ? undefined : 2} style={center && { textAlign: 'center' }}>{title}</T>
      {sub && <T size="sm" color={colors.textMuted} numberOfLines={1}>{sub}</T>}
    </View>
  );
}

/** Sign glyph + name + verdict, for spot lists (saved, map list view). Flat row with a divider; the list adds no gap. */
export function SpotRow({ spot, now, at, bay, onPress }: { spot: SpotCard; now: Date; at?: Date; bay?: RuleType | null; onPress: () => void }) {
  // Read as at the arrival time (if later) with the driver's permit, like the pins.
  const t = at ?? now;
  const v = evaluate(spot.rules, t, regionAt(spot), allowFor(usePermits(), spot.id, bay));
  const rule = verdictRule(v, spot.rules, t, regionAt(spot));
  const base = verdictText(v, t).head;
  // Lead with the stay: "Up to 2h" (or "No time limit"), then how free it is (live counts say nothing about later).
  const head = v.canPark && v.until ? `Up to ${duration(v.until, t)}` : base;
  const free = v.canPark && !at ? freeState(spot, true, now) : null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${spot.label}, ${head}${free ? `, ${free.label}` : ''}`} onPress={onPress}
      style={({ pressed }) => [s.listRow, pressed && { backgroundColor: colors.pressed }]}>
      <SignGlyph rule={rule} />
      <View style={{ flex: 1 }}>
        <SpotName label={spot.label} />
        <T size="sm" bold color={v.canPark ? colors.pinLongInk : colors.signNo}>{head}{free && <T size="sm" bold={!free.unknown} color={free.unknown ? colors.textMuted : colors.pinLongInk}>{` • ${free.label}`}</T>}</T>
      </View>
      <SymbolView name={ICONS.chevron} size={20} tintColor={colors.textMuted} />
    </Pressable>
  );
}

/** Top bar: back/close on the left, optional title, optional right slot. Pads for the status bar. */
export function Header({ onBack, close, title, right }: { onBack: () => void; close?: boolean; title?: ReactNode; right?: ReactNode }) {
  const top = useSafeAreaInsets().top;
  return (
    <View style={[s.header, { paddingTop: top }]}>
      <IconButton icon={close ? 'close' : 'back'} label={close ? 'Close' : 'Back'} onPress={onBack} />
      {typeof title === 'string' ? <T size="lg" bold style={{ flex: 1 }} numberOfLines={1}>{title}</T> : <View style={{ flex: 1 }}>{title}</View>}
      {right}
    </View>
  );
}

/** Pinned bottom block for a screen's actions: primary last, 8 dp gaps, clear of the gesture bar. `row` puts buttons side by side (give each `style={{ flex: 1 }}`). */
export function Footer({ children, row }: { children: ReactNode; row?: boolean }) {
  const bottom = useSafeAreaInsets().bottom;
  return <View style={[{ paddingHorizontal: space(2), paddingTop: space(2), paddingBottom: Math.max(space(2), bottom + space(1)), gap: space(1) }, row && { flexDirection: 'row' }]}>{children}</View>;
}

/** Inline error. Neutral ink, not red: red means can't park. Announced by screen readers. */
export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite">
      <T size="sm" bold>{children}</T>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

/** Filter/choice tile (radius 10, not a pill). On = filled + check, so state never rests on fill alone. 40 dp visual, hitSlop keeps the 44 dp target. `floating`: lighter chip that sits on the map. */
export function Chip({ label, icon, selected, outline, onPress, color = colors.text, floating, style }: { label: string; icon?: keyof typeof ICONS; selected?: boolean; /** selected = text-coloured edge + check, not filled (form choices beside a primary button) */ outline?: boolean; onPress: () => void; color?: string; floating?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!selected }} accessibilityLabel={label} onPress={() => { haptic.select(); onPress(); }}
      hitSlop={4}
      style={({ pressed }) => [s.chip, floating && [shared.edge, s.floating], (selected || icon) && s.chipMark,
        selected && (outline ? { borderColor: colors.text } : { backgroundColor: colors.action, borderColor: colors.action }), pressedStyle(pressed), style]}>
      {selected ? <SymbolView name={ICONS.check} size={18} tintColor={outline ? colors.text : colors.onAction} /> : icon && <SymbolView name={ICONS[icon]} size={18} tintColor={selected && !outline ? colors.onAction : color} />}
      <T type="label" color={selected && !outline ? colors.onAction : color}>{label}</T>
    </Pressable>
  );
}

/** Eases a control's change of state (`on`) instead of snapping. */
export function Swap({ on, style, children }: { on: unknown; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return <Animated.View style={[style, { opacity: useSwapFade(on, 0.5, 150) }]}>{children}</Animated.View>;
}

/** One-of-many choice that reads as a single connected bar, unlike the separate toggle tiles that toggle filters. */
export function Segmented<V extends string | number | null>({ options, value, onChange, equal }: { options: readonly { value: V; label: string }[]; value: V; onChange: (v: V) => void; /** fill the row with same-width segments, for stacked controls that must line up */ equal?: boolean }) {
  return (
    <View accessibilityRole="radiogroup" style={[s.segs, equal && s.segsEqual]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Swap key={String(o.value)} on={on} style={[{ flexGrow: 1 }, equal && { flexBasis: 0 }]}>
            <Pressable accessibilityRole="radio" accessibilityLabel={o.label} accessibilityState={{ checked: on }}
              onPress={() => { haptic.select(); onChange(o.value); }} style={({ pressed }) => [s.seg, equal && s.segEqual, on && { backgroundColor: colors.action }, pressedStyle(pressed)]}>
              <T type="label" numberOfLines={equal ? 2 : 1} color={on ? colors.onAction : colors.text} style={{ textAlign: 'center' }}>{o.label}</T>
            </Pressable>
          </Swap>
        );
      })}
    </View>
  );
}

/** One-of-many picker that stays one row until tapped; the options open as a small menu under the value, at the right. Replaces a wall of chips. */
export function Select<V extends string | number | null>({ label, value, options, onChange }: {
  label: string; value: V; options: { value: V; label: string; icon?: ReactNode }[]; onChange: (v: V) => void;
}) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const menu = usePresence(open, 180, 120);
  const [press] = useState(() => new Animated.Value(1));
  const dim = (toValue: number, duration: number) => Animated.timing(press, { toValue, duration, easing: EASE_OUT, useNativeDriver: true }).start();
  const row = useRef<ComponentRef<typeof View>>(null);
  const [at, setAt] = useState({ top: 0, bottom: 0, right: 0 });
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const picked = options.find((o) => o.value === value);
  const current = picked?.label ?? '';
  const below = win.height - insets.bottom - at.bottom - space(1);
  const above = at.top - insets.top - space(1);
  const up = options.length * 48 + space(1) > below && above > below;
  const close = () => setOpen(false);
  return (
    <View>
      <Pressable ref={row} accessibilityRole="button" accessibilityLabel={`${label}: ${current}`} accessibilityState={{ expanded: open }}
        onPress={() => row.current?.measureInWindow((x, y, w, h) => { setAt({ top: y, bottom: y + h, right: x + w }); setOpen(true); })}
        onPressIn={() => dim(0.6, 80)} onPressOut={() => dim(1, 200)} style={s.select}>
        <T bold style={{ flex: 1 }}>{label}</T>
        {/* only the value answers the press; the label stays still */}
        <Animated.View style={[s.selectValue, { opacity: press }]}>
          <Swap on={value} style={s.selectValue}>
            {picked?.icon}
            <T color={colors.text}>{current}</T>
          </Swap>
          <Animated.View style={{ transform: [{ rotate: reduce ? (open ? '-90deg' : '90deg') : menu.v.interpolate({ inputRange: [0, 1], outputRange: ['90deg', '-90deg'] }) }] }}>
            <SymbolView name={ICONS.chevron} size={20} tintColor={colors.textMuted} />
          </Animated.View>
        </Animated.View>
      </Pressable>
      <Modal visible={menu.mounted} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close" onPress={close} />
        <Appear show={open} presence={menu} y={up ? 4 : -4} style={[shared.edge, s.menu, { right: win.width - at.right + space(1), maxHeight: up ? above : below },
          up ? { bottom: win.height - at.top + 4 } : { top: at.bottom + 4 }]}>
          <ScrollView bounces={false}>{options.map((o) => (
            <Pressable key={String(o.value)} accessibilityRole="radio" accessibilityState={{ checked: o.value === value }}
              onPress={() => { haptic.select(); onChange(o.value); close(); }}
              style={({ pressed }) => [s.option, pressed && { backgroundColor: colors.pressed }]}>
              {o.icon}
              <T bold={o.value === value} style={{ flexGrow: 1, flexShrink: 1 }}>{o.label}</T>
              {o.value === value && <SymbolView name={ICONS.check} size={20} tintColor={colors.accentInk} />}
            </Pressable>
          ))}</ScrollView>
        </Appear>
      </Modal>
    </View>
  );
}

/** How the meter is paid: '' = coins or card at the meter, else an app name. */
export function payOptions() {
  const glyph = (...k: ('coins' | 'card')[]) => <View style={s.payGlyphs}>{k.map((i) => <SymbolView key={i} name={ICONS[i]} size={22} tintColor={colors.text} />)}</View>;
  return [
    { value: '', label: 'Coins or card', icon: glyph('coins', 'card') },
    { value: 'Coins', label: 'Coins only', icon: glyph('coins') },
    { value: 'Card', label: 'Card only', icon: glyph('card') },
    ...PAY_APPS.map((a) => ({ value: a as string, label: a, icon: <Image source={PAY[a].icon} style={s.payIcon} accessible={false} /> })),
  ];
}

export function PayAppSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Select label="Pay with" value={value} onChange={onChange} options={payOptions()} />;
}

/** Loading spinner, error with retry, or empty message. Render children only when none apply. */
/** The app's own furniture: a parking sign standing on a painted kerb. The sign stamps in, then the paint runs. Decorative. */
export function KerbSign({ big }: { big?: boolean }) {
  const [stamp] = useState(() => new Animated.Value(0));
  const [paint] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const still = () => { stamp.setValue(1); paint.setValue(1); };
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return still();
      const to = (v: Animated.Value, ms: number, delay = 0) => Animated.timing(v, { toValue: 1, duration: ms, delay, easing: EASE_OUT, useNativeDriver: true });
      Animated.parallel([to(stamp, 260), to(paint, 320, 180)]).start();
    }, still);
  }, [stamp, paint]);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.art}>
      <Animated.View style={{ alignItems: 'center', opacity: stamp, transform: [{ scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1] }) }] }}>
        <View style={[s.sign, big && s.signBig]}>
          <T heavy maxScale={1} color={SIGN.permit} style={big ? s.signBigP : s.signP}>P</T>
        </View>
        <View style={s.pole} />
      </Animated.View>
      <Animated.View style={[s.kerbPaint, { transform: [{ scaleX: paint }] }]} />
    </View>
  );
}

/** A screen with nothing on it yet: the sign, what goes here, and the one thing to do next. */
export function Blank({ title, line, children }: { title: string; line?: string; children?: ReactNode }) {
  return (
    <View style={s.state}>
      <KerbSign />
      <View style={{ gap: space(0.5) }}>
        <T size="lg" bold style={{ textAlign: 'center' }}>{title}</T>
        {line && <T color={colors.textMuted} style={{ textAlign: 'center' }}>{line}</T>}
      </View>
      {children && <View style={{ alignSelf: 'stretch' }}>{children}</View>}
    </View>
  );
}

export function StateView({ loading, error, onRetry, empty, children }: { loading?: boolean; error?: unknown; onRetry?: () => void; empty?: ReactNode; children?: ReactNode }) {
  const fade = useSwapFade(!!loading, 0, 200); // content that had to load fades in; already-cached content just shows
  if (loading) return <View style={s.state}><ActivityIndicator color={colors.accent} /></View>;
  if (error) {
    return (
      <View style={s.state}>
        <T color={colors.textMuted} style={{ textAlign: 'center' }}>{"Couldn't load this. Check your connection."}</T>
        {onRetry && <Button kind="secondary" label="Try again" onPress={onRetry} />}
      </View>
    );
  }
  const body = !empty ? children : typeof empty === 'string' ? <View style={s.state}><T color={colors.textMuted} style={{ textAlign: 'center' }}>{empty}</T></View> : empty;
  return <Animated.View style={[s.loaded, { opacity: fade }]}>{body}</Animated.View>;
}

const s = themed(() => StyleSheet.create({
  payIcon: { width: 28, height: 28, borderRadius: radius.thumb },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  iconBordered: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.control },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.85 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space(1), paddingHorizontal: space(1) },
  card: { marginHorizontal: space(2), padding: space(1.5), borderRadius: radius.card, backgroundColor: colors.surface, borderWidth: rule, borderColor: colors.line, gap: space(1) },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), paddingHorizontal: space(2), paddingVertical: space(1), backgroundColor: colors.surface, borderBottomWidth: rule, borderBottomColor: colors.line },
  chip: { minHeight: 40, paddingHorizontal: space(1), borderRadius: radius.chip, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, flexDirection: 'row', gap: space(0.75), alignItems: 'center', justifyContent: 'center' },
  chipMark: { paddingLeft: space(1) }, // the leading glyph has its own side bearing: less padding keeps the label centred
  segs: { flexDirection: 'row', backgroundColor: colors.sunken, borderWidth: 1, borderColor: colors.line, borderRadius: radius.control, padding: 3, gap: 2 },
  seg: { flexGrow: 1, paddingHorizontal: space(1), minHeight: 48, borderRadius: radius.control - 3, alignItems: 'center', justifyContent: 'center' },
  segsEqual: { flex: 1 },
  segEqual: { paddingHorizontal: 0 }, // narrow padding: "System" must fit at 360 dp and 1.3x font
  floating: { minHeight: 40, paddingHorizontal: space(1.5), backgroundColor: colors.float, borderColor: colors.floatEdge, borderRadius: radius.chip },
  select: { flexDirection: 'row', alignItems: 'center', gap: space(1), minHeight: 48, marginHorizontal: -space(1), paddingHorizontal: space(1), borderRadius: radius.control },
  selectValue: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  payGlyphs: { flexDirection: 'row', gap: space(0.5), minWidth: 28 },
  menu: { position: 'absolute', minWidth: 180, paddingVertical: 4, backgroundColor: colors.surface, overflow: 'hidden' },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space(1.5), paddingHorizontal: space(2) },
  art: { alignSelf: 'stretch', alignItems: 'center' },
  sign: { width: 64, height: 72, borderRadius: radius.thumb, borderWidth: 4, borderColor: SIGN.permit, backgroundColor: PAINT.white, alignItems: 'center', justifyContent: 'center' },
  signBig: { width: 128, height: 152, borderRadius: radius.control, borderWidth: 6 },
  signP: { fontSize: 44, lineHeight: 52 },
  signBigP: { fontSize: 96, lineHeight: 112 },
  pole: { width: space(1), height: space(2), backgroundColor: colors.border },
  kerbPaint: { alignSelf: 'stretch', height: space(1), backgroundColor: PAINT.green, transformOrigin: 'left' },
  loaded: { flexGrow: 1, flexShrink: 1 }, // sizes like the list or scroller inside it
  state: { flex: 1, alignItems: 'center', gap: space(1.5), padding: space(3) }, // from the top; spare room collects below
  button: { minHeight: 52, paddingHorizontal: space(2), borderRadius: radius.control, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  small: { minHeight: 40, paddingHorizontal: space(1.5), borderRadius: radius.chip },
  primary: { backgroundColor: colors.action },
  secondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border },
  quiet: { backgroundColor: 'transparent' },
  plate: { width: 40, height: 48, borderWidth: 2, borderRadius: radius.plate, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 28, height: 28, borderRadius: radius.pill, borderWidth: 3, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  slash: { position: 'absolute', width: 3, height: 32, transform: [{ rotate: '45deg' }] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), paddingVertical: space(0.5), paddingHorizontal: space(1), borderRadius: radius.control, minHeight: 48, marginHorizontal: -space(1) },
  bays: { flexDirection: 'row', gap: 3 },
  bay: { flex: 1, minHeight: 28, alignItems: 'center', justifyContent: 'center', borderRadius: radius.plate, borderWidth: rule, borderColor: colors.sunken, backgroundColor: colors.sunken },
  bayDone: { borderColor: colors.action, backgroundColor: colors.action },
  bayNext: { borderColor: colors.text },
  bayPaint: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: PAINT.green, transformOrigin: 'left' },
  input: {
    minHeight: 48, borderWidth: rule, borderColor: colors.border, borderRadius: radius.control, paddingHorizontal: space(1.5),
    fontSize: font.md, fontFamily: family.regular, color: colors.text, backgroundColor: colors.surface,
  },
}));

/** Shared screen pieces: the bottom spot card (map + spot screen), the bottom action bar. Both need insets.bottom padding. */
export const shared = themed(() => StyleSheet.create({
  sheet: {
    backgroundColor: colors.surface, borderWidth: rule, borderBottomWidth: 0, borderColor: colors.text,
    borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
    paddingHorizontal: space(2), paddingTop: space(2), gap: space(1), // 16 = top and sides, so buttons sit evenly in every panel
  },
  bar: { paddingHorizontal: space(2), paddingTop: space(2), gap: space(1), backgroundColor: colors.surface, borderTopWidth: rule, borderTopColor: colors.line },
  // Chrome floating on the map: a painted edge, never a shadow.
  edge: { borderWidth: rule, borderColor: colors.floatEdge, borderRadius: radius.control },
}));
