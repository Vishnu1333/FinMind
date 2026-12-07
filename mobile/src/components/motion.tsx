/**
 * Motion, matching the website: content rises in, buttons give under the finger,
 * figures count up, placeholders shimmer, the assistant orb breathes.
 * Every looping animation stops when the system "Reduce Motion" setting is on.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View, type PressableProps, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';

import { Icon } from './icon';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Fades and rises into place; `index` staggers siblings like the website's fade-up. */
export function Rise({ index = 0, children, style }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeInDown.duration(520).delay(Math.min(index, 8) * 70).easing(Easing.out(Easing.cubic))} style={style}>
      {children}
    </Animated.View>
  );
}

/** A Pressable that springs down a little while held. */
export function PressScale({
  children,
  style,
  scaleTo = 0.95,
  ...props
}: Omit<PressableProps, 'style' | 'children'> & { children: ReactNode; style?: StyleProp<ViewStyle>; scaleTo?: number }) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <AnimatedPressable
      {...props}
      onPressIn={(e) => {
        s.set(withSpring(scaleTo, { damping: 18, stiffness: 420 }));
        props.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.set(withSpring(1, { damping: 14, stiffness: 300 }));
        props.onPressOut?.(e);
      }}
      style={[style, anim]}>
      {children}
    </AnimatedPressable>
  );
}

/** A number that counts from its previous value to the new one. */
export function CountUp({
  value,
  format,
  style,
  duration = 900,
}: {
  value: number;
  format: (n: number) => string;
  style?: StyleProp<TextStyle>;
  duration?: number;
}) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const last = useRef(reduce ? value : 0);
  useEffect(() => {
    const from = last.current;
    let start = -1;
    let frame = requestAnimationFrame(function tick(t) {
      if (start < 0) start = t;
      const p = reduce ? 1 : Math.min(1, (t - start) / duration);
      const now = from + (value - from) * (1 - Math.pow(1 - p, 3));
      last.current = now;
      setShown(now);
      if (p < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduce]);
  return (
    <Text style={style} accessibilityLabel={format(value)} numberOfLines={1} adjustsFontSizeToFit>
      {format(shown)}
    </Text>
  );
}

/** Soft pulsing placeholder while data loads. */
export function Shimmer({ height = 16, width = '100%', radius = 8, style }: { height?: number; width?: number | `${number}%`; radius?: number; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const reduce = useReducedMotion();
  const o = useSharedValue(0.5);
  useEffect(() => {
    if (!reduce) o.set(withRepeat(withTiming(1, { duration: 750, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [reduce, o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ height, width, borderRadius: radius, backgroundColor: c.dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.07)' }, anim, style]} />;
}

/** Three bouncing dots, shown while the assistant is working. */
export function TypingDots() {
  const c = useTheme();
  return (
    <View accessibilityLabel="Working" style={styles.dots}>
      {[0, 1, 2].map((i) => (
        <Dot key={i} delay={i * 160} color={c.textSecondary} />
      ))}
    </View>
  );
}

function Dot({ delay, color }: { delay: number; color: string }) {
  const reduce = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    y.set(withDelay(
      delay,
      withRepeat(withSequence(withTiming(1, { duration: 300, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 300, easing: Easing.in(Easing.quad) }), withTiming(0, { duration: 240 })), -1),
    ));
  }, [reduce, delay, y]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: -5 * y.value }], opacity: 0.45 + 0.55 * y.value }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, anim]} />;
}

/** The assistant's breathing orb with an orbiting spark, like the website's. */
export function Orb({ size = 96 }: { size?: number }) {
  const c = useTheme();
  const reduce = useReducedMotion();
  const breathe = useSharedValue(0);
  const spin = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    breathe.set(withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true));
    spin.set(withRepeat(withTiming(1, { duration: 7000, easing: Easing.linear }), -1, false));
  }, [reduce, breathe, spin]);
  const core = useAnimatedStyle(() => ({ transform: [{ scale: 0.94 + breathe.value * 0.08 }] }));
  const halo = useAnimatedStyle(() => ({ opacity: 0.35 + breathe.value * 0.4, transform: [{ scale: 1 + breathe.value * 0.12 }] }));
  const orbit = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  const ring = size + 28;
  return (
    <View style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, halo]}>
        <Svg width={ring} height={ring}>
          <Defs>
            <RadialGradient id="orb-halo" cx="50%" cy="50%" r="50%">
              <Stop offset="0.5" stopColor={c.primary} stopOpacity={0.35} />
              <Stop offset="1" stopColor={c.primary} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={ring / 2} cy={ring / 2} r={ring / 2} fill="url(#orb-halo)" />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, orbit]}>
        <Svg width={ring} height={ring}>
          <Circle cx={ring / 2} cy={ring / 2} r={ring / 2 - 4} stroke={c.primary} strokeOpacity={0.25} strokeWidth={1} strokeDasharray="2 6" fill="none" />
          <Circle cx={ring / 2} cy={4} r={4} fill={c.primary} />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, core]}>
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="orb-core" cx="35%" cy="30%" r="75%">
              <Stop offset="0" stopColor="#9fd0ff" />
              <Stop offset="0.55" stopColor={c.primary} />
              <Stop offset="1" stopColor="#3a2cc9" />
            </RadialGradient>
          </Defs>
          <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#orb-core)" />
        </Svg>
        <Icon name="assistant" size={size * 0.36} color="#ffffff" />
      </Animated.View>
    </View>
  );
}

/** A ring that grows and fades from a point, e.g. the live end of a chart line. */
export function PulseDot({ x, y, color }: { x: number; y: number; color: string }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!reduce) p.set(withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false));
  }, [reduce, p]);
  const ringProps = useAnimatedProps(() => ({ r: 4 + p.value * 10, opacity: 0.5 * (1 - p.value) }));
  return (
    <>
      <AnimatedCircle cx={x} cy={y} fill={color} animatedProps={ringProps} />
      <Circle cx={x} cy={y} r={4.5} fill={color} stroke="#ffffff" strokeWidth={2} />
    </>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', gap: 5, paddingHorizontal: 14, paddingVertical: 14 },
  dot: { width: 7, height: 7, borderRadius: 4 },
});

/** Small specks of light drifting upwards, like the website's sign-in page. */
export function Particles({ count = 14 }: { count?: number }) {
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: count }, (_, i) => (
        <Speck key={i} x={((i * 73) % 100) / 100 * width} h={height} size={2 + (i % 3)} duration={9000 + ((i * 1370) % 7000)} delay={(i * 830) % 6000} />
      ))}
    </View>
  );
}

function Speck({ x, h, size, duration, delay }: { x: number; h: number; size: number; duration: number; delay: number }) {
  const c = useTheme();
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(delay, withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false)));
  }, [t, delay, duration]);
  const anim = useAnimatedStyle(() => ({
    opacity: Math.sin(t.value * Math.PI) * 0.7,
    transform: [{ translateY: h - t.value * (h + 40) }, { translateX: Math.sin(t.value * Math.PI * 2) * 12 }],
  }));
  return <Animated.View style={[{ position: 'absolute', left: x, top: 0, width: size, height: size, borderRadius: size, backgroundColor: c.primary }, anim]} />;
}
