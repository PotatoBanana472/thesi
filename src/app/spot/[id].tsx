// Spot detail: how free it is, capacity and car-park reports, the sign's rules, price and votes scroll; the verdict and Log my park stay in a bottom card.
import { useState, type ReactNode } from 'react';
import { Alert, Animated, Modal, Pressable, Share, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { Image } from 'expo-image'; // downsamples the 1280 px sign photo to the 48x56 thumb
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorText, openDirections, openPayApp, useCheckInFlow, useRequireAuth, useSendFullness } from '../../features/actions.ts';
import { FreeCount, StayPicker, staysFor, VerdictRow } from '../../features/SpotSheet.tsx';
import { freeState, reportChoices, sizeUnknown } from '../../free.ts';
import { useLocation } from '../../hooks/useLocation.ts';
import { useSwapFade } from '../../hooks/motion.ts';
import { useNow } from '../../hooks/useNow.ts';
import { signPhotoUrl, useEstimateCapacity, useMyCheckIn, useMyVote, useReportPrice, useSavedIds, useSession, useDeleteSpot, useSpot, useDataDate, useToggleSave, useVote, type SpotCard } from '../../queries.ts';
import { clearwayNote, confirmedLabel, endsLabel, evaluate, formatPrice, meterPrice, parsePrice, regionAt, isPayApp, METER_PAY } from '../../rules.ts';
import { colors, PAINT, radius, space, themed, useScheme } from '../../theme.ts';
import { allowFor, setPermit, usePermits } from '../../permits.ts';
import { Button, Card, ErrorText, Chip, Disclaimer, fineprint, spotSource, Header, IconButton, Input, ICONS, PayAppSelect, PayButton, Row, RuleRow, shared, SpotName, StateView, T } from '../../ui/index.tsx';

const SHARE_BASE = process.env.EXPO_PUBLIC_SHARE_BASE_URL;

