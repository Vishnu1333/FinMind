'use client';

import { ViewTransition, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  X,
} from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import CommandPalette from '@/components/CommandPalette';
import { OceanBackdrop } from '@/components/graphics';
import { AiOrb, useSpecular } from '@/components/glass';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { NAV_SECTIONS, PAGE_TITLES, type NavItem } from '@/lib/nav';
import { cn } from '@/components/ui';

const SIDEBAR_KEY = 'finmind-sidebar';

function Wordmark({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 px-1 focus-ring rounded-xl" aria-label="FinMind dashboard">
      <span className="relative w-9 h-9 rounded-[12px] brand-gradient flex items-center justify-center shadow-[0_4px_14px_rgba(40,120,232,0.4),inset_0_1px_0_rgba(255,255,255,0.45)] shrink-0">
        <Sparkles className="w-[18px] h-[18px] text-white" />
      </span>
      <span
        className={cn(
          'text-[17px] font-semibold tracking-tight text-ink-950 whitespace-nowrap transition-[opacity,transform] duration-300 ease-[var(--ease-out)]',
          collapsed ? 'opacity-0 -translate-x-2 pointer-events-none' : 'opacity-100',
        )}
      >
        Fin<span className="text-primary-600">Mind</span>
      </span>
    </Link>
  );
}

