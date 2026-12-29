'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { ArrowRight, BarChart3, Flame, Target } from 'lucide-react';
import {
  computePyqAnalysis,
  type PyqFrequencyTier,
  type StudyPriorityLevel,
} from '@/domain/analytics/pyq-analysis';
import type { PyqQuestion } from '@/domain/kb/schemas';
import type { PyqAttemptRecord, StudyAnnotationRecord } from '@/storage/db';

export interface PyqAnalysisTabProps {
  pyqs: PyqQuestion[];
  attempts: PyqAttemptRecord[];
  annotations: StudyAnnotationRecord[];
}

const PRIORITY_META: Record<
  StudyPriorityLevel,
  { label: string; className: string } | null
> = {
  high: {
    label: 'High Priority',
    className:
      'border-[var(--crimson)]/35 bg-[var(--crimson-soft)] text-[var(--crimson)]',
  },
  medium: {
    label: 'Medium',
    className:
      'border-[var(--amber)]/35 bg-[var(--amber-soft)] text-[var(--amber)]',
  },
  low: {
    label: 'Low',
    className:
      'border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--accent)]',
  },
  mastered: {
    label: 'Mastered',
    className:
      'border-[var(--primary)]/35 bg-[var(--primary-soft)] text-[var(--primary)]',
  },
  none: null,
};

const FREQUENCY_META: Record<
  PyqFrequencyTier,
  { label: string; className: string }
> = {
  high: {
    label: 'High yield',
    className: 'bg-[var(--amber-soft)] text-[var(--amber)]',
  },
  medium: {
    label: 'Medium',
    className: 'bg-[var(--accent-soft)] text-[var(--accent)]',
  },
  emerging: {
    label: 'Emerging',
    className: 'bg-[var(--surface-soft)] text-[var(--muted)]',
  },
};

