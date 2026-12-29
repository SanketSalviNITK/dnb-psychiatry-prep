'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, Highlighter, Search } from 'lucide-react';
import { AuditStampBadge } from '@/components/common/AuditStampBadge';
import { DualCodeBadge } from '@/components/common/DualCodeBadge';
import {
  HighlightableBlock,
  PriorityPicker,
  QuickSummaryAndTips,
} from '@/components/common/StudyToolkit';
import { SuggestedVideosSection } from '@/components/video/SuggestedVideosSection';
import type { StudyPriorityLevel } from '@/domain/analytics/pyq-analysis';
import type { StatuteCrosswalkCard } from '@/domain/kb/schemas';
import type { StudyAnnotationRecord, StudyEntityType } from '@/storage/db';

type PriorityFilter =
  | 'All'
  | 'high'
  | 'medium'
  | 'low'
  | 'mastered'
  | 'has_highlights';

export interface StatuteCrosswalkTabProps {
  statutes: StatuteCrosswalkCard[];
  annotationsByKey: Map<string, StudyAnnotationRecord>;
  onPriorityChange: (
    entityType: StudyEntityType,
    entityId: string,
    nextPriority: StudyPriorityLevel,
  ) => void;
  onRefreshAnnotations?: () => void;
}

function normalizeQuery(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\bsections?\b/g, '')
    .replace(/\bsec\.?\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function matchesStatuteQuery(
  card: StatuteCrosswalkCard,
  rawQuery: string,
): boolean {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) return true;

  const parts = [
    card.title,
    card.currentStatute.act,
    card.currentStatute.sections.join(' '),
    card.currentStatute.summary,
    card.legacyEquivalent?.act ?? '',
    card.legacyEquivalent?.sections.join(' ') ?? '',
    card.legacyEquivalent?.summary ?? '',
    card.summary,
    card.examPrinciple,
    card.vivaBullets.join(' '),
    card.commonPitfalls.join(' '),
    card.searchTokens.join(' '),
  ];

  const haystackRaw = parts.join(' ').toLowerCase();
  if (haystackRaw.includes(trimmed)) return true;

  const normQuery = normalizeQuery(trimmed);
  if (!normQuery) return true;
  const haystackNorm = normalizeQuery(haystackRaw);
  if (haystackNorm.includes(normQuery)) return true;

  const tokens = normQuery.split(' ').filter(Boolean);
  return tokens.every((token) => haystackNorm.includes(token));
}