function NavLink({
  item,
  active,
  collapsed,
  onNavigate,
  badge,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
  badge?: number;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      data-nav={item.href}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? item.name : undefined}
      className={cn(
        'press focus-ring group relative z-10 flex items-center gap-3 h-10 rounded-xl text-[13.5px] font-medium',
        collapsed ? 'justify-center px-0' : 'px-3',
        active ? 'text-primary-700 dark:text-ink-950' : 'text-ink-600 hover:text-ink-950 hover:bg-ink-950/[0.04] dark:hover:bg-white/[0.05]',
      )}
    >
      <Icon
        className={cn(
          'w-[18px] h-[18px] shrink-0 transition-transform duration-300 ease-[var(--ease-spring)] group-hover:scale-110 group-hover:-rotate-6',
          active ? 'text-primary-600' : '',
        )}
      />
      <span
        className={cn(
          'truncate transition-[opacity,transform] duration-200',
          collapsed ? 'sr-only' : 'opacity-100',
        )}
      >
        {item.name}
      </span>
      {badge !== undefined && badge > 0 && (
        <span
          className={cn(
            'tabular text-[10.5px] font-bold rounded-full bg-primary-600 text-on-primary text-center',
            collapsed ? 'absolute top-1 right-1.5 min-w-[16px] px-1' : 'ml-auto px-1.5 py-0.5 min-w-[18px]',
          )}
        >
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </Link>
  );
}

/** Nav list with one glass "puck" that slides to the active page. */
function SidebarNav({
  collapsed = false,
  onNavigate,
  unread,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
  unread: number;
}) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const [puck, setPuck] = useState<{ top: number; height: number } | null>(null);
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/');

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const el = Array.from(nav.querySelectorAll<HTMLElement>('[data-nav]')).find((n) =>
        isActive(n.dataset.nav ?? ''),
      );
      setPuck(el ? { top: el.offsetTop, height: el.offsetHeight } : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- isActive depends only on pathname
  }, [pathname, collapsed]);

  return (
    <nav ref={navRef} aria-label="Main" className="relative flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 space-y-4">
      {puck && (
        <span
          aria-hidden
          className="glass-tinted glass-specular absolute left-3 right-3 rounded-xl !shadow-[inset_0_1px_0_var(--glass-top-highlight),0_4px_14px_-4px_rgba(40,120,232,0.35)] transition-[transform,height] duration-[420ms] ease-[var(--ease-spring)]"
          style={{ top: 0, height: puck.height, transform: `translateY(${puck.top}px)` }}
        />
      )}
      {NAV_SECTIONS.map((section) => (
        <div key={section.label}>
          <p
            className={cn(
              'px-3 mb-1 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-ink-400 whitespace-nowrap transition-opacity duration-200',
              collapsed && 'opacity-0 h-0 mb-0 overflow-hidden',
            )}
          >
            {section.label}
          </p>
          <div className="space-y-0.5">
            {section.items.map((item) => (
              <NavLink
                key={item.href}
                item={item}
                active={isActive(item.href)}
                collapsed={collapsed}
                onNavigate={onNavigate}
                badge={item.href === '/notifications' ? unread : undefined}
              />
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

function AskLauncher() {
  const ref = useSpecular<HTMLAnchorElement>();
  return (
    <Link
      ref={ref}
      href="/assistant"
      className="glass-tinted glass-specular glass-pointer press focus-ring hidden sm:flex items-center gap-2 h-9 pl-1.5 pr-3.5 rounded-full text-[13px] font-semibold text-primary-700 dark:text-ink-950"
    >
      <AiOrb size={24} />
      Ask FinMind AI
    </Link>
  );
}

function UserMenu({ email, business, onLogout }: { email: string; business?: string; onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div ref={wrapRef} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="press focus-ring flex items-center gap-1.5 h-9 pl-1 pr-2 rounded-full hover:bg-ink-950/[0.04] dark:hover:bg-white/[0.06]"
      >
        <span className="w-7 h-7 rounded-full brand-gradient text-white flex items-center justify-center text-[11px] font-semibold">
          {email.slice(0, 2).toUpperCase()}
        </span>
        <ChevronDown className={cn('w-3.5 h-3.5 text-ink-500 transition-transform duration-200', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="menu" className="glass glass-strong glass-specular animate-pop absolute right-0 top-11 w-64 rounded-2xl p-1.5 z-50">
          <div className="px-3 py-2.5">
            <p className="text-[13px] font-semibold text-ink-950 truncate">{email}</p>
            {business && <p className="text-[12px] text-ink-500 truncate">{business}</p>}
          </div>
          <div className="h-px bg-line mx-2 my-1" />
          <Link
            role="menuitem"
            href="/settings"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 px-3 h-9 rounded-xl text-[13px] text-ink-700 hover:bg-primary-50 hover:text-ink-950"
          >
            <SettingsIcon className="w-4 h-4" /> Settings &amp; appearance
          </Link>
          <button
            role="menuitem"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 h-9 rounded-xl text-[13px] text-negative-600 hover:bg-negative-50"
          >
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [unread, setUnread] = useState(0);

  const isAuthPage = pathname === '/login' || pathname === '/register';
  const isRoot = pathname === '/';

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the saved sidebar width after hydration
      setCollapsed(localStorage.getItem(SIDEBAR_KEY) === 'collapsed');
    } catch {
      /* storage unavailable */
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(SIDEBAR_KEY, c ? 'expanded' : 'collapsed');
      } catch {
        /* storage unavailable */
      }
      return !c;
    });
  }, []);

  // ⌘K / Ctrl+K opens the command palette.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (isRoot) router.replace(api.getToken() ? '/dashboard' : '/login');
  }, [isRoot, router]);

  useEffect(() => {
    if (!loading && !isAuthPage && !isRoot && !api.getToken()) router.replace('/login');
  }, [loading, isAuthPage, isRoot, router]);

  useEffect(() => {
    if (isAuthPage || isRoot || !api.getToken()) return;
    let cancelled = false;
    api
      .get<{ unread_count: number }>('/notifications/unread-count')
      .then((res) => {
        if (!cancelled) setUnread(res.unread_count ?? 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pathname, isAuthPage, isRoot]);

  if (isAuthPage || isRoot) return <>{children}</>;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <OceanBackdrop />
        <div className="relative flex items-center gap-3 text-ink-500">
          <AiOrb size={30} active />
          <span className="text-sm font-medium">Loading FinMind…</span>
        </div>
      </div>
    );
  }

  if (!user) return <>{children}</>;

  const title = PAGE_TITLES[pathname] ?? (pathname === '/knowledge' ? 'Ask Documents' : 'FinMind');
  const today = new Date().toLocaleDateString('en-MY', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <div className="min-h-screen bg-canvas">
      <OceanBackdrop />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-surface focus:text-ink-950 focus:shadow-[var(--shadow-pop)]"
      >
        Skip to content
      </a>

      {/* Desktop floating glass sidebar */}
      <aside
        className={cn(
          'glass glass-specular hidden lg:flex fixed top-3 bottom-3 left-3 z-40 flex-col rounded-[24px] transition-[width] duration-[380ms] ease-[var(--ease-out)]',
          collapsed ? 'w-[76px]' : 'w-[252px]',
        )}
      >
        <div className={cn('flex items-center h-16 shrink-0', collapsed ? 'justify-center px-2' : 'px-4')}>
          <Wordmark collapsed={collapsed} />
        </div>
        <SidebarNav collapsed={collapsed} unread={unread} />
        <div className="p-3 border-t border-line/70">
          <button
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'press focus-ring w-full flex items-center gap-3 h-9 rounded-xl text-[12.5px] font-medium text-ink-500 hover:text-ink-950 hover:bg-ink-950/[0.04] dark:hover:bg-white/[0.05]',
              collapsed ? 'justify-center' : 'px-3',
            )}
          >
            {collapsed ? <PanelLeftOpen className="w-[18px] h-[18px]" /> : <PanelLeftClose className="w-[18px] h-[18px]" />}
            {!collapsed && 'Collapse'}
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Navigation">
          <button
            aria-label="Close menu"
            className="absolute inset-0 bg-navy-950/40 backdrop-blur-[3px] animate-fade-in"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="glass glass-strong glass-specular absolute top-2 bottom-2 left-2 w-[284px] rounded-[24px] flex flex-col drawer-in">
            <div className="flex items-center justify-between h-16 px-4">
              <Wordmark />
              <button
                onClick={() => setDrawerOpen(false)}
                className="press focus-ring p-2 rounded-xl text-ink-500 hover:text-ink-950"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <SidebarNav onNavigate={() => setDrawerOpen(false)} unread={unread} />
            <div className="p-3 border-t border-line/70 space-y-2">
              <ThemeToggle showLabels className="w-full!" />
              <button
                onClick={() => logout()}
                className="press focus-ring w-full flex items-center gap-3 px-3 h-10 rounded-xl text-[13.5px] font-medium text-ink-600 hover:text-negative-600 hover:bg-negative-50"
              >
                <LogOut className="w-[18px] h-[18px]" />
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />

      {/* Main column */}
      <div
        className={cn(
          'relative z-10 flex flex-col min-h-screen transition-[padding] duration-[380ms] ease-[var(--ease-out)]',
          collapsed ? 'lg:pl-[92px]' : 'lg:pl-[268px]',
        )}
      >
        {/* Floating glass toolbar */}
        <header className="sticky top-0 z-30 px-3 sm:px-4 lg:px-5 pt-3">
          <div className="glass glass-specular h-14 rounded-[20px] px-3 sm:px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden press focus-ring p-2 -ml-1 rounded-xl text-ink-600 hover:bg-ink-950/[0.04]"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h2 key={title} className="text-[15px] font-semibold text-ink-950 leading-tight truncate animate-fade-in">
                  {title}
                </h2>
                <p className="text-[11.5px] text-ink-500 truncate hidden sm:block">{today}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPaletteOpen(true)}
                className="press focus-ring hidden md:flex items-center gap-2 h-9 w-[200px] xl:w-[240px] px-3 rounded-full bg-ink-950/[0.04] dark:bg-white/[0.06] border border-line/70 text-[13px] text-ink-500 hover:text-ink-800 hover:border-primary-500/40"
                aria-label="Open command palette"
              >
                <Search className="w-4 h-4" />
                <span className="flex-1 text-left">Search or ask…</span>
                <kbd className="text-[10.5px] font-semibold text-ink-400 border border-line rounded-md px-1.5">⌘K</kbd>
              </button>
              <button
                onClick={() => setPaletteOpen(true)}
                className="md:hidden press focus-ring p-2 rounded-full text-ink-500 hover:text-ink-900"
                aria-label="Open command palette"
              >
                <Search className="w-5 h-5" />
              </button>
              <ThemeToggle className="hidden xl:grid" />
              <AskLauncher />
              <Link
                href="/notifications"
                className="press focus-ring relative p-2 rounded-full text-ink-500 hover:text-ink-900 hover:bg-ink-950/[0.04] dark:hover:bg-white/[0.06]"
                aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
              >
                <Bell className={cn('w-5 h-5', unread > 0 && 'bell-ring')} />
                {unread > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-negative-500 ring-2 ring-[var(--glass-bg-strong)]" />
                )}
              </Link>
              <UserMenu email={user.email} business={user.business_name} onLogout={() => logout()} />
            </div>
          </div>
        </header>

        {/* Route changes run as a view transition: the old page settles out and
            the new one rises in. Browsers without the API use .animate-page. */}
        <ViewTransition key={pathname} enter="page-swap" exit="page-swap" default="none">
          <main
            id="main"
            className="animate-page flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-[1240px] w-full mx-auto min-w-0"
          >
            {children}
          </main>
        </ViewTransition>
      </div>
    </div>
  );
}
