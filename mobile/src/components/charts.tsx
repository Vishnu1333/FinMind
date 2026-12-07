/**
 * Home-screen graphics built from real FinMind analytics: spending by category
 * (donut) and daily money in vs money out (bars). Colours come from a fixed,
 * colour-blind-checked order and every slice and series is also named in text.
 */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';

import { CountUp } from '@/components/motion';
import { T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { money, moneyShort, shortDate } from '@/lib/format';

const SERIES = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'],
};

function useSeries() {
  const c = useTheme();
  return { colors: c.dark ? SERIES.dark : SERIES.light, other: c.dark ? '#636366' : '#aeaeb2' };
}

/** Grows from nothing once, when first shown. */
function useEntrance(delay = 120, duration = 900) {
  const reduce = useReducedMotion();
  const p = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!reduce) p.set(withDelay(delay, withTiming(1, { duration, easing: Easing.out(Easing.cubic) })));
  }, [reduce, delay, duration, p]);
  return p;
}

// ---------------------------------------------------------------- donut

export interface Slice {
  id: number;
  name: string;
  amount: number;
}

export function SpendingDonut({ slices, size = 168 }: { slices: Slice[]; size?: number }) {
  const c = useTheme();
  const { colors, other } = useSeries();
  const [selected, setSelected] = useState<number | null>(null);

  // Top five categories by amount; the rest fold into "Other".
  const sorted = [...slices].filter((s) => s.amount > 0).sort((a, b) => b.amount - a.amount);
  const top = sorted.slice(0, 5);
  const rest = sorted.slice(5).reduce((sum, s) => sum + s.amount, 0);
  // Colour follows the category (its id), not its rank.
  const byId = [...top].sort((a, b) => a.id - b.id);
  const colorOf = (id: number) => colors[byId.findIndex((s) => s.id === id)];
  const items = [...top.map((s) => ({ ...s, color: colorOf(s.id) })), ...(rest > 0 ? [{ id: -1, name: 'Other', amount: rest, color: other }] : [])];
  const total = items.reduce((sum, s) => sum + s.amount, 0);

  const stroke = 20;
  const r = (size - stroke) / 2 - 4;
  const circ = 2 * Math.PI * r;
  const gap = items.length > 1 ? 3 : 0;
  let offset = 0;
  const arcs = items.map((s) => {
    const len = (s.amount / total) * circ;
    const arc = { ...s, dash: Math.max(0.5, len - gap), offset };
    offset += len;
    return arc;
  });

  const p = useEntrance(150, 1100);
  const spin = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ rotate: `${-120 + p.value * 120}deg` }, { scale: 0.85 + p.value * 0.15 }] }));
  const focus = selected !== null ? items.find((s) => s.id === selected) : null;

  return (
    <View style={styles.donutWrap}>
      <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[StyleSheet.absoluteFill, spin]}>
          <Svg width={size} height={size}>
            <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
              <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)'} strokeWidth={stroke} fill="none" />
              {arcs.map((a) => (
                <Circle
                  key={a.id}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  stroke={a.color}
                  strokeWidth={selected === a.id ? stroke + 6 : stroke}
                  strokeOpacity={selected === null || selected === a.id ? 1 : 0.3}
                  strokeDasharray={`${a.dash} ${circ}`}
                  strokeDashoffset={-a.offset}
                  strokeLinecap="butt"
                  fill="none"
                />
              ))}
            </G>
          </Svg>
        </Animated.View>
        <View style={styles.donutCenter} pointerEvents="none">
          <T variant="caption" tone="secondary">
            {focus ? focus.name : 'Spent, 30 days'}
          </T>
          {focus ? (
            <T variant="headline" style={{ fontVariant: ['tabular-nums'] }}>
              {moneyShort(focus.amount)}
            </T>
          ) : (
            <CountUp value={total} format={moneyShort} style={[styles.center, { color: c.text }]} />
          )}
        </View>
      </View>
      <View style={{ flex: 1, gap: 2, alignSelf: 'stretch', justifyContent: 'center' }}>
        {items.map((s) => {
          const on = selected === s.id;
          return (
            <Pressable
              key={s.id}
              accessibilityRole="button"
              accessibilityLabel={`${s.name}: ${money(s.amount)}, ${Math.round((s.amount / total) * 100)} percent`}
              onPress={() => setSelected(on ? null : s.id)}
              style={[styles.legendRow, on && { backgroundColor: c.dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.04)' }]}>
              <View style={[styles.swatch, { backgroundColor: s.color }]} />
              <T variant="footnote" numberOfLines={1} style={{ flex: 1 }}>
                {s.name}
              </T>
              <T variant="footnote" tone="secondary" style={{ fontVariant: ['tabular-nums'] }}>
                {Math.round((s.amount / total) * 100)}%
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- bars

export interface Day {
  date: string;
  income: number;
  expenses: number;
}

/** Money in and money out for each recent day, on one shared scale. Tap a day to read it. */
export function CashBars({ days, height = 132 }: { days: Day[]; height?: number }) {
  const c = useTheme();
  const { colors } = useSeries();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const p = useEntrance(200, 800);
  const grow = useAnimatedStyle(() => ({ transform: [{ scaleY: p.value }], opacity: 0.4 + 0.6 * p.value }));

  const max = Math.max(1, ...days.map((d) => Math.max(d.income, d.expenses)));
  const n = days.length || 1;
  const slot = width / n;
  const barW = Math.max(3, Math.min(12, (slot - 6) / 2));
  const plotH = height - 18;
  const y = (v: number) => plotH - (v / max) * (plotH - 4);
  const income = colors[0];
  const spend = colors[1];

  /** A bar with a 3px rounded top, square at the baseline. */
  const bar = (x: number, v: number) => {
    const top = y(v);
    const h = plotH - top;
    if (h < 0.5) return '';
    const rr = Math.min(3, h, barW / 2);
    return `M${x},${plotH} L${x},${top + rr} Q${x},${top} ${x + rr},${top} L${x + barW - rr},${top} Q${x + barW},${top} ${x + barW},${top + rr} L${x + barW},${plotH} Z`;
  };

  const d = picked !== null ? days[picked] : null;

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.legend}>
        <Key color={income} label="Money in" />
        <Key color={spend} label="Money out" />
        <View style={{ flex: 1 }} />
        <T variant="caption" tone="tertiary">
          Peak {moneyShort(max)}
        </T>
      </View>
      <View onLayout={onLayout} style={{ height }}>
        {width > 0 ? (
          <>
            <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: `50% ${plotH}px` }, grow]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Svg width={width} height={height}>
                <Line x1={0} x2={width} y1={y(max)} y2={y(max)} stroke={c.line} strokeDasharray="3 4" />
                {days.map((day, i) => {
                  const x0 = i * slot + (slot - (barW * 2 + 2)) / 2;
                  const dim = picked !== null && picked !== i ? 0.3 : 1;
                  return (
                    <G key={day.date} opacity={dim}>
                      <Path d={bar(x0, day.income)} fill={income} />
                      <Path d={bar(x0 + barW + 2, day.expenses)} fill={spend} />
                    </G>
                  );
                })}
                <Line x1={0} x2={width} y1={plotH} y2={plotH} stroke={c.line} />
              </Svg>
            </Animated.View>
            <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
              {days.map((day, i) => (
                <Pressable
                  key={day.date}
                  accessibilityRole="button"
                  accessibilityLabel={`${shortDate(day.date)}: in ${money(day.income)}, out ${money(day.expenses)}`}
                  onPress={() => setPicked(picked === i ? null : i)}
                  style={{ flex: 1 }}
                />
              ))}
            </View>
            <View style={[styles.axis, { top: plotH + 4 }]} pointerEvents="none">
              <T variant="caption" tone="tertiary">
                {days[0] ? shortDate(days[0].date) : ''}
              </T>
              <T variant="caption" tone="tertiary">
                {days[days.length - 1] ? shortDate(days[days.length - 1].date) : ''}
              </T>
            </View>
          </>
        ) : null}
      </View>
      {d ? (
        <View style={[styles.readout, { backgroundColor: c.dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)' }]}>
          <T variant="footnote" style={{ fontWeight: '600' }}>
            {shortDate(d.date)}
          </T>
          <T variant="footnote" tone="secondary">
            In {money(d.income)} · Out {money(d.expenses)}
          </T>
        </View>
      ) : (
        <T variant="caption" tone="tertiary">
          Tap a day to see its totals.
        </T>
      )}
    </View>
  );
}

function Key({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.key}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <T variant="caption" tone="secondary">
        {label}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  donutWrap: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  donutCenter: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30 },
  center: { fontSize: 20, fontWeight: '700', letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 8 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  axis: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between' },
  readout: { flexDirection: 'row', justifyContent: 'space-between', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
});
