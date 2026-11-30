// Bottom sheet for the selected pin on the map: verdict, distance, Rules + Check in.
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { distanceLabel, distanceM } from '../geo.ts';
import type { SpotCard } from '../queries.ts';
import { formatPrice, verdictRule, verdictText, type Verdict } from '../rules.ts';
import { colors, radius, space } from '../theme.ts';
import { Button, CHECK_IN_HINT, Disclaimer, OFFICIAL_DISCLAIMER, SignGlyph, T, ErrorText } from '../ui/index.tsx';
import type { LatLng } from './Map.tsx';
import { openDirections } from './actions.ts';

type Props = {
  spot: SpotCard;
  verdict: Verdict;
  now: Date;
  here: LatLng | null;
  onRules: () => void;
  onCheckIn: () => void;
  checkingIn: boolean;
  error: string | null;
};

export function SpotSheet({ spot, verdict, now, here, onRules, onCheckIn, checkingIn, error }: Props) {
  const bottom = useSafeAreaInsets().bottom;
  const { head, sub } = verdictText(verdict, now);
  const glyph = verdictRule(verdict, spot.rules);
  const meta = [
    `~${spot.approx_bays} bays`,
    verdict.canPark && verdict.metered && spot.price_cents_per_hour !== null ? `${formatPrice(spot.price_cents_per_hour)} reported by drivers` : null,
    spot.occupied ? `${spot.occupied} checked in` : null,
    here ? distanceLabel(distanceM(here, spot)) : null,
  ].filter(Boolean).join(' · ');

  return (
    <View style={[s.sheet, { paddingBottom: bottom + space(2) }]}>
      <View style={s.top}>
        {glyph && <SignGlyph rule={glyph} />}
        <View style={[{ flex: 1 }, verdict.canPark && s.good]}>
          <T size="lg" heavy color={verdict.canPark ? colors.accentInk : colors.signNo}>
            {verdict.canPark && head.startsWith('Until ') ? `You're good until ${head.slice(6)}` : head}
          </T>
          <T size="sm" color={verdict.canPark ? colors.accentInkMuted : colors.textMuted}>{sub}</T>
        </View>
      </View>
      <View>
        <T bold numberOfLines={1}>{spot.label}</T>
        <T size="sm" color={colors.textMuted}>{meta}</T>
      </View>
      {error && <ErrorText>{error}</ErrorText>}
      <View style={s.actions}>
        <Button kind="secondary" label="Rules" onPress={onRules} style={{ flex: 1 }} />
        <Button kind="secondary" label="Drive" onPress={() => openDirections(spot, 'drive')} style={{ flex: 1 }} />
        <Button label="Park here" onPress={onCheckIn} loading={checkingIn} disabled={!verdict.canPark} style={{ flex: 2 }} />
      </View>
      {verdict.canPark && <T size="sm" color={colors.textMuted} style={{ textAlign: 'center' }}>{CHECK_IN_HINT}</T>}
      <Disclaimer text={spot.official ? OFFICIAL_DISCLAIMER : undefined} />
    </View>
  );
}

const s = StyleSheet.create({
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
    paddingHorizontal: space(2), paddingTop: space(2), gap: space(1.5),
    shadowColor: colors.shadow, shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: -2 }, elevation: 8,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: space(1.5) },
  good: { backgroundColor: colors.accentTint, borderRadius: radius.card, paddingVertical: space(1), paddingHorizontal: space(1.5) },
  actions: { flexDirection: 'row', gap: space(1) },
});