export function StatuteCrosswalkTab({
  statutes,
  annotationsByKey,
  onPriorityChange,
  onRefreshAnnotations,
}: StatuteCrosswalkTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('All');

  const filteredStatutes = useMemo(() => {
    return statutes.filter((card) => {
      const ann = annotationsByKey.get(`statute:${card.id}`);
      if (priorityFilter === 'has_highlights') {
        if (!ann || ann.highlights.length === 0) return false;
      } else if (priorityFilter !== 'All') {
        if ((ann?.priority ?? 'none') !== priorityFilter) return false;
      }

      return matchesStatuteQuery(card, searchQuery);
    });
  }, [statutes, annotationsByKey, priorityFilter, searchQuery]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 || priorityFilter !== 'All';

  const clearFilters = () => {
    setSearchQuery('');
    setPriorityFilter('All');
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Search & Filter bar */}
      <section
        aria-label="Filter Indian laws"
        className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-end sm:p-5"
      >
        <div className="flex flex-1 flex-col gap-1">
          <label
            htmlFor="statute-search"
            className="text-xs font-semibold text-[var(--muted)]"
          >
            Search New Law (2023) or Old Law
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
              aria-hidden="true"
            />
            <input
              id="statute-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search Indian laws"
              placeholder="Try IPC 84, BNS 22, CrPC 328, BSA 39, MHCA 115, POCSO..."
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-10 pr-4 text-sm text-[var(--text)] placeholder:text-[var(--muted)]"
            />
          </div>
        </div>

        <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)] sm:w-56">
          <span>Priority / My Highlights</span>
          <select
            value={priorityFilter}
            onChange={(e) => {
              const next = e.target.value as PriorityFilter;
              if (next === 'has_highlights') {
                onRefreshAnnotations?.();
              }
              setPriorityFilter(next);
            }}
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
      </section>

      <div className="flex items-center justify-between gap-2 px-1 text-xs text-[var(--muted)]">
        <span className="tabular-nums">
          Showing {filteredStatutes.length} of {statutes.length} law guides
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

      {filteredStatutes.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm font-semibold text-[var(--text)]">
            No law guides match that search.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--primary)]/40"
          >
            Show all law guides
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {filteredStatutes.map((card) => {
            const highlightCount =
              annotationsByKey.get(`statute:${card.id}`)?.highlights.length ??
              0;

            return (
              <article
                key={card.id}
                className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:p-6"
              >
                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <DualCodeBadge
                      current={card.currentStatute}
                      legacy={card.legacyEquivalent}
                    />
                    {highlightCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary)] tabular-nums">
                        <Highlighter className="h-3 w-3" aria-hidden="true" />
                        <span>{highlightCount}</span>
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-semibold leading-snug text-[var(--text)] sm:text-xl">
                    {card.title}
                  </h2>

                  <PriorityPicker
                    entityType="statute"
                    entityId={card.id}
                    compact
                    onChange={(next) =>
                      onPriorityChange('statute', card.id, next)
                    }
                  />
                </div>

                {/* New Law vs Old Law side-by-side comparison */}
                <div
                  className={`grid gap-3 ${card.legacyEquivalent ? 'sm:grid-cols-2' : ''}`}
                >
                  <div className="flex flex-col gap-1.5 rounded-2xl border border-[var(--primary)]/25 bg-[var(--primary-soft)]/55 p-3.5 sm:p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--primary)]">
                      {card.legacyEquivalent ? 'New Law (2023)' : 'Active Law'}
                    </p>
                    <p className="text-sm font-semibold text-[var(--text)]">
                      {card.currentStatute.act} ·{' '}
                      {card.currentStatute.sections.join(', ')}
                    </p>
                    <p className="text-sm leading-relaxed text-[var(--text)]/90">
                      {card.currentStatute.summary}
                    </p>
                  </div>

                  {card.legacyEquivalent && (
                    <div className="flex flex-col gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/60 p-3.5 sm:p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                        Old Law
                      </p>
                      <p className="text-sm font-semibold text-[var(--text)]">
                        {card.legacyEquivalent.act} ·{' '}
                        {card.legacyEquivalent.sections.join(', ')}
                      </p>
                      <p className="text-sm leading-relaxed text-[var(--muted)]">
                        {card.legacyEquivalent.summary}
                      </p>
                    </div>
                  )}
                </div>

                <QuickSummaryAndTips
                  entityType="statute"
                  entityId={card.id}
                  summary={card.summary}
                  memoryTips={card.memoryTips}
                />

                {/* Core Exam Principle */}
                <section className="rounded-2xl border border-[var(--accent)]/25 bg-[var(--accent-soft)]/55 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                    Core Exam Principle
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--text)]">
                    {card.examPrinciple}
                  </p>
                </section>

                {/* Highlightable Viva Bullets */}
                <section className="flex flex-col gap-2.5">
                  <h3 className="text-sm font-semibold text-[var(--text)]">
                    Key Viva Points
                  </h3>
                  <div className="flex flex-col gap-2">
                    {card.vivaBullets.map((bullet, idx) => (
                      <HighlightableBlock
                        key={`${card.id}-viva-${idx}`}
                        entityType="statute"
                        entityId={card.id}
                        blockKey={`viva-${idx}`}
                        text={bullet}
                      />
                    ))}
                  </div>
                </section>

                {/* Common Exam Pitfalls (Amber — NOT crimson) */}
                {card.commonPitfalls.length > 0 && (
                  <section className="rounded-2xl border border-[var(--amber)]/30 bg-[var(--amber-soft)]/70 p-4">
                    <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--amber)]">
                      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Common Exam Pitfalls</span>
                    </h3>
                    <ul className="mt-2 flex flex-col gap-1.5 text-sm leading-relaxed text-[var(--text)]">
                      {card.commonPitfalls.map((pitfall, idx) => (
                        <li
                          key={`${card.id}-pitfall-${idx}`}
                          className="flex items-start gap-2"
                        >
                          <span
                            className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--amber)]"
                            aria-hidden="true"
                          />
                          <span>{pitfall}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <SuggestedVideosSection
                  entityType="statute"
                  entityId={card.id}
                  topicTitle={card.title}
                  collapsible
                  defaultExpanded={false}
                />

                <div className="border-t border-[var(--border)]/80 pt-3">
                  <AuditStampBadge editorial={card.editorial} />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
