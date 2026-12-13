// Bottom sheet for the selected pin: roughly how many spaces are free, when more free up, the sign, and Log my park.
// VerdictRow is shared with the spot screen.
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSwapFade } from '../hooks/motion.ts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';
import { notificationStatus } from '../hooks/useNotifications.ts';
import { distanceLabel, distanceM } from '../geo.ts';
import { agoLabel, countAge, freeState, reportChoices, stayOptions, type Free } from '../free.ts';
import type { SpotCard } from '../queries.ts';
import { confirmedLabel, formatPrice, formatUntil, meterPrice, regionAt, verdictRule, verdictText, type Verdict } from '../rules.ts';
import { colors, font, paint, PAINT, radius, rule, space } from '../theme.ts';
import { Button, Chip, Disclaimer, IconButton, ICONS, pressedStyle, shared, SignGlyph, SpotName, spotSource, T, ErrorText, verdictHead, verdictInk } from '../ui/index.tsx';
import type { LatLng } from './Map.tsx';
import { openDirections, useSendFullness } from './actions.ts';

type Props = {
  spot: SpotCard;
  verdict: Verdict;
  now: Date;
  here: LatLng | null;
  locate: () => Promise<LatLng | null>; // the map's: asks permission, fresh fix, no second GPS watch
  onRules: () => void;
  onCheckIn: (minutes: number) => void;
  onClose: () => void;
  checkingIn: boolean;
  error: string | null;
};

// Calibration knob: up to this many bays the capacity bar draws one cell per bay.
const BAY_CELLS = 16;

/** Count colour by tone: green free, yellow freeing soon, paint-white full, red can't park. */
export const toneInk = (f: Free) =>
  ({ free: colors.accentInk, soon: colors.highlightInk, full: colors.text, no: colors.signNo })[f.tone];
/** Tint behind the count block, same tone. */
const toneTint = (f: Free) =>
  ({ free: colors.accentTint, soon: colors.highlightTint, full: colors.sunken, no: colors.pinNoTint })[f.tone];

/** "1 h", "30 min", or the sign's cap as a time ("Until 15:40"). */
const stayLabel = (m: number, now: Date) =>
  m % 60 === 0 ? `${m / 60} h` : m === 30 ? '30 min' : `Until ${formatUntil(new Date(now.getTime() + m * 60_000), now)}`;

export function SpotSheet({ spot, verdict, now, here, locate, onRules, onCheckIn, onClose, checkingIn, error }: Props) {
  const bottom = useSafeAreaInsets().bottom;
  const [asking, setAsking] = useState(false);
  const swap = useSwapFade(spot.id, 0.6);  // a new pin swaps the text in place: ease it in, no hard cut
  const [sheetSpot, setSheetSpot] = useState(spot.id); // a new pin closes the stay picker
  if (spot.id !== sheetSpot) { setSheetSpot(spot.id); setAsking(false); }
  const f = freeState(spot, verdict.canPark, now);
  const stays = staysFor(verdict, now);
  const price = meterPrice(spot, now);
  const age = countAge(f, now);
  const meta = [
    age && !age.drop ? age.text : null,
    spot.kind === 'car_park' ? 'Car park' : 'Kerb',
    verdict.canPark && verdict.metered && price ? formatPrice(price.cents) : null,
    here && distanceM(here, spot) < 50_000 ? distanceLabel(distanceM(here, spot)) : null, // far away: noise, not help
  ].filter(Boolean).join(' • ');
  const near = here !== null && distanceM(here, spot) < 200; // only someone at the kerb can say it's full

  return (
    <Animated.View style={[shared.sheet, { opacity: swap, paddingBottom: bottom + space(2), borderLeftWidth: 0, borderRightWidth: 0, borderTopWidth: space(0.5), borderTopColor: f.tone === 'full' ? colors.text : paint(f.tone).fill }]}>
      {/* The answer first: park or not, and until when. Street and count come after. */}
      <VerdictRow spot={spot} verdict={verdict} now={now} />

      <View style={s.name}>
        <Pressable accessibilityRole="button" accessibilityHint="Opens the signs and details for this spot" onPress={onRules}
          style={({ pressed }) => [s.nameTap, pressedStyle(pressed)]}>
          <View style={{ flex: 1 }}>
            <SpotName label={spot.label} />
            {/* The count leads the meta line in its tone colour; the map pill already shows it big. Can't-park: the verdict says it. */}
            <T size="sm" color={colors.textMuted}>
              {f.tone !== 'no' && <T size="sm" bold color={toneInk(f)}>{age?.drop ? age.text : f.label}{meta ? ' • ' : ''}</T>}
              {meta}
            </T>
          </View>
          <SymbolView name={ICONS.chevron} size={20} tintColor={colors.textMuted} />
        </Pressable>
        <IconButton icon="close" label="Close" color={colors.textMuted} onPress={onClose} style={{ marginRight: -space(1) }} />
      </View>

      {/* keyed: a new pin must not inherit the last spot's "Thanks" or error */}
      {verdict.canPark && near && <HereNow key={spot.id} spot={spot} locate={locate} />}

      {/* When a driver last said it's right. The full sign text is one tap away (the name row opens it). */}
      {spot.last_confirmed_at && <T size="sm" color={colors.textMuted}>{confirmedLabel(new Date(spot.last_confirmed_at), now)}</T>}

      {error && <ErrorText>{error}</ErrorText>}
      {asking ? (
        <StayPicker stays={stays} now={now} onPick={(m) => { setAsking(false); onCheckIn(m); }} onCancel={() => setAsking(false)} />
      ) : (
        <View style={s.actions}>
          <Button kind="secondary" label="Directions" onPress={() => openDirections(spot, 'drive')} style={{ flex: 1 }} />
          <Button label="Log my park" onPress={() => { setAsking(true); }} loading={checkingIn} disabled={!stays.length} style={{ flex: 1 }} />
        </View>
      )}
      {/* Fix path ("Wrong?") and the reminder note live on the detail screen, one tap away via the name. */}
      <Disclaimer text={`${spotSource(spot)}. Counts are estimates. Check the sign.`} />
    </Animated.View>
  );
}

