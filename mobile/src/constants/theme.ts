/**
 * FinMind colours, matching the website: white and light blue in light mode,
 * true black and blue in dark mode.
 */
import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    canvas: '#f5f5f7',
    surface: '#ffffff',
    surfaceSoft: '#eef5ff',
    line: '#e5e5ea',
    text: '#1d1d1f',
    textSecondary: '#6e6e73',
    textTertiary: '#8e8e93',
    primary: '#0071e3',
    primaryPressed: '#0058b0',
    primarySoft: '#e8f2fd',
    onPrimary: '#ffffff',
    positive: '#1a8f3c',
    positiveSoft: '#e6f6ea',
    negative: '#d70015',
    negativeSoft: '#fdeaec',
    warning: '#b25000',
    warningSoft: '#fff3e0',
    heroFrom: '#ffffff',
    heroTo: '#dcebfd',
    // Liquid glass: the soft colour fields behind the glass, and the fallback
    // glass fill where the system material is not available.
    glassFill: 'rgba(255,255,255,0.62)',
    glassEdge: 'rgba(255,255,255,0.9)',
    glassLine: 'rgba(0,0,0,0.06)',
    blobA: '#bcd8ff',
    blobB: '#e2d6ff',
    blobC: '#c4f0ff',
  },
  dark: {
    canvas: '#000000',
    surface: '#111113',
    surfaceSoft: '#0b1626',
    line: '#232326',
    text: '#f5f5f7',
    textSecondary: '#a1a1a6',
    textTertiary: '#6e6e73',
    primary: '#2997ff',
    primaryPressed: '#5eb0ff',
    primarySoft: '#0a1a2e',
    onPrimary: '#000000',
    positive: '#30d158',
    positiveSoft: '#0d2614',
    negative: '#ff453a',
    negativeSoft: '#2c0d0b',
    warning: '#ff9f0a',
    warningSoft: '#2b1d05',
    heroFrom: '#0c0c0e',
    heroTo: '#071a33',
    glassFill: 'rgba(28,28,32,0.58)',
    glassEdge: 'rgba(255,255,255,0.14)',
    glassLine: 'rgba(255,255,255,0.08)',
    blobA: '#0b3a80',
    blobB: '#2a1766',
    blobC: '#05445e',
  },
} as const;

export type Palette = { [K in keyof typeof Colors.light]: string };

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', mono: 'ui-monospace' },
  web: { sans: 'var(--font-display)', mono: 'var(--font-mono)' },
  default: { sans: 'normal', mono: 'monospace' },
});

export const Spacing = { one: 4, two: 8, three: 12, four: 16, five: 20, six: 24, eight: 32 } as const;
export const Radius = { sm: 10, md: 14, lg: 20, pill: 999 } as const;
export const MaxContentWidth = 720;
