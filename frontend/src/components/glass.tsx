'use client';

/**
 * Ocean Glass primitives: glass materials, the pointer-reactive specular
 * highlight, viewport reveal, and an animated number for KPI values.
 * Every effect checks reduced motion; glass falls back to opaque surfaces
 * through CSS (see globals.css).
 */
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/components/ui';

/* -------------------------------------------------------------------------- */
/* Media preferences                                                           */
/* -------------------------------------------------------------------------- */

function subscribeMedia(query: string, cb: (matches: boolean) => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia(query);
  cb(mq.matches);
  const onChange = () => cb(mq.matches);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => subscribeMedia('(prefers-reduced-motion: reduce)', setReduced), []);
  return reduced;
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/* -------------------------------------------------------------------------- */
/* Pointer-reactive specular highlight                                         */
/* -------------------------------------------------------------------------- */

/**
 * Moves a small, low-opacity radial highlight with the pointer. Fine pointers
 * only; disabled for touch and reduced motion. Updates CSS variables inside a
 * requestAnimationFrame, so there is at most one style write per frame.
 */
export function useSpecular<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!fine || prefersReducedMotion()) return;
    let frame = 0;
    let x = 0;
    let y = 0;
    const write = () => {
      frame = 0;
      el.style.setProperty('--mx', `${x}px`);
      el.style.setProperty('--my', `${y}px`);
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      x = e.clientX - r.left;
      y = e.clientY - r.top;
      if (!frame) frame = requestAnimationFrame(write);
    };
    const onEnter = () => el.setAttribute('data-pointer', 'on');
    const onLeave = () => el.setAttribute('data-pointer', 'off');
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerenter', onEnter);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, []);
  return ref;
}

/**
 * Pointer tilt for a physical object (the bank card face). Writes rotation
 * and light position as CSS variables once per frame; fine pointers only,
 * off under reduced motion. Max ±7°.
 */
export function useTilt<T extends HTMLElement>(max = 7) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!fine || prefersReducedMotion()) return;
    let frame = 0;
    let nx = 0.5;
    let ny = 0.5;
    const write = () => {
      frame = 0;
      el.style.setProperty('--ry', `${((nx - 0.5) * 2 * max).toFixed(2)}deg`);
      el.style.setProperty('--rx', `${((0.5 - ny) * 2 * max).toFixed(2)}deg`);
      el.style.setProperty('--px', `${(nx * 100).toFixed(1)}%`);
      el.style.setProperty('--py', `${(ny * 100).toFixed(1)}%`);
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      nx = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      ny = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      if (!frame) frame = requestAnimationFrame(write);
    };
    const onEnter = () => el.setAttribute('data-pointer', 'on');
    const onLeave = () => {
      el.setAttribute('data-pointer', 'off');
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerenter', onEnter);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [max]);
  return ref;
}

/* -------------------------------------------------------------------------- */
/* Glass panel                                                                 */
/* -------------------------------------------------------------------------- */

type GlassVariant = 'regular' | 'strong' | 'tinted' | 'clear';

const VARIANT: Record<GlassVariant, string> = {
  regular: 'glass',
  strong: 'glass glass-strong',
  tinted: 'glass-tinted',
  clear: 'glass-clear',
};

/** A glass surface for the functional layer (menus, docks, toolbars). */
export function GlassPanel({
  children,
  className,
  variant = 'regular',
  specular = true,
  pointer = false,
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
  variant?: GlassVariant;
  specular?: boolean;
  pointer?: boolean;
} & React.HTMLAttributes<HTMLDivElement>) {
  const ref = useSpecular<HTMLDivElement>();
  return (
    <div
      ref={pointer ? ref : undefined}
      className={cn(VARIANT[variant], specular && 'glass-specular', pointer && 'glass-pointer', className)}
      {...rest}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Reveal on first viewport entry                                              */
/* -------------------------------------------------------------------------- */

export function useInView<T extends Element>(rootMargin = '0px 0px -8% 0px') {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      const f = requestAnimationFrame(() => setInView(true));
      return () => cancelAnimationFrame(f);
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [rootMargin]);
  return [ref, inView] as const;
}

/** Fades and settles its content the first time it scrolls into view. */
export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const [ref, inView] = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      data-shown={inView ? 'true' : 'false'}
      className={cn('reveal', className)}
      style={{ ['--reveal-delay' as string]: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Animated number                                                             */
/* -------------------------------------------------------------------------- */

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Counts from the previously shown value to `value` when the value changes
 * (first data arrival counts up from zero once). Re-renders with the same
 * value never restart the count. Screen readers get the final value only.
 */
export function AnimatedNumber({
  value,
  format,
  duration = 800,
  className,
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
  className?: string;
}) {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(0);
  const lastTarget = useRef<number | null>(null);

  useEffect(() => {
    if (lastTarget.current === value) return;
    const from = lastTarget.current === null ? 0 : fromRef.current;
    lastTarget.current = value;
    if (prefersReducedMotion() || !Number.isFinite(value)) {
      fromRef.current = value;
      const f = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(f);
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const v = from + (value - from) * easeOutCubic(t);
      fromRef.current = v;
      setShown(v);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return (
    <span className={cn('tabular', className)}>
      <span aria-hidden>{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Progress bar                                                                */
/* -------------------------------------------------------------------------- */

export function ProgressBar({
  value,
  className,
  tone = 'primary',
  label,
}: {
  value: number;
  className?: string;
  tone?: 'primary' | 'positive' | 'negative' | 'caution';
  label?: string;
}) {
  const fill =
    tone === 'positive'
      ? 'bg-positive-500'
      : tone === 'negative'
        ? 'bg-negative-500'
        : tone === 'caution'
          ? 'bg-caution-500'
          : 'brand-gradient';
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label={label}
      className={cn('h-1.5 rounded-full bg-ink-100 overflow-hidden', className)}
    >
      <div
        className={cn('h-full rounded-full transition-[width] duration-700 ease-[var(--ease-out)]', fill)}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Assistant orb                                                               */
/* -------------------------------------------------------------------------- */

/** Softly breathing luminous orb used as the AI activity indicator. */
export function AiOrb({ size = 28, active = false, className }: { size?: number; active?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <span
        className={cn('absolute inset-0 rounded-full brand-gradient', active && 'orb')}
        style={{ boxShadow: '0 0 18px rgba(69,184,238,0.55), inset 0 1px 1px rgba(255,255,255,0.6)' }}
      />
      <span
        className="absolute rounded-full bg-white/70 blur-[2px]"
        style={{ width: size * 0.32, height: size * 0.18, top: size * 0.16, left: size * 0.26 }}
      />
    </span>
  );
}
