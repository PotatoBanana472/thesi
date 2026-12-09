// Sign in: Apple on iOS, email code everywhere.
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { router } from 'expo-router';
import * as AppleAuthentication from 'expo-apple-authentication';
import { errorText, sendEmailCode, signInWithApple, verifyEmailCode } from '../features/actions.ts';
import { useSession } from '../queries.ts';
import { colors, radius, space } from '../theme.ts';
import { Button, Header, Input, T, ErrorText } from '../ui/index.tsx';

const isCancel = (e: unknown) => (e as { code?: string } | null)?.code === 'ERR_REQUEST_CANCELED';

export default function SignInScreen() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Close on any sign-in: Apple, code, or the email link (handled in the root layout, maybe while this screen is open).
  const { session } = useSession();
  useEffect(() => { if (session) router.back(); }, [session]);

  async function run(fn: () => Promise<void>, done?: () => void) {
    setError(null);
    setBusy(true);
    try { await fn(); done?.(); } catch (e) { if (!isCancel(e)) setError(errorText(e)); } finally { setBusy(false); }
  }

  const validEmail = /^\S+@\S+\.\S+$/.test(email.trim());

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <Header onBack={() => router.back()} close title="Sign in" />
      <View style={{ padding: space(2), gap: space(2) }}>
        <T color={colors.textMuted}>Sign in to post spots, check in, vote and save.</T>
        {Platform.OS === 'ios' && (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={radius.button}
            style={{ height: 48 }}
            onPress={() => run(signInWithApple)}
          />
        )}
        {!sent ? (
          <>
            <Input value={email} onChangeText={setEmail} placeholder="Email"
              autoCapitalize="none" autoComplete="email" keyboardType="email-address" accessibilityLabel="Email" />
            <Button label="Email me a sign-in link" kind={Platform.OS === 'ios' ? 'secondary' : 'primary'} loading={busy} disabled={!validEmail}
              onPress={() => run(() => sendEmailCode(email.trim()), () => setSent(true))} />
          </>
        ) : (
          <>
            <T>{`We emailed a sign-in link to ${email.trim()}. Open it on this phone and Thesi signs you in.`}</T>
            {/* The free-tier email has only the link; the code field works once a custom SMTP template adds {{ .Token }}. OTP length is a project setting (6-10); this project sends 8. */}
            <T size="sm" color={colors.textMuted}>Email has a code instead? Enter it here.</T>
            <Input value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} placeholder="12345678" maxLength={10}
              keyboardType="number-pad" autoComplete="one-time-code" accessibilityLabel="Code" />
            <Button label="Sign in" loading={busy} disabled={code.length < 6} onPress={() => run(() => verifyEmailCode(email.trim(), code))} />
            <Button kind="secondary" label="Use a different email" onPress={() => { setSent(false); setCode(''); }} />
          </>
        )}
        {error && <ErrorText>{error}</ErrorText>}
      </View>
    </KeyboardAvoidingView>
  );
}
