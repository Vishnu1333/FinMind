'use client';

import { forwardRef, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';
import { AccuracyTag, type AccuracyKind } from '@/components/accuracy';

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

/* -------------------------------------------------------------------------- */
/* Surfaces                                                                    */
/* -------------------------------------------------------------------------- */

export function Card({
  children,
  className,
  hover = false,
  accuracy,
}: {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
  /** Small corner label: how exact this card's figures are. */
  accuracy?: AccuracyKind;
}) {
  return (
    <div
      className={cn(
        'relative rounded-[18px] bg-surface border border-line shadow-[var(--shadow-card)]',
        hover && 'lift',
        className,
      )}
    >
      {accuracy && <AccuracyTag kind={accuracy} className="absolute top-2.5 right-3.5 z-[1]" />}
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  className,
  accuracy,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  /** Small corner label: how exact this section's figures are. */
  accuracy?: AccuracyKind;
}) {
  return (
    <div className={cn('flex items-start justify-between gap-4 px-6 pt-5 pb-4', className)}>
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold text-ink-950 leading-tight">{title}</h3>
        {subtitle && <p className="text-[13px] text-ink-500 mt-0.5">{subtitle}</p>}
      </div>
      {(action || accuracy) && (
        <div className="shrink-0 flex flex-col items-end gap-2">
          {accuracy && <AccuracyTag kind={accuracy} />}
          {action}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Buttons                                                                     */
/* -------------------------------------------------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'glass';
type ButtonSize = 'sm' | 'md';

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'btn-shine bg-primary-600 text-on-primary hover:bg-primary-700 shadow-[var(--shadow-primary)] bg-[linear-gradient(180deg,rgba(255,255,255,0.16),transparent)]',
  secondary:
    'bg-surface text-ink-800 border border-line hover:bg-surface-soft hover:border-primary-500/35',
  ghost: 'text-ink-600 hover:bg-surface-soft hover:text-ink-900',
  danger: 'bg-negative-500 text-white hover:bg-negative-600 dark:text-[#1a0508]',
  glass: 'glass glass-specular text-ink-800 hover:text-ink-950',
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, className, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'press focus-ring inline-flex items-center justify-center font-medium select-none',
        'disabled:opacity-50 disabled:pointer-events-none',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
});

/* -------------------------------------------------------------------------- */
/* Badges                                                                      */
/* -------------------------------------------------------------------------- */

type BadgeTone = 'neutral' | 'positive' | 'negative' | 'caution' | 'primary' | 'ink';

const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-ink-100 text-ink-700',
  positive: 'bg-positive-50 text-positive-600',
  negative: 'bg-negative-50 text-negative-600',
  caution: 'bg-caution-50 text-caution-600',
  primary: 'bg-primary-50 text-primary-600',
  ink: 'bg-navy-900 text-white',
};

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold tracking-wide',
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Form controls                                                               */
/* -------------------------------------------------------------------------- */

export const inputClass =
  'focus-ring w-full h-10 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink-900 placeholder:text-ink-400 transition-colors hover:border-primary-500/40 focus:border-primary-500';

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} className={cn(inputClass, className)} {...props} />;
  },
);

export const Select = forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className, children, ...props }, ref) {
  return (
    <select
      ref={ref}
      className={cn(inputClass, 'pr-8 appearance-none bg-[url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%235C6B8A%27 stroke-width=%272%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27m6 9 6 6 6-6%27/%3E%3C/svg%3E")] bg-[position:right_12px_center] bg-no-repeat', className)}
      {...props}
    >
      {children}
    </select>
  );
});

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <label className={cn('flex items-center justify-between gap-4 select-none', disabled ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer')}>
      <span>
        <span className="text-sm font-medium text-ink-900">{label}</span>
        {description && <span className="block text-[12.5px] text-ink-500">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'focus-ring relative w-11 h-6 rounded-full transition-colors duration-200 shrink-0',
          checked ? 'bg-primary-600' : 'bg-ink-200',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-[0_1px_3px_rgba(16,36,61,0.3)] transition-transform duration-300 ease-[var(--ease-spring)]',
            checked && 'translate-x-5',
          )}
        />
      </button>
    </label>
  );
}

/* -------------------------------------------------------------------------- */
/* Tabs                                                                        */
/* -------------------------------------------------------------------------- */