export default function SpotScreen() {
  useScheme();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const insets = useSafeAreaInsets();
  const now = useNow();
  const permits = usePermits();
  const { userId } = useSession();
  const spot = useSpot(id);
  const vote = useMyVote(id, userId).data ?? null;
  const castVote = useVote(id);
  const saved = (useSavedIds(userId).data ?? []).includes(id);
  const toggleSave = useToggleSave();
  const myCheckIn = useMyCheckIn(userId).data;
  const checkIn = useCheckInFlow();
  const requireAuth = useRequireAuth();
  const [photoOpen, setPhotoOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const sp = spot.data;
  const imported = useDataDate(sp ?? undefined);
  const share = SHARE_BASE && sp
    ? <IconButton icon="share" label="Share" onPress={() => Share.share({ message: `${sp.label}: ${SHARE_BASE}${sp.id}` })} />
    : undefined;

  const fade = useSwapFade(!sp, 0, 200); // the page under the header fades in if it had to load

  if (!sp) {
    return (
      <View style={{ flex: 1 }}>
        <Header onBack={back} />
        <StateView loading={spot.isLoading} error={spot.error} onRetry={spot.refetch} empty="This spot was removed." />
      </View>
    );
  }

  const myPermit = permits.has(sp.id);
  const v = evaluate(sp.rules, now, regionAt(sp), allowFor(permits, sp.id));
  const here = myCheckIn?.spot_id === sp.id;
  const photo = sp.sign_photo_path ? signPhotoUrl(sp.sign_photo_path) : null;

  const f = freeState(sp, v.canPark, now);
  const stays = staysFor(v, now);
  // Parked here: the sign has been read, but the data date still shows. A clearway note already says to check it.
  const fine = here || clearwayNote(sp, v.canPark) ? spotSource(sp, imported) : fineprint(sp, imported);

  async function onCheckIn(minutes: number) {
    setAsking(false);
    if (await checkIn.run(sp!, minutes)) router.push('/parked?new=1');
  }

  return (
    <View style={{ flex: 1 }}>
      {/* The name shares the back and share row. */}
      <Header onBack={back} title={<SpotName label={sp.label} big />}
        right={<>{sp.kind === 'car_park' && <T size="sm" color={colors.textMuted}>Car park</T>}{share}</>} />
      <Animated.ScrollView style={{ opacity: fade }} contentContainerStyle={{ gap: space(1.5), paddingTop: space(1), paddingBottom: space(1.5) }}>
        <View style={{ paddingHorizontal: space(2), gap: space(1) }}><FreeCount f={f} verdict={v} now={now} compact /><VerdictRow spot={sp} verdict={v} now={now} /></View>

        <RulesCard spot={sp} v={v} now={now} photo={photo} onPhoto={() => setPhotoOpen(true)} vote={vote} onVote={(k) => { if (requireAuth('fix')) castVote.mutate(k); }}>
          {sp.rules.some((r) => r.type === 'metered') && <PriceCard spot={sp} now={now} />}
          {sp.rules.some((r) => r.type === 'permit') && (
            <Chip outline label="My resident permit covers this spot" selected={myPermit} onPress={() => setPermit(sp.id, !myPermit)} />
          )}
        </RulesCard>
        <Row>
          <Card style={{ overflow: 'hidden' }}>{/* clips CapacityCard's leaving buttons to the shrunk card */}
            {(v.canPark || sp.kind === 'car_park') && <FullnessCard spot={sp} />}
            <CapacityCard spot={sp} />
          </Card>
        </Row>
      </Animated.ScrollView>

      <Animated.View style={[shared.sheet, { paddingBottom: insets.bottom + space(2), opacity: fade }]}>
        {checkIn.error && <ErrorText>{checkIn.error}</ErrorText>}
        {asking ? <StayPicker stays={stays} now={now} onPick={onCheckIn} onCancel={() => setAsking(false)} /> : (
          <View style={s.actions}>
            <Button kind="secondary" label={saved ? 'Saved' : 'Save'} loading={toggleSave.isPending} style={s.action}
              onPress={() => { if (requireAuth('save')) toggleSave.mutate({ spotId: sp.id, saved }); }} />
            <Button kind="secondary" label="Directions" onPress={() => openDirections(sp, 'drive')} style={s.action} />
            <Button label={here ? 'Your car' : 'Log my park'} style={[s.action, { flexGrow: 1.4 }]}
              loading={checkIn.busy} disabled={!here && !stays.length} onPress={() => { if (here) router.push('/parked'); else setAsking(true); }} />
          </View>
        )}
        {fine && <Disclaimer text={fine} />}
      </Animated.View>

      {photo && (
        <Modal visible={photoOpen} animationType="fade" onRequestClose={() => setPhotoOpen(false)}>
          <View style={s.full}>
            <Image source={{ uri: photo }} style={{ flex: 1 }} contentFit="contain" accessibilityLabel="Sign photo" />
            <IconButton icon="close" label="Close" color={PAINT.white} onPress={() => setPhotoOpen(false)}
              style={{ position: 'absolute', top: insets.top + space(1), left: space(1), backgroundColor: PAINT.ink, borderRadius: radius.pill }} />
          </View>
        </Modal>
      )}
    </View>
  );
}

/** The sign's rules, folded behind a tap (the verdict above already says what matters). Votes and Report live inside. */
function RulesCard({ spot: sp, v, now, photo, onPhoto, vote, onVote, children }: {
  children?: ReactNode; spot: SpotCard; v: ReturnType<typeof evaluate>; now: Date; photo: string | null; onPhoto: () => void;
  vote: 'accurate' | 'outdated' | null; onVote: (k: 'accurate' | 'outdated') => void;
}) {
  const requireAuth = useRequireAuth();
  const [open, setOpen] = useState(false);
  const toggle = () => setOpen((o) => !o);
  return (
    <Card>
      <View style={s.cardHead}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`Rules on the sign, ${sp.rules.length}`} onPress={toggle}
          style={({ pressed }) => [s.cardHead, { flex: 1, minHeight: 44 }, pressed && { opacity: 0.6 }]}>
          <View style={{ flex: 1 }}>
            <T bold>{`Rules on the sign (${sp.rules.length})`}</T>
            {sp.last_confirmed_at && <T size="sm" color={colors.textMuted}>{confirmedLabel(new Date(sp.last_confirmed_at), now)}</T>}
          </View>
          <SymbolView name={ICONS.chevron} size={20} tintColor={colors.textMuted} style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }} />
        </Pressable>
        {photo && (
          <Pressable accessibilityRole="imagebutton" accessibilityLabel="View sign photo" onPress={onPhoto}>
            <Image source={{ uri: photo }} style={s.thumb} contentFit="cover" />
          </Pressable>
        )}
      </View>
      <Row show={open} style={{ gap: space(1) }}>
          {sp.rules.map((r, i) => {
            const active = v.canPark && v.limitedBy === r;
            return <RuleRow key={i} rule={r} active={active} note={active ? endsLabel(v, now) : null} />;
          })}
          {children}
          <Row style={s.votes}>
            <Chip outline label={`Still right • ${sp.accurate}`} selected={vote === 'accurate'} onPress={() => onVote('accurate')} />
            <Chip outline label={`Outdated • ${sp.outdated}`} selected={vote === 'outdated'} onPress={() => onVote('outdated')} />
          </Row>
          <Row style={s.votes}>
            <Pressable accessibilityRole="link" hitSlop={12} style={s.linkBtn}
              onPress={() => { if (requireAuth('fix')) router.push({ pathname: '/report', params: { spotId: String(sp.id), poster: sp.official || sp.mine ? undefined : '1' } }); }}>
              <T type="label" color={colors.textMuted}>Report</T>
            </Pressable>
            {sp.mine && <DeleteLink id={sp.id} />}
          </Row>
      </Row>
    </Card>
  );
}

