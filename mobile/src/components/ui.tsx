/** FinMind building blocks: plain surfaces, system font, one blue accent. */
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon, type IconName } from './icon';

// ---------------------------------------------------------------- text

type Variant = 'largeTitle' | 'title' | 'headline' | 'body' | 'callout' | 'footnote' | 'caption' | 'figure';

const VARIANTS: Record<Variant, TextStyle> = {
  largeTitle: { fontSize: 32, lineHeight: 38, fontWeight: '700', letterSpacing: -0.6 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontSize: 16, lineHeight: 22 },
  callout: { fontSize: 15, lineHeight: 20 },
  footnote: { fontSize: 13, lineHeight: 18 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  figure: { fontSize: 36, lineHeight: 42, fontWeight: '700', letterSpacing: -1, fontVariant: ['tabular-nums'] },
};

export function T({
  variant = 'body',
  tone = 'primary',
  style,
  children,
  numberOfLines,
  adjustsFontSizeToFit,
}: {
  variant?: Variant;
  tone?: 'primary' | 'secondary' | 'tertiary' | 'accent' | 'positive' | 'negative' | 'warning' | 'onPrimary';
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  numberOfLines?: number;
  adjustsFontSizeToFit?: boolean;
}) {
  const c = useTheme();
  const color = {
    primary: c.text,
    secondary: c.textSecondary,
    tertiary: c.textTertiary,
    accent: c.primary,
    positive: c.positive,
    negative: c.negative,
    warning: c.warning,
    onPrimary: c.onPrimary,
  }[tone];
  return (
    <Text numberOfLines={numberOfLines} adjustsFontSizeToFit={adjustsFontSizeToFit} style={[VARIANTS[variant], { color }, style]}>
      {children}
    </Text>
  );
}

// ---------------------------------------------------------------- layout

/** Scrollable page with a large title, pull-to-refresh and safe areas. */
export function Screen({
  title,
  subtitle,
  right,
  children,
  onRefresh,
  scroll = true,
  edges = ['top'],
}: {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  onRefresh?: () => Promise<void>;
  scroll?: boolean;
  edges?: ('top' | 'bottom')[];
}) {
  const c = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  const header = title ? (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        <T variant="largeTitle">{title}</T>
        {subtitle ? (
          <T variant="callout" tone="secondary" style={{ marginTop: 2 }}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {right}
    </View>
  ) : null;

  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: c.canvas }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                tintColor={c.primary}
                onRefresh={async () => {
                  setRefreshing(true);
                  await onRefresh();
                  setRefreshing(false);
                }}
              />
            ) : undefined
          }>
          <View style={styles.column}>
            {header}
            {children}
          </View>
        </ScrollView>
      ) : (
        <View style={[styles.column, { flex: 1, paddingHorizontal: Spacing.five }]}>
          {header}
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const c = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.surface, borderColor: c.line, shadowOpacity: c.dark ? 0 : 0.05 },
        padded && { padding: Spacing.five },
        style,
      ]}>
      {children}
    </View>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <View style={styles.sectionTitle}>
      <T variant="headline">{children}</T>
      {action}
    </View>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const c = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line, marginLeft: inset }} />;
}

// ---------------------------------------------------------------- controls

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  loading,
  small,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'plain' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const bg = { primary: c.primary, secondary: c.primarySoft, plain: 'transparent', danger: c.negativeSoft }[variant];
  const fg = { primary: c.onPrimary, secondary: c.primary, plain: c.primary, danger: c.negative }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: bg, opacity: off ? 0.45 : pressed ? 0.75 : 1 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={small ? 14 : 17} color={fg} /> : null}
          <Text style={[styles.buttonText, small && { fontSize: 14 }, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  error,
  prefix,
  style,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string | null; prefix?: string }) {
  const c = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ gap: 6 }, style as StyleProp<ViewStyle>]}>
      <T variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
        {label}
      </T>
      <View
        style={[
          styles.input,
          {
            backgroundColor: c.surface,
            borderColor: error ? c.negative : focused ? c.primary : c.line,
          },
        ]}>
        {prefix ? <T tone="secondary">{prefix}</T> : null}
        <TextInput
          {...input}
          accessibilityLabel={label}
          placeholderTextColor={c.textTertiary}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={[styles.inputText, { color: c.text }]}
        />
      </View>
      {error ? (
        <T variant="footnote" tone="negative">
          {error}
        </T>
      ) : hint ? (
        <T variant="footnote" tone="tertiary">
          {hint}
        </T>
      ) : null}
    </View>
  );
}