export function PyqAnalysisTab({
  pyqs,
  attempts,
  annotations,
}: PyqAnalysisTabProps) {
  const analysis = useMemo(() => {
    // computePyqAnalysis overwrites per-pyqId graded score in iteration order,
    // so sort chronologically ascending to keep the most recent graded attempt.
    const chronologicalAttempts = [...attempts].sort((a, b) =>
      a.updatedAt.localeCompare(b.updatedAt),
    );

    const priorityByPyqId: Record<string, StudyPriorityLevel> = {};
    for (const record of annotations) {
      if (record.entityType === 'pyq') {
        priorityByPyqId[record.entityId] = record.priority;
      }
    }

    return computePyqAnalysis(
      pyqs.map((q) => ({
        id: q.id,
        paper: q.paper,
        topic: q.topic,
        frequencyTier: q.frequencyTier,
        subpartPattern: q.subpartPattern,
      })),
      chronologicalAttempts.map((a) => ({
        pyqId: a.pyqId,
        status: a.status,
        scoreAwarded: a.scoreAwarded,
        sectionScores: a.sectionScores,
      })),
      priorityByPyqId,
    );
  }, [pyqs, attempts, annotations]);

  const titleByPyqId = useMemo(() => {
    const map: Record<string, string> = {};
    for (const q of pyqs) {
      map[q.id] = q.title;
    }
    return map;
  }, [pyqs]);

  const visiblePatterns = analysis.subpartPatterns.filter(
    (entry) => entry.pattern !== 'other' || entry.count > 0,
  );

  const projectedPct =
    analysis.projectedTheoryTotalOutOf400 !== null
      ? Math.min(100, Math.round((analysis.projectedTheoryTotalOutOf400 / 400) * 100))
      : 0;
  const meetsAggregatePass =
    analysis.projectedTheoryTotalOutOf400 !== null &&
    analysis.projectedTheoryTotalOutOf400 >= 200;

  return (
    <div className="flex flex-col gap-5">
      {/* Projected Theory Total Card */}
      <section
        aria-label="Projected theory aggregate"
        className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--primary)]">
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Theory Readiness</span>
            </span>
            <h2 className="text-lg font-semibold text-[var(--text)]">
              Projected Aggregate vs Pass Bar
            </h2>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-2xl font-semibold text-[var(--text)] tabular-nums">
              {analysis.projectedTheoryTotalOutOf400 !== null
                ? `${analysis.projectedTheoryTotalOutOf400} / 400`
                : '— / 400'}
            </p>
            <p className="text-xs text-[var(--muted)] tabular-nums">
              Pass target: 200 / 400 (50%)
            </p>
          </div>
        </div>

        <div className="relative h-3 w-full overflow-hidden rounded-full bg-[var(--surface-soft)]">
          <div
            className={`h-full rounded-full transition-all ${
              meetsAggregatePass
                ? 'bg-[var(--primary)]'
                : analysis.projectedTheoryTotalOutOf400 !== null
                  ? 'bg-[var(--amber)]'
                  : 'bg-[var(--border)]'
            }`}
            style={{ width: `${projectedPct}%` }}
          />
          <div
            aria-hidden="true"
            title="200 / 400 (50%) pass mark"
            className="absolute inset-y-0 left-1/2 w-0.5 bg-[var(--text)]/50"
          />
        </div>

        <p className="text-xs leading-relaxed text-[var(--muted)]">
          {analysis.projectedTheoryTotalOutOf400 !== null
            ? 'Projected from your graded Section Marks across attempted papers. Per-paper minimum rules can vary by NBEMS session bulletin.'
            : 'Complete and save Section Marks on at least one timed essay to project your 400-mark theory aggregate. Per-paper minimum rules can vary by NBEMS session bulletin.'}
        </p>
      </section>

      {/* Paper I-IV Coverage & Averages */}
      <section
        aria-label="Paper I-IV coverage and averages"
        className="grid gap-3.5 sm:grid-cols-2"
      >
        {analysis.papers.map((paper) => {
          const coveragePct =
            paper.totalQuestions === 0
              ? 0
              : Math.round((paper.attemptedCount / paper.totalQuestions) * 100);
          return (
            <div
              key={paper.paper}
              className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-[var(--text)]">
                    {paper.paper}
                  </h3>
                  <p className="text-xs text-[var(--muted)] tabular-nums">
                    {paper.attemptedCount} / {paper.totalQuestions} practiced
                  </p>
                </div>
                <span className="rounded-xl bg-[var(--surface-soft)] px-2.5 py-1 text-sm font-semibold text-[var(--text)] tabular-nums">
                  {paper.avgScoreOutOf10 !== null
                    ? `${paper.avgScoreOutOf10} / 10`
                    : 'Not graded'}
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-soft)]">
                <div
                  className="h-full rounded-full bg-[var(--primary)] transition-all"
                  style={{ width: `${coveragePct}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
                <span>Coverage: {coveragePct}%</span>
                <span>
                  {paper.projectedPaperScoreOutOf100 !== null
                    ? `Projected: ${paper.projectedPaperScoreOutOf100} / 100`
                    : 'Projected: —'}
                </span>
              </div>
            </div>
          );
        })}
      </section>

      {/* Subpart Pattern Distribution */}
      <section
        aria-label="Subpart split distribution"
        className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
      >
        <div className="flex items-center gap-2">
          <BarChart3
            className="h-4.5 w-4.5 text-[var(--primary)]"
            aria-hidden="true"
          />
          <h2 className="text-base font-semibold text-[var(--text)]">
            Subpart Split Distribution
          </h2>
        </div>

        <div className="flex flex-col gap-3">
          {visiblePatterns.map((entry) => (
            <div key={entry.pattern} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="inline-flex items-center rounded-lg bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent)] tabular-nums">
                  {entry.pattern}
                </span>
                <span className="text-xs text-[var(--muted)] tabular-nums">
                  {entry.count} {entry.count === 1 ? 'essay' : 'essays'} ·{' '}
                  {entry.percentage}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-soft)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all"
                  style={{ width: `${Math.max(entry.count > 0 ? 4 : 0, entry.percentage)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Ranked High-Priority & High-Yield Revision Queue */}
      <section
        aria-label="High-Priority & High-Yield Revision Queue"
        className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
      >
        <div className="flex items-center gap-2">
          <Flame
            className="h-4.5 w-4.5 text-[var(--amber)]"
            aria-hidden="true"
          />
          <h2 className="text-base font-semibold text-[var(--text)]">
            High-Priority &amp; High-Yield Revision Queue
          </h2>
        </div>

        {analysis.priorityQueue.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">
            No practice essays are loaded on this device yet.
          </p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {analysis.priorityQueue.map((item) => {
              const prioMeta = PRIORITY_META[item.priority];
              const freqMeta = FREQUENCY_META[item.frequencyTier];
              return (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/35 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text)] border border-[var(--border)]">
                        {item.paper}
                      </span>
                      <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)] tabular-nums">
                        {item.subpartPattern}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${freqMeta.className}`}
                      >
                        {freqMeta.label}
                      </span>
                      {prioMeta && (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${prioMeta.className}`}
                        >
                          {prioMeta.label}
                        </span>
                      )}
                      {item.status === 'graded' && item.latestScore !== null && (
                        <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary)] tabular-nums">
                          {item.latestScore}/10
                        </span>
                      )}
                      {item.status === 'draft' && (
                        <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted)] border border-[var(--border)]">
                          Draft saved
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-[var(--text)]">
                      {titleByPyqId[item.id] ?? item.topic}
                    </p>
                  </div>

                  <Link
                    href={`/pyq/drill/?id=${encodeURIComponent(item.id)}`}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-xs font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95"
                  >
                    <span>Practice (18m)</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="px-1 text-xs leading-relaxed text-[var(--muted)]">
        Starter representative NBEMS-pattern dataset: paper trends and pattern
        shares summarize the practice essays stored on this device, not official
        historical NBEMS question counts.
      </p>
    </div>
  );
}
