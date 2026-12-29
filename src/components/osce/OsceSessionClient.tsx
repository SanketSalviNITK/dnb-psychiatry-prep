'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  ShieldAlert,
} from 'lucide-react';
import { AppShell } from '@/components/common/AppShell';
import { AuditStampBadge } from '@/components/common/AuditStampBadge';
import { useKbReady } from '@/components/common/KbBootProvider';
import {
  HighlightableBlock,
  PriorityPicker,
  QuickSummaryAndTips,
} from '@/components/common/StudyToolkit';
import {
  OSCE_BUCKET_LABELS,
  OSCE_BUCKET_ORDER,
  StimulusRenderer,
} from '@/components/osce/StimulusRenderer';
import type { OsceBucket, OsceStation } from '@/domain/kb/schemas';
import { evaluatePracticalScore } from '@/domain/scoring/nbems';
import {
  buildOsceSegment,
  computeTimerSnapshot,
  formatMmSs,
  type PersistedTimerAnchor,
} from '@/domain/timer/clock';
import { useWallClockTimer } from '@/hooks/useWallClockTimer';
import type { OsceSessionRecord, OsceStationAttempt } from '@/storage/db';
import { osceRepo } from '@/storage/repositories/osce.repo';
import { timerRepo } from '@/storage/repositories/timer.repo';

type RunnerPhase = 'station_active' | 'rubric_grading' | 'circuit_summary';

const OSCE_WARNING_THRESHOLD_MS = 30_000;

interface OsceRunnerWorkspaceProps {
  initialSession: OsceSessionRecord;
  stations: OsceStation[];
  initialTimer: PersistedTimerAnchor | null;
}

