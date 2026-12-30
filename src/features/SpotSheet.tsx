// Bottom sheet for the selected pin: roughly how many spaces are free, when more free up, the sign, and Log my park.
// VerdictRow is shared with the spot screen.
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { EASE_OUT, useReducedMotion, useSwapFade } from '../hooks/motion.ts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';
import { notificationStatus } from '../hooks/useNotifications.ts';
import { distanceLabel, distanceM } from '../geo.ts';
import { agoLabel, countAge, freeState, reportChoices, stayOptions, type Free } from '../free.ts';
import { useDataDate, type SpotCard } from '../queries.ts';
import { clearwayNote, confirmedLabel, formatPrice, formatUntil, meterPrice, regionAt, stepsFor, timelineAdds, verdictRule, verdictText, type RuleType, type Step, type Verdict } from '../rules.ts';
import { colors, font, paint, PAINT, radius, rule, space, themed } from '../theme.ts';
import { Appear, Button, Chip, IconButton, ICONS, pressedStyle, shared, SignGlyph, SpotName, spotSource, T, ErrorText, verdictHead, verdictInk } from '../ui/index.tsx';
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
  onWrong: () => void; // report this spot
  checkingIn: boolean;
  error: string | null;
  allow?: readonly RuleType[]; // the bay filter's rule type the verdict was computed with (permit / disabled), so the timeline agrees with it
};

// Calibration knob: up to this many bays the capacity bar draws one cell per bay.
const BAY_CELLS = 16;

/** Count colour by tone: green free, yellow freeing soon, paint-white full, red can't park; muted when nothing recent says. */
export const toneInk = (f: Free) =>
  ({ free: colors.accentInk, soon: colors.highlightInk, full: colors.text, unknown: colors.textMuted, no: colors.signNo })[f.tone];
/** Tint behind the count block, same tone. */
const toneTint = (f: Free) =>
  ({ free: colors.accentTint, soon: colors.highlightTint, full: colors.sunken, unknown: colors.sunken, no: colors.pinNoTint })[f.tone];

/** "1 h", "30 min", or the sign's cap as a time ("Until 15:40"). */
const stayLabel = (m: number, now: Date) =>
  m % 60 === 0 ? `${m / 60} h` : m === 30 ? '30 min' : `Until ${formatUntil(new Date(now.getTime() + m * 60_000), now)}`;

