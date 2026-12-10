// Bottom sheet for the selected pin on the map: verdict, distance, Rules + Check in. VerdictRow is shared with the spot screen.
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { distanceLabel, distanceM } from '../geo.ts';
import type { SpotCard } from '../queries.ts';
import { formatPrice, verdictRule, verdictText, type Verdict } from '../rules.ts';
import { colors, radius, space } from '../theme.ts';
import { Button, Disclaimer, IconButton, fineprint, shared, SignGlyph, SpotName, T, ErrorText, verdictHead, verdictInk } from '../ui/index.tsx';
import type { LatLng } from './Map.tsx';
import { openDirections } from './actions.ts';

type Props = {
  spot: SpotCard;
  verdict: Verdict;
  now: Date;
  here: LatLng | null;
  onRules: () => void;
  onCheckIn: () => void;
  onClose: () => void;
  checkingIn: boolean;
  error: string | null;
};

export function SpotSheet({ spot, verdict, now, here, onRules, onCheckIn, onClose, checkingIn, error }: Props) {
  const bottom = useSafeAreaInsets().bottom;
  const meta = [
    `~${spot.approx_bays} bays`,
    verdict.canPark && verdict.metered && spot.price_cents_per_hour !== null ? `${formatPrice(spot.price_cents_per_hour)} reported by drivers` : null,
    spot.occupied ? `${spot.occupied} checked in` : null,
    here ? distanceLabel(distanceM(here, spot)) : null,
  ].filter(Boolean).join(' • ');

  return (
    <View style={[shared.sheet, { paddingBottom: bottom + space(2) }]}>
      <VerdictRow spot={spot} verdict={verdict} now={now} />
      <View style={s.name}>
        <View style={{ flex: 1 }}>
          <SpotName label={spot.label} />
          <T size="sm" color={colors.textMuted}>{meta}</T>
        </View>
        <IconButton icon="close" label="Close" color={colors.textMuted} onPress={onClose} style={{ marginRight: -space(1) }} />
      </View>
      {error && <ErrorText>{error}</ErrorText>}
      <View style={s.actions}>
        <Button kind="secondary" label="Rules" onPress={onRules} style={{ flex: 1 }} />
        <Button kind="secondary" label="Drive" onPress={() => openDirections(spot, 'drive')} style={{ flex: 1 }} />
        <Button label="Park here" onPress={onCheckIn} loading={checkingIn} disabled={!verdict.canPark} style={{ flex: 2 }} />
      </View>
      <Disclaimer text={fineprint(verdict.canPark, spot.official)} />
    </View>
  );
}

/** Sign glyph + tinted verdict plate: the top of every bottom spot card. */
export function VerdictRow({ spot, verdict, now }: { spot: SpotCard; verdict: Verdict; now: Date }) {
  const { sub } = verdictText(verdict, now);
  const tone = verdictInk(verdict.canPark);
  return (
    <View style={s.top}>
      <SignGlyph rule={verdictRule(verdict, spot.rules, now)} />
      <View style={[s.verdict, { backgroundColor: tone.bg, borderColor: tone.edge }]}>
        <T size="lg" bold color={tone.ink}>{verdictHead(verdict, now)}</T>
        <T color={tone.muted}>{sub}</T>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  verdict: { flex: 1, borderRadius: radius.plate, borderWidth: 3, paddingVertical: space(1), paddingHorizontal: space(1.5) },
  actions: { flexDirection: 'row', gap: space(1) },
  name: { flexDirection: 'row', alignItems: 'flex-start', gap: space(1) },
});
