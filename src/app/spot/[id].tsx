// Spot detail: verdict if you park now, the sign's rules, votes, save, check in.
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image'; // downsamples the 1280 px sign photo to the 48x56 thumb
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { openDirections, useCheckInFlow, useRequireAuth } from '../../features/actions.ts';
import { useNow } from '../../hooks/useNow.ts';
import { signPhotoUrl, useMyCheckIn, useMyVote, useReportPrice, useSavedIds, useSession, useSpot, useToggleSave, useVote, type SpotCard } from '../../queries.ts';
import { confirmedLabel, evaluate, formatPrice, formatUntil, moveBy, parsePrice, reminderAt, verdictText } from '../../rules.ts';
import { colors, radius, space } from '../../theme.ts';
import { Button, Card, CHECK_IN_HINT, ErrorText, Chip, Disclaimer, Header, IconButton, Input, OFFICIAL_DISCLAIMER, RuleRow, shared, StateView, T } from '../../ui/index.tsx';

const SHARE_BASE = process.env.EXPO_PUBLIC_SHARE_BASE_URL;
const AUTO_CHECKOUT_MS = 4 * 3600_000;

export default function SpotScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const insets = useSafeAreaInsets();
  const now = useNow();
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
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const sp = spot.data;
  const share = SHARE_BASE && sp
    ? <IconButton icon="share" label="Share" onPress={() => Share.share({ message: `${sp.label}: ${SHARE_BASE}${sp.id}` })} />
    : undefined;

  if (!sp) {
    return (
      <View style={{ flex: 1 }}>
        <Header onBack={back} />
        <StateView loading={spot.isLoading} error={spot.error} onRetry={spot.refetch} empty="This spot was removed." />
      </View>
    );
  }

  const v = evaluate(sp.rules, now);
  const { head, sub } = verdictText(v, now);
  const autoEnd = new Date(now.getTime() + AUTO_CHECKOUT_MS); // matches expires_at; the move-by reminder is separate
  const here = myCheckIn?.spot_id === sp.id;
  const photo = sp.sign_photo_path ? signPhotoUrl(sp.sign_photo_path) : null;

  async function onCheckIn() {
    if (here) return router.push('/parked');
    if (!requireAuth()) return;
    if (await checkIn.run(sp!)) router.push('/parked?new=1');
  }

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={back} right={share} />
      <ScrollView contentContainerStyle={{ gap: space(2), paddingBottom: space(3) }}>
        <View style={{ paddingHorizontal: space(2) }}>
          <T size="lg" bold>{sp.label}</T>
          <T color={colors.textMuted}>{`~${sp.approx_bays} bays · ${sp.occupied} checked in now`}</T>
          <Button kind="secondary" label="Drive here" onPress={() => openDirections(sp, 'drive')} style={{ alignSelf: 'flex-start', marginTop: space(1) }} />
        </View>

        <View style={shared.hero}>
          <T size="sm" color={colors.accentInkMuted}>If you park now</T>
          <T size="xl" bold color={v.canPark ? colors.accentInk : colors.signNo}>{head}</T>
          <T color={colors.accentInkMuted}>{sub}</T>
        </View>

        <Card>
          <View style={s.cardHead}>
            <View style={{ flex: 1 }}>
              <T bold>Rules on the sign</T>
              {sp.last_confirmed_at && <T size="sm" color={colors.textMuted}>{confirmedLabel(new Date(sp.last_confirmed_at), now)}</T>}
            </View>
            {photo && (
              <Pressable accessibilityRole="imagebutton" accessibilityLabel="View sign photo" onPress={() => setPhotoOpen(true)}>
                <Image source={{ uri: photo }} style={s.thumb} contentFit="cover" />
              </Pressable>
            )}
          </View>
          {sp.rules.map((r, i) => <RuleRow key={i} rule={r} active={v.canPark && v.limitedBy === r} />)}
        </Card>

        {sp.rules.some((r) => r.type === 'metered') && <PriceCard spot={sp} now={now} />}

        <View style={s.votes}>
          <Chip label={`Still right · ${sp.accurate}`} selected={vote === 'accurate'}
            onPress={() => { if (requireAuth()) castVote.mutate('accurate'); }} />
          <Chip label={`Outdated · ${sp.outdated}`} selected={vote === 'outdated'}
            onPress={() => { if (requireAuth()) castVote.mutate('outdated'); }} />
          <View style={{ flex: 1 }} />
          <Pressable accessibilityRole="link" hitSlop={12}
            onPress={() => { if (requireAuth()) router.push({ pathname: '/report', params: { spotId: String(sp.id), userId: sp.created_by ?? undefined } }); }}>
            <T size="sm" color={colors.textMuted}>Report</T>
          </Pressable>
        </View>
        <View style={{ paddingHorizontal: space(2) }}><Disclaimer text={sp.official ? OFFICIAL_DISCLAIMER : undefined} /></View>
      </ScrollView>

      <View style={[shared.bar, { paddingBottom: insets.bottom + space(1) }]}>
        {checkIn.error && <ErrorText>{checkIn.error}</ErrorText>}
        {!here && v.canPark && <T size="sm" color={colors.textMuted} style={{ textAlign: 'center' }}>{CHECK_IN_HINT}</T>}
        <View style={{ flexDirection: 'row', gap: space(1) }}>
          <Button kind="secondary" label={saved ? 'Saved' : 'Save'} loading={toggleSave.isPending} style={{ flex: 1 }}
            onPress={() => { if (requireAuth()) toggleSave.mutate({ spotId: sp.id, saved }); }} />
          <Button label={here ? 'View parked car' : `Park here · nudge ${formatUntil(reminderAt(moveBy(v, autoEnd), now) ?? moveBy(v, autoEnd), now)}`} style={{ flex: 2 }}
            loading={checkIn.busy} disabled={!here && !v.canPark} onPress={onCheckIn} />
        </View>
      </View>

      {photo && (
        <Modal visible={photoOpen} animationType="fade" onRequestClose={() => setPhotoOpen(false)}>
          <View style={s.full}>
            <Image source={{ uri: photo }} style={{ flex: 1 }} contentFit="contain" accessibilityLabel="Sign photo" />
            <IconButton icon="close" label="Close" color={colors.onAccent} onPress={() => setPhotoOpen(false)}
              style={{ position: 'absolute', top: insets.top + space(1), left: space(1) }} />
          </View>
        </Modal>
      )}
    </View>
  );
}