/** A field that opens a list to choose from (there is no native select on phones). */
export function Picker<V extends string | number>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Choose',
}: {
  label: string;
  value: V | null;
  options: { value: V; label: string; detail?: string; group?: string }[];
  onChange: (v: V) => void;
  placeholder?: string;
}) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <View style={{ gap: 6 }}>
      <T variant="footnote" tone="secondary" style={{ fontWeight: '500' }}>
        {label}
      </T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? placeholder}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.input, { backgroundColor: c.surface, borderColor: c.line, opacity: pressed ? 0.7 : 1 }]}>
        <View style={{ flex: 1 }}>
          <T tone={current ? 'primary' : 'tertiary'} numberOfLines={1}>
            {current?.label ?? placeholder}
          </T>
          {current?.detail ? (
            <T variant="footnote" tone="secondary" numberOfLines={1}>
              {current.detail}
            </T>
          ) : null}
        </View>
        <Icon name="down" size={14} color={c.textSecondary} />
      </Pressable>
      <Sheet visible={open} title={label} onClose={() => setOpen(false)}>
        <Card padded={false}>
          {options.map((o, i) => {
            const groupHeader = o.group && o.group !== options[i - 1]?.group ? o.group : null;
            return (
              <View key={String(o.value)}>
                {groupHeader ? (
                  <T variant="caption" tone="secondary" style={styles.groupHeader}>
                    {groupHeader.toUpperCase()}
                  </T>
                ) : i > 0 ? (
                  <Divider inset={Spacing.five} />
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  style={({ pressed }) => [styles.option, pressed && { backgroundColor: c.surfaceSoft }]}>
                  <View style={{ flex: 1 }}>
                    <T>{o.label}</T>
                    {o.detail ? (
                      <T variant="footnote" tone="secondary">
                        {o.detail}
                      </T>
                    ) : null}
                  </View>
                  {o.value === value ? <Icon name="tick" size={16} color={c.primary} /> : null}
                </Pressable>
              </View>
            );
          })}
        </Card>
      </Sheet>
    </View>
  );
}

export function Segmented<V extends string>({
  value,
  options,
  onChange,
}: {
  value: V;
  options: { value: V; label: string }[];
  onChange: (v: V) => void;
}) {
  const c = useTheme();
  return (
    <View accessibilityRole="tablist" style={[styles.segmented, { backgroundColor: c.dark ? '#1c1c1e' : '#e8e8ed' }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, on && { backgroundColor: c.dark ? '#3a3a3c' : '#ffffff', shadowOpacity: c.dark ? 0 : 0.08 }]}>
            <Text style={{ fontSize: 14, fontWeight: on ? '600' : '500', color: c.text }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ToggleRow({
  icon,
  label,
  detail,
  value,
  onChange,
  disabled,
}: {
  icon: IconName;
  label: string;
  detail?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const c = useTheme();
  return (
    <View style={[styles.row, { opacity: disabled ? 0.5 : 1 }]}>
      <IconBubble name={icon} />
      <View style={{ flex: 1 }}>
        <T>{label}</T>
        {detail ? (
          <T variant="footnote" tone="secondary">
            {detail}
          </T>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: c.primary, false: c.dark ? '#39393d' : '#e9e9ea' }}
        thumbColor="#ffffff"
      />
    </View>
  );
}

export function IconBubble({ name, tone = 'accent' }: { name: IconName; tone?: 'accent' | 'positive' | 'negative' | 'warning' | 'neutral' }) {
  const c = useTheme();
  const [bg, fg] = {
    accent: [c.primarySoft, c.primary],
    positive: [c.positiveSoft, c.positive],
    negative: [c.negativeSoft, c.negative],
    warning: [c.warningSoft, c.warning],
    neutral: [c.dark ? '#1c1c1e' : '#f0f0f3', c.textSecondary],
  }[tone];
  return (
    <View style={[styles.bubble, { backgroundColor: bg }]}>
      <Icon name={name} size={17} color={fg} />
    </View>
  );
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'accent' | 'positive' | 'negative' | 'warning' }) {
  const c = useTheme();
  const [bg, fg] = {
    neutral: [c.dark ? '#1c1c1e' : '#f0f0f3', c.textSecondary],
    accent: [c.primarySoft, c.primary],
    positive: [c.positiveSoft, c.positive],
    negative: [c.negativeSoft, c.negative],
    warning: [c.warningSoft, c.warning],
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export function Progress({ value, tone = 'accent', marker }: { value: number; tone?: 'accent' | 'positive' | 'negative' | 'warning'; marker?: number }) {
  const c = useTheme();
  const color = { accent: c.primary, positive: c.positive, negative: c.negative, warning: c.warning }[tone];
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
      style={[styles.track, { backgroundColor: c.dark ? '#1c1c1e' : '#ececf0' }]}>
      <View style={{ width: `${pct}%`, backgroundColor: color, height: '100%', borderRadius: 4 }} />
      {marker !== undefined ? (
        <View style={[styles.marker, { left: `${Math.min(1, marker) * 100}%`, backgroundColor: c.textSecondary }]} />
      ) : null}
    </View>
  );
}

export function Banner({ text, tone = 'negative', icon = 'warning' }: { text: string; tone?: 'negative' | 'warning' | 'positive' | 'accent'; icon?: IconName }) {
  const c = useTheme();
  const [bg, fg] = {
    negative: [c.negativeSoft, c.negative],
    warning: [c.warningSoft, c.warning],
    positive: [c.positiveSoft, c.positive],
    accent: [c.primarySoft, c.primary],
  }[tone];
  return (
    <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: bg }]}>
      <Icon name={icon} size={16} color={fg} />
      <Text style={{ color: fg, flex: 1, fontSize: 14, lineHeight: 19 }}>{text}</Text>
    </View>
  );
}

export function Loading() {
  const c = useTheme();
  return (
    <View style={{ paddingVertical: 48, alignItems: 'center' }}>
      <ActivityIndicator color={c.primary} />
    </View>
  );
}

export function Empty({ icon, title, text }: { icon: IconName; title: string; text?: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, gap: 8 }}>
      <IconBubble name={icon} tone="neutral" />
      <T variant="headline">{title}</T>
      {text ? (
        <T variant="footnote" tone="secondary" style={{ textAlign: 'center', maxWidth: 280 }}>
          {text}
        </T>
      ) : null}
    </View>
  );
}

