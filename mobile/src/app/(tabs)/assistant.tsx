import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Ambient, Glass } from '@/components/glass';
import { Icon } from '@/components/icon';
import { Orb, PressScale, Rise, TypingDots } from '@/components/motion';
import { Banner, T } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api, errorText } from '@/lib/api';
import type { AssistantReply, Provenance } from '@/lib/types';

interface Message {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  provenance?: Provenance | null;
}

/** Short source labels: never "from your data" unless FinMind data was checked. */
const SOURCE_LABEL: Record<Provenance['type'], string> = {
  verified_data: 'Verified business data',
  deterministic_fallback: 'Verified business data',
  ai_explanation: 'AI explanation of verified business data',
  web_verified: 'Web verified',
  unverified_model: 'Unverified model response',
  local_model: 'Private local response',
  policy: 'Policy response',
  unable_to_verify: 'Could not verify',
};

const SUGGESTIONS = ['What is my balance?', 'How much did I spend this month?', 'What are my biggest expenses?', 'How long will my cash last?'];

export default function Assistant() {
  const c = useTheme();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [webSearch, setWebSearch] = useState(true);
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
      const r = await api.post<AssistantReply>('/assistant/chat', {
        message,
        privacy_sensitive: privacy,
        input_mode: 'text',
        web_search: privacy || !webSearch ? false : null,
      });
      setMessages((m) => [...m, { id: nextId.current++, role: 'assistant', text: r.response, provenance: r.provenance }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
      <Ambient />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }} keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}>
        <View style={[styles.column, { flexShrink: 0 }]}>
          <View style={styles.header}>
            <View>
              <T variant="largeTitle">Assistant</T>
              <T variant="callout" tone="secondary">
                Ask about your accounts and spending
              </T>
            </View>
          </View>
          <Glass radius={Radius.lg} style={styles.privacy}>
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
          </Glass>
          <Glass radius={Radius.lg} style={[styles.privacy, { marginTop: Spacing.two, opacity: privacy ? 0.5 : 1 }]}>
            <Icon name="globe" size={16} color={webSearch && !privacy ? c.primary : c.textSecondary} />
            <View style={{ flex: 1 }}>
              <T variant="callout" style={{ fontWeight: '500' }}>
                Web search
              </T>
              <T variant="footnote" tone="secondary">
                {privacy ? 'Off in Private mode.' : webSearch ? 'Checks current information online, with sources.' : 'Current information is not checked online.'}
              </T>
            </View>
            <Switch accessibilityLabel="Web search" value={webSearch && !privacy} disabled={privacy} onValueChange={setWebSearch} trackColor={{ true: c.primary, false: c.dark ? '#39393d' : '#e9e9ea' }} thumbColor="#fff" />
          </Glass>
        </View>

        <ScrollView
          ref={scroller}
          style={{ flex: 1 }}
          contentContainerStyle={[styles.column, { paddingVertical: Spacing.four, gap: Spacing.three }]}
          onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled">
          {messages.length === 0 ? (
            <View style={{ gap: Spacing.three, paddingTop: Spacing.four }}>
              <Rise>
                <Orb size={84} />
              </Rise>
              <Rise index={1}>
                <T variant="title" style={{ textAlign: 'center' }}>
                  How can I help?
                </T>
                <T variant="footnote" tone="secondary" style={{ textAlign: 'center', marginTop: 4 }}>
                  Answers say where they came from.
                </T>
              </Rise>
              <View style={{ gap: Spacing.two, marginTop: Spacing.two }}>
                {SUGGESTIONS.map((s, i) => (
                  <Rise key={s} index={i + 2}>
                    <PressScale accessibilityRole="button" onPress={() => ask(s)} scaleTo={0.97}>
                      <Glass radius={Radius.lg} style={styles.suggestion}>
                        <Icon name="assistant" size={14} color={c.primary} />
                        <T variant="callout" style={{ flex: 1 }}>
                          {s}
                        </T>
                        <Icon name="chevron" size={12} color={c.textTertiary} />
                      </Glass>
                    </PressScale>
                  </Rise>
                ))}
              </View>
            </View>
          ) : (
            messages.map((m) => (
              <Rise key={m.id} style={{ alignItems: m.role === 'user' ? 'flex-end' : 'flex-start', gap: 4 }}>
                {m.role === 'user' ? (
                  <Glass radius={20} tint={c.primary} style={styles.bubble}>
                    <T style={{ color: '#ffffff' }}>{m.text}</T>
                  </Glass>
                ) : (
                  <Glass radius={20} style={styles.bubble}>
                    <T>{m.text}</T>
                  </Glass>
                )}
                {m.provenance ? <Sources p={m.provenance} /> : null}
              </Rise>
            ))
          )}
          {busy ? (
            <Rise style={{ alignItems: 'flex-start', gap: 4 }}>
              <Glass radius={20}>
                <TypingDots />
              </Glass>
              <T variant="caption" tone="tertiary" style={{ paddingHorizontal: 4 }}>
                {privacy ? 'Working locally…' : 'Checking your data…'}
              </T>
            </Rise>
          ) : null}
          {error ? <Banner text={error} /> : null}
        </ScrollView>

        <View style={styles.composerWrap}>
          <Glass radius={26} style={styles.composer}>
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
            <PressScale
              accessibilityRole="button"
              accessibilityLabel="Send"
              disabled={!input.trim() || busy}
              onPress={() => ask(input)}
              scaleTo={0.85}
              style={{ opacity: !input.trim() || busy ? 0.4 : 1 }}>
              <Glass radius={19} tint={c.primary} style={styles.send}>
                <Icon name="send" size={16} color="#ffffff" />
              </Glass>
            </PressScale>
          </Glass>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.five },
  header: { paddingTop: Spacing.four, paddingBottom: Spacing.three },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.four, paddingVertical: 14 },
  bubble: { maxWidth: '86%', paddingHorizontal: 15, paddingVertical: 10 },
  composerWrap: { paddingHorizontal: Spacing.four, paddingVertical: Spacing.two },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    paddingLeft: Spacing.four,
    paddingRight: 5,
    paddingVertical: 5,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  input: { flex: 1, fontSize: 16, maxHeight: 120, paddingVertical: 8 },
  send: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
});

function Sources({ p }: { p: Provenance }) {
  const caution = p.type === 'unverified_model' || p.type === 'unable_to_verify';
  return (
    <View style={{ gap: 4, paddingHorizontal: 4, maxWidth: '92%' }}>
      <T variant="caption" tone={caution ? 'warning' : p.type === 'policy' ? 'tertiary' : 'accent'}>
        {SOURCE_LABEL[p.type] ?? p.label}
      </T>
      {p.verified.length ? (
        <T variant="caption" tone="tertiary">
          Checked in FinMind: {p.verified.join(' · ')}
        </T>
      ) : null}
      {p.citations.map((c) => (
        <Pressable key={`${c.index}-${c.url}`} accessibilityRole="link" onPress={() => Linking.openURL(c.url)}>
          <T variant="caption" tone="accent">
            [{c.index}] {c.title}
            {c.published_date ? ` · ${c.published_date}` : ''}
          </T>
        </Pressable>
      ))}
      {p.notes.map((n) => (
        <T key={n} variant="caption" tone="warning">
          {n}
        </T>
      ))}
    </View>
  );
}
