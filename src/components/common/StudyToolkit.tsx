'use client';

import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Highlighter,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { StudyPriorityLevel } from '@/domain/analytics/pyq-analysis';
import type { HighlightColor, StudyEntityType } from '@/storage/db';
import { annotationsRepo } from '@/storage/repositories/annotations.repo';

export interface PriorityPickerProps {
  entityType: StudyEntityType;
  entityId: string;
  compact?: boolean;
  onChange?: (priority: StudyPriorityLevel) => void;
}

const PRIORITY_OPTIONS: Array<{
  value: StudyPriorityLevel;
  label: string;
  activeClass: string;
}> = [
  {
    value: 'high',
    label: 'High',
    activeClass:
      'border-[var(--crimson)]/40 bg-[var(--crimson-soft)] text-[var(--crimson)]',
  },
  {
    value: 'medium',
    label: 'Medium',
    activeClass:
      'border-[var(--amber)]/40 bg-[var(--amber-soft)] text-[var(--amber)]',
  },
  {
    value: 'low',
    label: 'Low',
    activeClass:
      'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]',
  },
  {
    value: 'mastered',
    label: 'Mastered',
    activeClass:
      'border-[var(--primary)]/40 bg-[var(--primary-soft)] text-[var(--primary)]',
  },
  {
    value: 'none',
    label: 'Clear',
    activeClass:
      'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]',
  },
];

