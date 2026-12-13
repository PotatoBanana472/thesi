// Parked view: stay countdown, Add 30 min, Still parked? reminder, where the car is (device only), I've left.
import 'expo-sqlite/localStorage/install';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Dimensions, LayoutAnimation, Linking, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Switch, View } from 'react-native';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { checkInUntil, errorText, openDirections, openPayApp, takePhoto, useCheckOutFlow, useExtendFlow } from '../features/actions.ts';
import { distanceM, splitLabel, walkMin } from '../geo.ts';
import { useLocation } from '../hooks/useLocation.ts';
import { cancelMoveCarReminder, hasMoveCarReminder, LEADS, notificationStatus, reminderLead, scheduleMoveCarReminder, setReminderLead } from '../hooks/useNotifications.ts';
import { useNow } from '../hooks/useNow.ts';
import { clearParked, setParkedPhoto, useParked, type Parked } from '../parked.ts';
import { useMyCheckIn, useSession, useSpot } from '../queries.ts';
import { extendBy } from '../free.ts';
import { duration, evaluate, formatUntil, regionAt, reminderAt, stayNotes, isPayApp, METER_PAY } from '../rules.ts';
import { colors, radius, space } from '../theme.ts';
import { Button, Card, ErrorText, ICONS, Header, PayButton, shared, StateView, T } from '../ui/index.tsx';
import { EASE_OUT } from '../hooks/motion.ts';
import { haptic } from '../haptics.ts';