export function Tabs({
  tabs,
  active,
  onChange,
  className,
}: {
  tabs: { id: string; label: string; icon?: React.ReactNode }[];
  active: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const el = list.querySelector<HTMLButtonElement>(`[data-tab-id="${CSS.escape(active)}"]`);
      if (el) setIndicator({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(list);
    return () => ro.disconnect();
  }, [active, tabs.length]);

  return (
    <div
      ref={listRef}
      role="tablist"
      className={cn('relative flex items-center gap-1 p-1 bg-ink-100/70 border border-line/60 rounded-[14px] w-fit max-w-full overflow-x-auto', className)}
    >
      {indicator && (
        <span
          aria-hidden
          className="absolute top-1 bottom-1 rounded-[10px] bg-surface shadow-[0_1px_2px_rgba(16,36,61,0.08),0_4px_12px_rgba(16,36,61,0.08)] transition-[transform,width] duration-[360ms] ease-[var(--ease-spring)]"
          style={{ width: indicator.width, transform: `translateX(${indicator.left - 4}px)`, left: 4 }}
        />
      )}
      {tabs.map((tab) => (
        <button
          key={tab.id}
          data-tab-id={tab.id}
          role="tab"
          aria-selected={active === tab.id}
          onClick={() => onChange(tab.id)}
          className={cn(
            'press focus-ring relative z-10 flex items-center gap-1.5 px-3.5 h-8 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors duration-150',
            active === tab.id ? 'text-ink-950' : 'text-ink-500 hover:text-ink-800',
          )}
        >
          {tab.icon}
          {tab.label}
        </button>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Modal                                                                       */
/* -------------------------------------------------------------------------- */

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  // Escape closes; focus moves into the dialog and returns to the trigger.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;
  // Drawn at the top of the page (a portal), so no page animation or panel
  // can trap it underneath the sidebar or toolbar.
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        aria-label="Close"
        className="absolute inset-0 bg-navy-950/40 backdrop-blur-[6px]"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] flex flex-col rounded-[22px] bg-surface border border-line shadow-[var(--shadow-pop)] animate-dialog overflow-hidden outline-none"
      >
        <div className="shrink-0 flex items-center justify-between gap-3 bg-surface-soft border-b border-line px-6 py-4">
          <h3 className="text-[17px] font-semibold text-ink-950">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="press focus-ring -mr-2 p-1.5 rounded-full text-ink-400 hover:text-ink-800">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="px-6 pt-4 pb-6 overflow-y-auto overscroll-contain">
          <div className="text-sm text-ink-600 leading-relaxed">{children}</div>
          {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* -------------------------------------------------------------------------- */
/* Skeletons & loaders                                                         */
/* -------------------------------------------------------------------------- */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton-shimmer rounded-lg', className)} />;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('w-5 h-5 text-ink-400 animate-spin', className)} />;
}

/* -------------------------------------------------------------------------- */
/* Stat tile                                                                   */
/* -------------------------------------------------------------------------- */

export function Stat({
  label,
  value,
  sub,
  tone = 'neutral',
  icon,
  className,
  spark,
  accuracy,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  /** Small label under the figure: how exact it is. */
  accuracy?: AccuracyKind;
  tone?: 'neutral' | 'positive' | 'negative' | 'primary';
  icon?: React.ReactNode;
  className?: string;
  /** Optional small trend drawn under the value (pass real series only). */
  spark?: React.ReactNode;
}) {
  const toneText =
    tone === 'positive'
      ? 'text-positive-600'
      : tone === 'negative'
        ? 'text-negative-600'
        : tone === 'primary'
          ? 'text-primary-600'
          : 'text-ink-950';
  return (
    <Card hover className={cn('p-5', className)}>
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] font-medium text-ink-500 tracking-wide uppercase">
          {label}
        </span>
        {icon && (
          <span className="w-8 h-8 rounded-lg bg-surface-soft text-primary-600 flex items-center justify-center">
            {icon}
          </span>
        )}
      </div>
      <div className={cn('tabular mt-2 text-[26px] font-semibold tracking-tight', toneText)}>
        {value}
      </div>
      {sub && <div className="text-[12.5px] text-ink-500 mt-1">{sub}</div>}
      {spark && <div className="mt-3 -mx-1 h-9">{spark}</div>}
      {accuracy && <AccuracyTag kind={accuracy} className="mt-3" />}
    </Card>
  );
}