/** Driver-reported meter price: shown on metered spots; any signed-in driver can add or update it. */
function PriceCard({ spot, now }: { spot: SpotCard; now: Date }) {
  const requireAuth = useRequireAuth();
  const report = useReportPrice(spot.id);
  const [draft, setDraft] = useState<string | null>(null); // null = not editing
  const cents = draft === null ? null : parsePrice(draft);
  const price = spot.price_cents_per_hour;
  return (
    <Card>
      <View style={s.cardHead}>
        <View style={{ flex: 1 }}>
          <T bold>{price === null ? 'Meter price' : `${formatPrice(price)} · reported by drivers`}</T>
          <T size="sm" color={colors.textMuted}>
            {spot.price_reported_at ? confirmedLabel(new Date(spot.price_reported_at), now, 'Reported') : 'No price reported yet'}
          </T>
        </View>
        {draft === null && (
          <Button kind="secondary" label={price === null ? 'Add price' : 'Update'} onPress={() => { if (requireAuth()) setDraft(''); }} />
        )}
      </View>
      {draft !== null && (
        <>
          <Input value={draft} onChangeText={setDraft} keyboardType="decimal-pad" autoFocus
            placeholder="Dollars per hour, e.g. 3.20" accessibilityLabel="Meter price in dollars per hour" />
          {draft.trim() !== '' && cents === null && <ErrorText>Enter dollars per hour, up to $20.</ErrorText>}
          {report.isError && <ErrorText>{"Couldn't save the price. Try again."}</ErrorText>}
          <View style={{ flexDirection: 'row', gap: space(1) }}>
            <Button kind="secondary" label="Cancel" style={{ flex: 1 }} onPress={() => setDraft(null)} />
            <Button label="Save price" disabled={cents === null} loading={report.isPending} style={{ flex: 1 }}
              onPress={() => report.mutate(cents!, { onSuccess: () => setDraft(null) })} />
          </View>
        </>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  thumb: { width: 48, height: 56, borderRadius: radius.thumb, backgroundColor: colors.sunken },
  votes: { flexDirection: 'row', alignItems: 'center', gap: space(1), paddingHorizontal: space(2) },
  full: { flex: 1, backgroundColor: colors.shadow },
});
