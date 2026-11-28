// Shared UI primitives. Sizes, colours and spacing come only from src/theme.ts.
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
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

const s = StyleSheet.create({
  button: { minHeight: 48, paddingHorizontal: space(2), borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  plate: { width: 40, height: 48, borderWidth: 2, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 28, height: 28, borderRadius: 14, borderWidth: 3, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  slash: { position: 'absolute', width: 3, height: 32, transform: [{ rotate: '45deg' }] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), paddingVertical: space(1), paddingHorizontal: space(1), borderRadius: radius.control, minHeight: 56 },
});
