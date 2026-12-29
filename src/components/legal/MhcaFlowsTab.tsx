'use client';

import { Ban, Clock, GitBranch } from 'lucide-react';
import { AuditStampBadge } from '@/components/common/AuditStampBadge';
import {
  PriorityPicker,
  QuickSummaryAndTips,
} from '@/components/common/StudyToolkit';
import { SuggestedVideosSection } from '@/components/video/SuggestedVideosSection';
import type { StudyPriorityLevel } from '@/domain/analytics/pyq-analysis';
import type { MhcaFlowCard } from '@/domain/kb/schemas';
import type { StudyEntityType } from '@/storage/db';

export interface MhcaFlowsTabProps {
  flows: MhcaFlowCard[];
  onPriorityChange: (
    entityType: StudyEntityType,
    entityId: string,
    nextPriority: StudyPriorityLevel,
  ) => void;
}

function getShortSectionLabel(statuteRef: string): string {
  const match = statuteRef.match(/Section\s+(\d+)/i);
  if (match) {
    if (statuteRef.includes('BNS')) {
      return `Sec ${match[1]} + BNS 226`;
    }
    return `Sec ${match[1]}`;
  }
  return statuteRef;
}

export function MhcaFlowsTab({ flows, onPriorityChange }: MhcaFlowsTabProps) {
  return (
    <div className="flex flex-col gap-5">
      {/* Quick jump pills */}
      <nav
        aria-label="Jump to MHCA 2017 pathway"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 sm:p-4"
      >
        <span className="mr-1 text-xs font-semibold text-[var(--muted)]">
          Quick jump:
        </span>
        {flows.map((flow) => (
          <a
            key={flow.id}
            href={`#${flow.id}`}
            className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--primary)]/45 hover:text-[var(--primary)]"
          >
            {getShortSectionLabel(flow.statuteRef)}
          </a>
        ))}
      </nav>

      {/* All 6 MHCA flows */}
      <div className="flex flex-col gap-6">
        {flows.map((flow) => (
          <article
            key={flow.id}
            id={flow.id}
            className="scroll-mt-20 flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:p-6"
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-[var(--primary)]/25 bg-[var(--primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--primary)]">
                  {flow.statuteRef}
                </span>
              </div>

              <h2 className="text-lg font-semibold leading-snug text-[var(--text)] sm:text-xl">
                {flow.title}
              </h2>

              <p className="rounded-xl bg-[var(--surface-soft)]/70 px-3.5 py-2.5 text-sm leading-relaxed text-[var(--muted)]">
                <span className="font-semibold text-[var(--text)]">
                  When this applies:{' '}
                </span>
                {flow.triggerScenario}
              </p>

              <PriorityPicker
                entityType="mhca"
                entityId={flow.id}
                compact
                onChange={(next) => onPriorityChange('mhca', flow.id, next)}
              />
            </div>

            <QuickSummaryAndTips
              entityType="mhca"
              entityId={flow.id}
              summary={flow.summary}
              memoryTips={flow.memoryTips}
            />

            {/* Numbered Step Cards */}
            <ol className="flex flex-col gap-3">
              {flow.steps.map((step) => (
                <li
                  key={`${flow.id}-step-${step.stepNumber}`}
                  className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 p-4"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-xs font-semibold text-[var(--on-primary)] tabular-nums">
                        {step.stepNumber}
                      </span>
                      <div className="flex flex-col gap-0.5">
                        <h3 className="text-sm font-semibold text-[var(--text)] sm:text-base">
                          {step.title}
                        </h3>
                        <p className="text-xs font-medium text-[var(--muted)]">
                          {step.statuteRef}
                        </p>
                      </div>
                    </div>

                    {step.timelineOrLimit && (
                      <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-[var(--amber)]/30 bg-[var(--amber-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--amber)] tabular-nums">
                        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{step.timelineOrLimit}</span>
                      </span>
                    )}
                  </div>

                  <p className="text-sm leading-relaxed text-[var(--text)] sm:pl-11">
                    {step.requirement}
                  </p>

                  {step.decisionNote && (
                    <div className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:ml-11">
                      <p className="flex items-start gap-2 text-xs font-semibold text-[var(--text)] sm:text-sm">
                        <GitBranch
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
                          aria-hidden="true"
                        />
                        <span>{step.decisionNote.question}</span>
                      </p>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <div className="rounded-xl border border-[var(--primary)]/25 bg-[var(--primary-soft)]/55 p-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--primary)]">
                            If Yes
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text)] sm:text-sm">
                            {step.decisionNote.ifYes}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[var(--accent)]/25 bg-[var(--accent-soft)]/55 p-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                            If No
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text)] sm:text-sm">
                            {step.decisionNote.ifNo}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ol>

            {/* Crimson strictly reserved for prohibited actions */}
            {flow.prohibitedActions && flow.prohibitedActions.length > 0 && (
              <section
                role="region"
                aria-label="Prohibited actions"
                className="rounded-2xl border border-[var(--crimson)]/35 bg-[var(--crimson-soft)] p-4"
              >
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--crimson)]">
                  <Ban className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Prohibited</span>
                </h3>
                <ul className="mt-2 flex flex-col gap-1.5 text-sm leading-relaxed text-[var(--text)]">
                  {flow.prohibitedActions.map((action, idx) => (
                    <li
                      key={`${flow.id}-ban-${idx}`}
                      className="flex items-start gap-2"
                    >
                      <span
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--crimson)]"
                        aria-hidden="true"
                      />
                      <span>{action}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <SuggestedVideosSection
              entityType="mhca"
              entityId={flow.id}
              topicTitle={flow.title}
              collapsible
              defaultExpanded={false}
            />

            <div className="border-t border-[var(--border)]/80 pt-3">
              <AuditStampBadge editorial={flow.editorial} />
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
