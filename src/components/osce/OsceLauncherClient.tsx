'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, Play } from 'lucide-react';
import { AppShell } from '@/components/common/AppShell';
import { useKbReady } from '@/components/common/KbBootProvider';
import {
  OSCE_BUCKET_LABELS,
  OSCE_BUCKET_ORDER,
} from '@/components/osce/StimulusRenderer';
import type { OsceBucket, OsceStation } from '@/domain/kb/schemas';
import { evaluatePracticalScore } from '@/domain/scoring/nbems';
import { buildOsceSegment } from '@/domain/timer/clock';
import type { OsceSessionRecord, StudyAnnotationRecord } from '@/storage/db';
import { annotationsRepo } from '@/storage/repositories/annotations.repo';
import { osceRepo } from '@/storage/repositories/osce.repo';
import { timerRepo } from '@/storage/repositories/timer.repo';

type OsceMode = OsceSessionRecord['mode'];
type PriorityFilter = 'all' | 'high' | 'unseen';

const MODE_OPTIONS: Array<{
  mode: OsceMode;
  title: string;
  targetCount: number;
  subtitle: string;
}> = [
  {
    mode: 'sprint_1',
    title: '1-Station Sprint',
    targetCount: 1,
    subtitle: '4 min · 5 marks',
  },
  {
    mode: 'mini_circuit_5',
    title: '5-Station Mini-Circuit',
    targetCount: 5,
    subtitle: '20 min · 25 marks',
  },
  {
    mode: 'full_circuit_20',
    title: '20-Station Full Circuit',
    targetCount: 20,
    subtitle: '80 min · 100 marks',
  },
];

const MODE_LABELS: Record<OsceMode, string> = {
  sprint_1: '1-Station Sprint',
  mini_circuit_5: 'Mini-Circuit',
  full_circuit_20: 'Full Circuit',
};