/** "How full is it?" from someone there. Tapping the current answer agrees with it. */
/** Only on spots you posted: for one logged by accident. */
function DeleteLink({ id }: { id: number }) {
  const del = useDeleteSpot();
  const confirm = () => Alert.alert('Delete this spot?', 'It disappears from the map for everyone. This can\'t be undone.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => del.mutate(id, {
      onSuccess: () => router.back(),
      onError: (e) => Alert.alert("Couldn't delete", errorText(e)),
    }) },
  ]);
  return (
    <Pressable accessibilityRole="button" hitSlop={12} style={s.linkBtn} onPress={confirm} disabled={del.isPending}>
      <T type="label" color={colors.signNo}>{del.isPending ? 'Deleting…' : 'Delete'}</T>
    </Pressable>
  );
}

function FullnessCard({ spot }: { spot: SpotCard }) {
  const { locate } = useLocation();
  const { send, err, sent } = useSendFullness(spot.id, locate);
  const current = sent ?? spot.fullness?.level;
  return (
    <View style={{ gap: space(1) }}>
      <View style={s.fullRow}>
        <T bold>{sent !== null ? 'Thanks!' : 'How full?'}</T>
        {reportChoices(spot.kind).map((c) => (
          <Chip key={c.level} label={c.label} selected={current === c.level} onPress={() => send(c.level)} />
        ))}
      </View>
      {err && <ErrorText>{err}</ErrorText>}
    </View>
  );
}

/** "About N spaces": the poster's guess, median of corrections. Anyone signed in can correct it. */
function CapacityCard({ spot }: { spot: SpotCard }) {
  const requireAuth = useRequireAuth();
  const estimate = useEstimateCapacity(spot.id);
  const [draft, setDraft] = useState<number | null>(null);
  const step = spot.kind === 'car_park' ? 10 : 1;
  const max = spot.kind === 'car_park' ? 2000 : 50;
  const unknown = sizeUnknown(spot);
  return (
    <View style={{ gap: space(1) }}>
      <View style={s.cardHead}>
        <View style={{ flex: 1 }}>
          <T bold>{unknown ? 'Number of spaces unknown' : `About ${spot.approx_bays} ${spot.approx_bays === 1 ? 'space' : 'spaces'}`}</T>
          {estimate.isSuccess && <T size="sm" color={colors.textMuted}>Thanks!</T>}
        </View>
        {draft === null
          ? <Button kind="secondary" small label={unknown ? 'Add' : 'Correct'} onPress={() => { if (requireAuth('fix')) setDraft(spot.approx_bays); }} />
          : (
            <View style={s.stepper}>
              <IconButton icon="minus" label="Fewer spaces" onPress={() => setDraft((b) => Math.max(1, (b ?? 1) - step))} />
              <T size="lg" heavy mono>{String(draft)}</T>
              <IconButton icon="plus" label="More spaces" onPress={() => setDraft((b) => Math.min(max, (b ?? 1) + step))} />
            </View>
          )}
      </View>
      <Row show={draft !== null} style={s.actions}>
          {estimate.isError && <ErrorText>{errorText(estimate.error)}</ErrorText>}
          <Button kind="secondary" label="Cancel" style={{ flexGrow: 1, flexBasis: 140 }} onPress={() => setDraft(null)} />
          <Button label="Save count" loading={estimate.isPending} style={{ flexGrow: 1, flexBasis: 140 }}
            onPress={() => estimate.mutate(draft!, { onSuccess: () => setDraft(null) })} />
      </Row>
    </View>
  );
}

