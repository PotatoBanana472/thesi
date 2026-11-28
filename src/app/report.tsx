// Report a spot (and optionally block whoever posted it).
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { errorText } from '../features/actions.ts';
import { useBlock, useReport, useSession, type ReportReason } from '../queries.ts';
import { colors, font, radius, space } from '../theme.ts';
import { Button, Card, Chip, Header, T } from '../ui/index.tsx';

const REASONS: [ReportReason, string][] = [
  ['wrong_rules', 'Rules are wrong'], ['wrong_location', 'Wrong place on the map'], ['not_a_spot', 'Not a parking spot'],
  ['offensive', 'Offensive'], ['spam', 'Spam'], ['other', 'Something else'],
];

export default function ReportScreen() {
  const params = useLocalSearchParams<{ spotId?: string; userId?: string }>();
  const spotId = params.spotId ? Number(params.spotId) : undefined;
  const poster = params.userId;
  const { userId } = useSession();
  const report = useReport();
  const block = useBlock();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');

  function confirmBlock() {
    Alert.alert('Block this poster?', "You won't see spots they post.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: () => block.mutate(poster!, { onSuccess: () => router.replace('/') }) },
    ]);
  }

  if (report.isSuccess) {
    return (
      <View style={{ flex: 1 }}>
        <Header onBack={() => router.back()} close title="Report" />
        <View style={{ padding: space(2), gap: space(2) }}>
          <T>{"Thanks. We'll review it."}</T>
          <Button label="Done" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} close title="Report" />
      <ScrollView contentContainerStyle={{ gap: space(2), paddingBottom: space(3) }} keyboardShouldPersistTaps="handled">
        <Card>
          <T bold>{"What's wrong?"}</T>
          <View style={s.wrap}>
            {REASONS.map(([r, label]) => <Chip key={r} label={label} selected={reason === r} onPress={() => setReason(r)} />)}
          </View>
          <TextInput value={details} onChangeText={setDetails} maxLength={500} multiline placeholder="Details (optional)"
            placeholderTextColor={colors.textMuted} accessibilityLabel="Details" style={s.input} />
          {report.error && <T size="sm" color={colors.signNo}>{errorText(report.error)}</T>}
          <Button label="Send report" disabled={!reason} loading={report.isPending}
            onPress={() => report.mutate({ spotId, userId: spotId ? undefined : poster, reason: reason!, details: details.trim() })} />
        </Card>
        {poster && poster !== userId && (
          <Card>
            <T size="sm" color={colors.textMuted}>Blocking hides every spot this person posts, for you only.</T>
            {block.error && <T size="sm" color={colors.signNo}>{errorText(block.error)}</T>}
            <Button kind="secondary" label="Block poster" loading={block.isPending} onPress={confirmBlock} />
          </Card>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1) },
  input: {
    minHeight: 96, borderWidth: 1, borderColor: colors.border, borderRadius: radius.control, padding: space(1.5),
    fontSize: font.md, color: colors.text, textAlignVertical: 'top',
  },
});
