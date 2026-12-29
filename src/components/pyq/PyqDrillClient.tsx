'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Pause,
  PenLine,
  Play,
  RotateCcw,
} from 'lucide-react';
import { AppShell } from '@/components/common/AppShell';
import { AuditStampBadge } from '@/components/common/AuditStampBadge';
import { useKbReady } from '@/components/common/KbBootProvider';
import {
  HighlightableBlock,
  PriorityPicker,
  QuickSummaryAndTips,
} from '@/components/common/StudyToolkit';
import { SuggestedVideosSection } from '@/components/video/SuggestedVideosSection';
import { computeSectionMarks } from '@/domain/analytics/pyq-analysis';
import type { PyqQuestion } from '@/domain/kb/schemas';
import {
  buildEssaySegments,
  type PersistedTimerAnchor,
} from '@/domain/timer/clock';
import { useWallClockTimer } from '@/hooks/useWallClockTimer';
import type { PyqAttemptRecord } from '@/storage/db';
import { pyqRepo } from '@/storage/repositories/pyq.repo';
import { timerRepo } from '@/storage/repositories/timer.repo';

const AUTOSAVE_DEBOUNCE_MS = 1500;
const TOTAL_ESSAY_DURATION_SEC = 18 * 60;

function buildInitialDrafts(
  pyq: PyqQuestion,
  attempt: PyqAttemptRecord | null,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const part of pyq.subparts) {
    result[part.id] = attempt?.subpartDrafts[part.id] ?? '';
  }
  return result;
}

interface PyqDrillWorkspaceProps {
  pyq: PyqQuestion;
  initialAttempt: PyqAttemptRecord | null;
  initialTimer: PersistedTimerAnchor | null;
  onPracticeAgain: () => void;
}

