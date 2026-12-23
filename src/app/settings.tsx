import { useState } from 'react';
import { Alert, Appearance, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import 'expo-sqlite/localStorage/install';
import { deleteAccount, errorText, signOut } from '../features/actions.ts';
import { confirmedLine, progressLine } from '../milestones.ts';
import { useMyStats, useSession } from '../queries.ts';
import { colors, radius, space, readPref, useScheme } from '../theme.ts';
import { isClock24, setClock24 } from '../rules.ts';

import { SymbolView } from 'expo-symbols';
import { Button, Card, ErrorText, Disclaimer, Footer, Header, ICONS, MilestoneBays, Segmented, T } from '../ui/index.tsx';

// Public app address (not personal).
const FEEDBACK_EMAIL = 'thesi.parking.app@gmail.com';
// Credits are opt-in: only a name written on this line gets listed.
const FEEDBACK_URL = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent('Thesi beta feedback')}&body=${encodeURIComponent('\n\n\nName for Credits (optional, leave blank to stay off the list): ')}`;

function Row({ icon, label, onPress }: { icon: keyof typeof ICONS; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.pressed }]}>
      <SymbolView name={ICONS[icon]} size={22} tintColor={colors.accentInk} />
      <T style={{ flex: 1 }}>{label}</T>
    </Pressable>
  );
}

const APPEARANCE = [{ label: 'System', value: null }, { label: 'Light', value: 'light' }, { label: 'Dark', value: 'dark' }] as const;
const CLOCK = [{ label: '12-hour', value: '12' }, { label: '24-hour', value: '24' }];

export default function SettingsScreen() {
  useScheme();
  const { session, userId } = useSession();
  const { data: stats } = useMyStats(userId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pref, setPref] = useState(readPref);
  const [clock24, setClock] = useState(isClock24);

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

  function chooseAppearance(value: 'light' | 'dark' | null) {
    if (value) localStorage.setItem('theme', value); else localStorage.removeItem('theme');
    Appearance.setColorScheme(value ?? 'unspecified'); // theme.ts hears the change and recolours the app
    setPref(value);
  }

  function chooseClock(on: boolean) {
    if (on) localStorage.setItem('clock', '24'); else localStorage.removeItem('clock');
    setClock24(on);
    setClock(on);
  }

  return (
    <View style={{ flex: 1 }}>
      <Header onBack={() => router.back()} title="Menu" />
      <ScrollView contentContainerStyle={{ gap: space(1.5), paddingBottom: space(1) }}>
        <Card style={s.grid}>
          <Row icon="car" label="Where I parked" onPress={() => router.push('/parked')} />
          <Row icon="bookmark" label="Saved spots" onPress={() => router.push('/saved')} />
          <Row icon="street" label="Your spots" onPress={() => router.push('/your-spots')} />
          <Row icon="camera" label="Proof of parking" onPress={() => router.push('/proof')} />
          <Row icon="mail" label="Send feedback" onPress={() => Linking.openURL(FEEDBACK_URL).catch(() => setError(`Couldn't open your email app. Write to ${FEEDBACK_EMAIL}.`))} />
          <Row icon="info" label="Credits" onPress={() => router.push('/credits')} />
          <Row icon="lock" label="Privacy policy" onPress={() => Linking.openURL(new URL('privacy/', process.env.EXPO_PUBLIC_SHARE_BASE_URL).href).catch(() => setError("Couldn't open the privacy policy."))} />
        </Card>
        <Card>
          <View style={s.pref}>
            <T type="label" style={s.prefLabel}>Theme</T>
            <Segmented equal options={APPEARANCE} value={pref} onChange={chooseAppearance} />
          </View>
          <View style={s.pref}>
            <T type="label" style={s.prefLabel}>Clock</T>
            <Segmented equal options={CLOCK} value={clock24 ? '24' : '12'} onChange={(v) => chooseClock(v === '24')} />
          </View>
        </Card>
        {session && stats && (
          <View style={{ paddingHorizontal: space(2), gap: space(1) }}>
            <T bold>{stats.reports === 0 ? 'No reports yet. Say how full a street is, or post a spot.' : progressLine(stats.reports)}</T>
            <MilestoneBays reports={stats.reports} />
            {stats.reports === 0
              ? <Button small kind="secondary" label="Post a spot" onPress={() => router.push('/post')} />
              : <T size="sm" color={colors.textMuted}>{confirmedLine(stats.confirmed)}</T>}
          </View>
        )}
        <View style={{ paddingHorizontal: space(2), gap: space(1) }}>
          <Disclaimer text="Spots come from council open data and other drivers. They may be wrong or out of date. Always check the sign." />
        </View>
        {session && (
          <Button kind="destructive" label="Delete account" disabled={busy} onPress={confirmDelete} style={s.danger} />
        )}
      </ScrollView>
      <Footer>
        {session ? (
          <>
            {error && <ErrorText>{error}</ErrorText>}
            <View style={s.account}>
              <T size="sm" color={colors.textMuted} style={{ flex: 1 }}>{`Signed in${session.user.email ? ` as ${session.user.email}` : ''}`}</T>
              <Button small kind="quiet" label="Sign out" loading={busy} onPress={() => run(signOut)} />
            </View>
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
  // Two columns. Inset tint with soft corners: a full-bleed square looked like a glitch.
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 0, paddingVertical: space(0.5), paddingHorizontal: 0, marginHorizontal: space(2) },
  row: { width: '50%', minHeight: 48, paddingVertical: space(0.5), flexDirection: 'row', alignItems: 'center', gap: space(0.75), paddingHorizontal: space(0.5), borderRadius: radius.control },
  account: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  pref: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  prefLabel: { width: space(8) }, // fixed, so both controls start and end on the same edges
  danger: { marginTop: space(1) }, // far from Sign out, away from the thumb's rest zone
});