export default function ParkedScreen() {
  const now = useNow();
  const bottom = useSafeAreaInsets().bottom;
  const { userId } = useSession();
  const ci = useMyCheckIn(userId);
  const spot = useSpot(ci.data?.spot_id ?? 0);
  const parked = useParked();
  const checkOut = useCheckOutFlow();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const params = useLocalSearchParams<{ new?: string; act?: string; at?: string }>();
  const fresh = params.new === '1'; // just checked in
  const extend = useExtendFlow();
  const [extendError, setExtendError] = useState<string | null>(null);

  const loading = ci.isLoading || (!!ci.data && spot.isLoading);
  const active = ci.data && spot.data ? { ci: ci.data, spot: spot.data, until: checkInUntil(ci.data, spot.data) } : null;
  const v = active && evaluate(active.spot.rules, now, regionAt(active.spot));
  const metered = !!v && v.canPark && (v.metered || !!v.meterFrom);
  const over = !!active && now >= active.until;
  // Same sign reading as the Add 30 min flow (at check-in): disable the button up front instead of failing after the tap.
  const signAtStart = active && evaluate(active.spot.rules, new Date(active.ci.started_at), regionAt(active.spot));
  const noMore = !!active && !!signAtStart && extendBy(new Date(active.ci.expires_at), signAtStart.canPark ? signAtStart.until : null, now) === 0;

  // Add time: a dial in 5 min steps up to what the sign allows (2 h when it sets no cap; the cap itself is the last stop).
  const [adding, setAdding] = useState(false);
  const [addMin, setAddMin] = useState(30);
  const scroller = useRef<ScrollViewInstance>(null);
  const toggleAdding = () => {
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!reduce) LayoutAnimation.easeInEaseOut();
      setAdding((a) => !a);
      setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 120); // the panel opens below the fold on short screens
    });
  };
  const addCap = !active || !signAtStart ? 0 : extendBy(new Date(active.ci.expires_at), signAtStart.canPark ? signAtStart.until : null, now, 120);
  const addValues = Array.from({ length: Math.floor(addCap / 5) }, (_, i) => (i + 1) * 5);
  if (addCap % 5) addValues.push(addCap);
  const addPick = addValues.includes(addMin) ? addMin : addValues[addValues.length - 1] ?? 0;
  const addEnd = active ? new Date(Math.max(new Date(active.ci.expires_at).getTime(), now.getTime()) + addPick * 60_000) : null;
  const addTime = (want = 30) => {
    if (!active) return;
    setAdding(false);
    extend.run(active.ci, active.spot, want).then(() => setExtendError(null), (e) => setExtendError(errorText(e)));
  };
  // I've left waits 5 s with an Undo, so a slip next to Add 30 min doesn't end the stay. Leaving the screen meanwhile commits it.
  const [leaving, setLeaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const pending = useRef(false);
  const leave = () => { setLeaving(true); AccessibilityInfo.announceForAccessibility('Ending your stay. Undo for 5 seconds.'); };
  useEffect(() => {
    pending.current = leaving;
    if (!leaving) return;
    const t = setTimeout(() => {
      pending.current = false;
      // Peak-end: close on a good note (time to spare, the space is now shown free), then go back.
      const spare = active && new Date() < active.until ? duration(active.until) : null;
      checkOut.run().then(() => {
        setDone(spare ? `Stay ended with ${spare} to spare. The next driver can see the space.` : 'Stay ended. The next driver can see the space.');
        AccessibilityInfo.announceForAccessibility('Stay ended.');
        setTimeout(back, 1800);
      }, () => setLeaving(false));
    }, 5000);
    return () => clearTimeout(t);
  }, [leaving]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (pending.current) checkOut.run().catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A notification button ("Add 30 min" / "I've left") opens this screen with ?act; run it once per notification, even across restarts.
  const act = params.act && params.at ? `${params.act}@${params.at}` : null;
  useEffect(() => {
    if (!act || !active || localStorage.getItem(ACT_KEY) === act) return;
    localStorage.setItem(ACT_KEY, act);
    // A notification's I've left gets the same Undo: those two buttons sit side by side too.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- runs once per notification tap
    if (params.act === 'add30') addTime(); else if (params.act === 'left') leave();
  }, [act, !!active]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={back} title={active ? undefined : 'Where I parked'} />
      <StateView loading={loading} error={ci.error ?? spot.error} onRetry={() => { ci.refetch(); spot.refetch(); }}
        empty={!active && !parked && !done && "You haven't logged a park. Tap a spot on the map, then Log my park."}>
        <ScrollView ref={scroller} contentContainerStyle={{ flexGrow: 1, gap: space(2), paddingBottom: Math.max(space(3), bottom + space(1)) }}>
          {done && (
            <View style={[s.undo, shared.edge, { marginHorizontal: space(2), marginTop: space(2) }]} accessibilityLiveRegion="polite">
              <T bold style={{ flex: 1 }}>{done}</T>
            </View>
          )}
          {active && (
            <>
              <Countdown label={active.spot.label} start={new Date(active.ci.started_at)} end={active.until} now={now}
                notes={stayNotes(active.spot.rules, new Date(active.ci.started_at), active.until, now, regionAt(active.spot))} />
              {fresh && <Celebrate until={active.until} now={now} />}
              {metered && !over && <PayCard app={active.spot.pay_app} zone={active.spot.pay_zone} from={v.canPark && !v.metered ? v.meterFrom : null} now={now} />}
            </>
          )}
          {((active && !over) || parked) && (
            <Card>
              {active && !over && <Reminder until={active.until} label={active.spot.label} now={now} />}
              {active && !over && parked && <View style={s.divider} />}
              {parked && <CarCard parked={parked} />}
            </Card>
          )}
          {active && !done ? (
            <View style={{ paddingHorizontal: space(2), gap: space(1), marginTop: 'auto' }}>
              {(checkOut.error || extendError) && <ErrorText>{checkOut.error ?? extendError}</ErrorText>}
              {leaving ? (
                <View style={[s.undo, shared.edge]} accessibilityLiveRegion="polite">
                  <T bold style={{ flex: 1 }}>{checkOut.busy ? 'Ending your stay…' : <LeaveCount />}</T>
                  <Button kind="secondary" label="Undo" disabled={checkOut.busy} onPress={() => setLeaving(false)} />
                </View>
              ) : (
                <>
                {adding && !noMore && addPick > 0 && (
                  <View style={s.addPanel}>
                    <Wheel values={addValues} value={addPick} onPick={setAddMin} unit="min" label="Minutes to add" />
                    <View style={{ flex: 1, gap: space(1) }}>
                      <View>
                        <T size="sm" color={colors.textMuted}>New end</T>
                        <T bold size="lg">{formatUntil(addEnd!, now)}</T>
                      </View>
                      <Button kind="secondary" label={`Add ${addPick} min`} loading={extend.busy} onPress={() => addTime(addPick)} />
                      <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={toggleAdding} style={s.cancelLink}>
                        <T bold color={colors.textMuted}>Cancel</T>
                      </Pressable>
                    </View>
                  </View>
                )}
                <View style={s.wrapRow}>
                  <Button kind="secondary" label="Add time" loading={extend.busy && !adding} disabled={noMore} onPress={toggleAdding} style={s.wrapBtn} />
                  <Button label="I've left" onPress={leave} style={s.wrapBtn} />
                </View>
                </>
              )}
              {noMore && !leaving && <T size="sm" color={colors.textMuted} style={{ textAlign: 'center' }}>The sign allows no more time.</T>}
              <T size="sm" color={colors.textMuted} style={{ textAlign: 'center' }}>
                {"Tap I've left when you drive off, so the next driver sees the space."}
              </T>
            </View>
          ) : parked && (
            <View style={{ paddingHorizontal: space(2) }}>
              <Button kind="secondary" label="Forget this spot" onPress={clearParked} />
            </View>
          )}
        </ScrollView>
      </StateView>
    </View>
  );
}

/** Sunflower card that pops in after check-in, then folds away. Reduce Motion: shows without the pop. */
/** The Undo bar's 5 s countdown: ticks each second, only while the bar shows (it mounts with the bar, so mount time = tap time). */
function LeaveCount() {
  const [from] = useState(Date.now);
  const now = useNow(1000);
  return `Ending your stay in ${Math.max(1, Math.ceil((from + 5000 - now.getTime()) / 1000))} s`;
}

function Celebrate({ until, now }: { until: Date; now: Date }) {
  const [at] = useState(() => hasMoveCarReminder() ? reminderAt(until, now, reminderLead()) : null); // only claim a nudge that was really scheduled
  const [stay] = useState(() => duration(until, now));
  const [pop] = useState(() => new Animated.Value(0));
  const [gone, setGone] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return;
      const show = reduce ? Animated.timing(pop, { toValue: 1, duration: 0, useNativeDriver: true })
        : Animated.spring(pop, { toValue: 1, friction: 7, tension: 120, useNativeDriver: true });
      Animated.sequence([show, Animated.delay(2600), Animated.timing(pop, { toValue: 0, duration: 180, easing: EASE_OUT, useNativeDriver: true })])
        .start(({ finished }) => {
          if (!finished || !alive) return;
          if (!reduce) LayoutAnimation.easeInEaseOut(); // slide the page up instead of snapping 260 px
          setGone(true);
        });
    });
    return () => { alive = false; };
  }, [pop]);
  if (gone) return null;
  return (
    <Animated.View accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={[s.party, { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }]}>
      <T size="lg" bold color={colors.onHighlight} style={{ textAlign: 'center' }}>{`Parked! Enjoy your ${stay}.`}</T>
      {at && <T size="sm" bold color={colors.onHighlight} style={{ textAlign: 'center' }}>{`We'll nudge you at ${formatUntil(at, now)}`}</T>}
    </Animated.View>
  );
}

