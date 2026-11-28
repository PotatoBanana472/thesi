// Sign in: Apple on iOS, 6-digit email code everywhere.
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import * as AppleAuthentication from 'expo-apple-authentication';
import { errorText, sendEmailCode, signInWithApple, verifyEmailCode } from '../features/actions.ts';
import { colors, font, radius, space } from '../theme.ts';
import { Button, Header, T } from '../ui/index.tsx';

const isCancel = (e: unknown) => (e as { code?: string } | null)?.code === 'ERR_REQUEST_CANCELED';

export default function SignInScreen() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<void>, done?: () => void) {
    setError(null);
    setBusy(true);
    try { await fn(); if (done) done(); else router.back(); } catch (e) { if (!isCancel(e)) setError(errorText(e)); } finally { setBusy(false); }
  }

  const validEmail = /^\S+@\S+\.\S+$/.test(email.trim());

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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
            <TextInput value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={colors.textMuted}
              autoCapitalize="none" autoComplete="email" keyboardType="email-address" accessibilityLabel="Email" style={s.input} />
            <Button label="Email me a code" kind={Platform.OS === 'ios' ? 'secondary' : 'primary'} loading={busy} disabled={!validEmail}
              onPress={() => run(() => sendEmailCode(email.trim()), () => setSent(true))} />
          </>
        ) : (
          <>
            <T>{`Enter the 6-digit code sent to ${email.trim()}.`}</T>
            <TextInput value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} placeholder="123456" maxLength={6}
              placeholderTextColor={colors.textMuted} keyboardType="number-pad" autoComplete="one-time-code"
              accessibilityLabel="Code" style={s.input} />
            <Button label="Sign in" loading={busy} disabled={code.length !== 6} onPress={() => run(() => verifyEmailCode(email.trim(), code))} />
            <Button kind="secondary" label="Use a different email" onPress={() => { setSent(false); setCode(''); }} />
          </>
        )}
        {error && <T size="sm" color={colors.signNo}>{error}</T>}
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  input: {
    minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: radius.control, paddingHorizontal: space(1.5),
    fontSize: font.md, color: colors.text, backgroundColor: colors.surface,
  },
});
