// Shared UI primitives. Sizes, colours and spacing come only from src/theme.ts.
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatRule, stayLabel, type Rule } from '../rules.ts';
import { colors, font, radius, space, weight } from '../theme.ts';

// ---------- text ----------

type TProps = {
  size?: keyof typeof font;
  bold?: boolean;
  color?: string;
  numberOfLines?: number;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
};

/** The only text component: 4 sizes, 2 weights, tabular digits. */
export function T({ size = 'md', bold, color = colors.text, numberOfLines, style, children }: TProps) {
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[{ fontSize: font[size], lineHeight: Math.round(font[size] * 1.3), fontWeight: bold ? weight.bold : weight.regular, color, fontVariant: ['tabular-nums'] }, style]}
    >
      {children}
    </Text>
  );
}

// ---------- button ----------

type ButtonProps = {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, kind = 'primary', loading, disabled, style }: ButtonProps) {
  const primary = kind === 'primary';
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        primary ? { backgroundColor: colors.accent } : { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
        { opacity: disabled ? 0.4 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {loading
        ? <ActivityIndicator color={primary ? colors.onAccent : colors.text} />
        : <T bold color={primary ? colors.onAccent : colors.text}>{label}</T>}
    </Pressable>
  );
}

// ---------- sign glyph ----------

// Prohibitions draw as a ring with a slash; the rest as text on a plate. The row text beside it names the type.
const PLATE: Record<Rule['type'], { color: string; big: (r: Rule) => string; ring?: boolean; filled?: boolean }> = {
  timed: { color: colors.signPermit, big: (r) => stayLabel(r) },
  metered: { color: colors.signPermit, big: (r) => stayLabel(r) || 'P' },
  permit: { color: colors.signPermit, big: () => 'P' },
  disabled: { color: colors.signDisabled, big: () => 'P', filled: true },
  loading: { color: colors.signNo, big: () => 'LZ' },
  no_parking: { color: colors.signNo, big: () => 'P', ring: true },
  no_stopping: { color: colors.signNo, big: () => 'S', ring: true },
  clearway: { color: colors.signNo, big: () => 'S', ring: true },
};

/** 40x48 sign plate, read at a glance in rule lists. Decorative: RuleRow carries the label. */
export function SignGlyph({ rule }: { rule: Rule }) {
  const p = PLATE[rule.type];
  const text = p.big(rule);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[s.plate, { borderColor: p.color, backgroundColor: p.filled ? p.color : colors.surface }]}
    >
      {p.ring ? (
        <View style={[s.ring, { borderColor: p.color }]}>
          <T size="sm" bold>{text}</T>
          <View style={[s.slash, { backgroundColor: p.color }]} />
        </View>
      ) : (
        <T size={text.length > 3 ? 'sm' : 'lg'} bold color={p.filled ? colors.onAccent : p.color}>{text}</T>
      )}
    </View>
  );
}

// ---------- rule row ----------

/** Glyph + the rule as the sign reads. `active` = the rule deciding the verdict right now. */
export function RuleRow({ rule, active }: { rule: Rule; active?: boolean }) {
  return (
    <View style={[s.row, active && { backgroundColor: colors.accentTint }]} accessible accessibilityLabel={formatRule(rule)}>
      <SignGlyph rule={rule} />
      <T style={{ flex: 1 }} bold={active}>{formatRule(rule)}</T>
    </View>
  );
}

// ---------- chrome ----------

export const DISCLAIMER = 'Posted by users. May be wrong or out of date. Always check the sign.';
// CC BY 4.0 attribution for imported spots (scripts/import-com.ts).
export const OPEN_DATA_CREDIT = 'Contains City of Melbourne open data (CC BY 4.0).';
export const OFFICIAL_DISCLAIMER = 'From City of Melbourne open data. May be out of date. Always check the sign.';

export function Disclaimer({ text = DISCLAIMER }: { text?: string }) {
  return <T size="sm" color={colors.textMuted} style={{ textAlign: 'center' }}>{text}</T>;
}

/** 44 pt square tap target with a text glyph (‹ ✕ ≡ ◎). ponytail: glyphs, not an icon set; add expo-symbols if they look off. */
export function IconButton({ glyph, label, onPress, color = colors.text, style }: { glyph: string; label: string; onPress: () => void; color?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8}
      style={({ pressed }) => [s.icon, { opacity: pressed ? 0.6 : 1 }, style]}>
      <T size="lg" color={color}>{glyph}</T>
    </Pressable>
  );
}

/** Top bar: back/close on the left, optional title, optional right slot. Pads for the status bar. */
export function Header({ onBack, close, title, right }: { onBack: () => void; close?: boolean; title?: string; right?: ReactNode }) {
  const top = useSafeAreaInsets().top;
  return (
    <View style={[s.header, { paddingTop: top + space(1) }]}>
      <IconButton glyph={close ? '✕' : '‹'} label={close ? 'Close' : 'Back'} onPress={onBack} />
      {title ? <T size="lg" bold style={{ flex: 1 }} numberOfLines={1}>{title}</T> : <View style={{ flex: 1 }} />}
      {right}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

/** Pill toggle for votes and choices. */
export function Chip({ label, selected, onPress, color = colors.text }: { label: string; selected?: boolean; onPress: () => void; color?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!selected }} accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [s.chip, selected && { borderColor: color, backgroundColor: colors.accentTint }, { opacity: pressed ? 0.7 : 1 }]}>
      <T size="sm" bold color={color}>{label}</T>
    </Pressable>
  );
}

/** Loading spinner, error with retry, or empty message. Render children only when none apply. */
export function StateView({ loading, error, onRetry, empty, children }: { loading?: boolean; error?: unknown; onRetry?: () => void; empty?: string | false; children?: ReactNode }) {
  if (loading) return <View style={s.state}><ActivityIndicator color={colors.accent} /></View>;
  if (error) {
    return (
      <View style={s.state}>
        <T color={colors.textMuted} style={{ textAlign: 'center' }}>{"Couldn't load this. Check your connection."}</T>
        {onRetry && <Button kind="secondary" label="Try again" onPress={onRetry} />}
      </View>
    );
  }
  if (empty) return <View style={s.state}><T color={colors.textMuted} style={{ textAlign: 'center' }}>{empty}</T></View>;
  return <>{children}</>;
}

const s = StyleSheet.create({
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: space(1), paddingHorizontal: space(1) },
  card: { marginHorizontal: space(2), padding: space(2), borderRadius: radius.card, backgroundColor: colors.surface, gap: space(1) },
  chip: { minHeight: 44, paddingHorizontal: space(2), borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space(2), padding: space(3) },
  button: { minHeight: 48, paddingHorizontal: space(2), borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  plate: { width: 40, height: 48, borderWidth: 2, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 28, height: 28, borderRadius: 14, borderWidth: 3, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  slash: { position: 'absolute', width: 3, height: 32, transform: [{ rotate: '45deg' }] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), paddingVertical: space(1), paddingHorizontal: space(1), borderRadius: radius.control, minHeight: 56 },
});