// ~21% of screen height so the cards and buttons below fit without scrolling; 170 cap on big ones.
const RING = Math.min(170, Math.round(Dimensions.get('window').height * 0.21)), STROKE = Math.round(RING / 15);
const LAST = 10 * 60_000; // seconds only show (and tick) in the last 10 min
/** "1 h 54 min" (whole minutes, rounded down), "8:42" in the last 10 min. */
const remaining = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60;
  if (ms <= LAST) return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
};
const spoken = (ms: number) => {
  const m = Math.floor(ms / 60_000), h = Math.floor(m / 60), r = m % 60;
  return [h && `${h} hour${h > 1 ? 's' : ''}`, (r || !h) && `${r} minute${r === 1 ? '' : 's'}`].filter(Boolean).join(' ');
};

/** Hero: the verdict in display type on a solid green field, with a sunflower time-left ring under it, drawn clockwise
 *  from 12 o'clock. Plain Views: two clipped half-rings, no SVG dependency. Past the end the field turns red and counts up. */
function Countdown({ label, start, end, now, notes }: { label: string; start: Date; end: Date; now: Date; notes: string[] }) {
  const tick = useNow(end.getTime() - now.getTime() <= LAST + 30_000 ? 1000 : 15_000); // per-second only in the last 10 min
  const t = Math.max(now.getTime(), tick.getTime());
  const over = t >= end.getTime();
  const total = end.getTime() - start.getTime();
  const left = over ? 0 : total > 0 ? Math.min(1, Math.max(0, (end.getTime() - t) / total)) : 0;
  const deg = left * 360;
  const field = over ? colors.pinNo : colors.hero;
  const muted = over ? colors.onHero : colors.onHeroMuted;
  const soon = !over && end.getTime() - t <= LAST;
  const stroke = over ? colors.onHero : soon ? colors.pinNoInk : end.getTime() - t <= 30 * 60_000 ? colors.highlight : colors.pinLong; // green, yellow in the last 30 min, red in the last 10
  const half = (side: 'right' | 'left', rot: number) => (
    <View style={[s.half, { left: side === 'right' ? RING / 2 : 0 }]}>
      <View style={[s.spin, { left: side === 'right' ? -RING / 2 : 0, transform: [{ rotate: `${rot}deg` }] }]}>
        <View style={[s.half, { left: side === 'right' ? 0 : RING / 2 }]}>
          <View style={[s.ring, { left: side === 'right' ? 0 : -RING / 2, borderColor: stroke }]} />
        </View>
      </View>
    </View>
  );
  const at = new Date(t);
  return (
    <View style={[shared.edge, s.hero, { backgroundColor: field }]}>
      <T size="sm" bold color={muted} numberOfLines={1} style={s.center}>{`${over ? "Time's up" : 'Parked'} • ${splitLabel(label).title}`}</T>
      <View accessible style={s.ringBox} accessibilityRole="progressbar"
        accessibilityLabel={over ? `Overdue by ${spoken(t - end.getTime())}, move your car now` : `${spoken(end.getTime() - t)} left, until ${formatUntil(end, at)}`}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(left * 100) }}>
        <View style={[s.ring, { borderColor: over ? 'rgba(255,255,255,0.28)' : colors.heroTrack }]} />
        {half('right', Math.min(deg, 180))}
        {half('left', Math.max(0, deg - 180))}
        <View style={s.ringText}>
          <T size="xl" heavy color={colors.onHero} maxScale={1.2} numberOfLines={1} fit style={s.center}>{over ? `+${Math.floor((t - end.getTime()) / 60_000)} min` : remaining(end.getTime() - t)}</T>
          <T size="sm" bold color={muted} numberOfLines={1} fit style={s.center}>{over ? `was due ${formatUntil(end, at)}` : `until ${formatUntil(end, at)}`}</T>
        </View>
      </View>
    </View>
  );
}

