'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { AuditStampBadge } from '@/components/common/AuditStampBadge';
import {
  HighlightableBlock,
  PriorityPicker,
  QuickSummaryAndTips,
} from '@/components/common/StudyToolkit';
import { SuggestedVideosSection } from '@/components/video/SuggestedVideosSection';
import type { StudyPriorityLevel } from '@/domain/analytics/pyq-analysis';
import type { IpsCpgBrief } from '@/domain/kb/schemas';
import type { StudyEntityType } from '@/storage/db';

export interface IpsCpgTabProps {
  briefs: IpsCpgBrief[];
  onPriorityChange: (
    entityType: StudyEntityType,
    entityId: string,
    nextPriority: StudyPriorityLevel,
  ) => void;
}

export function IpsCpgTab({ briefs, onPriorityChange }: IpsCpgTabProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredBriefs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return briefs;
    return briefs.filter((brief) => {
      const haystack = [
        brief.title,
        brief.condition,
        brief.summary,
        brief.firstLineSummary.join(' '),
        brief.monitoringThresholds
          .map((m) => `${m.parameter} ${m.threshold} ${m.action}`)
          .join(' '),
        brief.specialPopulations.join(' '),
        brief.searchTokens.join(' '),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [briefs, searchQuery]);

  return (
    <div className="flex flex-col gap-5">
      {/* Quick Search & Jump */}
      <section
        aria-label="Filter IPS guidelines"
        className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
      >
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search IPS guidelines"
            placeholder="Search Schizophrenia, Lithium, Y-BOCS, Dementia, Tele-MANAS..."
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-10 pr-4 text-sm text-[var(--text)] placeholder:text-[var(--muted)]"
          />
        </div>

        <nav
          aria-label="Jump to guideline"
          className="flex flex-wrap gap-2"
        >
          {briefs.map((brief) => (
            <a
              key={brief.id}
              href={`#${brief.id}`}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--primary)]/45 hover:text-[var(--primary)]"
            >
              {brief.title
                .replace(/^IPS 2025 CPG:\s*/i, '')
                .replace(/:.*$/, '')}
            </a>
          ))}
        </nav>
      </section>

      {filteredBriefs.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm font-semibold text-[var(--text)]">
            No guideline briefs match that search.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--primary)]/40"
          >
            Show all guidelines
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {filteredBriefs.map((brief) => (
            <article
              key={brief.id}
              id={brief.id}
              className="scroll-mt-20 flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:p-6"
            >
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full border border-[var(--primary)]/20 bg-[var(--primary-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--primary)]">
                    {brief.condition}
                  </span>
                  <span className="inline-flex items-center rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent)] tabular-nums">
                    {brief.guidelineYear}
                  </span>
                </div>

                <h2 className="text-lg font-semibold leading-snug text-[var(--text)] sm:text-xl">
                  {brief.title}
                </h2>

                <PriorityPicker
                  entityType="cpg"
                  entityId={brief.id}
                  compact
                  onChange={(next) => onPriorityChange('cpg', brief.id, next)}
                />
              </div>

              <QuickSummaryAndTips
                entityType="cpg"
                entityId={brief.id}
                summary={brief.summary}
                memoryTips={brief.memoryTips}
              />

              {/* First-Line Summary */}
              <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/50 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                  First-Line Summary
                </h3>
                <ul className="mt-2.5 flex flex-col gap-2 text-sm leading-relaxed text-[var(--text)]">
                  {brief.firstLineSummary.map((line, idx) => (
                    <li
                      key={`${brief.id}-first-${idx}`}
                      className="flex items-start gap-2.5"
                    >
                      <span
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary)]"
                        aria-hidden="true"
                      />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Highlightable Monitoring Thresholds Table */}
              <section className="flex flex-col gap-2.5">
                <h3 className="text-sm font-semibold text-[var(--text)]">
                  Monitoring Thresholds
                </h3>
                <div className="flex flex-col gap-2">
                  {brief.monitoringThresholds.map((row, idx) => (
                    <HighlightableBlock
                      key={`${brief.id}-mon-${idx}`}
                      entityType="cpg"
                      entityId={brief.id}
                      blockKey={`mon-${idx}`}
                      text={`${row.parameter}: ${row.threshold} — ${row.action}`}
                    >
                      <div className="grid gap-2 sm:grid-cols-3">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                            Parameter
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-[var(--text)]">
                            {row.parameter}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                            Threshold
                          </p>
                          <p className="mt-0.5 text-sm font-medium text-[var(--text)] tabular-nums">
                            {row.threshold}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                            Action
                          </p>
                          <p className="mt-0.5 text-sm text-[var(--text)]">
                            {row.action}
                          </p>
                        </div>
                      </div>
                    </HighlightableBlock>
                  ))}
                </div>
              </section>

              {/* Special Populations */}
              <section className="rounded-2xl border border-[var(--accent)]/25 bg-[var(--accent-soft)]/50 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                  Special Populations
                </h3>
                <ul className="mt-2 flex flex-col gap-1.5 text-sm leading-relaxed text-[var(--text)]">
                  {brief.specialPopulations.map((pop, idx) => (
                    <li
                      key={`${brief.id}-pop-${idx}`}
                      className="flex items-start gap-2"
                    >
                      <span
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                        aria-hidden="true"
                      />
                      <span>{pop}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <SuggestedVideosSection
                entityType="cpg"
                entityId={brief.id}
                topicTitle={brief.title}
                collapsible
                defaultExpanded={false}
              />

              <div className="border-t border-[var(--border)]/80 pt-3">
                <AuditStampBadge editorial={brief.editorial} />
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