function OsceRunnerWorkspace({
  initialSession,
  stations,
  initialTimer,
}: OsceRunnerWorkspaceProps) {
  const safeStartIndex = Math.min(
    Math.max(0, initialSession.currentIndex),
    Math.max(0, stations.length - 1),
  );
  const startStation = stations[safeStartIndex];

  const matchingInitialSnap = useMemo(() => {
    if (
      initialSession.status === 'completed' ||
      !initialTimer ||
      !startStation ||
      initialTimer.segments[0]?.id !== startStation.id
    ) {
      return null;
    }
    return computeTimerSnapshot(initialTimer, Date.now());
  }, [initialSession.status, initialTimer, startStation]);

  const [session, setSession] = useState<OsceSessionRecord>(initialSession);
  const [currentIndex, setCurrentIndex] = useState(safeStartIndex);
  const [phase, setPhase] = useState<RunnerPhase>(() => {
    if (initialSession.status === 'completed') return 'circuit_summary';
    if (matchingInitialSnap?.isExpired) return 'rubric_grading';
    return 'station_active';
  });
  const [expiredBanner, setExpiredBanner] = useState(() =>
    Boolean(matchingInitialSnap?.isExpired),
  );
  const [completedElapsedSec, setCompletedElapsedSec] = useState(() =>
    matchingInitialSnap?.isExpired ? (startStation?.durationSec ?? 240) : 0,
  );
  const [checkedRubricIds, setCheckedRubricIds] = useState<string[]>(() => {
    const existing = startStation
      ? initialSession.attemptsByStationId[startStation.id]
      : undefined;
    return existing ? [...existing.checkedRubricIds] : [];
  });
  const [saving, setSaving] = useState(false);

  const currentStation = stations[currentIndex] ?? stations[0];
  const currentStationRef = useRef(currentStation);
  const phaseRef = useRef(phase);
  const restoredRef = useRef(false);

  currentStationRef.current = currentStation;
  phaseRef.current = phase;

  const initialSegments = useMemo(
    () =>
      startStation
        ? buildOsceSegment(
            startStation.id,
            startStation.title,
            startStation.durationSec,
          )
        : [],
    [startStation],
  );

  const handleExpire = useCallback(() => {
    if (phaseRef.current !== 'station_active') return;
    setExpiredBanner(true);
    setCompletedElapsedSec(currentStationRef.current?.durationSec ?? 240);
    setPhase('rubric_grading');
  }, []);

  const timer = useWallClockTimer({
    sessionId: session.id,
    kind: 'osce_4m',
    initialSegments,
    onExpire: handleExpire,
  });

  // Restore saved station timer anchor once on mount (or start cleanly if missing).
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;

    if (initialSession.status === 'completed' || !startStation) {
      return;
    }

    if (initialTimer && initialTimer.segments[0]?.id === startStation.id) {
      const snap = timer.restore(initialTimer);
      if (snap.isExpired) {
        setExpiredBanner(true);
        setCompletedElapsedSec(startStation.durationSec);
        setPhase('rubric_grading');
      }
      return;
    }

    const nextAnchor = timer.start(
      buildOsceSegment(
        startStation.id,
        startStation.title,
        startStation.durationSec,
      ),
    );
    void timerRepo.saveTimer(nextAnchor).catch(() => {});
  }, [initialSession.status, initialTimer, startStation, timer]);

  const sortedRubricItems = useMemo(
    () =>
      currentStation
        ? [...currentStation.rubricItems].sort((a, b) => a.order - b.order)
        : [],
    [currentStation],
  );

  const stationScore = useMemo(
    () =>
      sortedRubricItems.reduce(
        (sum, item) => sum + (checkedRubricIds.includes(item.id) ? item.marks : 0),
        0,
      ),
    [sortedRubricItems, checkedRubricIds],
  );

  const isOsceWarning =
    (timer.snapshot.status === 'running' || timer.snapshot.status === 'paused') &&
    timer.snapshot.remainingTotalMs > 0 &&
    timer.snapshot.remainingTotalMs <= OSCE_WARNING_THRESHOLD_MS;

  const isLastStation = currentIndex >= stations.length - 1;

  const handleToggleRubric = (rubricId: string) => {
    setCheckedRubricIds((prev) =>
      prev.includes(rubricId)
        ? prev.filter((id) => id !== rubricId)
        : [...prev, rubricId],
    );
  };

  const handleFinishStation = () => {
    const elapsedSec = Math.min(
      currentStation.durationSec,
      Math.max(0, Math.round(timer.snapshot.elapsedMs / 1000)),
    );
    if (timer.snapshot.status === 'running') {
      timer.pause();
    }
    setExpiredBanner(false);
    setCompletedElapsedSec(elapsedSec);
    setPhase('rubric_grading');
  };

  const handleSaveAndContinue = async () => {
    if (saving || !currentStation) return;
    setSaving(true);
    try {
      const attempt: OsceStationAttempt = {
        stationId: currentStation.id,
        checkedRubricIds: [...checkedRubricIds],
        scoreAwarded: stationScore,
        elapsedSec: completedElapsedSec,
        expired: expiredBanner,
        completedAt: new Date().toISOString(),
      };

      const nextAttempts: Record<string, OsceStationAttempt> = {
        ...session.attemptsByStationId,
        [currentStation.id]: attempt,
      };
      const nextTotalScore = Object.values(nextAttempts).reduce(
        (sum, item) => sum + item.scoreAwarded,
        0,
      );

      if (!isLastStation) {
        const nextIndex = currentIndex + 1;
        const nextStation = stations[nextIndex];
        const savedSession = await osceRepo.saveSession(
          {
            id: session.id,
            mode: session.mode,
            stationIds: session.stationIds,
            currentIndex: nextIndex,
            status: 'in_progress',
            attemptsByStationId: nextAttempts,
            totalScore: nextTotalScore,
            maxScore: session.maxScore,
          },
          true,
        );

        // Pass explicit duration via buildOsceSegment so there is zero stale React closure.
        const nextAnchor = timer.start(
          buildOsceSegment(
            nextStation.id,
            nextStation.title,
            nextStation.durationSec,
          ),
        );
        await timerRepo.saveTimer(nextAnchor);

        setSession(savedSession);
        setCurrentIndex(nextIndex);
        setCheckedRubricIds([]);
        setExpiredBanner(false);
        setCompletedElapsedSec(0);
        setPhase('station_active');
      } else {
        const savedSession = await osceRepo.saveSession(
          {
            id: session.id,
            mode: session.mode,
            stationIds: session.stationIds,
            currentIndex,
            status: 'completed',
            attemptsByStationId: nextAttempts,
            totalScore: nextTotalScore,
            maxScore: session.maxScore,
          },
          true,
        );
        await timerRepo.deleteTimer(session.id);

        setSession(savedSession);
        setPhase('circuit_summary');
      }
    } catch {
      // Keep rubric screen intact so the resident can retry saving.
    } finally {
      setSaving(false);
    }
  };

  // Summary calculations
  const summaryOutcome = useMemo(
    () => evaluatePracticalScore(session.totalScore, session.maxScore),
    [session.totalScore, session.maxScore],
  );

  const bucketBreakdown = useMemo(() => {
    const map = new Map<OsceBucket, { earned: number; max: number; count: number }>();
    for (const station of stations) {
      const existing = map.get(station.bucket) ?? { earned: 0, max: 0, count: 0 };
      const score = session.attemptsByStationId[station.id]?.scoreAwarded ?? 0;
      map.set(station.bucket, {
        earned: existing.earned + score,
        max: existing.max + 5,
        count: existing.count + 1,
      });
    }
    return OSCE_BUCKET_ORDER.filter((bucket) => map.has(bucket)).map((bucket) => ({
      bucket,
      label: OSCE_BUCKET_LABELS[bucket],
      ...map.get(bucket)!,
    }));
  }, [stations, session.attemptsByStationId]);

  const missedCriticalSafety = useMemo(() => {
    const list: Array<{
      stationId: string;
      stationTitle: string;
      criterion: string;
      examinerAnchor: string;
    }> = [];
    for (const station of stations) {
      const attempt = session.attemptsByStationId[station.id];
      const checked = new Set(attempt?.checkedRubricIds ?? []);
      for (const item of station.rubricItems) {
        if (item.isCriticalSafetyPoint && !checked.has(item.id)) {
          list.push({
            stationId: station.id,
            stationTitle: station.title,
            criterion: item.criterion,
            examinerAnchor: item.examinerAnchor,
          });
        }
      }
    }
    return list;
  }, [stations, session.attemptsByStationId]);

  if (phase === 'circuit_summary') {
    return (
      <AppShell activeNav="osce">
        <div className="flex flex-col gap-5">
          <section className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                  Practical Run Complete
                </span>
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
                  Circuit Summary
                </h1>
              </div>

              <div className="flex flex-col items-start gap-1 sm:items-end">
                <span className="text-2xl font-semibold text-[var(--text)] tabular-nums">
                  {summaryOutcome.score} / {summaryOutcome.max}
                </span>
                <span className="text-sm font-semibold text-[var(--muted)] tabular-nums">
                  {summaryOutcome.percent}%
                </span>
              </div>
            </div>

            <div
              role="status"
              className={`flex items-start gap-3 rounded-2xl border p-4 ${
                summaryOutcome.passed
                  ? 'border-[var(--primary)]/35 bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'border-[var(--amber)]/35 bg-[var(--amber-soft)] text-[var(--amber)]'
              }`}
            >
              {summaryOutcome.passed ? (
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
              )}
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-semibold">
                  {summaryOutcome.passed
                    ? 'Practical pass target met (>=50%)'
                    : 'Below 50% practical target'}
                </p>
                <p className="text-xs leading-relaxed sm:text-sm">
                  NBEMS Practical requires at least 50% (150/300 aggregate) with
                  no grace marks.
                </p>
              </div>
            </div>
          </section>

          {/* Section-Wise Bucket Breakdown */}
          <section
            aria-label="Section-wise bucket breakdown"
            className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <h2 className="text-base font-semibold text-[var(--text)]">
              Section-Wise Bucket Breakdown
            </h2>
            <div className="flex flex-col gap-3">
              {bucketBreakdown.map((item) => {
                const outcome = evaluatePracticalScore(item.earned, item.max);
                return (
                  <div key={item.bucket} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-[var(--text)]">
                        {item.label}{' '}
                        <span className="text-xs text-[var(--muted)] tabular-nums">
                          ({item.count} {item.count === 1 ? 'station' : 'stations'})
                        </span>
                      </span>
                      <span className="font-semibold text-[var(--text)] tabular-nums">
                        {item.earned} / {item.max} ({outcome.percent}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-soft)]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          outcome.passed
                            ? 'bg-[var(--primary)]'
                            : 'bg-[var(--amber)]'
                        }`}
                        style={{
                          width: `${Math.min(100, Math.max(0, outcome.percent))}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Missed Critical Safety Alerts */}
          <section
            aria-label="Missed critical safety alerts"
            className={`flex flex-col gap-3 rounded-2xl border p-5 ${
              missedCriticalSafety.length > 0
                ? 'border-[var(--crimson)]/35 bg-[var(--crimson-soft)]/50'
                : 'border-[var(--primary)]/30 bg-[var(--primary-soft)]/50'
            }`}
          >
            <div className="flex items-center gap-2">
              <ShieldAlert
                className={`h-5 w-5 shrink-0 ${
                  missedCriticalSafety.length > 0
                    ? 'text-[var(--crimson)]'
                    : 'text-[var(--primary)]'
                }`}
                aria-hidden="true"
              />
              <h2 className="text-base font-semibold text-[var(--text)]">
                Missed Critical Safety Points ({missedCriticalSafety.length})
              </h2>
            </div>

            {missedCriticalSafety.length === 0 ? (
              <p className="text-sm text-[var(--text)]">
                No critical patient safety steps missed in this run.
              </p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {missedCriticalSafety.map((item, idx) => (
                  <li
                    key={`${item.stationId}-${idx}`}
                    className="rounded-xl border border-[var(--crimson)]/25 bg-[var(--surface)] p-3.5"
                  >
                    <p className="text-xs font-semibold text-[var(--crimson)]">
                      {item.stationTitle}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[var(--text)]">
                      {item.criterion}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                      {item.examinerAnchor}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Station Recap */}
          <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-base font-semibold text-[var(--text)]">
              Station Recap
            </h2>
            <ul className="divide-y divide-[var(--border)]/70">
              {stations.map((station, idx) => {
                const attempt = session.attemptsByStationId[station.id];
                const score = attempt?.scoreAwarded ?? 0;
                return (
                  <li
                    key={station.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[var(--text)]">
                        Station {idx + 1}: {station.title}
                      </p>
                      <p className="text-xs text-[var(--muted)]">
                        {OSCE_BUCKET_LABELS[station.bucket]}
                      </p>
                    </div>
                    <span className="rounded-full bg-[var(--surface-soft)] px-3 py-1 text-xs font-semibold text-[var(--text)] tabular-nums">
                      {score} / 5
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/osce/"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95"
            >
              <span>Start New Run</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-soft)]"
            >
              Return to Dashboard
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell activeNav="osce">
      <div className="flex flex-col gap-5">
        {/* Top Station Header */}
        <section className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/osce/"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-soft)] hover:text-[var(--text)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>OSCE Simulator</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <div
                aria-label="Station countdown timer"
                aria-live={isOsceWarning ? 'polite' : 'off'}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold tabular-nums ${
                  expiredBanner || timer.snapshot.isExpired
                    ? 'border-[var(--amber)]/45 bg-[var(--amber-soft)] text-[var(--amber)]'
                    : isOsceWarning
                      ? 'border-[var(--amber)]/45 bg-[var(--amber-soft)] text-[var(--amber)]'
                      : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]'
                }`}
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                <span>
                  {expiredBanner || timer.snapshot.isExpired
                    ? '00:00'
                    : timer.formattedTotal}
                </span>
              </div>

              {phase === 'station_active' && (
                <>
                  {timer.snapshot.status === 'running' && (
                    <button
                      type="button"
                      onClick={() => timer.pause()}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-soft)]"
                    >
                      <Pause className="h-4 w-4" aria-hidden="true" />
                      <span>Pause</span>
                    </button>
                  )}

                  {timer.snapshot.status === 'paused' && (
                    <button
                      type="button"
                      onClick={() => timer.resume()}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-sm font-semibold text-[var(--on-primary)] hover:opacity-95"
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>Resume</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleFinishStation}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--primary)]/35 bg-[var(--primary-soft)] px-4 text-sm font-semibold text-[var(--primary)] transition-colors hover:border-[var(--primary)]/60"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Finish &amp; Open Checklist</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent)] tabular-nums">
                Station {currentIndex + 1} of {stations.length}
              </span>
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text)]">
                {OSCE_BUCKET_LABELS[currentStation.bucket]}
              </span>
            </div>

            <h1 className="text-xl font-semibold leading-snug tracking-tight text-[var(--text)] sm:text-2xl">
              {currentStation.title}
            </h1>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <PriorityPicker
                entityType="osce"
                entityId={currentStation.id}
                compact
              />
              <span className="text-xs text-[var(--muted)]">
                Saved on this device
              </span>
            </div>
          </div>
        </section>

        {phase === 'station_active' ? (
          <div className="flex flex-col gap-4">
            {/* Candidate Stem */}
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                Candidate Prompt
              </h2>
              <p className="mt-2 text-base leading-relaxed text-[var(--text)]">
                {currentStation.candidateStem}
              </p>
            </section>

            {/* Task Instructions */}
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                Your Tasks
              </h2>
              <ol className="mt-2.5 flex flex-col gap-2 text-sm leading-relaxed text-[var(--text)]">
                {currentStation.taskInstructions.map((task, idx) => (
                  <li key={`${idx}-${task}`} className="flex items-start gap-2.5">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] text-xs font-semibold text-[var(--primary)] tabular-nums">
                      {idx + 1}
                    </span>
                    <span>{task}</span>
                  </li>
                ))}
              </ol>
            </section>

            {/* Stimulus */}
            <StimulusRenderer stimulus={currentStation.stimulus} />
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {/* Completion / Expired Banner */}
            <div
              role="status"
              className={`flex items-start gap-3 rounded-2xl border p-4 ${
                expiredBanner
                  ? 'border-[var(--amber)]/40 bg-[var(--amber-soft)] text-[var(--amber)]'
                  : 'border-[var(--primary)]/35 bg-[var(--primary-soft)] text-[var(--primary)]'
              }`}
            >
              {expiredBanner ? (
                <AlertCircle
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
              )}
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-semibold tabular-nums">
                  {expiredBanner
                    ? 'Time expired (04:00)'
                    : `Completed in ${formatMmSs(completedElapsedSec * 1000)}`}
                </p>
                <p className="text-xs leading-relaxed sm:text-sm">
                  Review each item honestly below to score this station before
                  moving on.
                </p>
              </div>
            </div>

            {/* 5 x 1 Mark Examiner Checklist */}
            <section className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-[var(--text)]">
                  Examiner Checklist
                </h2>
                <span className="rounded-full bg-[var(--primary-soft)] px-3 py-1 text-sm font-semibold text-[var(--primary)] tabular-nums">
                  Station Score: {stationScore} / 5
                </span>
              </div>

              <div className="flex flex-col gap-3">
                {sortedRubricItems.map((item) => {
                  const checked = checkedRubricIds.includes(item.id);
                  const isCritical = Boolean(item.isCriticalSafetyPoint);
                  return (
                    <HighlightableBlock
                      key={item.id}
                      entityType="osce"
                      entityId={currentStation.id}
                      blockKey={`rubric-${item.id}`}
                      text={`${item.criterion} — ${item.examinerAnchor}`}
                    >
                      <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleRubric(item.id)}
                          className="mt-1 h-4.5 w-4.5 shrink-0 accent-[var(--primary)]"
                        />
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold leading-snug text-[var(--text)]">
                              {item.criterion}
                            </span>
                            <span className="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--muted)] tabular-nums">
                              1 mark
                            </span>
                            {isCritical && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--crimson)]/35 bg-[var(--crimson-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--crimson)]">
                                Critical Safety
                              </span>
                            )}
                          </div>
                          <p className="text-xs leading-relaxed text-[var(--muted)]">
                            {item.examinerAnchor}
                          </p>
                        </div>
                      </label>
                    </HighlightableBlock>
                  );
                })}
              </div>

              {/* Quick Summary & Tips */}
              <QuickSummaryAndTips
                entityType="osce"
                entityId={currentStation.id}
                summary={currentStation.summary}
                memoryTips={currentStation.memoryTips}
              />

              {/* Model Takeaway */}
              <div className="rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                  Model Takeaway
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[var(--text)]">
                  {currentStation.modelTakeaway}
                </p>
              </div>

              <AuditStampBadge editorial={currentStation.editorial} />

              {/* Save & Next Action */}
              <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm font-semibold text-[var(--text)] tabular-nums">
                  Station Score: {stationScore} / 5
                </p>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    void handleSaveAndContinue();
                  }}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-6 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95 disabled:opacity-60"
                >
                  <span>
                    {saving
                      ? 'Saving...'
                      : isLastStation
                        ? 'Save & View Results'
                        : 'Save & Next Station (04:00)'}
                  </span>
                  {!saving && (
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export function OsceSessionClient() {
  const searchParams = useSearchParams();
  const runId = searchParams.get('runId')?.trim() ?? '';
  const { kbVersion } = useKbReady();

  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<OsceSessionRecord | null>(null);
  const [stations, setStations] = useState<OsceStation[]>([]);
  const [initialTimer, setInitialTimer] =
    useState<PersistedTimerAnchor | null>(null);

  useEffect(() => {
    let active = true;

    async function loadSession() {
      if (!runId) {
        setSession(null);
        setStations([]);
        setInitialTimer(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const foundSession = await osceRepo.getSession(runId);
        if (!active) return;

        if (!foundSession || foundSession.stationIds.length === 0) {
          setSession(null);
          setStations([]);
          setInitialTimer(null);
          setLoading(false);
          return;
        }

        const [loadedStations, savedTimer] = await Promise.all([
          osceRepo.getStationsByIds(foundSession.stationIds),
          timerRepo.getTimer(foundSession.id),
        ]);

        if (!active) return;

        if (loadedStations.length === 0) {
          setSession(null);
          setStations([]);
          setInitialTimer(null);
          setLoading(false);
          return;
        }

        setSession(foundSession);
        setStations(loadedStations);
        setInitialTimer(savedTimer);
      } catch {
        if (!active) return;
        setSession(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadSession();
    return () => {
      active = false;
    };
  }, [runId, kbVersion]);

  if (loading) {
    return (
      <AppShell activeNav="osce">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--muted)]">
          Opening OSCE station...
        </div>
      </AppShell>
    );
  }

  if (!session || stations.length === 0) {
    return (
      <AppShell activeNav="osce">
        <section className="mx-auto flex w-full max-w-lg flex-col items-center gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center shadow-sm">
          <AlertCircle
            className="h-8 w-8 text-[var(--amber)]"
            aria-hidden="true"
          />
          <h1 className="text-xl font-semibold text-[var(--text)]">
            Session not found
          </h1>
          <p className="text-sm leading-relaxed text-[var(--muted)]">
            We could not find that OSCE circuit on this device. Return to the
            OSCE Simulator to start a fresh run.
          </p>
          <Link
            href="/osce/"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to OSCE Simulator</span>
          </Link>
        </section>
      </AppShell>
    );
  }

  return (
    <OsceRunnerWorkspace
      key={session.id}
      initialSession={session}
      stations={stations}
      initialTimer={initialTimer}
    />
  );
}
