import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { Banner, Button, Field, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { API_URL, ApiError, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const FEATURES: { icon: IconName; text: string }[] = [
  { icon: 'pay', text: 'Move money and pay suppliers' },
  { icon: 'budgets', text: 'Budgets, goals and bills' },
  { icon: 'card', text: 'Freeze cards and set limits' },
  { icon: 'assistant', text: 'Ask FinMind AI about your money' },
];

export default function Login() {
  const c = useTheme();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim().toLowerCase(), password);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 401 ? 'That email and password don’t match an account.' : errorText(e));
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.column}>
            <View style={[styles.logo, { backgroundColor: c.primary }]}>
              <Icon name="bank" size={30} color={c.onPrimary} />
            </View>
            <View style={{ gap: 6 }}>
              <T variant="largeTitle">FinMind</T>
              <T variant="body" tone="secondary">
                Business banking, made intelligent.
              </T>
            </View>

            <View style={{ gap: Spacing.four }}>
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
                autoComplete="password"
                textContentType="password"
                placeholder="Your password"
                returnKeyType="go"
                onSubmitEditing={submit}
              />
              {error ? <Banner text={error} /> : null}
              <Button title="Sign in" onPress={submit} loading={busy} />
            </View>

            <View style={{ gap: Spacing.three, marginTop: Spacing.four }}>
              {FEATURES.map((f) => (
                <View key={f.text} style={styles.feature}>
                  <Icon name={f.icon} size={17} color={c.primary} />
                  <T variant="callout" tone="secondary">
                    {f.text}
                  </T>
                </View>
              ))}
            </View>

            <T variant="caption" tone="tertiary" style={{ marginTop: Spacing.six }}>
              New to FinMind? Create your business account on the FinMind website, then sign in here. Server: {API_URL}
            </T>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: 'center', padding: Spacing.six },
  column: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: Spacing.six },
  logo: { width: 60, height: 60, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  feature: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});
