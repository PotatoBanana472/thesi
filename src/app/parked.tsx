// Parked view: stay countdown, Add 30 min, Still parked? reminder, where the car is (device only), I've left.
import 'expo-sqlite/localStorage/install';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Dimensions, LayoutAnimation, Linking, PanResponder, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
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
import { duration, evaluate, formatUntil, regionAt, reminderAt, stayNotes, isPayApp, METER_PAY, formatPrice, meterPrice } from '../rules.ts';
import { colors, PAINT, radius, RED_ON_ASPHALT, space, themed, useScheme } from '../theme.ts';
import { Blank, Button, Card, ErrorText, ICONS, Header, PayButton, PayIcon, shared, StateView, T } from '../ui/index.tsx';
import { EASE_OUT, useReducedMotion } from '../hooks/motion.ts';
import { haptic } from '../haptics.ts';

export default function ParkedScreen() {
  useScheme();
  // Fits one screen; scrolls only if a small phone overflows (a scrolling page steals the dial's drag on Android).
  const [box, setBox] = useState(0), [content, setContent] = useState(0);
  const now = useNow();
  const bottom = useSafeAreaInsets().bottom;
  const { userId } = useSession();
  const ci = useMyCheckIn(userId, 60 * 60_000); // keep an ended stay an hour so time's up shows
  const spot = useSpot(ci.data?.spot_id ?? 0);
  const parked = useParked();
  const checkOut = useCheckOutFlow();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const params = useLocalSearchParams<{ new?: string; act?: string; at?: string }>();
  const fresh = params.new === '1'; // just checked in
  const [party, setParty] = useState(fresh); // Parked! card on screen: Your car waits, so the page fits without scrolling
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
  const [foot] = useState(() => new Animated.Value(1)); // footer contents: fade/slide out, swap, fade/slide in
  const reduce = useReducedMotion();
  // Fade out, swap (the height change is animated, so the page above doesn't jump when the scroll range shrinks), then fade in after the swap has rendered.
  const toggleAdding = () => {
    if (reduce) { setAdding((x) => !x); return; }
    Animated.timing(foot, { toValue: 0, duration: 100, easing: EASE_OUT, useNativeDriver: true }).start(() => {
      LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
      setAdding((x) => !x);
    });
  };
  useEffect(() => { // runs once the swap is on screen; fading in from the callback raced the render and flashed the old footer
    Animated.timing(foot, { toValue: 1, duration: 200, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [adding, foot]);
  const addCap = !active || !signAtStart ? 0 : extendBy(new Date(active.ci.expires_at), signAtStart.canPark ? signAtStart.until : null, now, 120);
  const addLow = Math.min(5, addCap);
  const addPick = Math.max(addLow, Math.min(addMin, addCap));
  const nudge = (d: 1 | -1) => setAddMin((m) => {
    const c = Math.max(addLow, Math.min(m, addCap));
    return d > 0 ? Math.min(addCap, (Math.floor(c / 5) + 1) * 5) : Math.max(addLow, (Math.ceil(c / 5) - 1) * 5);
  });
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
        empty={!active && !parked && !done && (
          <Blank title="No park logged" line="Tap a spot on the map, then Log my park.">
            <Button label="Find a spot" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          </Blank>
        )}>
        <ScrollView scrollEnabled={content > box + 1} onLayout={(e) => setBox(e.nativeEvent.layout.height)} onContentSizeChange={(_, h) => setContent(h)}
          contentContainerStyle={{ flexGrow: 1, gap: space(1.5), paddingBottom: Math.max(space(3), bottom + space(1)) }}>
          {done && (
            <View style={[s.undo, shared.edge, { marginHorizontal: space(2), marginTop: space(2) }]} accessibilityLiveRegion="polite">
              <T bold style={{ flex: 1 }}>{done}</T>
            </View>
          )}
          {active && (
            <>
              <Countdown label={active.spot.label} start={new Date(active.ci.started_at)} end={active.until} now={now}
                notes={stayNotes(active.spot.rules, new Date(active.ci.started_at), active.until, now, regionAt(active.spot))}
                note={metered && !v.metered && v.meterFrom ? `Pay from ${formatUntil(v.meterFrom, now)}` : undefined} />
              {party && <Celebrate until={active.until} now={now} onGone={() => setParty(false)} />}
            </>
          )}
          {((active && !over) || parked) && (
            <Card>
              {active && !over && <Reminder until={active.until} label={active.spot.label} now={now} />}
              {active && !over && parked && !adding && !party && <View style={s.divider} />}
              {parked && !adding && !party && <CarCard parked={parked} meter={metered && active && !over ? { cents: meterPrice(active.spot, v.meterFrom && !v.metered ? v.meterFrom : now)?.cents ?? null, from: v.metered ? null : v.meterFrom ?? null, app: active.spot.pay_app, zone: active.spot.pay_zone } : null} />}{/* room for the Add time stepper */}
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
                <Animated.View style={{ opacity: foot, transform: [{ translateY: foot.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
                  {adding && !noMore && addPick > 0 ? (
                    <View style={{ gap: space(1) }}>
                      <View style={s.stepRow}>
                        <Stepper icon="minus" label="Less time" disabled={addPick <= addLow} onStep={() => nudge(-1)} />
                        <View style={{ flex: 1, alignItems: 'center' }}>
                          <Tick value={addPick}><T bold size="xl" style={s.center}>{`+${addPick} min`}</T></Tick>
                          <T size="sm" color={colors.textMuted}>{`Until ${formatUntil(addEnd!, now)}`}</T>
                        </View>
                        <Stepper icon="plus" label="More time" disabled={addPick >= addCap} onStep={() => nudge(1)} />
                      </View>
                      {metered && <PayLine app={active.spot.pay_app} zone={active.spot.pay_zone} />}
                      <View style={s.wrapRow}>
                        <Button kind="secondary" label="Cancel" disabled={extend.busy} onPress={toggleAdding} style={s.wrapBtn} />
                        <Button label={`Add ${addPick} min`} loading={extend.busy} onPress={() => addTime(addPick)} style={s.wrapBtn} />
                      </View>
                    </View>
                  ) : (
                    <View style={s.wrapRow}>
                      {!over && <Button kind="secondary" label="Add time" disabled={noMore} onPress={toggleAdding} style={s.wrapBtn} />}{/* the server won't extend an ended stay */}
                      <Button label="I've left" onPress={leave} style={s.wrapBtn} />
                    </View>
                  )}
                </Animated.View>
              )}
              {noMore && !over && !leaving && <T size="sm" color={colors.textMuted} style={{ textAlign: 'center' }}>The sign allows no more time.</T>}
              {!adding && <T size="sm" color={colors.textMuted} style={{ textAlign: 'center' }}>
                {"Tap I've left when you go, so others can park."}
              </T>}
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

function Celebrate({ until, now, onGone }: { until: Date; now: Date; onGone: () => void }) {
  const [at] = useState(() => hasMoveCarReminder() ? reminderAt(until, now, reminderLead()) : null); // only claim a nudge that was really scheduled
  const [stay] = useState(() => remaining(until.getTime() - now.getTime())); // same format and rounding as the ring
  const [pop] = useState(() => new Animated.Value(0));
  const photo = useParked()?.photo;
  const [ask] = useState(!photo); // no photo yet: ask for one, and hold the card long enough to tap it (2.6 s is not)
  const [error, setError] = useState<string | null>(null);
  const snap = async () => {
    setError(null);
    try {
      const uri = await takePhoto();
      if (uri) await setParkedPhoto(uri);
    } catch (e) {
      setError(errorText(e));
    }
  };
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return;
      const show = reduce ? Animated.timing(pop, { toValue: 1, duration: 0, useNativeDriver: true })
        : Animated.spring(pop, { toValue: 1, friction: 7, tension: 120, useNativeDriver: true });
      Animated.sequence([show, Animated.delay(ask ? 7000 : 2600), Animated.timing(pop, { toValue: 0, duration: 180, easing: EASE_OUT, useNativeDriver: true })])
        .start(({ finished }) => {
          if (!finished || !alive) return;
          if (!reduce) LayoutAnimation.easeInEaseOut(); // slide the page up instead of snapping 260 px
          onGone();
        });
    });
    return () => { alive = false; };
  }, [pop, ask]); // eslint-disable-line react-hooks/exhaustive-deps -- onGone is a fresh closure each render; adding it restarts the pop
  return (
    <Animated.View accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={[s.party, { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }]}>
      <View style={s.tick}><SymbolView name={ICONS.check} size={22} tintColor={colors.onAction} /></View>
      <T size="lg" bold style={{ textAlign: 'center' }}>{`Parked! Enjoy your ${stay}.`}</T>
      {at && <T size="sm" color={colors.textMuted} style={{ textAlign: 'center' }}>{`We'll nudge you at ${formatUntil(at, now)}`}</T>}
      {ask && !photo && (
        <Pressable accessibilityRole="button" accessibilityLabel="Add a photo so you can find your car" onPress={snap}
          style={({ pressed }) => [s.snap, pressed && { opacity: 0.6 }]}>
          <SymbolView name={ICONS.camera} size={20} tintColor={colors.text} />
          <T bold>Add a photo so you can find it</T>
        </Pressable>
      )}
      {!!error && <T size="sm" bold style={{ textAlign: 'center' }}>{error}</T>}
    </Animated.View>
  );
}

// ~21% of screen height so the cards and buttons below fit without scrolling; 170 cap on big ones.
const RING = Math.min(170, Math.round(Dimensions.get('window').height * 0.21)), STROKE = Math.round(RING / 15);
const LAST = 10 * 60_000; // seconds only show (and tick) in the last 10 min
/** "1 h 54 min" (nearest minute, like the map chip), "8:42" in the last 10 min. */
const remaining = (ms: number) => {
  const t = ms <= LAST ? Math.max(0, Math.floor(ms / 1000)) : Math.round(ms / 60_000) * 60, h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60;
  if (ms <= LAST) return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
};
const spoken = (ms: number) => {
  const m = Math.round(ms / 60_000), h = Math.floor(m / 60), r = m % 60;
  return [h && `${h} hour${h > 1 ? 's' : ''}`, (r || !h) && `${r} minute${r === 1 ? '' : 's'}`].filter(Boolean).join(' ');
};

/** Hero: the verdict in display type on a solid green field, with a sunflower time-left ring under it, drawn clockwise
 *  from 12 o'clock. Plain Views: two clipped half-rings, no SVG dependency. Past the end the field turns red and counts up. */
function Countdown({ label, start, end, now, notes, note }: { label: string; start: Date; end: Date; now: Date; notes: string[]; note?: string }) {
  const tick = useNow(end.getTime() - now.getTime() <= LAST + 30_000 ? 1000 : 15_000); // per-second only in the last 10 min
  const t = Math.max(now.getTime(), tick.getTime());
  const over = t >= end.getTime();
  const total = end.getTime() - start.getTime();
  const left = total > 0 ? Math.min(1, Math.max(0, (end.getTime() - t) / total)) : 0;
  const deg = left * 360;
  const stroke = end.getTime() - t <= LAST ? RED_ON_ASPHALT : end.getTime() - t <= 30 * 60_000 ? colors.highlight : colors.pinLong; // green, yellow in the last 30 min, red in the last 10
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
  if (over) return ( // time's up: no ring, no counter, just when it ended
    <View accessible accessibilityLabel={`Time's up, ended at ${formatUntil(end, at)}, move your car now`}
      style={[shared.edge, s.hero, { backgroundColor: colors.pinNo, paddingVertical: space(3) }]}>
      <T size="sm" bold color={colors.onAccent} numberOfLines={1} style={s.center}>{`Time's up • ${splitLabel(label).title}`}</T>
      <T size="xl" heavy color={colors.onAccent} maxScale={1.2} numberOfLines={1} fit style={s.center}>{`Ended ${formatUntil(end, at)}`}</T>
    </View>
  );
  return (
    <View style={[shared.edge, s.hero, { backgroundColor: colors.hero }]}>
      <T size="sm" bold color={colors.onHeroMuted} numberOfLines={1} style={s.center}>{`Parked • ${splitLabel(label).title}`}</T>
      <View accessible style={s.ringBox} accessibilityRole="progressbar"
        accessibilityLabel={`${spoken(end.getTime() - t)} left, until ${formatUntil(end, at)}`}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(left * 100) }}>
        <View style={[s.ring, { borderColor: colors.heroTrack }]} />
        {half('right', Math.min(deg, 180))}
        {half('left', Math.max(0, deg - 180))}
        <View style={s.ringText}>
          <T size="xl" heavy color={colors.onHero} maxScale={1.2} numberOfLines={1} fit style={s.center}>{remaining(end.getTime() - t)}</T>
          <T size="sm" bold color={colors.onHeroMuted} numberOfLines={1} fit style={s.center}>{`until ${formatUntil(end, at)}`}</T>
        </View>
      </View>
      {!!note && <T size="sm" bold color={colors.onHeroMuted} numberOfLines={1} style={s.center}>{note}</T>}
    </View>
  );
}

/** In the Add time stepper: Thesi's timer doesn't pay the meter, so point at the way to pay for the extra time. */
function PayLine({ app, zone }: { app: string | null; zone: string | null }) {
  const note = (t: string) => <T size="sm" color={colors.textMuted} style={s.center}>{t}</T>;
  if (app && !isPayApp(app)) return note(`This doesn't pay the meter. Drivers say it takes ${METER_PAY[app as keyof typeof METER_PAY]}.`);
  if (!app) return note("This doesn't pay the meter. Use the app named on the sign.");
  return (
    <>
      {note(`This doesn't pay the meter${zone ? ` (Zone ${zone})` : ''}.`)}
      <PayButton app={app} label={`Pay with ${app}`} onPress={() => openPayApp(app, zone)} />
    </>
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
        <View style={{ flex: 1 }}>
          <T bold>Still parked?</T>
          <T size="sm" color={colors.textMuted}>{!at ? 'Too late for a reminder' : on ? `At ${formatUntil(at, now)}` : blocked ? 'Off: notifications are blocked for Thesi.' : `Off. Turn on for a nudge at ${formatUntil(at, now)}.`}</T>
        </View>
        {on && !!at && <Wheel values={LEADS} value={lead} onPick={pick} unit="mins" label="Remind me before the end" />}
        <Switch value={on && !!at} disabled={!at} onValueChange={toggle} accessibilityLabel="Still parked? reminder"
          trackColor={{ true: colors.accent, false: colors.border }} thumbColor={PAINT.white} />
      </View>
      {error && <ErrorText>{error}</ErrorText>}
      {blocked && !on && !!at && <Button kind="secondary" label="Open Settings" onPress={() => Linking.openSettings()} />}
    </View>
  );
}

const ROW = 44; // wheel row height; three rows show, the middle one is the pick

/** Round +/- button; hold to repeat. Presses in to 0.9 and springs back. Reduce Motion: no scale. */
function Stepper({ icon, label, disabled, onStep }: { icon: 'minus' | 'plus'; label: string; disabled: boolean; onStep: () => void }) {
  const rep = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = () => { if (rep.current) clearInterval(rep.current); rep.current = null; };
  const reduce = useReducedMotion();
  const [press] = useState(() => new Animated.Value(1));
  const scaleTo = (to: number) => {
    if (reduce) return;
    Animated.spring(press, { toValue: to, damping: to < 1 ? 20 : 12, stiffness: 400, mass: 1, useNativeDriver: true }).start();
  };
  useEffect(() => stop, []);
  useEffect(() => { if (disabled) stop(); }, [disabled]);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled}
      onPressIn={() => scaleTo(0.9)} onPressOut={() => { stop(); scaleTo(1); }}
      onPress={() => { haptic.select(); onStep(); }} onLongPress={() => { stop(); rep.current = setInterval(onStep, 110); }} delayLongPress={350}>
      <Animated.View style={[s.step, { opacity: disabled ? 0.4 : 1, transform: [{ scale: press }] }]}>
        <SymbolView name={ICONS[icon]} size={28} tintColor={colors.text} />
      </Animated.View>
    </Pressable>
  );
}

