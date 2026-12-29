'use client';

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Info,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  computeIdeasScore,
  type IdeasDomainScore,
  type IdeasDurationBand,
  type IdeasInput,
  type IdeasSeverityCategory,
} from '@/domain/ideas/calculator';
import type { IdeasAssessmentRecord } from '@/storage/db';
import { legalRepo } from '@/storage/repositories/legal.repo';

export interface IdeasCalculatorTabProps {
  savedAssessments: IdeasAssessmentRecord[];
  onAssessmentsChange: (next: IdeasAssessmentRecord[]) => void;
}

const DEFAULT_INPUT: IdeasInput = {
  selfCare: 0,
  interpersonalActivities: 0,
  communicationUnderstanding: 0,
  work: 0,
  durationBand: 'lt_2y',
};

const DOMAIN_FIELDS: Array<{
  key: keyof Omit<IdeasInput, 'durationBand'>;
  label: string;
  hint: string;
}> = [
  {
    key: 'selfCare',
    label: 'Self-Care',
    hint: 'Personal hygiene, grooming, dressing, feeding, and basic daily upkeep.',
  },
  {
    key: 'interpersonalActivities',
    label: 'Interpersonal Activities',
    hint: 'Seeking relationships, maintaining family/social ties, and responding appropriately.',
  },
  {
    key: 'communicationUnderstanding',
    label: 'Communication & Understanding',
    hint: 'Receiving and expressing messages, comprehension, and conversation.',
  },
  {
    key: 'work',
    label: 'Work',
    hint: 'Employment, homemaking, studies, or regular productive daily activity.',
  },
];

const SCORE_OPTIONS: Array<{ value: IdeasDomainScore; label: string }> = [
  { value: 0, label: '0 None' },
  { value: 1, label: '1 Mild' },
  { value: 2, label: '2 Moderate' },
  { value: 3, label: '3 Severe' },
  { value: 4, label: '4 Profound' },
];

const DURATION_OPTIONS: Array<{
  value: IdeasDurationBand;
  label: string;
  weightText: string;
}> = [
  { value: 'lt_2y', label: '< 2 yrs', weightText: '+1' },
  { value: '2_to_5y', label: '2–5 yrs', weightText: '+2' },
  { value: '6_to_10y', label: '6–10 yrs', weightText: '+3' },
  { value: 'gt_10y', label: '> 10 yrs', weightText: '+4' },
];

const SEVERITY_LABELS: Record<IdeasSeverityCategory, string> = {
  no_disability: 'No Disability',
  mild: 'Mild',
  moderate: 'Moderate',
  severe: 'Severe',
  profound: 'Profound',
};

function formatSavedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function IdeasCalculatorTab({
  savedAssessments,
  onAssessmentsChange,
}: IdeasCalculatorTabProps) {
  const [input, setInput] = useState<IdeasInput>(DEFAULT_INPUT);
  const [caseLabel, setCaseLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const result = useMemo(() => computeIdeasScore(input), [input]);

  const handleDomainChange = (
    key: keyof Omit<IdeasInput, 'durationBand'>,
    score: IdeasDomainScore,
  ) => {
    setFeedback(null);
    setInput((prev) => ({ ...prev, [key]: score }));
  };

  const handleDurationChange = (durationBand: IdeasDurationBand) => {
    setFeedback(null);
    setInput((prev) => ({ ...prev, durationBand }));
  };

  const handleReset = () => {
    setInput(DEFAULT_INPUT);
    setFeedback(null);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const labelToSave =
        caseLabel.trim() || `Practice Case #${savedAssessments.length + 1}`;
      await legalRepo.saveIdeasAssessment(labelToSave, input, result);
      const updated = await legalRepo.listIdeasAssessments();
      onAssessmentsChange(updated);
      setCaseLabel('');
      setFeedback('Saved on this device.');
    } catch {
      setFeedback('Could not save this practice case right now.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (deletingId) return;
    setDeletingId(id);
    try {
      await legalRepo.deleteIdeasAssessment(id);
      const updated = await legalRepo.listIdeasAssessments();
      onAssessmentsChange(updated);
    } catch {
      setFeedback('Could not delete this saved case right now.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold text-[var(--text)] sm:text-xl">
              IDEAS Disability Calculator
            </h2>
            <p className="text-sm text-[var(--muted)]">
              Indian Disability Evaluation and Assessment Scale (RPWD Act 2016
              benchmark practice).
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--primary)]/40"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        {/* Live Readout Panel */}
        <div
          aria-live="polite"
          className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                Global Score
              </p>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span
                  data-testid="ideas-global-score"
                  className="text-4xl font-semibold tracking-tight text-[var(--text)] tabular-nums"
                >
                  {result.globalScore}
                </span>
                <span className="text-sm font-medium text-[var(--muted)] tabular-nums">
                  / 20 · {SEVERITY_LABELS[result.severity]}
                </span>
              </div>
            </div>

            {result.meetsRpwdBenchmark ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--primary)] sm:text-sm">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Meets ≥40% RPWD Benchmark</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--amber)] sm:text-sm">
                <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Below 40% Benchmark</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 border-t border-[var(--border)] pt-3">
            <div className="flex flex-col">
              <span className="text-xs text-[var(--muted)]">Domain Total</span>
              <span className="text-lg font-semibold text-[var(--text)] tabular-nums">
                <span data-testid="ideas-domain-total">{result.domainSum}</span>
                <span className="text-xs font-medium text-[var(--muted)]">
                  {' '}
                  / 16
                </span>
              </span>
            </div>

            <div className="flex flex-col">
              <span className="text-xs text-[var(--muted)]">
                Duration Score
              </span>
              <span className="text-lg font-semibold text-[var(--text)] tabular-nums">
                <span data-testid="ideas-doi-score">{result.doiWeight}</span>
                <span className="text-xs font-medium text-[var(--muted)]">
                  {' '}
                  / 4
                </span>
              </span>
            </div>

            <div className="flex flex-col">
              <span className="text-xs text-[var(--muted)]">
                Disability Band
              </span>
              <span
                data-testid="ideas-percent-band"
                className="text-lg font-semibold text-[var(--text)] tabular-nums"
              >
                {result.percentBandLabel}
              </span>
            </div>
          </div>

          {result.domainSum === 0 && (
            <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs leading-relaxed text-[var(--muted)]">
              Zero-domain rule: if all four domains score 0, Global Score
              remains 0 regardless of illness duration.
            </p>
          )}
        </div>

        {/* 4 Domain Segmented Inputs */}
        <div className="flex flex-col gap-4">
          {DOMAIN_FIELDS.map((field) => {
            const currentValue = input[field.key];
            return (
              <div
                key={field.key}
                className="flex flex-col gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/50 p-3.5 sm:p-4"
              >
                <div>
                  <p className="text-sm font-semibold text-[var(--text)]">
                    {field.label}
                  </p>
                  <p className="text-xs text-[var(--muted)]">{field.hint}</p>
                </div>

                <div
                  role="group"
                  aria-label={field.label}
                  className="grid grid-cols-2 gap-2 sm:grid-cols-5"
                >
                  {SCORE_OPTIONS.map((option) => {
                    const selected = currentValue === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          handleDomainChange(field.key, option.value)
                        }
                        className={`min-h-[44px] rounded-xl border px-2.5 text-xs font-semibold transition-colors tabular-nums ${
                          selected
                            ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--text)]'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Duration of Illness Selector */}
        <div className="flex flex-col gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/50 p-3.5 sm:p-4">
          <div>
            <p className="text-sm font-semibold text-[var(--text)]">
              Duration of Illness (DOI)
            </p>
            <p className="text-xs text-[var(--muted)]">
              Added to Domain Total only when Domain Total is greater than 0.
            </p>
          </div>
          <div
            role="group"
            aria-label="Duration of Illness"
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {DURATION_OPTIONS.map((option) => {
              const selected = input.durationBand === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleDurationChange(option.value)}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors tabular-nums ${
                    selected
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--text)]'
                  }`}
                >
                  {option.label} ({option.weightText})
                </button>
              );
            })}
          </div>
        </div>

        {/* Non-PHI Save Study Case Form */}
        <form
          onSubmit={handleSave}
          className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/50 p-4"
        >
          <div className="flex items-start gap-2 rounded-xl border border-[var(--amber)]/30 bg-[var(--amber-soft)] px-3 py-2 text-xs leading-relaxed text-[var(--amber)]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Do not enter patient names, hospital IDs, phone numbers, or other
              personal details. Use anonymous study labels only.
            </span>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <label className="flex flex-1 flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              <span>Study Case Label</span>
              <input
                type="text"
                value={caseLabel}
                onChange={(e) => setCaseLabel(e.target.value)}
                placeholder="e.g. Long Case Practice #1 — Schizophrenia"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm font-normal text-[var(--text)] placeholder:text-[var(--muted)]"
              />
            </label>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>Save Study Case</span>
            </button>
          </div>

          {feedback && (
            <p className="text-xs font-medium text-[var(--primary)]">
              {feedback}
            </p>
          )}
        </form>
      </section>

      {/* Saved Practice Cases */}
      <section
        aria-label="Saved study cases"
        className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[var(--text)]">
            Saved Study Cases
          </h3>
          <span className="text-xs text-[var(--muted)]">
            Saved on this device
          </span>
        </div>

        {savedAssessments.length === 0 ? (
          <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/50 px-4 py-4 text-sm text-[var(--muted)]">
            No study cases saved yet. Adjust scores above and tap Save Study
            Case to keep practice benchmarks on this device.
          </p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {savedAssessments.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/50 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[var(--text)]">
                      {item.caseLabel}
                    </p>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        item.result.meetsRpwdBenchmark
                          ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                          : 'bg-[var(--amber-soft)] text-[var(--amber)]'
                      }`}
                    >
                      {item.result.meetsRpwdBenchmark
                        ? 'Meets ≥40%'
                        : 'Below 40%'}
                    </span>
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--muted)] tabular-nums">
                    <span>Global Score: {item.result.globalScore}/20</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.result.percentBandLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      SC {item.input.selfCare} / IA{' '}
                      {item.input.interpersonalActivities} / CU{' '}
                      {item.input.communicationUnderstanding} / W{' '}
                      {item.input.work} (+{item.result.doiWeight})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatSavedDate(item.updatedAt)}</span>
                  </p>
                </div>

                <button
                  type="button"
                  disabled={deletingId === item.id}
                  aria-label={`Delete ${item.caseLabel}`}
                  onClick={() => handleDelete(item.id)}
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--muted)] transition-colors hover:border-[var(--crimson)]/40 hover:bg-[var(--crimson-soft)] hover:text-[var(--crimson)] sm:self-center"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span className="sm:hidden">Delete</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
