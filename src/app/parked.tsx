// Checked-in view: countdown, move-car reminder, where the car is (device only), check out.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, LayoutAnimation, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { checkInUntil, errorText, openDirections, takePhoto, useCheckOutFlow } from '../features/actions.ts';
import { distanceM, walkMin } from '../geo.ts';
import { useLocation } from '../hooks/useLocation.ts';
import { cancelMoveCarReminder, hasMoveCarReminder, scheduleMoveCarReminder } from '../hooks/useNotifications.ts';
import { useNow } from '../hooks/useNow.ts';
import { clearParked, setParkedPhoto, useParked, type Parked } from '../parked.ts';
import { useMyCheckIn, useSession, useSpot } from '../queries.ts';
import { duration, formatUntil, reminderAt } from '../rules.ts';
import { colors, radius, space } from '../theme.ts';
import { Button, Card, ErrorText, Header, shared, StateView, T } from '../ui/index.tsx';

export default function ParkedScreen() {
  const now = useNow();
  const { userId } = useSession();
  const ci = useMyCheckIn(userId);
  const spot = useSpot(ci.data?.spot_id ?? 0);
  const parked = useParked();
  const checkOut = useCheckOutFlow();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const fresh = useLocalSearchParams<{ new?: string }>().new === '1'; // just checked in

  const loading = ci.isLoading || (!!ci.data && spot.isLoading);
  const active = ci.data && spot.data ? { ci: ci.data, spot: spot.data, until: checkInUntil(ci.data, spot.data.rules) } : null;

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={back} title={active ? undefined : 'Where I parked'} />
      <StateView loading={loading} error={ci.error ?? spot.error} onRetry={() => { ci.refetch(); spot.refetch(); }}
        empty={!active && !parked && "You're not checked in. Check in at a spot and your car's position is saved here."}>
        <ScrollView contentContainerStyle={{ gap: space(2), paddingBottom: space(3) }}>
          {active && (
            <>
              {fresh && <Celebrate until={active.until} now={now} />}
              <View style={shared.hero}>
                <T size="sm" color={colors.accentInkMuted} numberOfLines={1}>{`Checked in · ${active.spot.label}`}</T>
                <T size="xl" bold color={colors.accentInk}>{`${duration(active.until, now)} left`}</T>
                <T color={colors.accentInkMuted}>{`Move by ${formatUntil(active.until, now)}`}</T>
                <Progress start={new Date(active.ci.started_at)} end={active.until} now={now} />
              </View>
              <Reminder until={active.until} label={active.spot.label} now={now} />
            </>
          )}
          {parked && <CarCard parked={parked} />}
          {active ? (
            <View style={{ paddingHorizontal: space(2), gap: space(1) }}>
              {checkOut.error && <ErrorText>{checkOut.error}</ErrorText>}
              <Button kind="secondary" label="Check out" loading={checkOut.busy}
                onPress={() => checkOut.run().then(back, () => {})} />
              <T size="sm" color={colors.textMuted} style={{ textAlign: 'center' }}>Auto check-out after 4 h.</T>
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
function Celebrate({ until, now }: { until: Date; now: Date }) {
  const [at] = useState(() => reminderAt(until, now));
  const [stay] = useState(() => duration(until, now));
  const [pop] = useState(() => new Animated.Value(0));
  const [gone, setGone] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return;
      const show = reduce ? Animated.timing(pop, { toValue: 1, duration: 0, useNativeDriver: true })
        : Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true });
      Animated.sequence([show, Animated.delay(2600), Animated.timing(pop, { toValue: 0, duration: 250, useNativeDriver: true })])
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
      style={[s.party, { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }]}>
      <T size="lg" heavy color={colors.onHighlight} style={{ textAlign: 'center' }}>{`Parked! Enjoy your ${stay}.`}</T>
      {at && <T size="sm" bold color={colors.onHighlight} style={{ textAlign: 'center' }}>{`We'll nudge you at ${formatUntil(at, now)}`}</T>}
    </Animated.View>
  );
}

function Progress({ start, end, now }: { start: Date; end: Date; now: Date }) {
  const total = end.getTime() - start.getTime();
  const done = total > 0 ? Math.min(1, Math.max(0, (now.getTime() - start.getTime()) / total)) : 1;
  return (
    <View style={s.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(done * 100) }}>
      <View style={[s.fill, { width: `${done * 100}%` }]} />
    </View>
  );
}

function Reminder({ until, label, now }: { until: Date; label: string; now: Date }) {
  const [on, setOn] = useState(hasMoveCarReminder);
  const [error, setError] = useState<string | null>(null);
  const at = reminderAt(until, now);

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

  return (
    <Card>
      <View style={s.rowBetween}>
        <View style={{ flex: 1 }}>
          <T bold>Move-car reminder</T>
          <T size="sm" color={colors.textMuted}>{at ? `${formatUntil(at, now)}, 10 min before` : 'Too late for a reminder'}</T>
        </View>
        <Switch value={on && !!at} disabled={!at} onValueChange={toggle} accessibilityLabel="Move-car reminder"
          trackColor={{ true: colors.accent, false: colors.border }} />
      </View>
      {error && <ErrorText>{error}</ErrorText>}
    </Card>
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
    <Card>
      <T bold>Your car</T>
      {parked.photo && <Image source={{ uri: parked.photo }} style={s.photo} contentFit="cover" accessibilityLabel="Photo of where you parked" />}
      <T size="sm" color={colors.textMuted}>{`Saved on this phone only · ${formatUntil(new Date(parked.at))}`}</T>
      {error && <ErrorText>{error}</ErrorText>}
      <View style={{ flexDirection: 'row', gap: space(1) }}>
        <Button kind="secondary" label={parked.photo ? 'Retake photo' : 'Add photo'} onPress={photo} style={{ flex: 1 }} />
        <Button label={mins ? `Walk back · ${mins} min` : 'Walk back'} style={{ flex: 1 }}
          onPress={() => openDirections(parked, 'walk')} />
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  party: { marginHorizontal: space(2), padding: space(2), borderRadius: radius.sheet, backgroundColor: colors.highlight, borderBottomWidth: 3, borderBottomColor: colors.highlightEdge, gap: space(0.5) },
  track: { height: 8, borderRadius: radius.plate, backgroundColor: colors.surface, overflow: 'hidden', marginTop: space(1) },
  fill: { height: 8, backgroundColor: colors.accent },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.control, backgroundColor: colors.sunken },
});