/** The +N min figure: a short tick in the direction of the step (up for more, down for less) each time it changes. */
function Tick({ value, children }: { value: number; children: ReactNode }) {
  const reduce = useReducedMotion();
  const [y] = useState(() => new Animated.Value(0));
  const prev = useRef(value);
  useEffect(() => {
    const d = value - prev.current;
    prev.current = value;
    if (!d || reduce) return;
    y.setValue(d > 0 ? 6 : -6);
    Animated.spring(y, { toValue: 0, damping: 14, stiffness: 300, mass: 1, useNativeDriver: true }).start();
  }, [value, reduce, y]);
  return <Animated.View style={{ transform: [{ translateY: y }] }}>{children}</Animated.View>;
}

/** Timer-style dial: drag or fling (decay), then a soft spring onto the nearest value; the centred one is the pick. Saves when it settles. */
function Wheel({ values, value, onPick, unit, label }: { values: number[]; value: number; onPick: (m: number) => void; unit: string; label: string }) {
  const last = Math.max(0, values.length - 1);
  const [idx, setIdx] = useState(Math.min(last, Math.max(0, values.indexOf(value))));
  const [pos] = useState(() => new Animated.Value(idx)); // fractional row index under the band
  const cur = useRef(idx), run = useRef(0), picked = useRef(value), from = useRef(idx);
  useEffect(() => { const id = pos.addListener(({ value: v }) => { cur.current = v; }); return () => pos.removeListener(id); }, [pos]);
  const clamp = (i: number) => Math.min(last, Math.max(0, i));
  const settle = (i: number) => {
    const id = ++run.current;
    Animated.spring(pos, { toValue: i, damping: 20, stiffness: 150, mass: 1, useNativeDriver: true }).start(({ finished }) => {
      if (!finished || id !== run.current) return;
      setIdx(i);
      if (values[i] !== picked.current) { picked.current = values[i]; haptic.select(); onPick(values[i]); }
    });
  };
  // eslint-disable-next-line react-hooks/refs -- handlers only read the refs during gestures, not render
  const pan = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { run.current++; pos.stopAnimation((v) => { from.current = v; cur.current = v; }); },
    onPanResponderMove: (_, g) => pos.setValue(Math.min(last + 0.4, Math.max(-0.4, from.current - g.dy / ROW))),
    onPanResponderRelease: (_, g) => {
      const id = ++run.current;
      Animated.decay(pos, { velocity: -g.vy / ROW, deceleration: 0.995, useNativeDriver: true }).start(() => { if (id === run.current) settle(clamp(Math.round(cur.current))); });
    },
  }))[0];
  // Stop the fling at the ends so it springs back from there.
  useEffect(() => { const id = pos.addListener(({ value: v }) => { if (v < 0 || v > last) pos.stopAnimation(); }); return () => pos.removeListener(id); }, [pos, last]);
  const go = (i: number) => { setIdx(i); settle(i); };
  return (
    <View style={s.wheelRow} accessible accessibilityRole="adjustable" accessibilityLabel={label}
      accessibilityValue={{ text: `${values[idx]} ${unit}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => go(clamp(idx + (e.nativeEvent.actionName === 'increment' ? 1 : -1)))}>
      <View style={s.wheel} {...pan.panHandlers}>
        <View pointerEvents="none" style={s.wheelBand} />
        <Animated.View style={{ transform: [{ translateY: pos.interpolate({ inputRange: [0, 1], outputRange: [ROW, 0] }) }] }}>
          {values.map((m, i) => (
            <Pressable key={m} style={s.wheelItem} accessible={false} onPress={() => { if (i !== idx) go(i); }}>
              <Animated.View style={{
                opacity: pos.interpolate({ inputRange: [i - 2, i - 1, i, i + 1, i + 2], outputRange: [0.1, 0.45, 1, 0.45, 0.1], extrapolate: 'clamp' }),
                transform: [{ scale: pos.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0.7, 1, 0.7], extrapolate: 'clamp' }) }],
              }}>
                <T size="lg" color={colors.textMuted}>{String(m)}</T>
              </Animated.View>
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center',
                opacity: pos.interpolate({ inputRange: [i - 0.6, i, i + 0.6], outputRange: [0, 1, 0], extrapolate: 'clamp' }) }]}>
                <T size="lg" bold>{String(m)}</T>
              </Animated.View>
            </Pressable>
          ))}
        </Animated.View>
      </View>
      {unit === 'mins' && <T size="sm" color={colors.textMuted} numberOfLines={1}>mins before</T>}
    </View>
  );
}

/** Rate (grey) and how to pay: Pay is a full-width outline button with the app's logo, rate centred under it; meters without an app get a plain grey line. */
function MeterLine({ cents, from, app, zone }: { cents: number | null; from: Date | null; app: string | null; zone: string | null }) {
  const rate = cents !== null ? `${formatPrice(cents)} ${from ? `from ${formatUntil(from)}` : 'now'}` : null;
  if (app && isPayApp(app)) {
    return (
      <View style={s.payRow}>
        <Button small kind="secondary" label={`Pay with ${app}`} icon={<PayIcon app={app} />} onPress={() => openPayApp(app, zone)} />
        {rate && <T size="sm" color={colors.textMuted} style={s.center}>{rate}</T>}
      </View>
    );
  }
  const text = [rate, app && `Meter takes ${METER_PAY[app as keyof typeof METER_PAY]}`].filter(Boolean).join(' • ');
  return text ? <T size="sm" color={colors.textMuted}>{text}</T> : null;
}

function CarCard({ parked, meter }: { parked: Parked; meter: { cents: number | null; from: Date | null; app: string | null; zone: string | null } | null }) {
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
      <View style={s.carRow}>
        {parked.photo && <Image source={{ uri: parked.photo }} style={s.photo} contentFit="cover" accessibilityLabel="Photo of where you parked" />}
        <View style={{ flex: 1 }}>
          <T bold>Your car</T>
          <T size="sm" color={colors.textMuted}>{`${mins ? `${mins} min walk • ` : ''}Parked ${formatUntil(new Date(parked.at))} • on this phone`}</T>
        </View>
      </View>
      {error && <ErrorText>{error}</ErrorText>}
      {meter && <MeterLine {...meter} />}
      <View style={s.linkRow}>
        {([[parked.photo ? 'Retake photo' : 'Add photo', 'camera', photo], ['Walk back', 'walk', () => openDirections(parked, 'walk')]] as const).map(([label, icon, fn]) => (
          <Button key={label} small kind="secondary" label={label} onPress={fn} style={{ flex: 1 }}
            icon={<SymbolView name={ICONS[icon]} size={20} tintColor={colors.text} />} />
        ))}
      </View>
    </View>
  );
}

const ACT_KEY = 'lastNotificationAct';

const s = themed(() => StyleSheet.create({
  // Car-card actions: all outline buttons, so I've left > Add 30 min > these.
  divider: { height: 1, backgroundColor: colors.line },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  step: { width: 56, height: 56, borderRadius: radius.control, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  linkRow: { flexDirection: 'row', gap: space(1) },
  payRow: { gap: space(0.5) }, // full-width outline Pay, rate centred under it
  wheelRow: { flexDirection: 'row', alignItems: 'center', gap: space(0.5), marginVertical: -space(1) }, // the faded end rows may overlap the card padding
  wheel: { width: 56, height: ROW * 3, overflow: 'hidden' },
  wheelItem: { height: ROW, alignItems: 'center', justifyContent: 'center' },
  wheelBand: { position: 'absolute', top: ROW, left: 0, right: 0, height: ROW, borderRadius: radius.control, borderWidth: 1, borderColor: colors.line },
  hero: { justifyContent: 'center', marginHorizontal: space(2), paddingVertical: space(2), paddingHorizontal: space(2), borderRadius: radius.sheet, gap: space(0.5) },
  snap: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(1) },
  party: { marginHorizontal: space(2), padding: space(2), borderRadius: radius.sheet, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', gap: space(0.5) }, // neutral: the timer owns green/yellow/red
  tick: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.action, alignItems: 'center', justifyContent: 'center' },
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
  carRow: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) }, // a thumbnail beside the text keeps the page from needing a scroll
  photo: { width: 72, height: 72, borderRadius: radius.control, backgroundColor: colors.sunken },
}));
