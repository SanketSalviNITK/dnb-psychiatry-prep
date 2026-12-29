'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Highlighter,
  Search,
} from 'lucide-react';
import { AppShell } from '@/components/common/AppShell';
import { useKbReady } from '@/components/common/KbBootProvider';
import { PriorityPicker } from '@/components/common/StudyToolkit';
import type {
  PyqFrequencyTier,
  PyqPaper,
  PyqSubpartPattern,
  StudyPriorityLevel,
} from '@/domain/analytics/pyq-analysis';
import type { PyqQuestion } from '@/domain/kb/schemas';
import type { PyqAttemptRecord, StudyAnnotationRecord } from '@/storage/db';
import { annotationsRepo } from '@/storage/repositories/annotations.repo';
import { pyqRepo } from '@/storage/repositories/pyq.repo';
import { timerRepo } from '@/storage/repositories/timer.repo';
import { PyqAnalysisTab } from './PyqAnalysisTab';

type DirectoryTab = 'bank' | 'trends';
type PaperFilter = 'All' | PyqPaper;
type FrequencyFilter = 'All' | PyqFrequencyTier;
type SubpartFilter = 'All' | PyqSubpartPattern;
type PriorityFilter =
  | 'All'
  | 'high'
  | 'medium'
  | 'low'
  | 'mastered'
  | 'has_highlights';

const PAPER_PILLS: PaperFilter[] = [
  'All',
  'Paper I',
  'Paper II',
  'Paper III',
  'Paper IV',
];

const FREQUENCY_LABELS: Record<PyqFrequencyTier, string> = {
  high: 'High yield',
  medium: 'Medium',
  emerging: 'Emerging',
};

const FREQUENCY_CLASSES: Record<PyqFrequencyTier, string> = {
  high: 'bg-[var(--amber-soft)] text-[var(--amber)]',
  medium: 'bg-[var(--accent-soft)] text-[var(--accent)]',
  emerging: 'bg-[var(--surface-soft)] text-[var(--muted)]',
};

