// Edit one sign rule, full screen. Validates with RuleSchema so the server never sees a rule the app can't evaluate.
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { isClock24, RULE_TYPES, RuleSchema, stayLabel, time12, typedTime, type Rule, type RuleType } from '../rules.ts';
import { haptic } from '../haptics.ts';
import { reflow, useReducedMotion } from '../hooks/motion.ts';
import { colors, radius, space } from '../theme.ts';
import { Appear, Button, ErrorText, Footer, Header, IconButton, ICONS, Input, pressedStyle, Segmented, Select, Swap, T } from '../ui/index.tsx';

const TYPE: Record<RuleType, string> = {
  timed: 'Time limit', metered: 'Meter', permit: 'Permit', loading: 'Loading zone', disabled: 'Disabled',
  no_parking: 'No parking', no_stopping: 'No stopping', clearway: 'Clearway',
};
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
// Most signs read one of these; the day toggles under them cover the rest.
const PRESETS = [{ label: 'Mon–Fri', days: [1, 2, 3, 4, 5] }, { label: 'Mon–Sat', days: [1, 2, 3, 4, 5, 6] }, { label: 'Every day', days: [1, 2, 3, 4, 5, 6, 7] }];
const presetOf = (days: number[]) => PRESETS.findIndex((p) => p.days.join() === days.join());
const STAYS = [15, 30, 60, 120, 180, 240];

export const NEW_RULE: Rule = {
  type: 'timed', days: [1, 2, 3, 4, 5], start_time: '08:00', end_time: '18:00', max_stay_min: 120, public_holidays_excepted: false,
};

type Props = { initial: Rule; onDone: (r: Rule) => void; onCancel: () => void; onDelete?: () => void };

export function RuleEditor({ initial, onDone, onCancel, onDelete }: Props) {
  const [r, setR] = useState(initial);
  const [anytime, setAnytime] = useState(initial.start_time === initial.end_time);
  const [error, setError] = useState<string | null>(null);
  const reduce = useReducedMotion();
  const set = (patch: Partial<Rule>) => { if (error) reflow(reduce, 150); setError(null); setR((old) => ({ ...old, ...patch })); };
  const hasStay = r.type === 'timed' || r.type === 'metered';

  function setType(type: RuleType) {
    const stay = type === 'timed' ? r.max_stay_min ?? 120 : type === 'metered' ? r.max_stay_min : null;
    set({ type, max_stay_min: stay });
    if (hasStay !== (type === 'timed' || type === 'metered')) reflow(reduce);
  }

  function toggleDay(d: number) {
    set({ days: r.days.includes(d) ? r.days.filter((x) => x !== d) : [...r.days, d].sort() });
  }

  function save() {
    const candidate = anytime ? { ...r, start_time: '00:00', end_time: '00:00' } : r;
    const res = RuleSchema.safeParse(candidate);
    if (!res.success) {
      reflow(reduce, 150);
      setError(r.days.length ? res.error.issues[0].message : 'Pick at least one day');
      return;
    }
    onDone(res.data);
  }

  const day = (d: string, i: number) => {
    const on = r.days.includes(i + 1);
    return (
      <Swap key={d} on={on} style={{ flex: 1 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={d} accessibilityState={{ selected: on }}
          onPress={() => { haptic.select(); toggleDay(i + 1); }}
          style={({ pressed }) => [s.day, { borderColor: on ? colors.action : colors.border, backgroundColor: on ? colors.action : colors.surface }, pressedStyle(pressed)]}>
          <T type="label" maxScale={1.5} color={on ? colors.onAction : colors.text}>{d.slice(0, 3)}</T>
        </Pressable>
      </Swap>
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <Header onBack={onCancel} title={onDelete ? 'Edit rule' : 'Add a rule'} />
      <ScrollView contentContainerStyle={s.form} keyboardShouldPersistTaps="handled">
        <Select label="Type" value={r.type} onChange={setType} options={RULE_TYPES.map((t) => ({ value: t, label: TYPE[t] }))} />

        <View style={{ gap: space(1) }}>
          <View style={s.row}>
            <Segmented equal value={presetOf(r.days)} onChange={(i) => set({ days: PRESETS[i].days })}
              options={PRESETS.map((p, i) => ({ value: i, label: p.label }))} />
          </View>
          <View style={s.row}>{DAYS.slice(0, 5).map(day)}</View>
          <View style={s.row}>{DAYS.slice(5).map((d, i) => day(d, i + 5))}</View>
        </View>

        <Check label="Anytime" value={anytime} onChange={(v) => { reflow(reduce); setError(null); setAnytime(v); }} />
        {!anytime && (
          <View style={[s.row, { gap: space(1.5) }]}>
            <TimeInput label="From" value={r.start_time} onChange={(v) => set({ start_time: v })} />
            <TimeInput label="To" value={r.end_time} onChange={(v) => set({ end_time: v })} />
          </View>
        )}

        {hasStay && <StayStepper r={r} onChange={(m) => set({ max_stay_min: m })} />}
        <Check label="Not on public holidays" value={r.public_holidays_excepted} onChange={(v) => set({ public_holidays_excepted: v })} />
      </ScrollView>
      <Footer>
        {error && <ErrorText>{error}</ErrorText>}
        <View style={s.row}>
          {onDelete && <Button kind="destructive" label="Remove" onPress={onDelete} />}
          <Button label="Done" onPress={save} style={{ flex: 1 }} />
        </View>
      </Footer>
    </KeyboardAvoidingView>
  );
}

/** Checkbox where the whole row is the tap target. */
function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: value }}
      onPress={() => { haptic.select(); onChange(!value); }} style={({ pressed }) => [s.check, pressedStyle(pressed)]}>
      <View style={{ width: 24, height: 24 }}>
        <SymbolView name={ICONS.boxOff} size={24} tintColor={colors.textMuted} />
        <Appear show={value} scale={0.6} inMs={160} outMs={100} style={StyleSheet.absoluteFill}>
          <SymbolView name={ICONS.boxOn} size={24} tintColor={colors.action} />
        </Appear>
      </View>
      <T bold style={{ flexShrink: 1 }}>{label}</T>
    </Pressable>
  );
}

