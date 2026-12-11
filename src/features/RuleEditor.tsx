// Edit one sign rule. Validates with RuleSchema so the server never sees a rule the app can't evaluate.
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { RULE_TYPES, RuleSchema, stayLabel, typedTime, type Rule, type RuleType } from '../rules.ts';
import { colors, space } from '../theme.ts';
import { Appear, Button, Card, ErrorText, Chip, IconButton, Input, Select, T } from '../ui/index.tsx';

const TYPE: Record<RuleType, string> = {
  timed: 'Time limit', metered: 'Meter', permit: 'Permit', loading: 'Loading zone', disabled: 'Disabled',
  no_parking: 'No parking', no_stopping: 'No stopping', clearway: 'Clearway',
};
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// Most signs read one of these; the 7 day chips only show for "Custom".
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
  const [custom, setCustom] = useState(presetOf(initial.days) < 0);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<Rule>) => { setError(null); setR((old) => ({ ...old, ...patch })); };
  const hasStay = r.type === 'timed' || r.type === 'metered';

  function setType(type: RuleType) {
    const stay = type === 'timed' ? r.max_stay_min ?? 120 : type === 'metered' ? r.max_stay_min : null;
    set({ type, max_stay_min: stay });
  }

  function toggleDay(d: number) {
    set({ days: r.days.includes(d) ? r.days.filter((x) => x !== d) : [...r.days, d].sort() });
  }

  function save() {
    const candidate = anytime ? { ...r, start_time: '00:00', end_time: '00:00' } : r;
    const res = RuleSchema.safeParse(candidate);
    if (!res.success) {
      setError(r.days.length ? res.error.issues[0].message : 'Pick at least one day');
      return;
    }
    onDone(res.data);
  }

  return (
    <Card>
      <Select label="Type" value={r.type} onChange={setType} options={RULE_TYPES.map((t) => ({ value: t, label: TYPE[t] }))} />

      <T bold>Days</T>
      <View style={s.wrap}>
        {PRESETS.map((p) => <Chip key={p.label} label={p.label} selected={!custom && presetOf(r.days) === PRESETS.indexOf(p)}
          onPress={() => { setCustom(false); set({ days: p.days }); }} />)}
        <Chip label="Custom" selected={custom} onPress={() => setCustom(true)} />
      </View>
      <Appear show={custom} y={-4} inMs={180} outMs={120} style={s.wrap}>
        {DAYS.map((d, i) => <Chip key={d} label={d} selected={r.days.includes(i + 1)} onPress={() => toggleDay(i + 1)} />)}
      </Appear>

      <View style={s.between}>
        <T bold>Anytime</T>
        <Switch value={anytime} onValueChange={(v) => { setError(null); setAnytime(v); }} accessibilityLabel="Anytime"
          trackColor={{ true: colors.accent, false: colors.border }} thumbColor={colors.onAccent} />
      </View>
      {!anytime && (
        <View style={s.times}>
          <TimeInput label="From" value={r.start_time} onChange={(v) => set({ start_time: v })} />
          <TimeInput label="To" value={r.end_time} onChange={(v) => set({ end_time: v })} />
        </View>
      )}

      {hasStay && <StayStepper r={r} onChange={(m) => set({ max_stay_min: m })} />}

      <View style={s.between}>
        <T bold>Not on public holidays</T>
        <Switch value={r.public_holidays_excepted} onValueChange={(v) => set({ public_holidays_excepted: v })}
          accessibilityLabel="Not on public holidays" trackColor={{ true: colors.accent, false: colors.border }} thumbColor={colors.onAccent} />
      </View>

      {error && <ErrorText>{error}</ErrorText>}
      <View style={s.footer}>
        {onDelete && (
          <Pressable accessibilityRole="button" accessibilityLabel="Remove rule" hitSlop={8} onPress={onDelete} style={s.remove}>
            <T size="sm" bold color={colors.pinNoInk}>Remove</T>
          </Pressable>
        )}
        <View style={{ flex: 1 }} />
        <Button small kind="secondary" label="Cancel" onPress={onCancel} style={s.btn} />
        <Button small label="Done" onPress={save} style={s.btn} />
      </View>
    </Card>
  );
}

/** Max stay as − 2P +: steps through STAYS; metered signs can also have no limit (below 15 min). */
function StayStepper({ r, onChange }: { r: Rule; onChange: (m: number | null) => void }) {
  const steps: (number | null)[] = r.type === 'metered' ? [null, ...STAYS] : STAYS;
  const i = Math.max(0, steps.indexOf(r.max_stay_min));
  return (
    <View style={s.between}>
      <T bold>Max stay</T>
      <View style={s.wrap}>
        <IconButton icon="minus" label="Shorter stay" onPress={() => onChange(steps[Math.max(0, i - 1)])} />
        <T size="lg" heavy style={{ minWidth: 64, textAlign: 'center', alignSelf: 'center' }}>{steps[i] === null ? 'None' : stayLabel({ ...r, max_stay_min: steps[i] })}</T>
        <IconButton icon="plus" label="Longer stay" onPress={() => onChange(steps[Math.min(steps.length - 1, i + 1)])} />
      </View>
    </View>
  );
}

function TimeInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ flex: 1, gap: space(0.5) }}>
      <T size="sm" color={colors.textMuted}>{label}</T>
      <Input value={value.slice(0, 5)} onChangeText={(v) => onChange(typedTime(v))} placeholder="HH:MM" maxLength={5}
        keyboardType="number-pad" accessibilityLabel={`${label} time`} style={{ fontVariant: ['tabular-nums'] }} />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1) },
  btn: { minWidth: 88 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: space(1), marginTop: space(0.5) },
  remove: { minHeight: 44, justifyContent: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  times: { flexDirection: 'row', gap: space(2) },
});