/** Metered now (or soon): Thesi doesn't take payment, so point to the apps that do.
 *  A bay takes one or the other and our data doesn't say which, so the copy points to the sign. App icons from their Play listings. */
function PayCard({ app, zone, from, now }: { app: string | null; zone: string | null; from: Date | null; now: Date }) {
  if (app && !isPayApp(app)) return (
    <Card>
      <T bold>Pay at the meter</T>
      <T size="sm" color={colors.textMuted}>{from ? `Pay from ${formatUntil(from, now)}. ` : ''}{`Drivers say it takes ${METER_PAY[app as keyof typeof METER_PAY]}.`}</T>
    </Card>
  );
  if (app) return ( // council data or a driver says which app: one button straight to it (EasyPark opens at the zone)
    <Card>
      <T size="sm" color={colors.textMuted}>{from ? `Pay from ${formatUntil(from, now)}. ` : ''}{zone ? `Council meters here use ${app}, zone ${zone}. Thesi isn't affiliated with it.` : "Drivers say this spot uses this app. Thesi isn't affiliated with it."}</T>
      <PayButton app={app} label={`Pay with ${app}`} onPress={() => openPayApp(app, zone)} />
    </Card>
  );
  return (
    <Card>
      <T bold>Pay in a parking app</T>
      <T size="sm" color={colors.textMuted}>{from ? `Pay from ${formatUntil(from, now)}. ` : 'This spot is metered. '}{"Use the app named on the meter or sign. Thesi isn't affiliated with these apps."}</T>
      <View style={s.wrapRow}>
        {(['EasyPark', 'PayStay'] as const).map((name) => (
          <PayButton key={name} app={name} label={name} onPress={() => openPayApp(name)} style={s.wrapBtn} />
        ))}
      </View>
    </Card>
  );
}

