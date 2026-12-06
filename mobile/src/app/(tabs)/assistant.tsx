import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Banner, T } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api, errorText } from '@/lib/api';
import type { AssistantReply } from '@/lib/types';

interface Message {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  note?: string;
}

const SUGGESTIONS = ['What is my balance?', 'How much did I spend this month?', 'What are my biggest expenses?', 'How long will my cash last?'];

export default function Assistant() {
  const c = useTheme();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(1);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);

  const ask = async (text: string) => {
    const message = text.trim();
    if (!message || busy) return;
    setError(null);
    setInput('');
    setMessages((m) => [...m, { id: nextId.current++, role: 'user', text: message }]);
    setBusy(true);
    try {
      const r = await api.post<AssistantReply>('/assistant/chat', { message, privacy_sensitive: privacy, input_mode: 'text' });
      const note = r.refused ? 'Declined' : r.grounded ? `From your data · ${r.provider}` : r.provider;
      setMessages((m) => [...m, { id: nextId.current++, role: 'assistant', text: r.response, note }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.canvas }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }} keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}>
        <View style={styles.column}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <T variant="largeTitle">Assistant</T>
              <T variant="callout" tone="secondary">
                Ask about your accounts and spending
              </T>
            </View>
          </View>
          <View style={[styles.privacy, { backgroundColor: c.surface, borderColor: c.line }]}>
            <Icon name="lock" size={16} color={privacy ? c.primary : c.textSecondary} />
            <View style={{ flex: 1 }}>
              <T variant="callout" style={{ fontWeight: '500' }}>
                Private mode
              </T>
              <T variant="footnote" tone="secondary">
                {privacy ? 'Answers are made on the FinMind server only; nothing goes to a cloud AI.' : 'Turn on for sensitive questions.'}
              </T>
            </View>
            <Switch accessibilityLabel="Private mode" value={privacy} onValueChange={setPrivacy} trackColor={{ true: c.primary, false: c.dark ? '#39393d' : '#e9e9ea' }} thumbColor="#fff" />
          </View>
        </View>

        <ScrollView
          ref={scroller}
          style={{ flex: 1 }}
          contentContainerStyle={[styles.column, { paddingVertical: Spacing.four, gap: Spacing.three }]}
          onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled">
          {messages.length === 0 ? (
            <View style={{ gap: Spacing.three, paddingTop: Spacing.six }}>
              <View style={[styles.orb, { backgroundColor: c.primarySoft }]}>
                <Icon name="assistant" size={28} color={c.primary} />
              </View>
              <T variant="headline" style={{ textAlign: 'center' }}>
                How can I help?
              </T>
              <View style={{ gap: Spacing.two, marginTop: Spacing.two }}>
                {SUGGESTIONS.map((s) => (
                  <Pressable key={s} accessibilityRole="button" onPress={() => ask(s)} style={({ pressed }) => [styles.suggestion, { backgroundColor: c.surface, borderColor: c.line, opacity: pressed ? 0.6 : 1 }]}>
                    <T variant="callout">{s}</T>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : (
            messages.map((m) => (
              <View key={m.id} style={{ alignItems: m.role === 'user' ? 'flex-end' : 'flex-start', gap: 4 }}>
                <View style={[styles.bubble, m.role === 'user' ? { backgroundColor: c.primary } : { backgroundColor: c.surface, borderColor: c.line, borderWidth: StyleSheet.hairlineWidth }]}>
                  <T tone={m.role === 'user' ? 'onPrimary' : 'primary'}>{m.text}</T>
                </View>
                {m.note ? (
                  <T variant="caption" tone="tertiary" style={{ paddingHorizontal: 4 }}>
                    {m.note}
                  </T>
                ) : null}
              </View>
            ))
          )}
          {busy ? (
            <T variant="footnote" tone="secondary">
              {privacy ? 'Working locally…' : 'Checking your data…'}
            </T>
          ) : null}
          {error ? <Banner text={error} /> : null}
        </ScrollView>

        <View style={[styles.composerWrap, { borderTopColor: c.line, backgroundColor: c.canvas }]}>
          <View style={[styles.composer, { backgroundColor: c.surface, borderColor: c.line }]}>
            <TextInput
              accessibilityLabel="Message FinMind AI"
              value={input}
              onChangeText={setInput}
              placeholder="Ask FinMind AI"
              placeholderTextColor={c.textTertiary}
              style={[styles.input, { color: c.text }]}
              multiline
              maxLength={2000}
              onSubmitEditing={() => ask(input)}
              submitBehavior="submit"
              returnKeyType="send"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send"
              disabled={!input.trim() || busy}
              onPress={() => ask(input)}
              style={[styles.send, { backgroundColor: c.primary, opacity: !input.trim() || busy ? 0.4 : 1 }]}>
              <Icon name="send" size={16} color={c.onPrimary} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.five },
  header: { paddingTop: Spacing.four, paddingBottom: Spacing.three },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderRadius: Radius.md, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three },
  orb: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  suggestion: { borderRadius: Radius.md, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.four, paddingVertical: 13 },
  bubble: { maxWidth: '86%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  composerWrap: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.four, paddingVertical: Spacing.two },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 22,
    paddingLeft: Spacing.four,
    paddingRight: 5,
    paddingVertical: 5,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  input: { flex: 1, fontSize: 16, maxHeight: 120, paddingVertical: 8 },
  send: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