/** Driver-reported meter price: shown on metered spots; any signed-in driver can add or update it. */
function PriceCard({ spot, now }: { spot: SpotCard; now: Date }) {
  const requireAuth = useRequireAuth();
  const report = useReportPrice(spot.id);
  const [draft, setDraft] = useState<string | null>(null); // null = not editing
  const [app, setApp] = useState(spot.pay_app ?? '');
  const cents = draft === null ? null : parsePrice(draft);
  const p = meterPrice(spot, now);
  const price = p?.cents ?? null;
  const appChanged = app !== (spot.pay_app ?? '');
  const com = p?.com;
  const offAt = com?.offFrom === 16 ? '4pm' : '7pm';
  return (
    <View style={{ gap: space(1) }}>
      <View style={s.cardHead}>
        <View style={{ flex: 1 }}>
          <T bold>{price === null ? 'Meter price' : `${formatPrice(price)}${com ? (com.peak ? ' peak' : ' off-peak') : ''} • ${p!.reported ? 'reported by drivers' : 'council rate'}`}</T>
          {(com || spot.price_reported_at) && <T size="sm" color={colors.textMuted}>
            {com ? (com.peak ? `${formatPrice(com.rates.off)} after ${offAt} and weekends` : `${formatPrice(com.rates.peak)} weekdays until ${offAt}`)
              : confirmedLabel(new Date(spot.price_reported_at!), now, 'Reported')}
          </T>}
        </View>
        {draft === null && (
          <Button kind="secondary" label={price === null ? 'Add price' : 'Update'} onPress={() => { if (requireAuth('fix')) setDraft(''); }} />
        )}
      </View>
      {com && draft === null && <T size="sm" color={colors.textMuted}>Under 15 min free with EasyPark.</T>}
      {spot.pay_app && !isPayApp(spot.pay_app) && draft === null && <T size="sm" color={colors.textMuted}>{`Meter takes ${METER_PAY[spot.pay_app as keyof typeof METER_PAY]}.`}</T>}
      {isPayApp(spot.pay_app) && draft === null && <PayButton app={spot.pay_app} label={`Pay with ${spot.pay_app}${spot.pay_zone ? ` • Zone ${spot.pay_zone}` : ''}`} onPress={() => openPayApp(spot.pay_app!, spot.pay_zone)} />}
      <Row show={draft !== null} style={{ gap: space(1) }}>
          <Input value={draft ?? ''} onChangeText={setDraft} keyboardType="decimal-pad" autoFocus
            placeholder={price === null ? 'Dollars per hour, e.g. 3.20' : `Now ${formatPrice(price)}`} accessibilityLabel="Meter price in dollars per hour" />
          {!!draft?.trim() && cents === null && <ErrorText>Enter dollars per hour, up to $20.</ErrorText>}
          <PayAppSelect value={app} onChange={setApp} />
          {report.isError && <ErrorText>{"Couldn't save the price. Try again."}</ErrorText>}
          <View style={s.actions}>
            <Button kind="secondary" label="Cancel" style={{ flexGrow: 1, flexBasis: 140 }} onPress={() => setDraft(null)} />
            <Button label="Save" disabled={cents === null && !appChanged} loading={report.isPending} style={{ flexGrow: 1, flexBasis: 140 }}
              onPress={() => report.mutate({ cents, app: appChanged ? app : undefined }, { onSuccess: () => setDraft(null) })} />
          </View>
      </Row>
    </View>
  );
}

const s = themed(() => StyleSheet.create({
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  thumb: { width: 44, height: 44, borderRadius: radius.thumb, backgroundColor: colors.sunken },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1) },
  action: { flexGrow: 1, paddingHorizontal: space(1) }, // narrow padding: all three fit one row at 360 dp
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  votes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space(1) },
  linkBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space(0.5) },
  fullRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space(1) },
  full: { flex: 1, backgroundColor: colors.shadow },
}));