function Reminder({ until, label, now }: { until: Date; label: string; now: Date }) {
  const [on, setOn] = useState(hasMoveCarReminder);
  const [error, setError] = useState<string | null>(null);
  const [lead, setLead] = useState(reminderLead);
  const at = reminderAt(until, now, lead);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => { notificationStatus().then((st) => setBlocked(st === 'blocked'), () => {}); }, [on, error]);

  async function toggle(next: boolean) {
    setError(null);
    try {
      if (!next) { await cancelMoveCarReminder(); setOn(false); return; }
      const ok = await scheduleMoveCarReminder(until, label);
      setOn(ok);
      if (!ok) setError('Turn on notifications for this app in Settings.');
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function pick(min: number) {
    setLead(min); setReminderLead(min); // the lead is saved even while the reminder is off
    if (on) await scheduleMoveCarReminder(until, label, min).catch((e) => setError(errorText(e)));
  }

  return (
    <View style={{ gap: space(1) }}>
      <View style={s.rowBetween}>
        <View style={{ flexShrink: 1 }}>
          <T bold>Still parked?</T>
          <T size="sm" color={colors.textMuted}>{!at ? 'Too late for a reminder' : on ? `At ${formatUntil(at, now)}` : blocked ? 'Off: notifications are blocked for Thesi.' : `Off. Turn on for a nudge at ${formatUntil(at, now)}.`}</T>
        </View>
        {on && !!at && <Wheel values={LEADS} value={lead} onPick={pick} unit="mins" label="Remind me before the end" />}
        <View style={{ flex: 1 }} />
        <Switch value={on && !!at} disabled={!at} onValueChange={toggle} accessibilityLabel="Still parked? reminder"
          trackColor={{ true: colors.accent, false: colors.border }} thumbColor={colors.onAccent} />
      </View>
      {error && <ErrorText>{error}</ErrorText>}
      {blocked && !on && !!at && <Button kind="secondary" label="Open Settings" onPress={() => Linking.openSettings()} />}
    </View>
  );
}

const ROW = 44; // wheel row height; three rows show, the middle one is the pick

/** Timer-style dial: scrolls freely, then eases to the nearest value; the centred one is the pick. Saves when it settles. */
function Wheel({ values, value, onPick, unit, label }: { values: number[]; value: number; onPick: (m: number) => void; unit: string; label: string }) {
  const ref = useRef<ScrollViewInstance>(null);
  const last = Math.max(0, values.length - 1);
  const [idx, setIdx] = useState(Math.min(last, Math.max(0, values.indexOf(value))));
  const picked = useRef(value); // drag end and momentum end can both fire for one gesture; only the first change counts
  const at = (y: number) => Math.min(last, Math.max(0, Math.round(y / ROW)));
  const choose = (i: number) => { setIdx(i); if (values[i] !== picked.current) { picked.current = values[i]; haptic.select(); onPick(values[i]); } };
  const settle = (y: number) => {
    const i = at(y);
    if (Math.abs(y - i * ROW) > 1) ref.current?.scrollTo({ y: i * ROW, animated: true }); // gentle nudge onto the row
    choose(i);
  };
  const go = (i: number) => { ref.current?.scrollTo({ y: i * ROW, animated: true }); choose(i); };
  return (
    <View style={s.wheelRow} accessible accessibilityRole="adjustable" accessibilityLabel={label}
      accessibilityValue={{ text: `${values[idx]} ${unit}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => go(Math.min(last, Math.max(0, idx + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}>
      <View style={s.wheel}>
        <View pointerEvents="none" style={s.wheelBand} />
        <ScrollView ref={ref} nestedScrollEnabled showsVerticalScrollIndicator={false} decelerationRate="normal"
          contentOffset={{ x: 0, y: idx * ROW }} scrollEventThrottle={16}
          onScroll={(e) => setIdx(at(e.nativeEvent.contentOffset.y))}
          onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.y)}
          onScrollEndDrag={(e) => { if (!e.nativeEvent.velocity?.y) settle(e.nativeEvent.contentOffset.y); }}
          contentContainerStyle={{ paddingVertical: ROW }}>
          {values.map((m, i) => (
            <Pressable key={m} style={s.wheelItem} accessible={false} onPress={() => { if (i !== idx) go(i); }}>
              <T size={i === idx ? 'lg' : 'sm'} heavy={i === idx} bold color={i === idx ? colors.text : colors.textMuted}
                style={{ opacity: i === idx ? 1 : Math.abs(i - idx) === 1 ? 0.5 : 0.2 }}>{String(m)}</T>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      {unit === 'mins' && <T size="sm" bold color={colors.textMuted} numberOfLines={1}>mins before</T>}
    </View>
  );
}

function CarCard({ parked }: { parked: Parked }) {
  const { coords } = useLocation();
  const [error, setError] = useState<string | null>(null);
  const mins = coords ? walkMin(distanceM(coords, parked)) : null;

  async function photo() {
    setError(null);
    try {
      const uri = await takePhoto();
      if (uri) await setParkedPhoto(uri);
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <View style={{ gap: space(1) }}>
      <View>
        <T bold>Your car</T>
        <T size="sm" color={colors.textMuted}>{`${mins ? `${mins} min walk • ` : ''}Parked ${formatUntil(new Date(parked.at))} • on this phone`}</T>
      </View>
      {parked.photo && <Image source={{ uri: parked.photo }} style={s.photo} contentFit="cover" accessibilityLabel="Photo of where you parked" />}
      {error && <ErrorText>{error}</ErrorText>}
      <View style={s.linkRow}>
        {([[parked.photo ? 'Retake photo' : 'Add photo', 'camera', photo], ['Walk back', 'walk', () => openDirections(parked, 'walk')]] as const).map(([label, icon, fn]) => (
          <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={fn}
            style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}>
            <SymbolView name={ICONS[icon]} size={20} tintColor={colors.accentInk} />
            <T bold color={colors.accentInk}>{label}</T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const ACT_KEY = 'lastNotificationAct';

const s = StyleSheet.create({
  // Car-card actions: plain text links, so I've left > Add 30 min > these.
  divider: { height: 1, backgroundColor: colors.line },
  addPanel: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  cancelLink: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkRow: { flexDirection: 'row', gap: space(3) },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space(1) },
  wheelRow: { flexDirection: 'row', alignItems: 'center', gap: space(0.5), marginVertical: -space(1) }, // the faded end rows may overlap the card padding
  wheel: { width: 56, height: ROW * 3 },
  wheelItem: { height: ROW, alignItems: 'center', justifyContent: 'center' },
  wheelBand: { position: 'absolute', top: ROW, left: 0, right: 0, height: ROW, borderRadius: radius.control, backgroundColor: colors.sunken },
  hero: { marginHorizontal: space(2), paddingVertical: space(2), paddingHorizontal: space(2), borderRadius: radius.sheet, gap: space(0.5) },
  party: { marginHorizontal: space(2), padding: space(2), borderRadius: radius.sheet, backgroundColor: colors.highlight, gap: space(0.5) },
  ringBox: { width: RING, height: RING, alignSelf: 'center', marginTop: space(0.5) },
  ring: { position: 'absolute', top: 0, left: 0, width: RING, height: RING, borderRadius: RING / 2, borderWidth: STROKE },
  half: { position: 'absolute', top: 0, width: RING / 2, height: RING, overflow: 'hidden' },
  spin: { position: 'absolute', top: 0, width: RING, height: RING },
  center: { alignSelf: 'stretch', textAlign: 'center' },
  ringText: { position: 'absolute', top: 0, paddingTop: space(2.25), paddingHorizontal: STROKE * 2.4, // paddingTop balances the second line so the big value sits at the ring's centre
     left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  // Two buttons side by side; at large font scale they stack full width instead of clipping.
  undo: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), padding: space(1.5), backgroundColor: colors.float },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1) },
  wrapBtn: { flexGrow: 1, flexBasis: 140 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.control, backgroundColor: colors.sunken },
});
