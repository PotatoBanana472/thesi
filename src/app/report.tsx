// Report a spot (and optionally block whoever posted it).
import { useEffect, useState } from 'react';
import { Alert, Animated, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSwapFade } from '../hooks/motion.ts';
import { router, useLocalSearchParams } from 'expo-router';
import { errorText } from '../features/actions.ts';
import { useBlock, useReport, type ReportReason } from '../queries.ts';
import { colors, space, useScheme } from '../theme.ts';
import { Button, ErrorText, Chip, Footer, Header, Input, T } from '../ui/index.tsx';

const REASONS: [ReportReason, string][] = [
  ['wrong_rules', 'Rules are wrong'], ['wrong_location', 'Wrong location'], ['not_a_spot', 'Not a parking spot'],
  ['offensive', 'Offensive'], ['spam', 'Spam'], ['other', 'Something else'],
];

export default function ReportScreen() {
  useScheme();
  const params = useLocalSearchParams<{ spotId?: string; poster?: string }>();
  const spotId = params.spotId ? Number(params.spotId) : undefined;
  const poster = params.poster === '1' && spotId !== undefined; // a driver posted it, not the caller
  const report = useReport();
  const block = useBlock();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');

  function confirmBlock() {
    Alert.alert('Block this poster?', "You won't see spots they post.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: () => block.mutate(spotId!, { onSuccess: () => router.replace('/') }) },
    ]);
  }

  // The form closes the keyboard and the sent state eases in: the swap was a hard cut with the keyboard dropping under it.
  const sentFade = useSwapFade(report.isSuccess, 0);
  useEffect(() => { if (report.isSuccess) Keyboard.dismiss(); }, [report.isSuccess]);

  if (report.isSuccess) {
    return (
      <Animated.View style={{ flex: 1, opacity: sentFade }}>
        <Header onBack={() => router.back()} close title="Report" />
        <View style={{ flex: 1, padding: space(2) }}>
          <T>{"Thanks. We'll review it."}</T>
        </View>
        <Footer><Button label="Done" onPress={() => router.back()} /></Footer>
      </Animated.View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">{/* keeps Send report above the keyboard */}
      <Header onBack={() => router.back()} close title="Report" />
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <T bold>{"What's wrong?"}</T>
        <View style={s.grid}>
          {REASONS.map(([r, label]) => <Chip key={r} label={label} selected={reason === r} outline onPress={() => setReason(r)} style={s.cell} />)}
        </View>
        <Input value={details} onChangeText={setDetails} maxLength={500} multiline placeholder="Details (optional)"
          accessibilityLabel="Details" style={s.input} />
        {poster && (
          <View style={s.block}>
            <T size="sm" color={colors.textMuted}>Blocking hides every spot this person posts, for you only.</T>
            {block.error && <ErrorText>{errorText(block.error)}</ErrorText>}
            <Button kind="secondary" label="Block poster" loading={block.isPending} onPress={confirmBlock} />
          </View>
        )}
      </ScrollView>
      <Footer>
        {report.error && <ErrorText>{errorText(report.error)}</ErrorText>}
        <Button label="Send report" disabled={!reason} loading={report.isPending}
          onPress={() => report.mutate({ spotId, reason: reason!, details: details.trim() })} />
      </Footer>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  body: { padding: space(2), gap: space(1.5) },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1) },
  cell: { flexBasis: '48%', flexGrow: 1, minHeight: 48 }, // two equal columns
  block: { gap: space(1), marginTop: space(1) },
  input: { minHeight: 96, paddingVertical: space(1.5), textAlignVertical: 'top' },
});
