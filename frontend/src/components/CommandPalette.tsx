'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CornerDownLeft, Search, Sparkles } from 'lucide-react';
import { ASK_HANDOFF_KEY, NAV_ITEMS } from '@/lib/nav';
import { cn } from '@/components/ui';

interface Entry {
  id: string;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

/**
 * ⌘K / Ctrl+K glass command palette: jump to any page or hand a question to
 * FinMind AI. Keyboard: ↑ ↓ to move, Enter to run, Esc to close.
 */
export default function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const entries = useMemo<Entry[]>(() => {
    const q = query.trim().toLowerCase();
    const pages: Entry[] = NAV_ITEMS.filter(
      (i) => !q || i.name.toLowerCase().includes(q) || (i.keywords ?? '').includes(q),
    ).map((i) => ({
      id: i.href,
      label: i.name,
      hint: 'Go to page',
      icon: i.icon,
      run: () => router.push(i.href),
    }));
    const ask: Entry[] = q
      ? [
          {
            id: 'ask',
            label: `Ask FinMind AI: “${query.trim()}”`,
            hint: 'Answer from your verified data',
            icon: Sparkles,
            run: () => {
              try {
                sessionStorage.setItem(ASK_HANDOFF_KEY, query.trim());
              } catch {
                /* storage unavailable: open the assistant without a question */
              }
              router.push('/assistant');
            },
          },
        ]
      : [];
    return [...pages, ...ask];
  }, [query, router]);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the palette each time it opens
    setQuery('');
    setIndex(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!open) return null;

  const active = Math.min(index, Math.max(entries.length - 1, 0));
  const run = (e: Entry | undefined) => {
    if (!e) return;
    onClose();
    e.run();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command palette">
      <button aria-label="Close command palette" className="absolute inset-0 bg-navy-950/30 backdrop-blur-[3px] animate-fade-in" onClick={onClose} />
      <div className="glass glass-strong glass-specular relative w-full max-w-xl rounded-[22px] overflow-hidden animate-dialog">
        <div className="flex items-center gap-3 px-4 h-14 border-b border-line/70">
          <Search className="w-[18px] h-[18px] text-ink-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setIndex((i) => Math.min(i + 1, entries.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                run(entries[active]);
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
            placeholder="Search pages or ask FinMind AI…"
            aria-label="Search pages or ask FinMind AI"
            aria-activedescendant={entries[active] ? `cmd-${entries[active].id}` : undefined}
            aria-controls="cmd-list"
            className="flex-1 bg-transparent outline-none text-[15px] text-ink-950 placeholder:text-ink-400"
          />
          <kbd className="hidden sm:inline text-[11px] font-medium text-ink-400 border border-line rounded-md px-1.5 py-0.5">Esc</kbd>
        </div>
        <ul id="cmd-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {entries.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-ink-500">No matching pages.</li>}
          {entries.map((e, i) => {
            const Icon = e.icon;
            const selected = i === active;
            return (
              <li
                key={e.id}
                id={`cmd-${e.id}`}
                role="option"
                aria-selected={selected}
                onMouseMove={() => setIndex(i)}
                onClick={() => run(e)}
                className={cn(
                  'flex items-center gap-3 px-3 h-11 rounded-xl cursor-pointer transition-colors duration-100',
                  selected ? 'bg-primary-50 text-ink-950' : 'text-ink-700',
                )}
              >
                <span
                  className={cn(
                    'w-7 h-7 rounded-lg flex items-center justify-center shrink-0',
                    e.id === 'ask' ? 'brand-gradient text-white' : 'bg-surface-soft text-primary-600',
                  )}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="flex-1 min-w-0 truncate text-[13.5px] font-medium">{e.label}</span>
                <span className="text-[11.5px] text-ink-400 hidden sm:inline">{e.hint}</span>
                {selected && <CornerDownLeft className="w-3.5 h-3.5 text-ink-400" />}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
