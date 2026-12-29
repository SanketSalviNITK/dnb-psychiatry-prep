'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Moon, Sun } from 'lucide-react';
import type { ResidencyTrack } from '@/domain/scoring/nbems';
import type { UserProfileRecord } from '@/storage/db';
import { profileRepo } from '@/storage/repositories/profile.repo';
import { QuietEucalyptusMark } from '@/components/common/AppShell';
import { DisclaimerFooter } from '@/components/common/DisclaimerFooter';
import { useTheme } from '@/components/common/ThemeProvider';

export interface OnboardingClientProps {
  onComplete?: (profile: UserProfileRecord) => void;
}

const TRACK_OPTIONS: Array<{
  value: ResidencyTrack;
  title: string;
  description: string;
  highlight: string;
}> = [
  {
    value: '3yr_primary',
    title: '3-Year Primary DNB (Post-MBBS)',
    description:
      'Complete residency planner with thesis protocol, Year-2 assessment, and full thesis reminders alongside essays and practical stations.',
    highlight: 'Theory + Practical',
  },
  {
    value: '2yr_pdcet',
    title: '2-Year Secondary DNB (Post-Diploma / PDCET)',
    description:
      'Condensed post-diploma timeline with 90-day protocol, Year-1 assessment, and focused essay + OSCE pacing.',
    highlight: 'Accelerated Path',
  },
  {
    value: 'practical_repeater',
    title: 'Practical-Only Repeater',
    description:
      'Straight into 4-minute OSCE stations, ward quick-cards, and practical readiness targeting 150 / 300 with zero grace marks.',
    highlight: 'OSCE First',
  },
];

export function OnboardingClient({ onComplete }: OnboardingClientProps) {
  const router = useRouter();
  const { mode, preference, toggleMode } = useTheme();
  const [track, setTrack] = useState<ResidencyTrack>('3yr_primary');
  const [joiningDateIso, setJoiningDateIso] = useState('');
  const [targetSession, setTargetSession] = useState<'June' | 'December' | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isPracticalOnly = track === 'practical_repeater';
  const isDark = mode === 'dark';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const saved = await profileRepo.saveProfile({
        track,
        joiningDateIso: isPracticalOnly ? null : joiningDateIso.trim() || null,
        targetSession: isPracticalOnly ? null : targetSession,
        themePreference: preference,
      });

      try {
        await navigator.storage?.persist?.();
      } catch {
        // Storage persistence is optional and silently ignored when unsupported.
      }

      if (onComplete) {
        onComplete(saved);
      } else {
        router.push('/');
      }
    } catch {
      setErrorMessage(
        'Could not save your study track on this device. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="atmospheric-mist flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 px-4 py-8 sm:px-6 sm:py-12">
        <header className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <QuietEucalyptusMark className="h-11 w-11 shrink-0" />
              <div className="flex flex-col gap-1">
                <span className="text-base font-semibold tracking-tight text-[var(--text)]">
                  DNB Psychiatry Prep
                </span>
                <span className="inline-flex w-fit items-center rounded-full border border-[var(--primary)]/20 bg-[var(--primary-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--primary)]">
                  Works Offline · Free
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleMode}
              aria-label={
                isDark
                  ? 'Switch to Daylight Ward theme'
                  : 'Switch to Night Duty theme'
              }
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-soft)]"
            >
              {isDark ? (
                <Sun className="h-5 w-5 text-[var(--amber)]" aria-hidden="true" />
              ) : (
                <Moon className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-4xl">
              Choose your residency track
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[var(--muted)] sm:text-base">
              We tailor your home dashboard, reminders, and study order to your
              exam stage. Everything stays saved on this device — ready in wards
              with no signal.
            </p>
          </div>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          <div
            role="radiogroup"
            aria-label="Residency track"
            className="grid gap-3.5"
          >
            {TRACK_OPTIONS.map((option) => {
              const selected = track === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setTrack(option.value)}
                  className={`flex min-h-[88px] w-full items-start justify-between gap-4 rounded-2xl border p-4 text-left transition-all sm:p-5 ${
                    selected
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)]/70 shadow-sm'
                      : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)]/40'
                  }`}
                >
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-[var(--text)]">
                        {option.title}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          selected
                            ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                            : 'bg-[var(--surface-soft)] text-[var(--muted)]'
                        }`}
                      >
                        {option.highlight}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-[var(--muted)]">
                      {option.description}
                    </p>
                  </div>

                  <span
                    aria-hidden="true"
                    className={`mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                      selected
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                        : 'border-[var(--border)] bg-[var(--surface)]'
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5" />}
                  </span>
                </button>
              );
            })}
          </div>

          {!isPracticalOnly && (
            <section className="grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-2 sm:p-5">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="joining-date"
                  className="text-sm font-medium text-[var(--text)]"
                >
                  Joining Date (optional)
                </label>
                <input
                  id="joining-date"
                  type="date"
                  value={joiningDateIso}
                  onChange={(e) => setJoiningDateIso(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/50 px-3 text-sm text-[var(--text)] tabular-nums"
                />
                <p className="text-xs text-[var(--muted)]">
                  Used to calculate thesis protocol and submission reminders.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-[var(--text)]">
                  Target Exam Session (optional)
                </span>
                <div className="flex flex-wrap gap-2">
                  {(['June', 'December'] as const).map((session) => {
                    const active = targetSession === session;
                    return (
                      <button
                        key={session}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setTargetSession(active ? null : session)
                        }
                        className={`inline-flex min-h-[44px] items-center justify-center rounded-xl border px-4 text-sm font-medium transition-colors ${
                          active
                            ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                            : 'border-[var(--border)] bg-[var(--surface-soft)]/50 text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        {session}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-[var(--muted)]">
                  You can update this anytime in Settings.
                </p>
              </div>
            </section>
          )}

          {errorMessage && (
            <p
              role="alert"
              className="rounded-xl border border-[var(--crimson)]/30 bg-[var(--crimson-soft)] px-4 py-3 text-sm text-[var(--crimson)]"
            >
              {errorMessage}
            </p>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[var(--muted)]">
              Saved on this device · No account needed
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-6 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              <span>{submitting ? 'Saving...' : 'Start Studying'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>

      <DisclaimerFooter />
    </div>
  );
}