/** "Here now? [Spaces free] [Full]": one tap, no stay logged. */
function HereNow({ spot, locate }: { spot: SpotCard; locate: () => Promise<LatLng | null> }) {
  const { send, err, sent, pending } = useSendFullness(spot.id, locate);
  const current = sent ?? spot.fullness?.level;
  return (
    <View style={{ gap: space(0.5) }}>
      <View style={s.stays}>
        <T size="sm" color={colors.textMuted} style={{ alignSelf: 'center' }}>{sent !== null ? 'Thanks. Others will see it.' : pending ? 'Sending…' : 'Here now?'}</T>
        {reportChoices(spot.kind).map((c) => (
          <Chip key={c.level} label={c.label} selected={current === c.level} onPress={() => send(c.level)} />
        ))}
      </View>
      {err && <ErrorText>{err}</ErrorText>}
    </View>
  );
}

/** Stay lengths the sign allows from now; empty = can't log a stay here now. */
export const staysFor = (v: Verdict, now: Date) =>
  stayOptions(v.canPark ? (v.until ? (v.until.getTime() - now.getTime()) / 60_000 : Infinity) : null);

/** "How long are you staying?": one tap logs the stay. */
export function StayPicker({ stays, now, onPick, onCancel }: { stays: number[]; now: Date; onPick: (m: number) => void; onCancel: () => void }) {
  const [ask, setAsk] = useState(false); // the first log triggers the system notification prompt: say why first
  useEffect(() => { notificationStatus().then((st) => setAsk(st === 'ask'), () => {}); }, []);
  return (
    <View style={{ gap: space(1) }}>
      <T bold>How long are you staying?</T>
      <View style={s.stays}>
        {stays.map((m) => <Chip key={m} label={stayLabel(m, now)} onPress={() => onPick(m)} style={s.stay} />)}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onCancel} style={s.cancel}>
        <T size="sm" bold color={colors.textMuted}>Cancel</T>
      </Pressable>
      {ask && <T size="sm" color={colors.textMuted}>Next, your phone will ask to allow notifications, so we can remind you before you must move.</T>}
    </View>
  );
}