export function SpotSheet({ spot, verdict, now, here, locate, onRules, onCheckIn, onClose, onWrong, checkingIn, error, allow }: Props) {
  const bottom = useSafeAreaInsets().bottom;
  const imported = useDataDate(spot);
  const [asking, setAsking] = useState(false);
  const swap = useSwapFade(spot.id, 0.6);  // a new pin swaps the text in place: ease it in, no hard cut (the surface stays opaque)
  // A height change while open: the top edge glides from its old place instead of jumping. Not on first mount (the map slides it in).
  const reduce = useReducedMotion();
  const [grow] = useState(() => new Animated.Value(0));
  const ref = useRef<ComponentRef<typeof Animated.View>>(null);
  const height = useRef(0);
  useLayoutEffect(() => { // before paint, so no frame at the new height first
    const h = (ref.current as { offsetHeight?: number } | null)?.offsetHeight;
    if (!h) return; // 0 while hidden behind the list
    const by = h - height.current;
    if (height.current && Math.abs(by) > 1 && !reduce) {
      grow.setValue(by);
      Animated.timing(grow, { toValue: 0, duration: 200, easing: EASE_OUT, useNativeDriver: true }).start();
    }
    height.current = h;
  });
  const [sheetSpot, setSheetSpot] = useState(spot.id); // a new pin closes the stay picker
  if (spot.id !== sheetSpot) { setSheetSpot(spot.id); setAsking(false); }
  const f = freeState(spot, verdict.canPark, now);
  const stays = staysFor(verdict, now);
  const price = meterPrice(spot, now);
  const age = countAge(f, now);
  const near = here !== null && distanceM(here, spot) < 200; // only someone at the kerb can say it's full
  const unknown = spot.rules.length === 0; // nothing on file: neutral, never a green "park here"
  const hero = heroOf(verdict, unknown, now);
  const steps = unknown ? [] : stepsFor(spot.rules, verdict, regionAt(spot), allow, spot.kind === 'car_park');
  const apart = here && distanceM(here, spot) < 50_000 ? distanceLabel(distanceM(here, spot)) : null; // far away: noise, not help
  const count = f.tone !== 'no' && f.count !== null && f.count > 0 ? f.count : null;
  const note = clearwayNote(spot, verdict.canPark);
  // One compact stat line under the street: the count (tone colour), then the meter price, or the distance when there's no price.
  const metered = verdict.canPark && verdict.metered && price;
  const countText = f.tone === 'no' ? null : count ? `~${count} free` : f.label;
  const stat = [
    age && f.report ? (f.report.sensors ? 'council sensors' : f.report.n > 1 ? `${f.report.n} drivers` : '1 driver') : null, // who the count comes from, next to the count
    f.unknown ? 'no recent count' : f.tone !== 'no' ? (age?.text ?? (count ? null : f.count === null ? null : 'from logged stays')) : null,
    f.tone !== 'no' && f.soonAt && f.soonAt > now ? `more free by ${formatUntil(f.soonAt, now)}` : null,
    metered ? formatPrice(price.cents) : apart,
  ].filter(Boolean).join(' · ');
  const statA11y = [count ? `About ${count} ${count === 1 ? 'space' : 'spaces'} free` : countText, stat].filter(Boolean).join(', ');
  const foot = [
    metered ? apart : null, // the stat line shows the price, so distance goes here
    spot.kind === 'car_park' ? 'Car park' : null,
    spot.last_confirmed_at ? confirmedLabel(new Date(spot.last_confirmed_at), now) : null,
    spotSource(spot, imported),
  ].filter(Boolean).join(' · ');

  return (
    <Animated.View ref={ref} onLayout={(e) => { const h = e.nativeEvent.layout.height; if (h > 0) height.current = h; }} // also catches changes inside HereNow and StayPicker
      style={[shared.sheet, { transform: [{ translateY: grow }], paddingTop: space(1.5), paddingBottom: bottom + space(0.5), borderLeftWidth: 0, borderRightWidth: 0, borderTopWidth: space(0.5), borderTopColor: f.tone === 'full' ? colors.text : paint(f.tone).fill }]}>
      {/* Surface colour below the bottom edge: a shrinking sheet rides above its resting place and must not show a gap. */}
      <View style={s.under} />
      <Animated.View style={{ opacity: swap, gap: space(1) }}>
        {/* One answer first: a small label, then the time or the word at display size. The rules follow as a short timeline. */}
        <View style={s.labelRow}>
          <View style={{ flex: 1 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><T bold color={hero.ink}>{hero.label}</T></View>
          <IconButton icon="close" label="Close" color={colors.textMuted} onPress={onClose} style={{ marginRight: -space(1) }} />
        </View>
        <View style={{ marginTop: -space(1) }} accessible accessibilityLabel={`${hero.label} ${hero.big}`}>
          <T size="xxl" fit numberOfLines={1}>{hero.big}</T>
        </View>
        {note && <T size="sm" bold style={{ marginTop: -space(1) }}>{note}</T>}
        {/* Can't park: when it opens again, or "all week", and the tow warning. */}
        {!verdict.canPark && !unknown && <T color={colors.textMuted} style={{ marginTop: -space(1) }}>{verdictText(verdict, now).sub}</T>}

        <Pressable accessibilityRole="button" accessibilityHint="Opens the signs and details for this spot" onPress={onRules}
          style={({ pressed }) => [s.nameTap, pressedStyle(pressed)]}>
          <SpotName label={spot.label} style={{ flex: 1 }} />
          <SymbolView name={ICONS.chevron} size={20} tintColor={colors.textMuted} />
        </Pressable>

        {(countText || stat) && (
          <View accessible accessibilityLabel={statA11y} style={{ marginTop: -space(1) }}>
            <T color={colors.textMuted}>{countText && <T bold color={toneInk(f)}>{countText}</T>}{countText && stat ? ' · ' : ''}{stat}</T>
          </View>
        )}

        {timelineAdds(steps) && <Timeline steps={steps} now={now} />}

        {/* keyed: a new pin must not inherit the last spot's "Thanks" or error */}
        {verdict.canPark && near && <HereNow key={spot.id} spot={spot} locate={locate} />}

        {error && <ErrorText>{error}</ErrorText>}
        {asking ? (
          <StayPicker stays={stays} now={now} onPick={(m) => { setAsking(false); onCheckIn(m); }} onCancel={() => setAsking(false)} />
        ) : (
          <View style={s.actions}>
            <Button kind="secondary" label="Directions" onPress={() => openDirections(spot, 'drive')} style={{ flex: 1 }}
              icon={<SymbolView name={ICONS.directions} size={20} tintColor={colors.text} />} />
            {verdict.canPark && (
              <Button label="Log my park" onPress={() => { setAsking(true); }} loading={checkingIn} disabled={!stays.length}
                style={{ flex: 1.2 }} />
            )}
          </View>
        )}
        {/* "Wrong?" reports from here; the reminder note lives on the detail screen, one tap away via the name. */}
        <View style={s.foot}>
          <T size="sm" color={colors.textMuted} style={{ flex: 1 }}>{foot}{!note && <>{foot ? ' · ' : ''}<T size="sm" bold color={colors.text}>Check the sign</T></>}</T>
          <Pressable accessibilityRole="link" accessibilityLabel="Wrong? Report a problem with this spot" onPress={onWrong}
            style={({ pressed }) => [s.wrong, pressedStyle(pressed)]}>
            <T size="sm" bold color={colors.accentInk}>Wrong?</T>
          </Pressable>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

/** The hero answer: a small label over the time or word shown at display size. Nothing on file stays neutral. */
function heroOf(v: Verdict, unknown: boolean, now: Date): { label: string; big: string; ink: string } {
  if (unknown) return { label: 'No sign on file', big: 'Check the sign', ink: colors.textMuted };
  if (!v.canPark) return { label: "Don't park here", big: verdictText(v, now).head, ink: colors.signNo };
  // "Free" only if no meter starts before the stay ends.
  const go = v.metered ? (v.meterTo ? 'Park here' : 'Pay to park') : v.meterFrom && (!v.until || v.meterFrom < v.until) ? 'Park here' : 'Free';
  return v.until
    ? { label: `${go} until`, big: formatUntil(v.until, now), ink: colors.accentInk }
    : { label: v.metered ? 'Pay to park' : 'Park here', big: 'No time limit', ink: colors.accentInk };
}

/** Shipment-tracking line: a rail of dots, time on the left, what happens on the right. */
function Timeline({ steps, now }: { steps: Step[]; now: Date }) {
  const label = steps.map((x) => `${x.at ? formatUntil(x.at, now) : 'Now'}: ${x.label}`).join('. ');
  return (
    <View accessible accessibilityLabel={label}>
      {steps.map((x, i) => {
        const ink = x.tone === 'go' ? colors.accent : x.tone === 'stop' ? colors.signNo : colors.border;
        return (
          <View key={i} style={s.step}>
            <T size="sm" mono bold={i === 0} numberOfLines={1} fit color={i === 0 ? colors.text : colors.textMuted} style={s.stepTime}>{x.at ? formatUntil(x.at, now) : 'Now'}</T>
            <View style={s.rail}>
              <View style={[s.dot, i === 0 ? { backgroundColor: ink, borderColor: ink } : { borderColor: ink }]} />
              {i < steps.length - 1 && <View style={s.railLine} />}
            </View>
            <T style={{ flex: 1, paddingBottom: space(0.5) }} bold={i === 0}>{x.label}</T>
          </View>
        );
      })}
    </View>
  );
}

/** "Here now? [Spaces free] [Full]": one tap, no stay logged. */
function HereNow({ spot, locate }: { spot: SpotCard; locate: () => Promise<LatLng | null> }) {
  const { send, err, sent, pending } = useSendFullness(spot.id, locate);
  const current = sent ?? spot.fullness?.level;
  return (
    <View style={{ gap: space(0.5) }}>
      <View style={s.stays}>
        {sent === null && <T size="sm" color={colors.textMuted} style={{ alignSelf: 'center' }}>{pending ? 'Sending…' : 'Here now?'}</T>}
        <Appear show={sent !== null} y={6} style={s.thanks}>
          <SymbolView name={ICONS.check} size={20} tintColor={colors.accentInk} />
          <T size="sm" color={colors.textMuted}>Thanks!</T>
        </Appear>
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
      {ask && <T size="sm" color={colors.textMuted}>Allow notifications next, so we can remind you before you must move.</T>}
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
    <View style={[s.countBlock, compact && { gap: space(0.5) }, { backgroundColor: toneTint(f) }]} accessible accessibilityLabel={big ? `About ${f.count} of about ${f.capacity} spaces free` : f.unknown ? `${word}, no recent count` : word}>
      <View style={s.countRow}>
        {big && <T heavy color={ink} style={compact ? s.countSm : s.count}>{big}</T>}
        <T size={big || f.unknown ? 'lg' : 'xl'} heavy={!f.unknown} bold={f.unknown} color={ink}>{word}</T>
      </View>
      {f.unknown && <T size="sm" color={colors.textMuted}>No recent count</T>}
      {f.report && f.tone !== 'no' && (
        <T size="sm" mono color={colors.textMuted}>
          {[f.report.sensors ? 'COUNCIL SENSORS' : f.report.n > 1 ? `${f.report.n} DRIVERS` : '1 DRIVER', agoLabel(f.report.at, now)].join(' · ')}
        </T>
      )}
      {f.soonAt && f.soonAt > now && f.tone !== 'no' && (
        <T size="sm" color={colors.textMuted}>More free by <T size="sm" mono color={colors.text}>{formatUntil(f.soonAt, now)}</T></T>
      )}
      {taken !== null && f.capacity > 0 && (
        <View style={{ gap: space(0.5) }}>
          {/* One cell per bay, like painted bays; a long kerb's cells would be slivers, so it stays two blocks. */}
          <View style={s.bar}>
            {f.capacity <= BAY_CELLS
              ? Array.from({ length: f.capacity }, (_, i) => <View key={i} style={{ flex: 1, backgroundColor: i < (f.count ?? 0) ? PAINT.green : colors.line }} />)
              : <><View style={{ flex: f.count ?? 0, backgroundColor: PAINT.green }} /><View style={{ flex: taken, backgroundColor: colors.line }} /></>}
          </View>
          <T size="sm" mono color={colors.textMuted}>{`of ~${f.capacity} spaces`}</T>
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
  const note = clearwayNote(spot, verdict.canPark);
  return (
    <View style={{ gap: space(0.5) }}>
      <View style={s.top}>
        <SignGlyph rule={verdictRule(verdict, spot.rules, now, regionAt(spot))} />
        <View style={[s.verdict, { backgroundColor: tone.bg, borderColor: tone.edge }]}>
          <T size="lg" bold color={tone.ink}>{unknown ? 'No sign on file' : verdictHead(verdict, now)}</T>
          {!unknown && <T color={tone.muted}>{sub}</T>}
        </View>
      </View>
      {note && <T size="sm" bold>{note}</T>}
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  verdict: { flex: 1, borderRadius: radius.plate, borderWidth: rule, paddingVertical: space(1), paddingHorizontal: space(1.5) },
  stay: { flex: 1, minHeight: 48, paddingHorizontal: space(0.5) },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  thanks: { flexDirection: 'row', alignItems: 'center', gap: space(0.5) },
  stays: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space(1), rowGap: space(0.5) },
  under: { position: 'absolute', left: 0, right: 0, top: '100%', height: 1000, backgroundColor: colors.surface },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: space(0.5), minHeight: 44 },
  actions: { flexDirection: 'row', gap: space(1) },
  // The 48 dp link takes the gap above and most of the sheet's bottom padding, so the sheet stays the same height.
  foot: { flexDirection: 'row', alignItems: 'center', gap: space(1), marginTop: -space(1) },
  wrong: { minWidth: 48, minHeight: 48, alignItems: 'flex-end', justifyContent: 'center' },
  step: { flexDirection: 'row', gap: space(1.5), minHeight: 28 },
  stepTime: { width: 104, flexShrink: 0, paddingTop: 2 },
  rail: { width: 14, alignItems: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: rule, marginTop: 3 },
  railLine: { flex: 1, width: rule, backgroundColor: colors.line },
  nameTap: { flexDirection: 'row', alignItems: 'center', gap: space(1), minHeight: 48 },
  countBlock: { gap: space(1), borderRadius: radius.control, padding: space(2) },
  countRow: { flexDirection: 'row', alignItems: 'baseline', gap: space(1), flexWrap: 'wrap' },
  count: { fontSize: font.count, lineHeight: font.count, letterSpacing: -2.5 },
  countSm: { fontSize: font.xxl, lineHeight: font.xxl, letterSpacing: -0.8 },
  bar: { flexDirection: 'row', height: 10, gap: 3 },
}));
