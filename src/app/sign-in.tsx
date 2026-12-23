// Sign in or sign up (first sign-in creates the account): Apple, Google, or email code.
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import * as AppleAuthentication from 'expo-apple-authentication';
import { errorText, sendEmailCode, type SignInWhy, signInWithApple, signInWithPassword, signInWithProvider, verifyEmailCode } from '../features/actions.ts';
import { useSession } from '../queries.ts';
import { colors, radius, space, useScheme } from '../theme.ts';
import { Button, Header, Input, KerbSign, T, ErrorText } from '../ui/index.tsx';

// Google's standard "G" mark (brand guidelines require it on the Google button).
const GOOGLE_G = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>')}`;

// Named after what the driver was doing, so signing in finishes that action instead of reading as a gate.
const WHY: Record<SignInWhy, string> = {
  save: 'Sign in to save this spot. Your saved spots follow you to any phone.',
  post: 'Sign in to post this spot, so other drivers can find it.',
  fix: 'Sign in to update this spot for the next driver.',
};

const isCancel = (e: unknown) => (e as { code?: string } | null)?.code === 'ERR_REQUEST_CANCELED';

export default function SignInScreen() {
  useScheme();
  const { why } = useLocalSearchParams<{ why?: SignInWhy }>();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [password, setPassword] = useState<string | null>(null); // null = field hidden; only the Play review account has one
  const [busy, setBusy] = useState<'google' | 'email' | 'code' | 'apple' | 'password' | null>(null); // which button spins
  const [error, setError] = useState<string | null>(null);

  // Close on any sign-in: Apple, code, or the email link (handled in the root layout, maybe while this screen is open).
  const { session } = useSession();
  useEffect(() => { if (session) router.back(); }, [session]);

  async function run(which: NonNullable<typeof busy>, fn: () => Promise<void>, done?: () => void) {
    setError(null);
    setBusy(which);
    try { await fn(); done?.(); } catch (e) { if (!isCancel(e)) setError(errorText(e)); } finally { setBusy(null); }
  }

  const validEmail = /^\S+@\S+\.\S+$/.test(email.trim());

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <Header onBack={() => router.back()} close title="Sign in" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: space(2), paddingTop: space(1), paddingBottom: space(2), gap: space(1.5) }} keyboardShouldPersistTaps="handled">
        <KerbSign />
        <T color={why && WHY[why] ? colors.text : colors.textMuted}>{(why && WHY[why]) ?? 'Sign in or create an account to post spots, vote and save. Parking timers work without one.'}</T>
        {/* Apple on Android (signInWithProvider('apple')) waits for the Supabase Apple provider. */}
        {Platform.OS === 'ios' && (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={radius.control}
            style={{ height: 52 }}
            onPress={() => { if (!busy) run('apple', signInWithApple); }}
          />
        )}
        <Button kind="secondary" label="Continue with Google"
          icon={<Image source={{ uri: GOOGLE_G }} style={{ width: 20, height: 20 }} accessible={false} />} loading={busy === 'google'} disabled={!!busy}
          onPress={() => run('google', () => signInWithProvider('google'))} />
        {!sent ? (
          <>
            <Input value={email} onChangeText={setEmail} placeholder="Email"
              autoCapitalize="none" autoComplete="email" keyboardType="email-address" accessibilityLabel="Email" />
            {password === null ? (
              <>
                <Button label="Continue with email" kind="secondary" loading={busy === 'email'} disabled={!validEmail || !!busy}
                  onPress={() => run('email', () => sendEmailCode(email.trim()), () => setSent(true))} />
                <Button label="Use a password" kind="secondary" small onPress={() => setPassword('')} />
              </>
            ) : (
              <>
                <Input value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry
                  autoCapitalize="none" autoComplete="password" accessibilityLabel="Password" />
                <Button label="Sign in" loading={busy === 'password'} disabled={!validEmail || !password || !!busy}
                  onPress={() => run('password', () => signInWithPassword(email.trim(), password))} />
              </>
            )}
          </>
        ) : (
          <>
            <T>{`We emailed a sign-in link to ${email.trim()}. Open it on this phone and Thesi signs you in.`}</T>
            {/* The free-tier email has only the link; the code field works once a custom SMTP template adds {{ .Token }}. OTP length is a project setting (6-10); this project sends 8. */}
            <T size="sm" color={colors.textMuted}>Email has a code instead? Enter it here.</T>
            <Input value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} placeholder="12345678" maxLength={10}
              keyboardType="number-pad" autoComplete="one-time-code" accessibilityLabel="Code" />
            <Button label="Sign in" loading={busy === 'code'} disabled={code.length < 6 || !!busy} onPress={() => run('code', () => verifyEmailCode(email.trim(), code))} />
            <Button kind="secondary" label="Use a different email" onPress={() => { setSent(false); setCode(''); }} />
          </>
        )}
        {error && <ErrorText>{error}</ErrorText>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
