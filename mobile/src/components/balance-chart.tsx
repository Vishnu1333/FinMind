import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { PulseDot } from '@/components/motion';
import { useTheme } from '@/hooks/use-theme';
import { money, shortDate } from '@/lib/format';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/**
 * Balance over the last `days` days, rebuilt backwards from today's real
 * balance and the real daily net cash flow (no invented points). Days with
 * nothing recorded keep the balance flat, so one entry still draws a line.
 */
export function balanceSeries(endBalance: number, series: { date: string; net: string }[], days = 30): { date: string; value: number }[] {
  const net = new Map(series.map((s) => [s.date, Number(s.net)]));
  const out: { date: string; value: number }[] = [];
  let bal = endBalance;
  for (let i = 0; i < days; i++) {
    const date = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    out.unshift({ date, value: bal });
    bal -= net.get(date) ?? 0;
  }
  return out;
}

/** The balance line draws itself in; drag a finger across it to read any day. */
export function BalanceChart({ points, height = 120 }: { points: { date?: string; value: number }[]; height?: number }) {
  const c = useTheme();
  const reduce = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const geo = useMemo(() => {
    if (width <= 0 || points.length < 2) return null;
    const vals = points.map((p) => p.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const pad = 10;
    const xy = vals.map((v, i) => [(i / (vals.length - 1)) * width, pad + (1 - (v - min) / span) * (height - pad * 2)] as const);
    const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    let length = 0;
    for (let i = 1; i < xy.length; i++) length += Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]);
    return { xy, line, area: `${line} L${width},${height} L0,${height} Z`, length };
  }, [width, height, points]);

  const draw = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!geo) return;
    if (reduce) {
      draw.set(1);
      return;
    }
    draw.set(0);
    draw.set(withDelay(150, withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.cubic) })));
  }, [geo, reduce, draw]);

  const length = geo?.length ?? 1;
  const lineProps = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - draw.value) }));
  const areaProps = useAnimatedProps(() => ({ opacity: draw.value }));

  // Horizontal drags scrub the chart; vertical drags still scroll the page.
  const start = useRef({ x: 0, y: 0 });
  const pick = (x: number) => {
    if (!geo || width <= 0) return;
    setHover(Math.round((Math.max(0, Math.min(width, x)) / width) * (geo.xy.length - 1)));
  };

  const last = geo ? geo.xy[geo.xy.length - 1] : null;
  const h = hover !== null && geo ? { x: geo.xy[hover][0], y: geo.xy[hover][1], p: points[hover] } : null;

  return (
    <View
      onLayout={onLayout}
      style={{ height }}
      onTouchStart={(e) => {
        start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
      }}
      onMoveShouldSetResponder={(e) => {
        const dx = Math.abs(e.nativeEvent.pageX - start.current.x);
        const dy = Math.abs(e.nativeEvent.pageY - start.current.y);
        return dx > 6 && dx > dy;
      }}
      onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
      onResponderMove={(e) => pick(e.nativeEvent.locationX)}
      onResponderRelease={() => setHover(null)}
      onResponderTerminate={() => setHover(null)}
      onResponderTerminationRequest={() => false}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {geo ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.primary} stopOpacity={0.28} />
              <Stop offset="1" stopColor={c.primary} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <AnimatedPath d={geo.area} fill="url(#fill)" animatedProps={areaProps} />
          <AnimatedPath
            d={geo.line}
            stroke={c.primary}
            strokeWidth={2.4}
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray={`${geo.length} ${geo.length}`}
            animatedProps={lineProps}
          />
          {h ? (
            <>
              <Line x1={h.x} x2={h.x} y1={0} y2={height} stroke={c.textTertiary} strokeWidth={1} strokeDasharray="3 3" />
              <PulseDot x={h.x} y={h.y} color={c.primary} />
            </>
          ) : last ? (
            <PulseDot x={last[0] - 1} y={last[1]} color={c.primary} />
          ) : null}
        </Svg>
      ) : null}
      {h ? (
        <View style={[styles.tip, { left: Math.max(0, Math.min(width - 150, h.x - 75)), backgroundColor: c.dark ? '#2c2c2e' : '#1d1d1f' }]}>
          <Text style={styles.tipDate}>{h.p.date ? shortDate(h.p.date) : ''}</Text>
          <Text style={styles.tipValue}>{money(h.p.value)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tip: { position: 'absolute', top: -6, width: 150, borderRadius: 10, paddingVertical: 5, paddingHorizontal: 10, alignItems: 'center' },
  tipDate: { color: '#a1a1a6', fontSize: 11, fontWeight: '500' },
  tipValue: { color: '#ffffff', fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
