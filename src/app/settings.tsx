import { useState } from 'react';
import { Alert, DevSettings, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as Updates from 'expo-updates';
import 'expo-sqlite/localStorage/install';
import { deleteAccount, errorText, signOut } from '../features/actions.ts';
import { useMyStats, useSession } from '../queries.ts';
import { colors, radius, space, themePref } from '../theme.ts';
import { isClock24 } from '../rules.ts';

import { SymbolView } from 'expo-symbols';
import { Button, Card, Chip, ErrorText, Disclaimer, Footer, Header, ICONS, OPEN_DATA_CREDIT, T } from '../ui/index.tsx';

// Public app address (not personal).
const FEEDBACK_EMAIL = 'thesi.parking.app@gmail.com';
// Credits are opt-in: only a name written on this line gets listed.
const FEEDBACK_URL = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent('Thesi beta feedback')}&body=${encodeURIComponent('\n\n\nName for Credits (optional, leave blank to stay off the list): ')}`;

function Row({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.accentTint }]}>
      <T style={{ flex: 1 }}>{label}</T>
      <SymbolView name={ICONS.chevron} size={20} tintColor={colors.textMuted} />
    </Pressable>
  );
}

const APPEARANCE = [{ label: 'System', value: null }, { label: 'Light', value: 'light' }, { label: 'Dark', value: 'dark' }] as const;
const clock24 = isClock24(); // set at launch; choosing reloads the JS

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

  // theme.ts and _layout read these once at launch, so restart the JS to apply them (map pins are memoised too).
  async function setAppearance(value: 'light' | 'dark' | null) {
    if (value === themePref) return;
    if (value) localStorage.setItem('theme', value); else localStorage.removeItem('theme');
    await reload();
  }

  async function setClock(on: boolean) {
    if (on === clock24) return;
    if (on) localStorage.setItem('clock', '24'); else localStorage.removeItem('clock');
    await reload();
  }

  async function reload() {
    try {
      if (__DEV__) DevSettings.reload(); else await Updates.reloadAsync();
    } catch {
      setError('Close and reopen Thesi to apply the change.');
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} title="Menu" />
      <ScrollView contentContainerStyle={{ gap: space(2), paddingBottom: space(1) }}>
        <Card style={{ gap: 0 }}>
          <Row label="Where I parked" onPress={() => router.push('/parked')} />
          <Row label="Saved spots" onPress={() => router.push('/saved')} />
          <Row label="Proof of parking" onPress={() => router.push('/proof')} />
          <Row label="Send feedback" onPress={() => Linking.openURL(FEEDBACK_URL).catch(() => setError(`Couldn't open your email app. Write to ${FEEDBACK_EMAIL}.`))} />
          <Row label="Credits" onPress={() => router.push('/credits')} />
          <Row label="Privacy policy" onPress={() => Linking.openURL(new URL('privacy/', process.env.EXPO_PUBLIC_SHARE_BASE_URL).href).catch(() => setError("Couldn't open the privacy policy."))} />
        </Card>
        <Card>
          <View style={s.pref}>
            <T bold style={s.prefLabel}>Theme</T>
            {APPEARANCE.map((o) => <Chip key={o.label} label={o.label} outline selected={o.value === themePref} onPress={() => setAppearance(o.value)} />)}
          </View>
          <View style={s.pref}>
            <T bold style={s.prefLabel}>Clock</T>
            <Chip label="12-hour" outline selected={!clock24} onPress={() => setClock(false)} />
            <Chip label="24-hour" outline selected={clock24} onPress={() => setClock(true)} />
          </View>
        </Card>
        <View style={{ paddingHorizontal: space(2), gap: space(1) }}>
          <Disclaimer text="Spots come from council open data and other drivers. They may be wrong or out of date. Always check the sign." />
          <Disclaimer text={OPEN_DATA_CREDIT} />
        </View>
        {session && (
          <Pressable accessibilityRole="button" accessibilityLabel="Delete account" disabled={busy} onPress={confirmDelete}
            style={({ pressed }) => [s.danger, { opacity: busy ? 0.4 : pressed ? 0.6 : 1 }]}>
            <T bold color={colors.signNo}>Delete account</T>
          </Pressable>
        )}
      </ScrollView>
      <Footer>
        {session ? (
          <>
            {stats && (
              <T bold>{stats.reports === 0 ? 'No reports yet. Tap a street to say how full it is.'
                : `Your reports: ${stats.reports} · ${stats.confirmed} confirmed by other drivers`}</T>
            )}
            <T size="sm" color={colors.textMuted}>{`Signed in${session.user.email ? ` as ${session.user.email}` : ''}`}</T>
            {error && <ErrorText>{error}</ErrorText>}
            <Button kind="secondary" label="Sign out" loading={busy} onPress={() => run(signOut)} />
          </>
        ) : (
          <>
            <T size="sm" color={colors.textMuted}>Park, set reminders and browse without an account. Sign in to post, vote and save.</T>
            {error && <ErrorText>{error}</ErrorText>}
            <Button label="Sign in" onPress={() => router.push('/sign-in')} />
          </>
        )}
      </Footer>
    </View>
  );
}

const s = StyleSheet.create({
  // Inset tint with soft corners: a full-bleed square looked like a glitch.
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', marginHorizontal: -space(1), paddingHorizontal: space(1), borderRadius: radius.control },
  pref: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space(1) }, // wraps at large font sizes
  prefLabel: { width: space(8) },
  danger: { minHeight: 48, marginTop: space(3), alignItems: 'center', justifyContent: 'center' }, // far from Sign out, away from the thumb's rest zone
});
