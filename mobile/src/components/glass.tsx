/**
 * Liquid glass surfaces.
 *
 * On iOS 26 and later the real system material is used (GlassView), so cards,
 * buttons and bars refract the soft colour fields behind them like Apple's own
 * apps. Elsewhere (older iOS, Android, web) a translucent fill with a bright top
 * edge stands in for it.
 */
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useEffect, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export const nativeGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();

export function Glass({
  children,
  style,
  radius = Radius.lg,
  tint,
  interactive = false,
  clear = false,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  /** A colour mixed into the glass, e.g. the accent for a primary button. */
  tint?: string;
  interactive?: boolean;
  /** The more transparent "clear" variant, for glass over busy content. */
  clear?: boolean;
}) {
  const c = useTheme();
  if (nativeGlass) {
    return (
      <GlassView
        glassEffectStyle={clear ? 'clear' : 'regular'}
        tintColor={tint}
        isInteractive={interactive}
        colorScheme={c.dark ? 'dark' : 'light'}
        style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
        {children}
      </GlassView>
    );
  }
  return (
    <View
      style={[
        styles.fallback,
        { borderRadius: radius, backgroundColor: tint ?? c.glassFill, borderColor: c.glassLine },
        style,
      ]}>
      <View pointerEvents="none" style={[styles.edge, { backgroundColor: c.glassEdge, borderTopLeftRadius: radius, borderTopRightRadius: radius }]} />
      {children}
    </View>
  );
}

/**
 * Slowly drifting colour fields behind every screen: what the glass refracts.
 * Stays still when the system "Reduce Motion" setting is on.
 */
export function Ambient() {
  const c = useTheme();
  const { width, height } = useWindowDimensions();
  const size = Math.max(width, 360) * 1.25;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.canvas, overflow: 'hidden' }]}>
      <Blob id="a" color={c.blobA} size={size} x={-size * 0.35} y={-size * 0.3} dx={36} dy={28} duration={9000} opacity={c.dark ? 0.75 : 0.95} />
      <Blob id="b" color={c.blobB} size={size * 0.9} x={width - size * 0.5} y={height * 0.22} dx={-30} dy={40} duration={11000} opacity={c.dark ? 0.6 : 0.8} />
      <Blob id="c" color={c.blobC} size={size * 0.85} x={-size * 0.25} y={height * 0.62} dx={40} dy={-26} duration={13000} opacity={c.dark ? 0.55 : 0.75} />
    </View>
  );
}

function Blob({
  id,
  color,
  size,
  x,
  y,
  dx,
  dy,
  duration,
  opacity,
}: {
  id: string;
  color: string;
  size: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  duration: number;
  opacity: number;
}) {
  const reduce = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!reduce) t.set(withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [reduce, duration, t]);
  const moving = useAnimatedStyle(() => ({
    transform: [{ translateX: t.value * dx }, { translateY: t.value * dy }, { scale: 1 + t.value * 0.06 }],
  }));
  return (
    <Animated.View style={[{ position: 'absolute', left: x, top: y, width: size, height: size, opacity }, moving]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={`blob-${id}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={1} />
            <Stop offset="0.55" stopColor={color} stopOpacity={0.45} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#blob-${id})`} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fallback: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  edge: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, opacity: 0.9 },
});