function selectStationsRoundRobin(
  pool: OsceStation[],
  bucketOrder: OsceBucket[],
  targetCount: number,
): OsceStation[] {
  const byBucket = new Map<OsceBucket, OsceStation[]>();
  for (const bucket of bucketOrder) {
    const items = pool.filter((station) => station.bucket === bucket);
    if (items.length > 0) {
      byBucket.set(bucket, items);
    }
  }

  const picked: OsceStation[] = [];
  let round = 0;

  while (picked.length < targetCount) {
    let addedInRound = false;
    for (const bucket of bucketOrder) {
      const bucketItems = byBucket.get(bucket);
      if (bucketItems && round < bucketItems.length) {
        picked.push(bucketItems[round]);
        addedInRound = true;
        if (picked.length >= targetCount) break;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }

  return picked;
}

function formatRunDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function OsceLauncherClient() {
  const router = useRouter();
  const { kbVersion } = useKbReady();

  const [loading, setLoading] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [stations, setStations] = useState<OsceStation[]>([]);
  const [sessions, setSessions] = useState<OsceSessionRecord[]>([]);
  const [inProgress, setInProgress] = useState<OsceSessionRecord | null>(null);
  const [annotations, setAnnotations] = useState<StudyAnnotationRecord[]>([]);

  const [mode, setMode] = useState<OsceMode>('mini_circuit_5');
  const [selectedBuckets, setSelectedBuckets] = useState<OsceBucket[]>([
    ...OSCE_BUCKET_ORDER,
  ]);
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');

  useEffect(() => {
    let active = true;

    async function loadLauncher() {
      try {
        const [loadedStations, loadedSessions, latestActive, loadedAnnotations] =
          await Promise.all([
            osceRepo.listStations(),
            osceRepo.listSessions(),
            osceRepo.getLatestInProgressSession(),
            annotationsRepo.listAllAnnotations(),
          ]);

        if (!active) return;
        setStations(loadedStations);
        setSessions(loadedSessions);
        setInProgress(latestActive);
        setAnnotations(loadedAnnotations);
      } catch {
        // Keep calm empty state visible if local storage cannot be opened.
      } finally {
        if (active) setLoading(false);
      }
    }

    loadLauncher();
    return () => {
      active = false;
    };
  }, [kbVersion]);

  const highPriorityIds = useMemo(() => {
    const set = new Set<string>();
    for (const item of annotations) {
      if (item.entityType === 'osce' && item.priority === 'high') {
        set.add(item.entityId);
      }
    }
    return set;
  }, [annotations]);

  const seenStationIds = useMemo(() => {
    const set = new Set<string>();
    for (const run of sessions) {
      for (const stationId of Object.keys(run.attemptsByStationId)) {
        set.add(stationId);
      }
    }
    return set;
  }, [sessions]);

  const matchingPool = useMemo(() => {
    const bucketSet = new Set(selectedBuckets);
    return stations.filter((station) => {
      if (!bucketSet.has(station.bucket)) return false;
      if (priorityFilter === 'high' && !highPriorityIds.has(station.id)) {
        return false;
      }
      if (priorityFilter === 'unseen' && seenStationIds.has(station.id)) {
        return false;
      }
      return true;
    });
  }, [stations, selectedBuckets, priorityFilter, highPriorityIds, seenStationIds]);

  const targetCount =
    MODE_OPTIONS.find((item) => item.mode === mode)?.targetCount ?? 5;

  const selectedRunStations = useMemo(
    () =>
      selectStationsRoundRobin(matchingPool, selectedBuckets, targetCount),
    [matchingPool, selectedBuckets, targetCount],
  );

  const effectiveCount = selectedRunStations.length;
  const totalMinutes = effectiveCount * 4;
  const maxMarks = effectiveCount * 5;

  const launchCtaLabel = useMemo(() => {
    if (effectiveCount === 0) return 'No matching stations';
    if (mode === 'sprint_1') {
      return `Start 1-Station Sprint (${totalMinutes} min)`;
    }
    if (mode === 'mini_circuit_5') {
      return effectiveCount === 5
        ? `Start 5-Station Circuit (${totalMinutes} min)`
        : `Start ${effectiveCount}-Station Drill (${totalMinutes} min)`;
    }
    return effectiveCount === 20
      ? `Start 20-Station Circuit (${totalMinutes} min)`
      : `Start ${effectiveCount}-Station Drill (${totalMinutes} min)`;
  }, [effectiveCount, mode, totalMinutes]);

  const completedSessions = useMemo(
    () => sessions.filter((run) => run.status === 'completed'),
    [sessions],
  );

  const toggleBucket = (bucket: OsceBucket) => {
    setSelectedBuckets((prev) =>
      prev.includes(bucket)
        ? prev.filter((item) => item !== bucket)
        : OSCE_BUCKET_ORDER.filter((item) => item === bucket || prev.includes(item)),
    );
  };

  const handleLaunch = async () => {
    if (launching || selectedRunStations.length === 0) return;
    setLaunching(true);
    try {
      const stationIds = selectedRunStations.map((station) => station.id);
      const session = await osceRepo.saveSession({
        mode,
        stationIds,
        currentIndex: 0,
        status: 'in_progress',
        attemptsByStationId: {},
        totalScore: 0,
        maxScore: stationIds.length * 5,
      });

      const firstStation = selectedRunStations[0];
      await timerRepo.saveTimer({
        sessionId: session.id,
        kind: 'osce_4m',
        startedAtMs: Date.now(),
        pausedAtMs: null,
        accumulatedPauseMs: 0,
        segments: buildOsceSegment(
          firstStation.id,
          firstStation.title,
          firstStation.durationSec,
        ),
      });

      router.push(`/osce/session/?runId=${encodeURIComponent(session.id)}`);
    } catch {
      setLaunching(false);
    }
  };

  return (
    <AppShell
      activeNav="osce"
      title="4-Minute OSCE Simulator"
      subtitle="Practice timed practical stations, score each 5 × 1 mark Examiner Checklist, and spot missed Critical Safety steps."
    >
      {loading ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--muted)]">
          Loading OSCE stations...
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {/* Resume In-Progress Banner */}
          {inProgress && (
            <section
              aria-label="Resume in-progress circuit"
              className="flex flex-col gap-3 rounded-2xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
            >
              <div className="flex items-start gap-3">
                <Clock
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--amber)]"
                  aria-hidden="true"
                />
                <div className="flex flex-col gap-0.5">
                  <h2 className="text-sm font-semibold text-[var(--text)]">
                    In-Progress {MODE_LABELS[inProgress.mode]}
                  </h2>
                  <p className="text-xs text-[var(--muted)] tabular-nums sm:text-sm">
                    Station{' '}
                    {Math.min(
                      inProgress.currentIndex + 1,
                      Math.max(1, inProgress.stationIds.length),
                    )}{' '}
                    of {inProgress.stationIds.length} · Score so far:{' '}
                    {inProgress.totalScore} / {inProgress.maxScore}
                  </p>
                </div>
              </div>
              <Link
                href={`/osce/session/?runId=${encodeURIComponent(inProgress.id)}`}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Resume Circuit</span>
              </Link>
            </section>
          )}

          {/* Circuit Builder */}
          <section className="flex flex-col gap-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:p-6">
            <div className="flex flex-col gap-2.5">
              <h2 className="text-sm font-semibold text-[var(--text)]">
                Choose Circuit Mode
              </h2>
              <div className="grid gap-3 sm:grid-cols-3">
                {MODE_OPTIONS.map((option) => {
                  const selected = mode === option.mode;
                  return (
                    <button
                      key={option.mode}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setMode(option.mode)}
                      className={`flex min-h-[72px] flex-col items-start justify-center gap-1 rounded-2xl border p-4 text-left transition-colors ${
                        selected
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                          : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--surface-soft)]'
                      }`}
                    >
                      <span className="text-sm font-semibold">
                        {option.title}
                      </span>
                      <span
                        className={`text-xs tabular-nums ${
                          selected ? 'text-[var(--primary)]/85' : 'text-[var(--muted)]'
                        }`}
                      >
                        {option.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Multi-Bucket Selection */}
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--text)]">
                  OSCE Sections
                </span>
                {selectedBuckets.length < OSCE_BUCKET_ORDER.length && (
                  <button
                    type="button"
                    onClick={() => setSelectedBuckets([...OSCE_BUCKET_ORDER])}
                    className="inline-flex min-h-[44px] items-center px-2 text-xs font-semibold text-[var(--primary)] hover:underline"
                  >
                    Select All 5
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {OSCE_BUCKET_ORDER.map((bucket) => {
                  const checked = selectedBuckets.includes(bucket);
                  const countInBucket = stations.filter(
                    (s) => s.bucket === bucket,
                  ).length;
                  return (
                    <label
                      key={bucket}
                      className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                        checked
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--text)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleBucket(bucket)}
                        className="h-4 w-4 accent-[var(--primary)]"
                      />
                      <span>{OSCE_BUCKET_LABELS[bucket]}</span>
                      <span className="opacity-75 tabular-nums">
                        ({countInBucket})
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Priority Filter */}
            <div className="flex flex-col gap-2.5">
              <span className="text-sm font-semibold text-[var(--text)]">
                Priority Filter
              </span>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { value: 'all', label: 'All' },
                    { value: 'high', label: 'High Priority' },
                    { value: 'unseen', label: 'Unseen' },
                  ] as const
                ).map((option) => {
                  const active = priorityFilter === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPriorityFilter(option.value)}
                      className={`inline-flex min-h-[44px] items-center rounded-xl border px-4 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--text)]'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Summary & Launch CTA */}
            <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-semibold text-[var(--text)] tabular-nums">
                  {effectiveCount === 0
                    ? '0 stations match these filters'
                    : `${effectiveCount} ${effectiveCount === 1 ? 'station' : 'stations'} · ${totalMinutes} min · ${maxMarks} marks`}
                </p>
                <p className="text-xs text-[var(--muted)]">
                  4 minutes per station · Saved on this device
                </p>
              </div>

              <button
                type="button"
                disabled={launching || effectiveCount === 0}
                onClick={() => {
                  void handleLaunch();
                }}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-6 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95 disabled:opacity-50"
              >
                <span>{launching ? 'Starting...' : launchCtaLabel}</span>
                {!launching && effectiveCount > 0 && (
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </section>

          {/* Past Completed Sessions */}
          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold text-[var(--text)]">
              Past Completed Runs
            </h2>
            {completedSessions.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-sm text-[var(--muted)]">
                Your finished circuits and section-wise scores will appear here.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {completedSessions.map((run) => {
                  const outcome = evaluatePracticalScore(
                    run.totalScore,
                    run.maxScore,
                  );
                  return (
                    <article
                      key={run.id}
                      className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--text)]">
                            {MODE_LABELS[run.mode]}
                          </span>
                          <span className="text-xs text-[var(--muted)] tabular-nums">
                            {run.stationIds.length}{' '}
                            {run.stationIds.length === 1 ? 'station' : 'stations'}
                          </span>
                          <span className="text-xs text-[var(--muted)]">
                            · {formatRunDate(run.updatedAt)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-[var(--text)] tabular-nums">
                            {outcome.score} / {outcome.max} ({outcome.percent}%)
                          </span>
                          {outcome.passed ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 font-semibold text-[var(--primary)]">
                              <CheckCircle2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Pass (&gt;=50%)</span>
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-[var(--amber-soft)] px-2.5 py-0.5 font-semibold text-[var(--amber)]">
                              Below 50% target
                            </span>
                          )}
                        </div>
                      </div>

                      <Link
                        href={`/osce/session/?runId=${encodeURIComponent(run.id)}`}
                        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--primary)]/40"
                      >
                        <span>View Summary</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
