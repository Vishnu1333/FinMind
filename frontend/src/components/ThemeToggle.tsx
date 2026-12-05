'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type ThemePreference } from '@/lib/theme';
import { cn } from '@/components/ui';

const OPTIONS: { id: ThemePreference; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

/** Segmented Light / Dark / System control with a sliding indicator. */
export default function ThemeToggle({ className, showLabels = false }: { className?: string; showLabels?: boolean }) {
  const { preference, setPreference } = useTheme();
  const index = OPTIONS.findIndex((o) => o.id === preference);

  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      className={cn(
        'relative grid grid-cols-3 p-0.5 rounded-xl bg-ink-100/80 border border-line',
        showLabels ? 'w-[252px]' : 'w-[104px]',
        className,
      )}
    >
      <span
        aria-hidden
        className="absolute top-0.5 bottom-0.5 left-0.5 rounded-[10px] bg-surface shadow-[var(--shadow-card)] transition-transform duration-200 ease-out"
        style={{ width: 'calc((100% - 4px) / 3)', transform: `translateX(${Math.max(index, 0) * 100}%)` }}
      />
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = preference === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            title={`${opt.label} theme`}
            onClick={() => setPreference(opt.id)}
            className={cn(
              'focus-ring relative z-10 flex items-center justify-center gap-1.5 h-7 rounded-[10px] text-[12.5px] font-medium transition-colors duration-150',
              active ? 'text-primary-600' : 'text-ink-500 hover:text-ink-900',
            )}
          >
            <Icon className="w-[15px] h-[15px]" />
            {showLabels ? opt.label : <span className="sr-only">{opt.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
