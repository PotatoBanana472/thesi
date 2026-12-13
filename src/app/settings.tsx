import { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { deleteAccount, errorText, signOut } from '../features/actions.ts';
import { useMyStats, useSession } from '../queries.ts';
import { colors, radius, space } from '../theme.ts';
import { SymbolView } from 'expo-symbols';
import { Button, Card, ErrorText, Disclaimer, Header, ICONS, OPEN_DATA_CREDIT, T } from '../ui/index.tsx';

// Public app address (not personal).
const FEEDBACK_EMAIL = 'thesi.parking.app@gmail.com';
const FEEDBACK_URL = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent('Thesi beta feedback')}`;

function Row({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.accentTint }]}>
      <T style={{ flex: 1 }}>{label}</T>
      <SymbolView name={ICONS.chevron} size={20} tintColor={colors.textMuted} />
    </Pressable>
  );
}

export default function SettingsScreen() {
  const { session, userId } = useSession();
  const { data: stats } = useMyStats(userId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sign out doesn't navigate: the network signOut can take seconds, and replacing the route afterwards
  // would yank whatever screen the user opened meanwhile. This card re-renders signed-out via useSession.
  async function run(fn: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try { await fn(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  function confirmDelete() {
    Alert.alert('Delete account?', 'Your spots, votes, saved spots and sign photos are deleted. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => run(async () => { await deleteAccount(userId!); router.replace('/'); }) },
    ]);
  }

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} title="Menu" />
      <ScrollView contentContainerStyle={{ gap: space(2), paddingBottom: space(3) }}>
        <Card>
          <Row label="Where I parked" onPress={() => router.push('/parked')} />
          <Row label="Saved spots" onPress={() => router.push('/saved')} />
          <Row label="Send feedback" onPress={() => Linking.openURL(FEEDBACK_URL).catch(() => setError(`Couldn't open your email app. Write to ${FEEDBACK_EMAIL}.`))} />
          <Row label="Credits" onPress={() => router.push('/credits')} />
          <Row label="Privacy policy" onPress={() => Linking.openURL(new URL('privacy/', process.env.EXPO_PUBLIC_SHARE_BASE_URL).href).catch(() => setError("Couldn't open the privacy policy."))} />
        </Card>
        <Card>
          {session ? (
            <>
              {stats && (
                <T bold>{stats.reports === 0 ? 'No reports yet. Tap a street to say how full it is.'
                  : `Your reports: ${stats.reports} · ${stats.confirmed} confirmed by other drivers`}</T>
              )}
              <T size="sm" color={colors.textMuted}>{`Signed in${session.user.email ? ` as ${session.user.email}` : ''}`}</T>
              <Button kind="secondary" label="Sign out" loading={busy} onPress={() => run(signOut)} />
              <Button kind="secondary" label="Delete account" disabled={busy} onPress={confirmDelete} />
            </>
          ) : (
            <>
              <T size="sm" color={colors.textMuted}>Browse without an account. Sign in to post, check in, vote and save.</T>
              <Button label="Sign in" onPress={() => router.push('/sign-in')} />
            </>
          )}
          {error && <ErrorText>{error}</ErrorText>}
        </Card>
        <View style={{ paddingHorizontal: space(2), gap: space(1) }}>
          <Disclaimer text="Thesi is free, with no ads. You don't need an account to look." />
          <Disclaimer text="Spots come from council open data and other drivers. They may be wrong or out of date. Always check the sign." />
          <Disclaimer text={OPEN_DATA_CREDIT} />
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  // Inset tint with soft corners: a full-bleed square looked like a glitch.
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', marginHorizontal: -space(1), paddingHorizontal: space(1), borderRadius: radius.control },
});