export function PyqDirectoryClient() {
  const { kbVersion } = useKbReady();
  const [activeTab, setActiveTab] = useState<DirectoryTab>('bank');
  const [loading, setLoading] = useState(true);
  const [pyqs, setPyqs] = useState<PyqQuestion[]>([]);
  const [attempts, setAttempts] = useState<PyqAttemptRecord[]>([]);
  const [annotations, setAnnotations] = useState<StudyAnnotationRecord[]>([]);
  const [activeTimerIds, setActiveTimerIds] = useState<Set<string>>(new Set());

  const [paperFilter, setPaperFilter] = useState<PaperFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [frequencyFilter, setFrequencyFilter] = useState<FrequencyFilter>('All');
  const [subpartFilter, setSubpartFilter] = useState<SubpartFilter>('All');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('All');

  useEffect(() => {
    let active = true;

    async function loadDirectory() {
      try {
        const [loadedPyqs, loadedAttempts, loadedAnnotations, activeTimers] =
          await Promise.all([
            pyqRepo.listPyqs(),
            pyqRepo.listAllAttempts(),
            annotationsRepo.listAllAnnotations(),
            timerRepo.listActiveTimers(),
          ]);

        if (!active) return;
        setPyqs(loadedPyqs);
        setAttempts(loadedAttempts);
        setAnnotations(loadedAnnotations);
        setActiveTimerIds(
          new Set(
            activeTimers
              .filter((t) => t.kind === 'essay_18m')
              .map((t) => t.sessionId),
          ),
        );
      } catch {
        // Leave calm empty state visible if local storage cannot be read.
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDirectory();
    return () => {
      active = false;
    };
  }, [kbVersion]);

  const latestGradedByPyqId = useMemo(() => {
    const map = new Map<string, PyqAttemptRecord>();
    for (const attempt of attempts) {
      if (attempt.status === 'graded' && !map.has(attempt.pyqId)) {
        map.set(attempt.pyqId, attempt);
      }
    }
    return map;
  }, [attempts]);

  const hasDraftByPyqId = useMemo(() => {
    const set = new Set<string>();
    for (const attempt of attempts) {
      if (attempt.status === 'draft') {
        set.add(attempt.pyqId);
      }
    }
    return set;
  }, [attempts]);

  const annotationByPyqId = useMemo(() => {
    const map = new Map<string, StudyAnnotationRecord>();
    for (const record of annotations) {
      if (record.entityType === 'pyq') {
        map.set(record.entityId, record);
      }
    }
    return map;
  }, [annotations]);

  const filteredPyqs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return pyqs.filter((q) => {
      if (paperFilter !== 'All' && q.paper !== paperFilter) return false;
      if (frequencyFilter !== 'All' && q.frequencyTier !== frequencyFilter) {
        return false;
      }
      if (subpartFilter !== 'All' && q.subpartPattern !== subpartFilter) {
        return false;
      }

      const ann = annotationByPyqId.get(q.id);
      if (priorityFilter === 'has_highlights') {
        if (!ann || ann.highlights.length === 0) return false;
      } else if (priorityFilter !== 'All') {
        if ((ann?.priority ?? 'none') !== priorityFilter) return false;
      }

      if (query.length > 0) {
        const haystack =
          `${q.title} ${q.topic} ${q.paper} ${q.subpartPattern}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });
  }, [
    pyqs,
    paperFilter,
    frequencyFilter,
    subpartFilter,
    priorityFilter,
    searchQuery,
    annotationByPyqId,
  ]);

  const handlePriorityChange = (
    pyqId: string,
    nextPriority: StudyPriorityLevel,
  ) => {
    setAnnotations((prev) => {
      const targetId = `pyq:${pyqId}`;
      const existingIndex = prev.findIndex((item) => item.id === targetId);
      if (existingIndex >= 0) {
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          priority: nextPriority,
        };
        return updated;
      }
      const nowIso = new Date().toISOString();
      return [
        ...prev,
        {
          id: targetId,
          schemaVersion: 1,
          createdAt: nowIso,
          updatedAt: nowIso,
          deletedAt: null,
          syncStatus: 'pending',
          serverVersion: 0,
          deviceId: 'local',
          entityType: 'pyq',
          entityId: pyqId,
          priority: nextPriority,
          highlights: [],
          personalTips: [],
        },
      ];
    });
  };

  const hasActiveFilters =
    paperFilter !== 'All' ||
    frequencyFilter !== 'All' ||
    subpartFilter !== 'All' ||
    priorityFilter !== 'All' ||
    searchQuery.trim().length > 0;

  const clearFilters = () => {
    setPaperFilter('All');
    setFrequencyFilter('All');
    setSubpartFilter('All');
    setPriorityFilter('All');
    setSearchQuery('');
  };

  return (
    <AppShell
      activeNav="pyq"
      title="PYQ 10-Mark Essays"
      subtitle="Practice 18-minute structured answers, score yourself with the Examiner Checklist, and review Paper Trends."
    >
      {/* Top Tabs */}
      <div
        role="tablist"
        aria-label="PYQ views"
        className="inline-flex w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1 sm:w-fit"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'bank'}
          onClick={() => setActiveTab('bank')}
          className={`min-h-[44px] flex-1 rounded-xl px-5 text-sm font-semibold transition-colors sm:flex-none ${
            activeTab === 'bank'
              ? 'bg-[var(--primary)] text-[var(--on-primary)]'
              : 'text-[var(--muted)] hover:text-[var(--text)]'
          }`}
        >
          Question Bank
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'trends'}
          onClick={() => setActiveTab('trends')}
          className={`min-h-[44px] flex-1 rounded-xl px-5 text-sm font-semibold transition-colors sm:flex-none ${
            activeTab === 'trends'
              ? 'bg-[var(--primary)] text-[var(--on-primary)]'
              : 'text-[var(--muted)] hover:text-[var(--text)]'
          }`}
        >
          Paper Trends
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--muted)]">
          Loading practice essays...
        </div>
      ) : activeTab === 'trends' ? (
        <PyqAnalysisTab
          pyqs={pyqs}
          attempts={attempts}
          annotations={annotations}
        />
      ) : (
        <div className="flex flex-col gap-5">
          {/* Filters */}
          <section
            aria-label="Filter practice essays"
            className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
          >
            <div className="flex flex-wrap gap-2">
              {PAPER_PILLS.map((pill) => {
                const selected = paperFilter === pill;
                return (
                  <button
                    key={pill}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPaperFilter(pill)}
                    className={`min-h-[44px] rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                      selected
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--text)]'
                    }`}
                  >
                    {pill}
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search essays"
                placeholder="Search by topic, title, or subpart split..."
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-10 pr-4 text-sm text-[var(--text)] placeholder:text-[var(--muted)]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
                <span>Frequency</span>
                <select
                  value={frequencyFilter}
                  onChange={(e) =>
                    setFrequencyFilter(e.target.value as FrequencyFilter)
                  }
                  className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)]"
                >
                  <option value="All">All</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="emerging">Emerging</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
                <span>Subpart Split</span>
                <select
                  value={subpartFilter}
                  onChange={(e) =>
                    setSubpartFilter(e.target.value as SubpartFilter)
                  }
                  className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)]"
                >
                  <option value="All">All</option>
                  <option value="5+5">5+5</option>
                  <option value="3+3+4">3+3+4</option>
                  <option value="2+4+4">2+4+4</option>
                  <option value="2+8">2+8</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
                <span>Priority / My Highlights</span>
                <select
                  value={priorityFilter}
                  onChange={(e) =>
                    setPriorityFilter(e.target.value as PriorityFilter)
                  }
                  className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)]"
                >
                  <option value="All">All</option>
                  <option value="high">High Priority</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                  <option value="mastered">Mastered</option>
                  <option value="has_highlights">Has Highlights</option>
                </select>
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
              <span className="tabular-nums">
                Showing {filteredPyqs.length} of {pyqs.length} essays
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex min-h-[44px] items-center rounded-xl px-2 font-semibold text-[var(--primary)] hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>
          </section>

          {/* Question Cards */}
          {filteredPyqs.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
              <p className="text-sm font-semibold text-[var(--text)]">
                No essays match those filters.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--primary)]/40"
              >
                Show all essays
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3.5">
              {filteredPyqs.map((q) => {
                const latestGraded = latestGradedByPyqId.get(q.id);
                const hasDraft = hasDraftByPyqId.has(q.id);
                const highlightCount =
                  annotationByPyqId.get(q.id)?.highlights.length ?? 0;
                const isRunning = activeTimerIds.has(q.id);

                return (
                  <article
                    key={q.id}
                    className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:p-5"
                  >
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text)]">
                          {q.paper}
                        </span>
                        <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] tabular-nums">
                          {q.subpartPattern}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${FREQUENCY_CLASSES[q.frequencyTier]}`}
                        >
                          {FREQUENCY_LABELS[q.frequencyTier]}
                        </span>
                        {latestGraded && (
                          <span className="rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary)] tabular-nums">
                            {latestGraded.scoreAwarded}/10
                          </span>
                        )}
                        {!latestGraded && hasDraft && (
                          <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--muted)]">
                            Draft saved
                          </span>
                        )}
                        {isRunning && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--amber-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--amber)]">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            <span>In progress</span>
                          </span>
                        )}
                        {highlightCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary)] tabular-nums">
                            <Highlighter className="h-3 w-3" aria-hidden="true" />
                            <span>{highlightCount}</span>
                          </span>
                        )}
                      </div>

                      <h2 className="text-base font-semibold leading-snug text-[var(--text)] sm:text-lg">
                        {q.title}
                      </h2>
                      <p className="text-xs text-[var(--muted)]">{q.topic}</p>
                    </div>

                    <div className="flex flex-col gap-3 border-t border-[var(--border)]/80 pt-3 sm:flex-row sm:items-center sm:justify-between">
                      <PriorityPicker
                        entityType="pyq"
                        entityId={q.id}
                        compact
                        onChange={(next) => handlePriorityChange(q.id, next)}
                      />

                      <Link
                        href={`/pyq/drill/?id=${encodeURIComponent(q.id)}`}
                        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95"
                      >
                        <span>Practice (18m)</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