export function PriorityPicker({
  entityType,
  entityId,
  compact = false,
  onChange,
}: PriorityPickerProps) {
  const [priority, setPriority] = useState<StudyPriorityLevel>('none');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    annotationsRepo
      .getAnnotation(entityType, entityId)
      .then((record) => {
        if (!active) return;
        setPriority(record?.priority ?? 'none');
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [entityType, entityId]);

  const handleSelect = async (next: StudyPriorityLevel) => {
    if (saving) return;
    setSaving(true);
    try {
      const saved = await annotationsRepo.setPriority(
        entityType,
        entityId,
        next,
      );
      setPriority(saved.priority);
      onChange?.(saved.priority);
    } catch {
      // Keep previous selection visible if local save fails.
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="group"
      aria-label="Study priority"
      className={`flex flex-wrap items-center gap-2 ${compact ? '' : 'rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3'}`}
    >
      {!compact && (
        <span className="mr-1 text-xs font-semibold text-[var(--muted)]">
          Priority
        </span>
      )}
      {PRIORITY_OPTIONS.map((option) => {
        const isActive = priority === option.value;
        return (
          <button
            key={option.value}
            type="button"
            disabled={saving}
            aria-pressed={isActive}
            onClick={() => handleSelect(option.value)}
            className={`inline-flex min-h-[44px] items-center justify-center rounded-xl border text-xs font-semibold transition-colors ${
              compact ? 'px-3' : 'px-3.5'
            } ${
              isActive
                ? option.activeClass
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--text)]'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export interface HighlightableBlockProps {
  entityType: StudyEntityType;
  entityId: string;
  blockKey: string;
  text: string;
  children?: React.ReactNode;
  defaultColor?: HighlightColor;
}

const COLOR_ORDER: HighlightColor[] = ['sage', 'amber', 'lavender'];

const HIGHLIGHT_STYLES: Record<
  HighlightColor,
  {
    surfaceClass: string;
    buttonClass: string;
    dotColor: string;
    label: string;
  }
> = {
  sage: {
    surfaceClass: 'border-[var(--primary)]/35 bg-[var(--primary-soft)]',
    buttonClass:
      'border-[var(--primary)]/35 bg-[var(--surface)] text-[var(--primary)]',
    dotColor: 'var(--primary)',
    label: 'Sage',
  },
  amber: {
    surfaceClass: 'border-[var(--amber)]/35 bg-[var(--amber-soft)]',
    buttonClass:
      'border-[var(--amber)]/35 bg-[var(--surface)] text-[var(--amber)]',
    dotColor: 'var(--amber)',
    label: 'Amber',
  },
  lavender: {
    surfaceClass: 'border-[var(--accent)]/35 bg-[var(--accent-soft)]',
    buttonClass:
      'border-[var(--accent)]/35 bg-[var(--surface)] text-[var(--accent)]',
    dotColor: 'var(--accent)',
    label: 'Lavender',
  },
};

function getNextHighlightColor(
  current: HighlightColor | null,
  defaultColor: HighlightColor,
): HighlightColor | null {
  const startIdx = COLOR_ORDER.indexOf(defaultColor);
  const sequence: HighlightColor[] = [
    ...COLOR_ORDER.slice(startIdx),
    ...COLOR_ORDER.slice(0, startIdx),
  ];

  if (current === null) {
    return sequence[0];
  }
  const idx = sequence.indexOf(current);
  if (idx === -1 || idx === sequence.length - 1) {
    return null;
  }
  return sequence[idx + 1];
}

export function HighlightableBlock({
  entityType,
  entityId,
  blockKey,
  text,
  children,
  defaultColor = 'sage',
}: HighlightableBlockProps) {
  const normalizedText = text.trim();
  const [activeColor, setActiveColor] = useState<HighlightColor | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    annotationsRepo
      .getAnnotation(entityType, entityId)
      .then((record) => {
        if (!active) return;
        const match = record?.highlights.find(
          (item) =>
            item.blockKey === blockKey && item.snippet === normalizedText,
        );
        setActiveColor(match?.color ?? null);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [entityType, entityId, blockKey, normalizedText]);

  const handleCycle = async () => {
    if (saving || !normalizedText) return;
    const nextColor = getNextHighlightColor(activeColor, defaultColor);
    setSaving(true);
    try {
      if (activeColor === null && nextColor !== null) {
        await annotationsRepo.toggleHighlight(
          entityType,
          entityId,
          blockKey,
          normalizedText,
          nextColor,
        );
      } else if (activeColor !== null && nextColor === null) {
        await annotationsRepo.toggleHighlight(
          entityType,
          entityId,
          blockKey,
          normalizedText,
          activeColor,
        );
      } else if (activeColor !== null && nextColor !== null) {
        // Repo toggles presence by (blockKey, snippet), so remove old tint then save the next tint.
        await annotationsRepo.toggleHighlight(
          entityType,
          entityId,
          blockKey,
          normalizedText,
          activeColor,
        );
        await annotationsRepo.toggleHighlight(
          entityType,
          entityId,
          blockKey,
          normalizedText,
          nextColor,
        );
      }
      setActiveColor(nextColor);
    } catch {
      // Preserve existing state if persistence fails.
    } finally {
      setSaving(false);
    }
  };

  const styleMeta = activeColor ? HIGHLIGHT_STYLES[activeColor] : null;

  return (
    <div
      className={`rounded-2xl border p-3.5 transition-colors sm:p-4 ${
        styleMeta
          ? styleMeta.surfaceClass
          : 'border-[var(--border)] bg-[var(--surface)]'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 text-sm leading-relaxed text-[var(--text)]">
          {children ?? <p>{text}</p>}
        </div>
        <button
          type="button"
          disabled={saving}
          aria-pressed={activeColor !== null}
          onClick={handleCycle}
          className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 self-start rounded-xl border px-3 text-xs font-semibold transition-colors ${
            styleMeta
              ? styleMeta.buttonClass
              : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--muted)] hover:text-[var(--text)]'
          }`}
        >
          {styleMeta ? (
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: styleMeta.dotColor }}
              aria-hidden="true"
            />
          ) : (
            <Highlighter className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{styleMeta ? `Highlight · ${styleMeta.label}` : 'Highlight'}</span>
        </button>
      </div>
    </div>
  );
}

export interface QuickSummaryAndTipsProps {
  entityType: StudyEntityType;
  entityId: string;
  summary: string;
  memoryTips: string[];
}

export function QuickSummaryAndTips({
  entityType,
  entityId,
  summary,
  memoryTips,
}: QuickSummaryAndTipsProps) {
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [personalTips, setPersonalTips] = useState<string[]>([]);
  const [addingTip, setAddingTip] = useState(false);
  const [draftTip, setDraftTip] = useState('');
  const [savingTip, setSavingTip] = useState(false);

  useEffect(() => {
    let active = true;
    annotationsRepo
      .getAnnotation(entityType, entityId)
      .then((record) => {
        if (!active) return;
        setPersonalTips(record?.personalTips ?? []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [entityType, entityId]);

  const handleSaveTip = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = draftTip.trim();
    if (!trimmed || savingTip) return;
    setSavingTip(true);
    try {
      const saved = await annotationsRepo.addPersonalTip(
        entityType,
        entityId,
        trimmed,
      );
      setPersonalTips(saved.personalTips);
      setDraftTip('');
      setAddingTip(false);
    } catch {
      // Leave input intact so the resident can retry.
    } finally {
      setSavingTip(false);
    }
  };

  const handleRemoveTip = async (index: number) => {
    if (savingTip) return;
    setSavingTip(true);
    try {
      const saved = await annotationsRepo.removePersonalTip(
        entityType,
        entityId,
        index,
      );
      setPersonalTips(saved.personalTips);
    } catch {
      // Preserve list if removal fails.
    } finally {
      setSavingTip(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* 60-Second Summary */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <button
          type="button"
          aria-expanded={summaryOpen}
          onClick={() => setSummaryOpen((prev) => !prev)}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-soft)]"
        >
          <span>60-Second Summary</span>
          {summaryOpen ? (
            <ChevronUp className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
          )}
        </button>
        {summaryOpen && (
          <div className="border-t border-[var(--border)] bg-[var(--surface-soft)]/50 px-4 py-3.5 text-sm leading-relaxed text-[var(--text)]">
            {summary}
          </div>
        )}
      </section>

      {/* Tips to Remember */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <button
          type="button"
          aria-expanded={tipsOpen}
          onClick={() => setTipsOpen((prev) => !prev)}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-soft)]"
        >
          <span className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
            <span>Tips to Remember</span>
            {memoryTips.length + personalTips.length > 0 && (
              <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary)] tabular-nums">
                {memoryTips.length + personalTips.length}
              </span>
            )}
          </span>
          {tipsOpen ? (
            <ChevronUp className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
          )}
        </button>

        {tipsOpen && (
          <div className="flex flex-col gap-3 border-t border-[var(--border)] bg-[var(--surface-soft)]/40 px-4 py-3.5">
            {memoryTips.length > 0 && (
              <ul className="flex flex-col gap-2 text-sm leading-relaxed text-[var(--text)]">
                {memoryTips.map((tip, idx) => (
                  <li key={`${idx}-${tip}`} className="flex items-start gap-2.5">
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary)]"
                      aria-hidden="true"
                    />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            )}

            {personalTips.length > 0 && (
              <div className="flex flex-col gap-2 border-t border-[var(--border)]/80 pt-3">
                <p className="text-xs font-semibold text-[var(--muted)]">
                  My Saved Tips
                </p>
                <ul className="flex flex-col gap-2">
                  {personalTips.map((tip, idx) => (
                    <li
                      key={`${idx}-${tip}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
                    >
                      <span className="leading-relaxed">{tip}</span>
                      <button
                        type="button"
                        disabled={savingTip}
                        aria-label={`Remove tip: ${tip}`}
                        onClick={() => handleRemoveTip(idx)}
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--crimson-soft)] hover:text-[var(--crimson)]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {addingTip ? (
              <form onSubmit={handleSaveTip} className="flex flex-col gap-2 pt-1">
                <input
                  type="text"
                  value={draftTip}
                  onChange={(e) => setDraftTip(e.target.value)}
                  placeholder="Write a short memory cue..."
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--text)] placeholder:text-[var(--muted)]"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingTip || !draftTip.trim()}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-xs font-semibold text-[var(--on-primary)] transition-opacity disabled:opacity-50"
                  >
                    Save Tip
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingTip(false);
                      setDraftTip('');
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)]"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAddingTip(true)}
                className="inline-flex min-h-[44px] w-fit items-center gap-1.5 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-3.5 text-xs font-semibold text-[var(--primary)] transition-colors hover:border-[var(--primary)]/50"
              >
                <span>+ Add My Tip</span>
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
