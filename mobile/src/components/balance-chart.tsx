import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';

/**
 * Balance over the last days, rebuilt backwards from today's real balance and
 * the real daily net cash flow (no invented points).
 */
export function balanceSeries(endBalance: number, series: { date: string; net: string }[]): { date: string; value: number }[] {
  const out: { date: string; value: number }[] = [];
  let bal = endBalance;
  for (let i = series.length - 1; i >= 0; i--) {
    out.unshift({ date: series[i].date, value: bal });
    bal -= Number(series[i].net);
  }
  return out;
}

export function BalanceChart({ points, height = 110 }: { points: { value: number }[]; height?: number }) {
  const c = useTheme();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  let line = '';
  let area = '';
  if (width > 0 && points.length > 1) {
    const vals = points.map((p) => p.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const pad = 6;
    const xy = vals.map((v, i) => [(i / (vals.length - 1)) * width, pad + (1 - (v - min) / span) * (height - pad * 2)]);
    line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    area = `${line} L${width},${height} L0,${height} Z`;
  }

  return (
    <View onLayout={onLayout} style={{ height }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {line ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.primary} stopOpacity={0.22} />
              <Stop offset="1" stopColor={c.primary} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={area} fill="url(#fill)" />
          <Path d={line} stroke={c.primary} strokeWidth={2.2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        </Svg>
      ) : null}
    </View>
  );
}
