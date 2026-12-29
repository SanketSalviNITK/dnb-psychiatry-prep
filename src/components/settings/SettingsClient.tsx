'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Monitor,
  Moon,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppShell } from '@/components/common/AppShell';
import {
  useTheme,
  type ThemePreference,
} from '@/components/common/ThemeProvider';
import { KB_BUNDLE } from '@/content/kb/bundle';
import type { ResidencyTrack } from '@/domain/scoring/nbems';
import {
  clearAllUserData,
  exportUserDataJson,
  importUserDataJson,
  type ImportBackupResult,
} from '@/storage/backup';
import type { UserProfileRecord } from '@/storage/db';
import { profileRepo } from '@/storage/repositories/profile.repo';

const TRACK_LABELS: Record<ResidencyTrack, string> = {
  '3yr_primary': '3-Year Primary DNB (Post-MBBS)',
  '2yr_pdcet': '2-Year Secondary DNB (Post-Diploma / PDCET)',
  practical_repeater: 'Practical-Only Repeater',
};

const TRACK_OPTIONS: Array<{
  value: ResidencyTrack;
  label: string;
  hint: string;
}> = [
  {
    value: '3yr_primary',
    label: '3-Year Primary DNB (Post-MBBS)',
    hint: 'Full timeline with thesis, essays, and OSCE stations.',
  },
  {
    value: '2yr_pdcet',
    label: '2-Year Secondary DNB (Post-Diploma / PDCET)',
    hint: 'Condensed post-diploma timeline with essays and OSCE.',
  },
  {
    value: 'practical_repeater',
    label: 'Practical-Only Repeater',
    hint: 'Focuses first on 4-minute OSCE stations and ward recall.',
  },
];

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  hint: string;
  icon: typeof Monitor;
}> = [
  {
    value: 'system',
    label: 'System',
    hint: 'Matches your device setting',
    icon: Monitor,
  },
  {
    value: 'light',
    label: 'Daylight Ward',
    hint: 'Soft bright sage contrast',
    icon: Sun,
  },
  {
    value: 'dark',
    label: 'Night Duty',
    hint: 'Low-glare dark screen',
    icon: Moon,
  },
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const LONG_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatPublishedDate(yyyyMm: string): { short: string; long: string } {
  const match = /^(\d{4})-(\d{2})$/.exec(yyyyMm.trim());
  if (!match) {
    return { short: yyyyMm, long: yyyyMm };
  }
  const year = match[1];
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) {
    return { short: yyyyMm, long: yyyyMm };
  }
  return {
    short: `${SHORT_MONTHS[monthIndex]} ${year}`,
    long: `${LONG_MONTHS[monthIndex]} ${year}`,
  };
}

function getBackupFilename(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `dnb-psych-backup-${yyyy}-${mm}-${dd}.json`;
}

function formatRestoreSummary(
  counts: Extract<ImportBackupResult, { ok: true }>['counts'],
): string {
  const parts: string[] = [];
  if (counts.profile > 0) parts.push('track settings');
  if (counts.pyqAttempts > 0) {
    parts.push(
      `${counts.pyqAttempts} ${counts.pyqAttempts === 1 ? 'essay attempt' : 'essay attempts'}`,
    );
  }
  if (counts.osceSessions > 0) {
    parts.push(
      `${counts.osceSessions} ${counts.osceSessions === 1 ? 'OSCE session' : 'OSCE sessions'}`,
    );
  }
  if (counts.wardCardStates > 0) {
    parts.push(
      `${counts.wardCardStates} ${counts.wardCardStates === 1 ? 'ward card record' : 'ward card records'}`,
    );
  }
  if (counts.ideasAssessments > 0) {
    parts.push(
      `${counts.ideasAssessments} ${counts.ideasAssessments === 1 ? 'disability case' : 'disability cases'}`,
    );
  }
  if (counts.studyAnnotations > 0) {
    parts.push(
      `${counts.studyAnnotations} ${counts.studyAnnotations === 1 ? 'saved note' : 'saved notes'}`,
    );
  }

  if (parts.length === 0) {
    return 'Backup restored. No newer items needed to be added.';
  }
  return `Backup restored — ${parts.join(', ')}.`;
}

