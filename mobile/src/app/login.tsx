import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Ambient, Glass } from '@/components/glass';
import { Icon, type IconName } from '@/components/icon';
import { Particles, Rise } from '@/components/motion';
import { Banner, Button, Card, Field, Segmented, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { API_URL, ApiError, errorText } from '@/lib/api';
import { useAuth, type CodeChallenge } from '@/lib/auth';

const FEATURES: { icon: IconName; text: string }[] = [
  { icon: 'cash', text: 'Record money in and out in seconds' },
  { icon: 'budgets', text: 'Budgets, goals and bills' },
  { icon: 'pay', text: 'Charts of where your money goes' },
  { icon: 'assistant', text: 'Ask FinMind AI about your money' },
];

type Mode = 'signin' | 'signup';

export default function Login() {
  const c = useTheme();
  const { signIn, signUp, verifyCode, resendCode } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [business, setBusiness] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [challenge, setChallenge] = useState<CodeChallenge | null>(null);
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const signingUp = mode === 'signup';

  // Count down until another code may be sent.
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const askForCode = (next: CodeChallenge) => {
    setChallenge(next);
    setCode('');
    setWait(next.resend_in);
    setBusy(false);
  };

  const confirm = async () => {
    if (!challenge) return;
    const digits = code.replace(/\D/g, '');
    if (digits.length !== 6) {
      setError('Enter the 6-digit code from the email.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await verifyCode(challenge.challenge_id, digits);
    } catch (e) {
      // An expired or used-up code means starting again from the password.
      if (e instanceof ApiError && (e.status === 410 || e.status === 429) && /Sign in again/.test(e.message)) {
        setChallenge(null);
        setPassword('');
      }
      setError(errorText(e));
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!challenge || wait > 0) return;
    setError(null);
    setNotice(null);
    try {
      const next = await resendCode(challenge.challenge_id);
      askForCode(next);
      setNotice(`A new code is on its way to ${next.email_hint}.`);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const submit = async () => {
    if (signingUp && !business.trim()) {
      setError('Enter your business or your own name.');
      return;
    }
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    if (signingUp && password.length < 8) {
      setError('Use a password of at least 8 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = signingUp
        ? await signUp(email.trim().toLowerCase(), password, business.trim())
        : await signIn(email.trim().toLowerCase(), password);
      if (next) {
        setNotice(null);
        askForCode(next);
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setError('That email and password don’t match an account.');
      else if (e instanceof ApiError && e.status === 422) setError('Check the email address and use a password of at least 8 characters.');
      else setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <Ambient />
      <Particles />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.column}>
            <Rise>
              <Glass radius={20} tint={c.primary} style={styles.logo}>
                <Icon name="bank" size={30} color="#ffffff" />
              </Glass>
            </Rise>
            <Rise index={1} style={{ gap: 6 }}>
              <T variant="largeTitle">FinMind</T>
              <T variant="body" tone="secondary">
                Your business money, tracked and explained.
              </T>
            </Rise>

            <Rise index={2}>
            {challenge ? (
              <Card style={{ gap: Spacing.four }}>
                <View style={{ gap: 4 }}>
                  <T variant="headline">{challenge.purpose === 'signup' ? 'Confirm your email' : 'Check your email'}</T>
                  <T tone="secondary">
                    We sent a 6-digit code to {challenge.email_hint}. It expires in {Math.round(challenge.expires_in / 60)} minutes.
                  </T>
                </View>
                <Field
                  label="Code"
                  value={code}
                  onChangeText={(t) => setCode(t.replace(/[^0-9]/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  placeholder="123456"
                  maxLength={6}
                  returnKeyType="go"
                  onSubmitEditing={confirm}
                />
                {notice ? <T variant="footnote" tone="secondary">{notice}</T> : null}
                {error ? <Banner text={error} /> : null}
                <Button title={challenge.purpose === 'signup' ? 'Confirm and continue' : 'Sign in'} onPress={confirm} loading={busy} />
                <Button
                  title={wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
                  variant="plain"
                  onPress={resend}
                  disabled={wait > 0 || busy}
                />
                <Button
                  title="Use a different account"
                  variant="plain"
                  onPress={() => {
                    setChallenge(null);
                    setCode('');
                    setError(null);
                    setNotice(null);
                  }}
                  disabled={busy}
                />
              </Card>
            ) : (
            <Card style={{ gap: Spacing.four }}>
              <Segmented<Mode>
                value={mode}
                onChange={(m) => {
                  setMode(m);
                  setError(null);
                }}
                options={[
                  { value: 'signin', label: 'Sign in' },
                  { value: 'signup', label: 'Create account' },
                ]}
              />
              {signingUp ? (
                <Field
                  label="Business name"
                  value={business}
                  onChangeText={setBusiness}
                  autoCapitalize="words"
                  autoComplete="organization"
                  textContentType="organizationName"
                  placeholder="e.g. Aisha’s Bakery"
                  returnKeyType="next"
                />
              ) : null}
              <Field
                label="Email"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="username"
                placeholder="you@company.com"
                returnKeyType="next"
              />
              <Field
                label="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete={signingUp ? 'new-password' : 'password'}
                textContentType={signingUp ? 'newPassword' : 'password'}
                placeholder={signingUp ? 'At least 8 characters' : 'Your password'}
                returnKeyType="go"
                onSubmitEditing={submit}
              />
              {error ? <Banner text={error} /> : null}
              <Button title={signingUp ? 'Create account' : 'Continue'} onPress={submit} loading={busy} />
            </Card>
            )}
            </Rise>

            <View style={{ gap: Spacing.three, marginTop: Spacing.two }}>
              {FEATURES.map((f, i) => (
                <Rise key={f.text} index={i + 3} style={styles.feature}>
                  <Glass radius={14} style={styles.featureIcon}>
                    <Icon name={f.icon} size={15} color={c.primary} />
                  </Glass>
                  <T variant="callout" tone="secondary">
                    {f.text}
                  </T>
                </Rise>
              ))}
            </View>

            <Rise index={7}>
              <T variant="caption" tone="tertiary">
                FinMind keeps track of the money you record. It is not a bank and never moves real money.
                {__DEV__ ? ` Server: ${API_URL}` : ''}
              </T>
            </Rise>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: 'center', padding: Spacing.six },
  column: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: Spacing.six },
  logo: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  featureIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  feature: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});
