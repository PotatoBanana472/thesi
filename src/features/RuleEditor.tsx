// Edit one sign rule. Validates with RuleSchema so the server never sees a rule the app can't evaluate.
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { RULE_TYPES, RuleSchema, stayLabel, typedTime, type Rule, type RuleType } from '../rules.ts';
import { colors, space } from '../theme.ts';
import { Button, Card, ErrorText, Chip, Input, T } from '../ui/index.tsx';

const TYPE: Record<RuleType, string> = {
  timed: 'Time limit', metered: 'Meter', permit: 'Permit', loading: 'Loading zone', disabled: 'Disabled',
  no_parking: 'No parking', no_stopping: 'No stopping', clearway: 'Clearway',
};
const COMMON: RuleType[] = ['timed', 'metered', 'permit', 'no_stopping']; // the rest sit behind "More"
const DAYS =['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const STAYS = [15, 30, 60, 120, 180, 240];

export const NEW_RULE: Rule = {
  type: 'timed', days: [1, 2, 3, 4, 5], start_time: '08:00', end_time: '18:00', max_stay_min: 120, public_holidays_excepted: false,
};

type Props = { initial: Rule; onDone: (r: Rule) => void; onCancel: () => void; onDelete?: () => void };

export function RuleEditor({ initial, onDone, onCancel, onDelete }: Props) {
  const [r, setR] = useState(initial);
  const [anytime, setAnytime] = useState(initial.start_time === initial.end_time);
  const [allTypes, setAllTypes] = useState(!COMMON.includes(initial.type));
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
      <T bold>Type</T>
      <View style={s.wrap}>
        {RULE_TYPES.filter((t) => allTypes || COMMON.includes(t)).map((t) =>
          <Chip key={t} label={TYPE[t]} selected={r.type === t} onPress={() => setType(t)} />)}
        {!allTypes && <Chip label="More" selected={false} onPress={() => setAllTypes(true)} />}
      </View>

      <T bold>Days</T>
      <View style={s.wrap}>
        {DAYS.map((d, i) => <Chip key={d} label={d} selected={r.days.includes(i + 1)} onPress={() => toggleDay(i + 1)} />)}
      </View>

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

      {hasStay && (
        <>
          <T bold>Max stay</T>
          <View style={s.wrap}>
            {r.type === 'metered' && <Chip label="None" selected={r.max_stay_min === null} onPress={() => set({ max_stay_min: null })} />}
            {STAYS.map((m) => <Chip key={m} label={stayLabel({ ...r, max_stay_min: m })} selected={r.max_stay_min === m} onPress={() => set({ max_stay_min: m })} />)}
          </View>
        </>
      )}

      <View style={s.between}>
        <T bold>Not on public holidays</T>
        <Switch value={r.public_holidays_excepted} onValueChange={(v) => set({ public_holidays_excepted: v })}
          accessibilityLabel="Not on public holidays" trackColor={{ true: colors.accent, false: colors.border }} thumbColor={colors.onAccent} />
      </View>

      {error && <ErrorText>{error}</ErrorText>}
      <View style={{ flexDirection: 'row', gap: space(1) }}>
        {onDelete && <Button kind="secondary" label="Remove" onPress={onDelete} style={{ flex: 1 }} />}
        <Button kind="secondary" label="Cancel" onPress={onCancel} style={{ flex: 1 }} />
        <Button label="Done" onPress={save} style={{ flex: 1 }} />
      </View>
    </Card>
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
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  times: { flexDirection: 'row', gap: space(2) },
});