function PyqDrillWorkspace({
  pyq,
  initialAttempt,
  initialTimer,
  onPracticeAgain,
}: PyqDrillWorkspaceProps) {
  const segments = useMemo(
    () => buildEssaySegments(pyq.subparts),
    [pyq.subparts],
  );

  const [viewMode, setViewMode] = useState<'writing' | 'checklist'>('writing');
  const [expiredBanner, setExpiredBanner] = useState(false);
  const [subpartDrafts, setSubpartDrafts] = useState<Record<string, string>>(
    () => buildInitialDrafts(pyq, initialAttempt),
  );
  const [checkedRubricIds, setCheckedRubricIds] = useState<string[]>(() =>
    initialAttempt ? [...initialAttempt.checkedRubricIds] : [],
  );
  const [draftAttemptId, setDraftAttemptId] = useState<string | undefined>(() =>
    initialAttempt?.status === 'draft' ? initialAttempt.id : undefined,
  );
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>(() =>
    initialAttempt ? 'saved' : 'idle',
  );
  const [marksSaved, setMarksSaved] = useState(false);
  const [savingMarks, setSavingMarks] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(true);

  const restoredRef = useRef(false);
  const dirtyRef = useRef(false);
  const justSavedGradedRef = useRef(false);
  const debounceRef = useRef<number | null>(null);
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const draftsRef = useRef(subpartDrafts);
  const checkedRef = useRef(checkedRubricIds);
  const attemptIdRef = useRef(draftAttemptId);
  const viewModeRef = useRef(viewMode);
  const pyqRef = useRef(pyq);

  draftsRef.current = subpartDrafts;
  checkedRef.current = checkedRubricIds;
  attemptIdRef.current = draftAttemptId;
  viewModeRef.current = viewMode;
  pyqRef.current = pyq;

  const handleExpire = useCallback(() => {
    setExpiredBanner(true);
    setViewMode('checklist');
  }, []);

  const timer = useWallClockTimer({
    sessionId: pyq.id,
    kind: 'essay_18m',
    initialSegments: segments,
    onExpire: handleExpire,
  });

  const elapsedMsRef = useRef(timer.snapshot.elapsedMs);
  elapsedMsRef.current = timer.snapshot.elapsedMs;

  // Restore any persisted timer anchor synchronously once on mount.
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;

    if (initialTimer) {
      const snap = timer.restore(initialTimer);
      elapsedMsRef.current = snap.elapsedMs;
      if (snap.isExpired) {
        setExpiredBanner(true);
        setViewMode('checklist');
      }
    }
  }, [initialTimer, timer]);

  // Warn before accidentally closing tab while an 18-minute timer is actively running.
  useEffect(() => {
    if (timer.snapshot.status !== 'running') return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [timer.snapshot.status]);

  const computedMarks = useMemo(
    () => computeSectionMarks(pyq.subparts, checkedRubricIds),
    [pyq.subparts, checkedRubricIds],
  );

  const persistDraftNow = useCallback(async () => {
    if (justSavedGradedRef.current) return;
    const currentPyq = pyqRef.current;
    const marks = computeSectionMarks(currentPyq.subparts, checkedRef.current);
    const elapsedSec = Math.min(
      TOTAL_ESSAY_DURATION_SEC,
      Math.max(0, Math.round(elapsedMsRef.current / 1000)),
    );

    setSaveState('saving');
    try {
      const saved = await pyqRepo.saveDraft({
        id: attemptIdRef.current,
        pyqId: currentPyq.id,
        subpartDrafts: draftsRef.current,
        checkedRubricIds: checkedRef.current,
        sectionScores: marks.sectionScores,
        scoreAwarded: marks.totalScore,
        elapsedSec,
      });
      attemptIdRef.current = saved.id;
      setDraftAttemptId(saved.id);
      dirtyRef.current = false;
      setSaveState('saved');
    } catch {
      setSaveState('idle');
    }
  }, []);

  // Debounced local autosave (1500ms) — local only, never pushed to outbox.
  useEffect(() => {
    if (!dirtyRef.current || justSavedGradedRef.current) return;

    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }

    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      void persistDraftNow();
    }, AUTOSAVE_DEBOUNCE_MS);
  }, [subpartDrafts, checkedRubricIds, persistDraftNow]);

  // Flush any pending unsaved outline draft on client-side unmount (e.g. clicking Back).
  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }

      if (
        dirtyRef.current &&
        viewModeRef.current === 'writing' &&
        !justSavedGradedRef.current
      ) {
        const currentPyq = pyqRef.current;
        const marks = computeSectionMarks(
          currentPyq.subparts,
          checkedRef.current,
        );
        const elapsedSec = Math.min(
          TOTAL_ESSAY_DURATION_SEC,
          Math.max(0, Math.round(elapsedMsRef.current / 1000)),
        );
        dirtyRef.current = false;
        void pyqRepo
          .saveDraft({
            id: attemptIdRef.current,
            pyqId: currentPyq.id,
            subpartDrafts: draftsRef.current,
            checkedRubricIds: checkedRef.current,
            sectionScores: marks.sectionScores,
            scoreAwarded: marks.totalScore,
            elapsedSec,
          })
          .catch(() => {});
      }
    };
  }, []);

  const handleDraftChange = (partId: string, value: string) => {
    dirtyRef.current = true;
    setMarksSaved(false);
    setSubpartDrafts((prev) => ({ ...prev, [partId]: value }));
  };

  const handleToggleRubric = (rubricId: string) => {
    if (!justSavedGradedRef.current) {
      dirtyRef.current = true;
    }
    setMarksSaved(false);
    setCheckedRubricIds((prev) =>
      prev.includes(rubricId)
        ? prev.filter((id) => id !== rubricId)
        : [...prev, rubricId],
    );
  };

  const handleStart = () => {
    // Pass explicit segments directly so we never read stale React state.
    timer.start(segments);
  };

  const handleFinishAndGrade = async () => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (timer.snapshot.status === 'running') {
      timer.pause();
    }
    if (dirtyRef.current) {
      await persistDraftNow();
    }
    setViewMode('checklist');
  };

  const handleSaveSectionMarks = async () => {
    if (savingMarks) return;
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    setSavingMarks(true);
    try {
      const elapsedSec = Math.min(
        TOTAL_ESSAY_DURATION_SEC,
        Math.max(0, Math.round(timer.snapshot.elapsedMs / 1000)),
      );
      const saved = await pyqRepo.saveGradedAttempt({
        id: attemptIdRef.current,
        pyqId: pyq.id,
        subpartDrafts,
        checkedRubricIds,
        sectionScores: computedMarks.sectionScores,
        scoreAwarded: computedMarks.totalScore,
        elapsedSec,
      });
      await timerRepo.deleteTimer(pyq.id);
      attemptIdRef.current = saved.id;
      justSavedGradedRef.current = true;
      setDraftAttemptId(undefined);
      dirtyRef.current = false;
      setSaveState('saved');
      setMarksSaved(true);
    } catch {
      // Leave checklist state intact so the resident can retry saving.
    } finally {
      setSavingMarks(false);
    }
  };

  const handleSegmentJump = (partId: string) => {
    const el = textareaRefs.current[partId];
    if (el) {
      el.focus();
      if (typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  };

  const isExpired = expiredBanner || timer.snapshot.isExpired;
  const activeSegIndex = timer.snapshot.currentSegmentIndex;
  const totalDraftWords = Object.values(subpartDrafts)
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  return (
    <AppShell activeNav="pyq">
      <div className="flex flex-col gap-5">
        {/* Top bar */}
        <section className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/pyq/"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-soft)] hover:text-[var(--text)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Question Bank</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <div
                aria-live={timer.isWarning ? 'polite' : 'off'}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold tabular-nums ${
                  isExpired
                    ? 'border-[var(--amber)]/40 bg-[var(--amber-soft)] text-[var(--amber)]'
                    : timer.isWarning
                      ? 'border-[var(--amber)]/45 bg-[var(--amber-soft)] text-[var(--amber)]'
                      : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]'
                }`}
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isExpired ? 'Time expired (18:00)' : timer.formattedTotal}
                </span>
              </div>

              {viewMode === 'writing' && !isExpired && (
                <>
                  {timer.snapshot.status === 'idle' && (
                    <button
                      type="button"
                      onClick={handleStart}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95"
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>Start 18:00</span>
                    </button>
                  )}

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
                    onClick={() => {
                      void handleFinishAndGrade();
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--primary)]/35 bg-[var(--primary-soft)] px-4 text-sm font-semibold text-[var(--primary)] transition-colors hover:border-[var(--primary)]/60"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Finish &amp; Self-Grade</span>
                  </button>
                </>
              )}

              {viewMode === 'checklist' && !isExpired && (
                <button
                  type="button"
                  onClick={() => setViewMode('writing')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-soft)]"
                >
                  <PenLine className="h-4 w-4" aria-hidden="true" />
                  <span>Back to Outline</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text)]">
                {pyq.paper}
              </span>
              <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] tabular-nums">
                {pyq.subpartPattern}
              </span>
              <span className="rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary)] tabular-nums">
                10 marks
              </span>
            </div>
            <h1 className="text-xl font-semibold leading-snug tracking-tight text-[var(--text)] sm:text-2xl">
              {pyq.title}
            </h1>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <PriorityPicker entityType="pyq" entityId={pyq.id} compact />
              <p className="text-xs text-[var(--muted)]">
                {saveState === 'saving'
                  ? 'Saving draft on this device…'
                  : saveState === 'saved'
                    ? 'Saved on this device'
                    : 'Draft autosaves locally'}
              </p>
            </div>
          </div>
        </section>

        {viewMode === 'writing' ? (
          <>
            {/* Segmented Proportional Subpart Pacing Bar */}
            <section
              aria-label="Subpart pacing bar"
              className="flex flex-col gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                <span>Suggested subpart pacing</span>
                {timer.snapshot.status !== 'idle' && !isExpired && (
                  <span className="font-semibold text-[var(--primary)] tabular-nums">
                    {pyq.subparts[activeSegIndex]?.label}: {timer.formattedSegment}{' '}
                    left
                  </span>
                )}
              </div>
              <div className="flex w-full gap-1.5">
                {pyq.subparts.map((part, idx) => {
                  const isActiveSeg =
                    timer.snapshot.status !== 'idle' &&
                    !isExpired &&
                    idx === activeSegIndex;
                  const isPastSeg =
                    timer.snapshot.status !== 'idle' && idx < activeSegIndex;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => handleSegmentJump(part.id)}
                      style={{ flexGrow: part.marks }}
                      className={`flex min-h-[44px] min-w-0 flex-col items-start justify-center rounded-xl border px-3 py-1.5 text-left transition-colors ${
                        isActiveSeg
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                          : isPastSeg
                            ? 'border-[var(--primary)]/25 bg-[var(--surface-soft)] text-[var(--muted)]'
                            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--surface-soft)]'
                      }`}
                    >
                      <span className="truncate text-xs font-semibold">
                        {part.label}
                      </span>
                      <span className="text-[11px] opacity-80 tabular-nums">
                        {part.marks}m · {part.suggestedMinutes}m pacing
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Per-Subpart Outline Editors (never locked by pacing segment) */}
            <div className="flex flex-col gap-4">
              {pyq.subparts.map((part, idx) => {
                const isActiveSeg =
                  timer.snapshot.status !== 'idle' &&
                  !isExpired &&
                  idx === activeSegIndex;
                return (
                  <section
                    key={part.id}
                    className={`flex flex-col gap-3 rounded-2xl border bg-[var(--surface)] p-4 transition-colors sm:p-5 ${
                      isActiveSeg
                        ? 'border-[var(--primary)]/50 ring-1 ring-[var(--primary)]/20'
                        : 'border-[var(--border)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={`outline-${part.id}`}
                        className="text-base font-semibold text-[var(--text)]"
                      >
                        {part.label} outline
                      </label>
                      <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent)] tabular-nums">
                        {part.marks} marks · ~{part.suggestedMinutes} min
                      </span>
                    </div>

                    <p className="text-sm leading-relaxed text-[var(--muted)]">
                      {part.prompt}
                    </p>

                    <textarea
                      id={`outline-${part.id}`}
                      ref={(el) => {
                        textareaRefs.current[part.id] = el;
                      }}
                      rows={5}
                      value={subpartDrafts[part.id] ?? ''}
                      onChange={(e) => handleDraftChange(part.id, e.target.value)}
                      placeholder="Jot structured bullet points, headings, or key terms..."
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-sm leading-relaxed text-[var(--text)] placeholder:text-[var(--muted)]"
                    />
                  </section>
                );
              })}
            </div>
          </>
        ) : (
          /* Examiner Checklist & Section Marks View */
          <div className="flex flex-col gap-5">
            {isExpired && (
              <div
                role="status"
                className="flex items-start gap-3 rounded-2xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] p-4 text-[var(--amber)]"
              >
                <AlertCircle
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
                <div className="flex flex-col gap-0.5">
                  <p className="text-sm font-semibold">Time expired (18:00)</p>
                  <p className="text-xs leading-relaxed sm:text-sm">
                    Your outline draft is preserved below. Check each point you
                    covered to record your Section Marks.
                  </p>
                </div>
              </div>
            )}

            <QuickSummaryAndTips
              entityType="pyq"
              entityId={pyq.id}
              summary={pyq.summary}
              memoryTips={pyq.memoryTips}
            />

            <div className="grid gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start">
              {/* Preserved Outline Draft */}
              <section
                aria-label="Your saved outline"
                className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
              >
                <button
                  type="button"
                  aria-expanded={outlineOpen}
                  onClick={() => setOutlineOpen((prev) => !prev)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-soft)]"
                >
                  <span>
                    Your Saved Outline{' '}
                    <span className="font-normal text-[var(--muted)] tabular-nums">
                      ({totalDraftWords} words)
                    </span>
                  </span>
                  {outlineOpen ? (
                    <ChevronUp
                      className="h-4 w-4 text-[var(--muted)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <ChevronDown
                      className="h-4 w-4 text-[var(--muted)]"
                      aria-hidden="true"
                    />
                  )}
                </button>

                {outlineOpen && (
                  <div className="flex flex-col gap-4 border-t border-[var(--border)] p-4">
                    {pyq.subparts.map((part) => {
                      const text = (subpartDrafts[part.id] ?? '').trim();
                      return (
                        <div key={part.id} className="flex flex-col gap-1.5">
                          <p className="text-xs font-semibold text-[var(--muted)]">
                            {part.label} ({part.marks} marks)
                          </p>
                          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-sm leading-relaxed text-[var(--text)] whitespace-pre-wrap">
                            {text.length > 0
                              ? text
                              : 'No outline notes saved for this part.'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Examiner Checklist & Section Marks */}
              <section className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold text-[var(--text)]">
                      Examiner Checklist
                    </h2>
                    <span className="rounded-full bg-[var(--primary-soft)] px-3 py-1 text-sm font-semibold text-[var(--primary)] tabular-nums">
                      Total: {computedMarks.totalScore}/{computedMarks.maxScore}
                    </span>
                  </div>

                  {/* Per-section live Section Marks strip */}
                  <div className="flex flex-wrap gap-2">
                    {pyq.subparts.map((part) => {
                      const score = computedMarks.sectionScores[part.id] ?? 0;
                      return (
                        <span
                          key={part.id}
                          className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1 text-xs font-semibold text-[var(--text)] tabular-nums"
                        >
                          {part.label}: {score}/{part.marks}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Rubric Items per Subpart */}
                <div className="flex flex-col gap-5">
                  {pyq.subparts.map((part) => {
                    const sectionScore =
                      computedMarks.sectionScores[part.id] ?? 0;
                    return (
                      <div key={part.id} className="flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2 border-b border-[var(--border)]/80 pb-1.5">
                          <h3 className="text-sm font-semibold text-[var(--text)]">
                            {part.label}
                          </h3>
                          <span className="text-xs font-semibold text-[var(--primary)] tabular-nums">
                            {sectionScore}/{part.marks} marks
                          </span>
                        </div>

                        <div className="flex flex-col gap-2.5">
                          {part.rubricItems.map((item) => {
                            const checked = checkedRubricIds.includes(item.id);
                            return (
                              <HighlightableBlock
                                key={item.id}
                                entityType="pyq"
                                entityId={pyq.id}
                                blockKey={`rubric-${item.id}`}
                                text={item.text}
                              >
                                <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => handleToggleRubric(item.id)}
                                    className="mt-1 h-4.5 w-4.5 shrink-0 accent-[var(--primary)]"
                                  />
                                  <span className="flex-1 text-sm leading-relaxed text-[var(--text)]">
                                    {item.text}{' '}
                                    <span className="font-semibold text-[var(--primary)] tabular-nums">
                                      ({item.marks}{' '}
                                      {item.marks === 1 ? 'mark' : 'marks'})
                                    </span>
                                  </span>
                                </label>
                              </HighlightableBlock>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Diagram / Table Hint */}
                <div className="flex flex-col gap-1.5 rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                    Draw This Diagram / Table for Examiners
                  </p>
                  <p className="text-sm leading-relaxed text-[var(--text)]">
                    {pyq.digitalEvalDiagramHint}
                  </p>
                </div>

                {/* Save & Recovery Actions */}
                <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={savingMarks}
                      onClick={() => {
                        void handleSaveSectionMarks();
                      }}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {savingMarks ? 'Saving...' : 'Save Section Marks'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onPracticeAgain}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-soft)]"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Practice Again</span>
                    </button>
                  </div>

                  {marksSaved && (
                    <p
                      role="status"
                      className="text-xs font-semibold text-[var(--primary)]"
                    >
                      Section marks saved on this device.
                    </p>
                  )}
                </div>

                <div className="pt-1">
                  <AuditStampBadge editorial={pyq.editorial} />
                </div>
              </section>
            </div>

            <SuggestedVideosSection
              entityType="pyq"
              entityId={pyq.id}
              topicTitle={pyq.title}
              collapsible
              defaultExpanded={true}
            />
          </div>
        )}
      </div>
    </AppShell>
  );
}

export function PyqDrillClient() {
  const searchParams = useSearchParams();
  const id = searchParams.get('id')?.trim() ?? '';
  const { kbVersion } = useKbReady();

  const [loading, setLoading] = useState(true);
  const [pyq, setPyq] = useState<PyqQuestion | null>(null);
  const [initialAttempt, setInitialAttempt] =
    useState<PyqAttemptRecord | null>(null);
  const [initialTimer, setInitialTimer] =
    useState<PersistedTimerAnchor | null>(null);
  const [resetCounter, setResetCounter] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadQuestion() {
      if (!id) {
        setPyq(null);
        setInitialAttempt(null);
        setInitialTimer(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const found = await pyqRepo.getPyq(id);
        if (!active) return;

        if (!found) {
          setPyq(null);
          setInitialAttempt(null);
          setInitialTimer(null);
          setLoading(false);
          return;
        }

        const [latestAttempt, savedTimer] = await Promise.all([
          pyqRepo.getLatestAttempt(found.id),
          timerRepo.getTimer(found.id),
        ]);

        if (!active) return;
        setPyq(found);
        setInitialAttempt(latestAttempt);
        setInitialTimer(savedTimer);
      } catch {
        if (!active) return;
        setPyq(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadQuestion();
    return () => {
      active = false;
    };
  }, [id, kbVersion]);

  const handlePracticeAgain = async () => {
    if (!pyq) return;
    await timerRepo.deleteTimer(pyq.id).catch(() => {});
    setInitialTimer(null);
    setInitialAttempt(null);
    setResetCounter((n) => n + 1);
  };

  if (loading) {
    return (
      <AppShell activeNav="pyq">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--muted)]">
          Opening essay...
        </div>
      </AppShell>
    );
  }

  if (!pyq) {
    return (
      <AppShell activeNav="pyq">
        <section className="mx-auto flex w-full max-w-lg flex-col items-center gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center shadow-sm">
          <AlertCircle
            className="h-8 w-8 text-[var(--amber)]"
            aria-hidden="true"
          />
          <h1 className="text-xl font-semibold text-[var(--text)]">
            Question not found
          </h1>
          <p className="text-sm leading-relaxed text-[var(--muted)]">
            We could not find that practice essay on this device. Return to the
            Question Bank to choose another topic.
          </p>
          <Link
            href="/pyq/"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Question Bank</span>
          </Link>
        </section>
      </AppShell>
    );
  }

  return (
    <PyqDrillWorkspace
      key={`${pyq.id}-${resetCounter}`}
      pyq={pyq}
      initialAttempt={initialAttempt}
      initialTimer={initialTimer}
      onPracticeAgain={() => {
        void handlePracticeAgain();
      }}
    />
  );
}