/** Max stay as − 2P +: steps through STAYS; metered signs can also have no limit (below 15 min). */
function StayStepper({ r, onChange }: { r: Rule; onChange: (m: number | null) => void }) {
  const steps: (number | null)[] = r.type === 'metered' ? [null, ...STAYS] : STAYS;
  const i = Math.max(0, steps.indexOf(r.max_stay_min));
  return (
    <View style={s.between}>
      <T bold>Max stay</T>
      <View style={s.row}>
        <IconButton bordered icon="minus" label="Shorter stay" onPress={() => onChange(steps[Math.max(0, i - 1)])} />
        <Swap on={r.max_stay_min} style={{ minWidth: 64, alignSelf: 'center' }}>
          <T size="lg" heavy style={{ textAlign: 'center' }}>{steps[i] === null ? 'None' : stayLabel({ ...r, max_stay_min: steps[i] })}</T>
        </Swap>
        <IconButton bordered icon="plus" label="Longer stay" onPress={() => onChange(steps[Math.min(steps.length - 1, i + 1)])} />
      </View>
    </View>
  );
}

function TimeInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ flex: 1, gap: space(0.5) }}>
      <T size="sm" color={colors.textMuted}>{label}</T>
      {isClock24()
        ? <Input value={value.slice(0, 5)} onChangeText={(v) => onChange(typedTime(v))} placeholder="HH:MM" maxLength={5}
            keyboardType="number-pad" accessibilityLabel={`${label} time`} style={{ width: '100%', fontVariant: ['tabular-nums'] }} />
        : <Time12 label={label} value={value} onChange={onChange} />}
    </View>
  );
}

const isPm = (t: string) => Number(t.slice(0, 2)) % 24 >= 12; // a sign end of 24:00 is 12:00 am
const flip = (t: string) => `${String((Number(t.slice(0, 2)) + 12) % 24).padStart(2, '0')}${t.slice(2, 5)}`;

/** Digits plus an am/pm button. Saves on every keystroke, so Done never reads a stale time. */
function Time12({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [edit, setEdit] = useState<{ typed: string; pm: boolean; before: string } | null>(null); // null = not typing
  const saved = edit?.before ?? value;
  const pm = edit?.pm ?? isPm(value);
  const shown = `${Number(saved.slice(0, 2)) % 12 || 12}:${saved.slice(3, 5)}`;
  const save = (e: NonNullable<typeof edit>) => { setEdit(e); onChange(e.typed ? time12(e.typed, e.pm) : e.before); };
  return (
    <View style={s.time}>
      <Input value={edit ? edit.typed : shown} placeholder={shown} maxLength={5} keyboardType="number-pad" accessibilityLabel={`${label} time`}
        onFocus={() => setEdit({ typed: '', pm, before: value })}
        onChangeText={(v) => edit && save({ ...edit, typed: v.replace(/\D/g, '').slice(0, 4) })}
        onBlur={() => { if (!value) onChange(saved); setEdit(null); }}
        style={s.timeText} />
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${pm ? 'pm' : 'am'}`} accessibilityHint={`Switches to ${pm ? 'am' : 'pm'}`} hitSlop={{ top: 2, bottom: 2 }}
        onPress={() => { haptic.select(); if (edit) save({ ...edit, pm: !pm, before: flip(saved) }); else onChange(flip(value)); }}
        style={({ pressed }) => [s.ampm, pressed && { backgroundColor: colors.pressed }]}>
        <Swap on={pm}><T bold color={colors.accentInk}>{pm ? 'pm' : 'am'}</T></Swap>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  form: { gap: space(1.5), paddingHorizontal: space(2), paddingTop: space(0.5), paddingBottom: space(1) },
  row: { flexDirection: 'row', gap: space(1) },
  day: { minHeight: 48, borderWidth: 1, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center' },
  time: { flexDirection: 'row', height: 48, borderWidth: 1, borderColor: colors.border, borderRadius: radius.control, backgroundColor: colors.surface, overflow: 'hidden' },
  timeText: { flex: 1, minWidth: 0, minHeight: 0, borderWidth: 0, backgroundColor: 'transparent', fontVariant: ['tabular-nums'] },
  ampm: { width: 52, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderLeftColor: colors.border },
  check: { flexDirection: 'row', alignItems: 'center', gap: space(1), minHeight: 48 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(1), minHeight: 48 },
});
