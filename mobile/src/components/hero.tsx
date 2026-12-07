import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { Glass } from '@/components/glass';
import { GradientFill } from '@/components/gradient-fill';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** The headline panel: liquid glass with a faint blue glow, like the website's hero. */
export function Hero({ children }: { children: ReactNode }) {
  const c = useTheme();
  return (
    <Glass radius={Radius.lg + 10} style={styles.hero}>
      <GradientFill id="hero" stops={[[0, c.primary, 0], [1, c.primary, c.dark ? 0.18 : 0.1]]} />
      {children}
    </Glass>
  );
}

const styles = StyleSheet.create({
  hero: { padding: Spacing.six, gap: Spacing.four },
});
