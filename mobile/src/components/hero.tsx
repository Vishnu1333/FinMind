import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { GradientFill } from '@/components/gradient-fill';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** White-to-light-blue panel (black-to-navy in dark mode), like the website's hero. */
export function Hero({ children }: { children: ReactNode }) {
  const c = useTheme();
  return (
    <View style={[styles.hero, { borderColor: c.line }]}>
      <GradientFill id="hero" stops={[[0, c.heroFrom], [1, c.heroTo]]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: Radius.lg + 4,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    padding: Spacing.six,
    gap: Spacing.four,
  },
});