/** The big count: "~3" free, the car-park report, or the can't-park head; then when more free up and the capacity bar. */
/** `compact`: the count at display size, for screens that must fit a phone without scrolling. */
export function FreeCount({ f, verdict, now, compact }: { f: Free; verdict: Verdict; now: Date; compact?: boolean }) {
  const ink = toneInk(f);
  const big = f.tone === 'no' ? null : f.count !== null && f.count > 0 ? `~${f.count}` : null;
  const word = f.tone === 'no' ? verdictText(verdict, now).head : big ? 'free' : f.label;
  const taken = f.count === null ? null : f.capacity - f.count;
  return (
    <View style={[s.countBlock, compact && { padding: space(1), gap: space(0.5) }, { backgroundColor: toneTint(f) }]} accessible accessibilityLabel={big ? `About ${f.count} of about ${f.capacity} spaces free` : word}>
      <View style={s.countRow}>
        {big && <T heavy color={ink} style={compact ? s.countSm : s.count}>{big}</T>}
        <T size={big ? 'lg' : 'xl'} heavy color={ink}>{word}</T>
      </View>
      {f.report && f.tone !== 'no' && (
        <T size="sm" mono color={colors.textMuted}>
          {[f.report.sensors ? 'COUNCIL SENSORS' : f.report.n > 1 ? `${f.report.n} DRIVERS` : '1 DRIVER', agoLabel(f.report.at, now)].join(' · ')}
        </T>
      )}
      {f.soonAt && f.soonAt > now && f.tone !== 'no' && (
        <T size="sm" color={colors.textMuted}>A stay ends around <T size="sm" mono color={colors.text}>{formatUntil(f.soonAt, now)}</T></T>
      )}
      {taken !== null && f.capacity > 0 && (
        <View style={{ gap: space(0.5) }}>
          {/* One cell per bay, like painted bays; a long kerb's cells would be slivers, so it stays two blocks. */}
          <View style={s.bar}>
            {f.capacity <= BAY_CELLS
              ? Array.from({ length: f.capacity }, (_, i) => <View key={i} style={{ flex: 1, backgroundColor: i < (f.count ?? 0) ? PAINT.green : colors.line }} />)
              : <><View style={{ flex: f.count ?? 0, backgroundColor: PAINT.green }} /><View style={{ flex: taken, backgroundColor: colors.line }} /></>}
          </View>
          <T size="sm" mono color={colors.textMuted}>{taken ? `NOW ~${f.count} FREE OF ~${f.capacity}` : `ALL ~${f.capacity} FREE`}</T>
        </View>
      )}
    </View>
  );
}

/** Sign glyph + tinted verdict plate: the top of the spot screen. */
export function VerdictRow({ spot, verdict, now }: { spot: SpotCard; verdict: Verdict; now: Date }) {
  const unknown = spot.rules.length === 0; // nothing on file: neutral, never a green "park here"
  const { sub } = verdictText(verdict, now);
  const tone = unknown ? { bg: colors.sunken, edge: colors.line, ink: colors.text, muted: colors.textMuted } : verdictInk(verdict.canPark);
  return (
    <View style={s.top}>
      <SignGlyph rule={verdictRule(verdict, spot.rules, now, regionAt(spot))} />
      <View style={[s.verdict, { backgroundColor: tone.bg, borderColor: tone.edge }]}>
        <T size="lg" bold color={tone.ink}>{unknown ? 'No sign on file' : verdictHead(verdict, now)}</T>
        <T color={tone.muted}>{unknown ? "We don't have the sign for this spot. Check it yourself." : sub}</T>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  verdict: { flex: 1, borderRadius: radius.plate, borderWidth: rule, paddingVertical: space(1), paddingHorizontal: space(1.5) },
  actions: { flexDirection: 'row', gap: space(1) },
  stay: { flex: 1, minHeight: 48, paddingHorizontal: space(0.5) },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  stays: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space(1), rowGap: space(0.5) },
  name: { flexDirection: 'row', alignItems: 'flex-start', gap: space(1) },
  nameTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space(1), minHeight: 48 },
  countBlock: { gap: space(1), borderRadius: radius.control, padding: space(1.5) },
  countRow: { flexDirection: 'row', alignItems: 'baseline', gap: space(1), flexWrap: 'wrap' },
  count: { fontSize: font.count, lineHeight: font.count, letterSpacing: -2.5 },
  countSm: { fontSize: font.xxl, lineHeight: font.xxl, letterSpacing: -0.8 },
  bar: { flexDirection: 'row', height: 10, gap: 3 },
});
