'use client';

import Link from 'next/link';
import {
  BookOpen,
  Clock,
  Home,
  Layers,
  Moon,
  Scale,
  Settings,
  Sun,
  Video,
} from 'lucide-react';
import { DisclaimerFooter } from './DisclaimerFooter';
import { useTheme } from './ThemeProvider';

export type NavKey =
  | 'home'
  | 'pyq'
  | 'osce'
  | 'legal'
  | 'ward'
  | 'videos'
  | 'settings';

export interface AppShellProps {
  activeNav: NavKey;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}

interface NavItem {
  key: NavKey;
  label: string;
  mobileLabel: string;
  href: string;
  icon: typeof Home;
}

const PRIMARY_NAV: NavItem[] = [
  { key: 'home', label: 'Home', mobileLabel: 'Home', href: '/', icon: Home },
  {
    key: 'pyq',
    label: 'PYQ Essays',
    mobileLabel: 'Essays',
    href: '/pyq/',
    icon: BookOpen,
  },
  {
    key: 'osce',
    label: '4-Min OSCE',
    mobileLabel: 'OSCE',
    href: '/osce/',
    icon: Clock,
  },
  {
    key: 'legal',
    label: 'Laws & IDEAS',
    mobileLabel: 'Laws',
    href: '/medico-legal/',
    icon: Scale,
  },
  {
    key: 'ward',
    label: 'Ward Cards',
    mobileLabel: 'Ward',
    href: '/ward-cards/',
    icon: Layers,
  },
];

const SIDEBAR_NAV: NavItem[] = [
  ...PRIMARY_NAV,
  {
    key: 'videos',
    label: 'Videos',
    mobileLabel: 'Videos',
    href: '/videos/',
    icon: Video,
  },
  {
    key: 'settings',
    label: 'Settings',
    mobileLabel: 'Settings',
    href: '/settings/',
    icon: Settings,
  },
];

export function QuietEucalyptusMark({
  className = 'h-9 w-9',
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="12" fill="var(--primary-soft)" />
      <path
        d="M20 31V11"
        stroke="var(--primary)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M20 26C14.8 25.4 11.4 21.6 11.5 16.5C16.2 16.6 19.6 19.9 20 25.2"
        fill="var(--primary)"
        fillOpacity="0.18"
        stroke="var(--primary)"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M20 21C25.2 20.4 28.6 16.6 28.5 11.5C23.8 11.6 20.4 14.9 20 20.2"
        fill="var(--primary)"
        fillOpacity="0.28"
        stroke="var(--primary)"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="9.5" r="2" fill="var(--primary)" />
    </svg>
  );
}

export function AppShell({
  activeNav,
  title,
  subtitle,
  children,
}: AppShellProps) {
  const { mode, toggleMode } = useTheme();
  const isDark = mode === 'dark';

  return (
    <div className="atmospheric-mist flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
      {/* Tablet & Desktop left sidebar rail */}
      <aside
        aria-label="Study navigation"
        className="hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-60 md:flex-col md:border-r md:border-[var(--border)] md:bg-[var(--surface)]/95 md:backdrop-blur"
      >
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-4">
          <QuietEucalyptusMark className="h-9 w-9 shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-[var(--text)]">
              DNB Psychiatry
            </p>
            <span className="inline-flex items-center rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--primary)]">
              Works Offline
            </span>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1 p-3">
          {SIDEBAR_NAV.map(({ key, label, href, icon: Icon }) => {
            const active = activeNav === key;
            return (
              <Link
                key={key}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--text)]'
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex flex-col gap-2 border-t border-[var(--border)] p-3">
          <button
            type="button"
            onClick={toggleMode}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-sm font-medium text-[var(--text)] transition-colors hover:border-[var(--primary)]/40"
          >
            <span className="flex items-center gap-2.5">
              {isDark ? (
                <Sun className="h-4 w-4 text-[var(--amber)]" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              )}
              <span>{isDark ? 'Daylight Ward' : 'Night Duty'}</span>
            </span>
            <span className="text-xs text-[var(--muted)]">
              {isDark ? 'Light' : 'Dark'}
            </span>
          </button>
          <p className="px-1 text-center text-[11px] text-[var(--muted)]">
            Saved on this device
          </p>
        </div>
      </aside>

      <div className="flex min-h-screen flex-1 flex-col md:pl-60">
        {/* Compact mobile top bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)]/95 px-3 py-2 backdrop-blur md:hidden">
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2.5 pr-2"
          >
            <QuietEucalyptusMark className="h-8 w-8 shrink-0" />
            <div className="leading-tight">
              <p className="text-sm font-semibold tracking-tight text-[var(--text)]">
                DNB Psychiatry
              </p>
              <p className="text-[11px] font-medium text-[var(--primary)]">
                Works Offline
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleMode}
              aria-label={
                isDark ? 'Switch to Daylight Ward theme' : 'Switch to Night Duty theme'
              }
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text)] hover:bg-[var(--surface-soft)]"
            >
              {isDark ? (
                <Sun className="h-5 w-5 text-[var(--amber)]" aria-hidden="true" />
              ) : (
                <Moon className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
              )}
            </button>
            <Link
              href="/settings/"
              aria-label="Settings"
              aria-current={activeNav === 'settings' ? 'page' : undefined}
              className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors ${
                activeNav === 'settings'
                  ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'text-[var(--text)] hover:bg-[var(--surface-soft)]'
              }`}
            >
              <Settings className="h-5 w-5" aria-hidden="true" />
            </Link>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-5 sm:px-6 sm:py-8">
          {(title || subtitle) && (
            <header className="flex flex-col gap-1.5">
              {title && (
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-3xl">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="max-w-2xl text-sm leading-relaxed text-[var(--muted)] sm:text-base">
                  {subtitle}
                </p>
              )}
            </header>
          )}
          {children}
        </main>

        <div className="pb-20 md:pb-0">
          <DisclaimerFooter />
        </div>
      </div>

      {/* Mobile 5-tab fixed bottom navigation */}
      <nav
        aria-label="Primary study tabs"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-5">
          {PRIMARY_NAV.map(({ key, mobileLabel, href, icon: Icon }) => {
            const active = activeNav === key;
            return (
              <Link
                key={key}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition-colors ${
                  active
                    ? 'text-[var(--primary)]'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                    active ? 'bg-[var(--primary-soft)]' : ''
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <span>{mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