/** Bottom sheet style modal for forms and confirmations. */
export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable accessibilityLabel="Close" style={styles.scrim} onPress={onClose} />
        <View
          accessibilityViewIsModal
          role="dialog"
          aria-label={title}
          style={[styles.sheet, { backgroundColor: c.canvas, paddingBottom: insets.bottom + Spacing.five }]}>
          <View style={[styles.grabber, { backgroundColor: c.line }]} />
          <View style={styles.sheetHeader}>
            <T variant="title" style={{ flex: 1 }}>
              {title}
            </T>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} onPress={onClose} style={[styles.close, { backgroundColor: c.dark ? '#1c1c1e' : '#e8e8ed' }]}>
              <Icon name="close" size={13} color={c.textSecondary} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: Spacing.four, paddingBottom: Spacing.two }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Label / value pairs, used for payment confirmations. */
export function Details({ rows }: { rows: [string, string][] }) {
  return (
    <Card padded={false}>
      {rows.map(([k, v], i) => (
        <View key={k}>
          {i > 0 ? <Divider inset={Spacing.five} /> : null}
          <View style={styles.detailRow}>
            <T tone="secondary" style={{ flex: 1 }}>
              {k}
            </T>
            <T style={{ flexShrink: 1, maxWidth: '62%', textAlign: 'right', fontWeight: '500', fontVariant: ['tabular-nums'] }}>{v}</T>
          </View>
        </View>
      ))}
    </Card>
  );
}

export function ListRow({
  icon,
  tone,
  title,
  detail,
  right,
  onPress,
}: {
  icon?: IconName;
  tone?: 'accent' | 'positive' | 'negative' | 'warning' | 'neutral';
  title: string;
  detail?: string;
  right?: ReactNode;
  onPress?: () => void;
}) {
  const c = useTheme();
  const body = (
    <View style={styles.row}>
      {icon ? <IconBubble name={icon} tone={tone} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T numberOfLines={1}>{title}</T>
        {detail ? (
          <T variant="footnote" tone="secondary" numberOfLines={2}>
            {detail}
          </T>
        ) : null}
      </View>
      {right}
      {onPress ? <Icon name="chevron" size={13} color={c.textTertiary} /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => pressed && { backgroundColor: c.surfaceSoft }}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: Spacing.five, paddingBottom: 120 },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.five },
  header: { flexDirection: 'row', alignItems: 'flex-end', paddingTop: Spacing.four, gap: Spacing.three },
  card: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    overflow: 'hidden',
  },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: -Spacing.two },
  button: {
    minHeight: 50,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.five,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  buttonSmall: { minHeight: 36, paddingHorizontal: Spacing.four, borderRadius: Radius.pill },
  buttonText: { fontSize: 16, fontWeight: '600' },
  input: {
    minHeight: 50,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.four,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  inputText: { flex: 1, fontSize: 16, paddingVertical: 12 },
  groupHeader: { paddingHorizontal: Spacing.five, paddingTop: Spacing.four, paddingBottom: Spacing.one },
  option: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.five, paddingVertical: 14, gap: Spacing.three },
  segmented: { flexDirection: 'row', borderRadius: 10, padding: 2 },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    shadowColor: '#000',
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.five, paddingVertical: 13 },
  bubble: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  badge: { borderRadius: Radius.pill, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', width: '100%' },
  marker: { position: 'absolute', top: -2, bottom: -2, width: 2, borderRadius: 1 },
  banner: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two, padding: Spacing.four, borderRadius: Radius.md },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: Spacing.five,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  grabber: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 8 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.four },
  close: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.four, paddingHorizontal: Spacing.five, paddingVertical: 13 },
});