function toPlainRestoreError(rawError: string): string {
  if (/malformed json|json backup file|unexpected/i.test(rawError)) {
    return "This backup couldn't be restored because the file text isn't valid JSON. Your existing progress on this device is safe.";
  }
  return "This backup couldn't be restored because it doesn't match a saved DNB Psychiatry backup. Your existing progress on this device is safe.";
}

export function SettingsClient() {
  const { preference, setPreference } = useTheme();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);

  // Track editor state
  const [editingTrack, setEditingTrack] = useState(false);
  const [draftTrack, setDraftTrack] = useState<ResidencyTrack>('3yr_primary');
  const [draftJoiningDate, setDraftJoiningDate] = useState('');
  const [draftTargetSession, setDraftTargetSession] = useState<
    'June' | 'December' | null
  >(null);
  const [savingTrack, setSavingTrack] = useState(false);
  const [trackMessage, setTrackMessage] = useState<string | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  // Backup & restore state
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [showPasteArea, setShowPasteArea] = useState(false);
  const [pastedJson, setPastedJson] = useState('');
  const [pendingReplaceRaw, setPendingReplaceRaw] = useState<string | null>(
    null,
  );
  const [importing, setImporting] = useState(false);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Clear all progress state
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearMessage, setClearMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    profileRepo
      .getProfile()
      .then((loaded) => {
        if (!active) return;
        setProfile(loaded);
        if (loaded) {
          setDraftTrack(loaded.track);
          setDraftJoiningDate(loaded.joiningDateIso ?? '');
          setDraftTargetSession(loaded.targetSession);
        }
      })
      .catch(() => {
        // Leave calm fallback if device storage cannot be read.
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const contentSummary = useMemo(() => {
    const { counts, publishedAt } = KB_BUNDLE.manifest;
    const total =
      counts.pyqs +
      counts.osceStations +
      counts.statuteCards +
      counts.mhcaFlows +
      counts.ipsCpgs +
      counts.wardCards;
    const formattedDate = formatPublishedDate(publishedAt);
    return {
      total,
      shortDate: formattedDate.short,
      longDate: formattedDate.long,
      breakdown: [
        { label: 'Essay Questions', count: counts.pyqs },
        { label: '4-Min OSCE Stations', count: counts.osceStations },
        { label: 'Indian Law Guides', count: counts.statuteCards },
        { label: 'MHCA 2017 Pathways', count: counts.mhcaFlows },
        { label: 'IPS Clinical Guides', count: counts.ipsCpgs },
        { label: 'Ward Quick-Cards', count: counts.wardCards },
      ],
    };
  }, []);

  const openTrackEditor = () => {
    setDraftTrack(profile?.track ?? '3yr_primary');
    setDraftJoiningDate(profile?.joiningDateIso ?? '');
    setDraftTargetSession(profile?.targetSession ?? null);
    setTrackMessage(null);
    setTrackError(null);
    setEditingTrack(true);
  };

  const handleSaveTrack = async (event: React.FormEvent) => {
    event.preventDefault();
    if (savingTrack) return;
    setSavingTrack(true);
    setTrackError(null);
    setTrackMessage(null);

    const isPracticalOnly = draftTrack === 'practical_repeater';
    try {
      const saved = await profileRepo.saveProfile({
        track: draftTrack,
        joiningDateIso: isPracticalOnly ? null : draftJoiningDate.trim() || null,
        targetSession: isPracticalOnly ? null : draftTargetSession,
        themePreference: preference,
      });
      setProfile(saved);
      setEditingTrack(false);
      setTrackMessage('Track and goals saved on this device.');
    } catch {
      setTrackError(
        'Could not save your track settings right now. Please try again.',
      );
    } finally {
      setSavingTrack(false);
    }
  };

  const handleDownloadBackup = async () => {
    if (exporting) return;
    setExporting(true);
    setExportMessage(null);
    setExportError(null);
    setClearMessage(null);

    let objectUrl: string | null = null;
    try {
      const json = await exportUserDataJson();
      const filename = getBackupFilename();
      const blob = new Blob([json], { type: 'application/json' });
      objectUrl = URL.createObjectURL(blob);

      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);

      setExportMessage(`Backup downloaded: ${filename}`);
    } catch {
      setExportError(
        'Could not prepare a backup file on this device. Please try again.',
      );
    } finally {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      setExporting(false);
    }
  };

  const executeImport = async (raw: string, mode: 'merge' | 'replace') => {
    if (importing) return;
    setImporting(true);
    setImportSuccess(null);
    setImportError(null);
    setClearMessage(null);

    try {
      const result = await importUserDataJson(raw, mode);
      if (!result.ok) {
        setImportError(toPlainRestoreError(result.error));
        return;
      }

      const restoredProfile = await profileRepo.getProfile();
      setProfile(restoredProfile);
      if (restoredProfile) {
        setDraftTrack(restoredProfile.track);
        setDraftJoiningDate(restoredProfile.joiningDateIso ?? '');
        setDraftTargetSession(restoredProfile.targetSession);
        if (restoredProfile.themePreference !== preference) {
          setPreference(restoredProfile.themePreference);
        }
      }

      setPendingReplaceRaw(null);
      setPastedJson('');
      setImportSuccess(formatRestoreSummary(result.counts));
    } catch {
      setImportError(
        "This backup couldn't be restored right now. Your existing progress on this device is safe.",
      );
    } finally {
      setImporting(false);
    }
  };

  const handleIncomingBackupText = async (raw: string) => {
    setImportSuccess(null);
    setImportError(null);
    if (!raw.trim()) {
      setImportError('Please choose a backup file or paste backup text first.');
      return;
    }

    if (importMode === 'replace') {
      setPendingReplaceRaw(raw);
      return;
    }

    await executeImport(raw, 'merge');
  };

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await handleIncomingBackupText(text);
    } catch {
      setImportError(
        'Could not read that file. Please try choosing it again or paste the backup text.',
      );
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleClearAllProgress = async () => {
    if (clearing) return;
    setClearing(true);
    setClearMessage(null);
    setImportSuccess(null);
    setImportError(null);
    setExportMessage(null);
    setExportError(null);

    try {
      await clearAllUserData();
      setProfile(null);
      setEditingTrack(false);
      setPendingReplaceRaw(null);
      setPastedJson('');
      setConfirmingClear(false);
      setClearMessage(
        'All progress on this device has been cleared. Study guides and practice questions stay ready to use.',
      );
    } catch {
      setImportError(
        'Could not clear progress right now. Please try again in a moment.',
      );
    } finally {
      setClearing(false);
    }
  };

  const isDraftPracticalOnly = draftTrack === 'practical_repeater';

  return (
    <AppShell
      activeNav="settings"
      title="Settings & Backup"
      subtitle="Adjust your residency track, screen comfort, and local backup file. Everything stays saved on this device."
    >
      {/* Residency Track & Goals */}
      <section
        aria-label="Residency track and goals"
        className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold text-[var(--text)]">
              Residency Track &amp; Goals
            </h2>
            <p className="text-sm text-[var(--muted)]">
              Used to shape your home dashboard reminders and study order.
            </p>
          </div>
          {!loading && !editingTrack && (
            <button
              type="button"
              onClick={openTrackEditor}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--primary)]/40"
            >
              Edit Track &amp; Goals
            </button>
          )}
        </div>

        {loading ? (
          <p className="text-sm text-[var(--muted)]">Loading your track...</p>
        ) : !editingTrack ? (
          <div className="flex flex-col gap-3">
            {profile ? (
              <dl className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/45 p-4 sm:grid-cols-3">
                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs text-[var(--muted)]">Track</dt>
                  <dd className="text-sm font-semibold text-[var(--text)]">
                    {TRACK_LABELS[profile.track]}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs text-[var(--muted)]">Joining Date</dt>
                  <dd className="text-sm font-semibold text-[var(--text)] tabular-nums">
                    {profile.track === 'practical_repeater'
                      ? 'Not needed'
                      : (profile.joiningDateIso ?? 'Not set')}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs text-[var(--muted)]">Target Session</dt>
                  <dd className="text-sm font-semibold text-[var(--text)]">
                    {profile.track === 'practical_repeater'
                      ? 'Practical exam'
                      : (profile.targetSession ?? 'Not set')}
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/45 p-4">
                <p className="text-sm text-[var(--muted)]">
                  No residency track saved yet. Choose one to personalize your
                  study dashboard.
                </p>
                <Link
                  href="/onboarding/"
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--primary)] px-4 text-xs font-semibold text-[var(--on-primary)]"
                >
                  Open Track Setup
                </Link>
              </div>
            )}

            {trackMessage && (
              <p
                role="status"
                className="flex items-center gap-2 rounded-xl border border-[var(--primary)]/25 bg-[var(--primary-soft)] px-3.5 py-2.5 text-sm text-[var(--primary)]"
              >
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{trackMessage}</span>
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={handleSaveTrack} className="flex flex-col gap-4">
            <div
              role="radiogroup"
              aria-label="Residency track"
              className="grid gap-2.5"
            >
              {TRACK_OPTIONS.map((option) => {
                const selected = draftTrack === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setDraftTrack(option.value)}
                    className={`flex min-h-[56px] w-full items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)]/70'
                        : 'border-[var(--border)] bg-[var(--surface-soft)]/40 hover:border-[var(--primary)]/40'
                    }`}
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-semibold text-[var(--text)]">
                        {option.label}
                      </span>
                      <span className="text-xs text-[var(--muted)]">
                        {option.hint}
                      </span>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        selected
                          ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                          : 'border-[var(--border)] bg-[var(--surface)]'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {!isDraftPracticalOnly && (
              <div className="grid gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/40 p-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-sm font-medium text-[var(--text)]">
                  <span>Joining Date (optional)</span>
                  <input
                    type="date"
                    value={draftJoiningDate}
                    onChange={(e) => setDraftJoiningDate(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] tabular-nums"
                  />
                </label>

                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-[var(--text)]">
                    Target Exam Session (optional)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(['June', 'December'] as const).map((session) => {
                      const active = draftTargetSession === session;
                      return (
                        <button
                          key={session}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setDraftTargetSession(active ? null : session)
                          }
                          className={`inline-flex min-h-[44px] items-center justify-center rounded-xl border px-4 text-sm font-medium transition-colors ${
                            active
                              ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          {session}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {trackError && (
              <p
                role="alert"
                className="rounded-xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-3.5 py-2.5 text-sm text-[var(--amber)]"
              >
                {trackError}
              </p>
            )}

            <div className="flex flex-wrap gap-2.5">
              <button
                type="submit"
                disabled={savingTrack}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95 disabled:opacity-60"
              >
                {savingTrack ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                type="button"
                onClick={() => setEditingTrack(false)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--muted)] hover:text-[var(--text)]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Display & Comfort */}
      <section
        aria-label="Display and comfort"
        className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-[var(--text)]">
            Display &amp; Comfort
          </h2>
          <p className="text-sm text-[var(--muted)]">
            Choose a calm appearance for bright daytime rounds or quiet night
            shifts.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {THEME_OPTIONS.map(({ value, label, hint, icon: Icon }) => {
            const active = preference === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => setPreference(value)}
                className={`flex min-h-[72px] flex-col items-start justify-center gap-1 rounded-2xl border p-4 text-left transition-colors ${
                  active
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)]/70'
                    : 'border-[var(--border)] bg-[var(--surface-soft)]/40 hover:border-[var(--primary)]/40'
                }`}
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-[var(--primary)]' : 'text-[var(--muted)]'}`}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </span>
                <span className="text-xs text-[var(--muted)]">{hint}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Backup & Restore */}
      <section
        aria-label="Backup and restore"
        className="flex flex-col gap-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold text-[var(--text)]">
              Backup &amp; Restore
            </h2>
            <p className="text-sm text-[var(--muted)]">
              Your essays, station scores, bookmarks, highlights, and tips stay
              saved on this device. Download a backup file to move phones or
              keep a spare copy.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[var(--primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--primary)]">
            Saved on this device
          </span>
        </div>

        {/* Download Backup */}
        <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/45 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[var(--text)]">
                Save a copy of your progress
              </p>
              <p className="text-xs text-[var(--muted)]">
                Works offline with no account required.
              </p>
            </div>
            <button
              type="button"
              disabled={exporting}
              onClick={handleDownloadBackup}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>
                {exporting ? 'Preparing...' : 'Download Backup (JSON)'}
              </span>
            </button>
          </div>

          {exportMessage && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl border border-[var(--primary)]/25 bg-[var(--primary-soft)] px-3.5 py-2.5 text-sm text-[var(--primary)]"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{exportMessage}</span>
            </p>
          )}
          {exportError && (
            <p
              role="alert"
              className="rounded-xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-3.5 py-2.5 text-sm text-[var(--amber)]"
            >
              {exportError}
            </p>
          )}
        </div>

        {/* Restore from Backup */}
        <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/45 p-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold text-[var(--text)]">
              Restore from Backup
            </h3>
            <p className="text-xs text-[var(--muted)]">
              Choose how imported progress should be combined with this device.
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label="Restore mode"
            className="grid gap-2 sm:grid-cols-2"
          >
            <button
              type="button"
              role="radio"
              aria-checked={importMode === 'merge'}
              onClick={() => {
                setImportMode('merge');
                setPendingReplaceRaw(null);
              }}
              className={`flex min-h-[56px] flex-col items-start justify-center gap-0.5 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                importMode === 'merge'
                  ? 'border-[var(--primary)] bg-[var(--primary-soft)]/70'
                  : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)]/40'
              }`}
            >
              <span className="text-sm font-semibold text-[var(--text)]">
                Merge with existing
              </span>
              <span className="text-xs text-[var(--muted)]">
                Keeps the newest version of each item
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={importMode === 'replace'}
              onClick={() => setImportMode('replace')}
              className={`flex min-h-[56px] flex-col items-start justify-center gap-0.5 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                importMode === 'replace'
                  ? 'border-[var(--amber)]/55 bg-[var(--amber-soft)]/80'
                  : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--amber)]/40'
              }`}
            >
              <span className="text-sm font-semibold text-[var(--text)]">
                Replace current data
              </span>
              <span className="text-xs text-[var(--muted)]">
                Asks you to confirm before replacing
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] transition-colors hover:border-[var(--primary)]/40">
              <Upload className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
              <span>Choose backup file (JSON)</span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              aria-expanded={showPasteArea}
              onClick={() => {
                setShowPasteArea((prev) => !prev);
                setImportError(null);
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)]"
            >
              {showPasteArea
                ? 'Hide paste box'
                : 'Paste backup text instead'}
            </button>
          </div>

          {showPasteArea && (
            <div className="flex flex-col gap-2.5">
              <label
                htmlFor="paste-backup-json"
                className="text-xs font-semibold text-[var(--muted)]"
              >
                Paste backup JSON
              </label>
              <textarea
                id="paste-backup-json"
                rows={4}
                value={pastedJson}
                onChange={(e) => setPastedJson(e.target.value)}
                placeholder="Paste the contents of your downloaded backup file..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs leading-relaxed text-[var(--text)] placeholder:text-[var(--muted)]"
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => handleIncomingBackupText(pastedJson)}
                className="inline-flex min-h-[44px] w-fit items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95 disabled:opacity-60"
              >
                {importing ? 'Restoring...' : 'Restore Pasted Backup'}
              </button>
            </div>
          )}

          {pendingReplaceRaw !== null && (
            <div
              role="region"
              aria-label="Confirm replacing current data"
              className="flex flex-col gap-3 rounded-xl border border-[var(--amber)]/45 bg-[var(--amber-soft)] p-4"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--amber)]"
                  aria-hidden="true"
                />
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-semibold text-[var(--text)]">
                    Replace everything saved on this device?
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--muted)]">
                    This replaces your current track settings, essays, station
                    scores, bookmarks, and highlights with the backup file.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => executeImport(pendingReplaceRaw, 'replace')}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--amber)]/55 bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--amber)] hover:opacity-95 disabled:opacity-60"
                >
                  {importing ? 'Replacing...' : 'Yes, Replace Current Data'}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingReplaceRaw(null)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {importSuccess && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl border border-[var(--primary)]/25 bg-[var(--primary-soft)] px-3.5 py-2.5 text-sm text-[var(--primary)]"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{importSuccess}</span>
            </p>
          )}
          {importError && (
            <p
              role="alert"
              className="rounded-xl border border-[var(--amber)]/40 bg-[var(--amber-soft)] px-3.5 py-2.5 text-sm text-[var(--amber)]"
            >
              {importError}
            </p>
          )}
        </div>

        {/* Clear All Progress (warm amber/neutral confirmation — never crimson) */}
        <div className="flex flex-col gap-3 border-t border-[var(--border)]/80 pt-4">
          {!confirmingClear ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-[var(--text)]">
                  Start fresh on this device
                </p>
                <p className="text-xs text-[var(--muted)]">
                  Removes your personal progress only. Study guides and
                  questions remain intact.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmingClear(true);
                  setClearMessage(null);
                }}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[var(--amber)]/45 bg-[var(--amber-soft)]/70 px-4 text-sm font-semibold text-[var(--amber)] transition-colors hover:bg-[var(--amber-soft)]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Clear All Progress</span>
              </button>
            </div>
          ) : (
            <div
              role="region"
              aria-label="Confirm clearing all progress"
              className="flex flex-col gap-3 rounded-xl border border-[var(--amber)]/45 bg-[var(--amber-soft)] p-4"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--amber)]"
                  aria-hidden="true"
                />
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-semibold text-[var(--text)]">
                    Clear all saved progress on this device?
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--muted)]">
                    Essays, station scores, bookmarks, highlights, saved tips,
                    and track settings will be cleared. Consider downloading a
                    backup first. Study guides and practice questions stay
                    intact.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={clearing}
                  onClick={handleClearAllProgress}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--amber)]/55 bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--amber)] disabled:opacity-60"
                >
                  {clearing ? 'Clearing...' : 'Yes, Clear Everything'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingClear(false)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)]"
                >
                  Keep My Data
                </button>
              </div>
            </div>
          )}

          {clearMessage && (
            <p
              role="status"
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-2.5 text-sm text-[var(--text)]"
            >
              {clearMessage}
            </p>
          )}
        </div>
      </section>

      {/* About & Content Sources */}
      <section
        aria-label="About and content sources"
        className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-col gap-1.5">
          <h2 className="text-base font-semibold text-[var(--text)]">
            About &amp; Content Sources
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text)]">
            Study Pack Updated: {contentSummary.shortDate} ·{' '}
            {contentSummary.total} Study Items · Starter draft — please verify
            clinical &amp; exam details with faculty and current NBEMS
            guidelines
          </p>
          <p className="text-xs text-[var(--muted)]">
            Last updated: {contentSummary.longDate} · Works Offline with no
            sign-in needed.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {contentSummary.breakdown.map((item) => (
            <div
              key={item.label}
              className="flex flex-col gap-0.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/45 p-3"
            >
              <span className="text-lg font-semibold text-[var(--text)] tabular-nums">
                {item.count}
              </span>
              <span className="text-xs text-[var(--muted)]">{item.label}</span>
            </div>
          ))}
        </div>

        <p className="text-xs leading-relaxed text-[var(--muted)]">
          Statutory references cover India&apos;s updated 2023 criminal laws
          alongside earlier equivalents and MHCA 2017 pathways. Clinical
          monitoring guides are synthesized from published standards for exam
          revision — always confirm dosing, lab cutoffs, and local hospital
          protocols with faculty and primary guidelines.
        </p>
      </section>
    </AppShell>
  );
}
