'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Eye,
  Highlighter,
  RotateCcw,
  Search,
  Star,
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
import type { StudyPriorityLevel } from '@/domain/analytics/pyq-analysis';
import type { WardCard } from '@/domain/kb/schemas';
import type { LeitnerBox, LeitnerOutcome } from '@/domain/srs/scheduler';
import type { StudyAnnotationRecord, WardCardStateRecord } from '@/storage/db';
import { annotationsRepo } from '@/storage/repositories/annotations.repo';
import { wardRepo } from '@/storage/repositories/ward.repo';

type CategoryFilter = 'all' | WardCard['category'];

const CATEGORY_LABELS: Record<WardCard['category'], string> = {
  psychopharm_emergency: 'Psychopharmacology & Emergencies',
  rating_scale: 'Rating Scales',
  nosology_diff: 'ICD-11 vs DSM-5-TR',
};

const CATEGORY_ORDER: WardCard['category'][] = [
  'psychopharm_emergency',
  'rating_scale',
  'nosology_diff',
];

const KEY_ROW_TONE_STYLES: Record<
  'normal' | 'calm' | 'caution' | 'critical',
  { container: string; label: string; value: string }
> = {
  normal: {
    container: 'border-[var(--border)] bg-[var(--surface-soft)]/45',
    label: 'text-[var(--muted)]',
    value: 'text-[var(--text)]',
  },
  calm: {
    container: 'border-[var(--primary)]/25 bg-[var(--primary-soft)]/70',
    label: 'text-[var(--primary)]',
    value: 'text-[var(--text)]',
  },
  caution: {
    container: 'border-[var(--amber)]/30 bg-[var(--amber-soft)]/75',
    label: 'text-[var(--amber)]',
    value: 'text-[var(--text)]',
  },
  critical: {
    container: 'border-[var(--crimson)]/35 bg-[var(--crimson-soft)]/80',
    label: 'text-[var(--crimson)]',
    value: 'text-[var(--crimson)]',
  },
};

function isCardDue(
  state: WardCardStateRecord | undefined,
  nowMs: number,
): boolean {
  if (!state || !state.dueAtIso) {
    return true;
  }
  const parsed = Date.parse(state.dueAtIso);
  if (!Number.isFinite(parsed)) {
    return true;
  }
  return parsed <= nowMs;
}

function formatNextReviewHint(
  state: WardCardStateRecord | undefined,
  nowMs: number,
): string | null {
  if (!state || !state.dueAtIso || !state.lastReviewedAt) {
    return null;
  }
  const dueMs = Date.parse(state.dueAtIso);
  if (!Number.isFinite(dueMs)) {
    return null;
  }
  if (dueMs <= nowMs) {
    return 'Ready to review';
  }
  const days = Math.max(1, Math.round((dueMs - nowMs) / 86_400_000));
  return days === 1 ? 'Next review tomorrow' : `Next review in ${days} days`;
}

function formatSavedIntervalFeedback(
  outcome: LeitnerOutcome,
  nextStage: LeitnerBox,
): string {
  if (outcome === 'again' || nextStage === 1) {
    return "Saved — we'll bring this card back tomorrow.";
  }
  const daysByStage: Record<LeitnerBox, number> = {
    1: 1,
    2: 3,
    3: 7,
    4: 21,
  };
  return `Saved — next check in ${daysByStage[nextStage]} days.`;
}

function matchesWardQuery(card: WardCard, rawQuery: string): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;

  const haystack = [
    card.title,
    card.subtitle,
    card.summary,
    ...card.keyRows.map((row) => `${row.label} ${row.value}`),
    ...card.clinicalPearls,
    ...card.memoryTips,
    ...card.searchTokens,
    CATEGORY_LABELS[card.category],
  ]
    .join(' ')
    .toLowerCase();

  if (haystack.includes(query)) return true;

  const tokens = query.split(/\s+/).filter(Boolean);
  return tokens.every((token) => haystack.includes(token));
}

export function WardCardsClient() {
  const { kbVersion } = useKbReady();
  const [loading, setLoading] = useState(true);
  const [cards, setCards] = useState<WardCard[]>([]);
  const [cardStates, setCardStates] = useState<
    Record<string, WardCardStateRecord>
  >({});
  const [annotations, setAnnotations] = useState<StudyAnnotationRecord[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [onlyHighPriority, setOnlyHighPriority] = useState(false);
  const [onlyHighlights, setOnlyHighlights] = useState(false);

  const [quickReviewMode, setQuickReviewMode] = useState(false);
  const [answerRevealed, setAnswerRevealed] = useState(false);
  const [reviewedThisSession, setReviewedThisSession] = useState(0);
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);
  const [savingCardId, setSavingCardId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const annotationRequestRef = useRef(0);

  useEffect(() => {
    let active = true;

    async function loadWardData() {
      try {
        const [loadedCards, loadedStates, loadedAnnotations] =
          await Promise.all([
            wardRepo.listCards(),
            wardRepo.getCardStateMap(),
            annotationsRepo.listAllAnnotations(),
          ]);
        if (!active) return;
        setCards(loadedCards);
        setCardStates(loadedStates);
        setAnnotations(loadedAnnotations);
        setNowMs(Date.now());
      } catch {
        // Keep calm empty UI if local storage read fails.
      } finally {
        if (active) setLoading(false);
      }
    }

    loadWardData();
    return () => {
      active = false;
    };
  }, [kbVersion]);

  const refreshAnnotations = useCallback(async () => {
    const requestId = ++annotationRequestRef.current;
    try {
      const latest = await annotationsRepo.listAllAnnotations();
      if (annotationRequestRef.current === requestId) {
        setAnnotations(latest);
      }
    } catch {
      // Preserve existing annotations if local read fails.
    }
  }, []);

  const annotationsByCardId = useMemo(() => {
    const map = new Map<string, StudyAnnotationRecord>();
    for (const record of annotations) {
      if (record.entityType === 'ward') {
        map.set(record.entityId, record);
      }
    }
    return map;
  }, [annotations]);

  const categoryCounts = useMemo(() => {
    const counts: Record<WardCard['category'], number> = {
      psychopharm_emergency: 0,
      rating_scale: 0,
      nosology_diff: 0,
    };
    for (const card of cards) {
      counts[card.category] += 1;
    }
    return counts;
  }, [cards]);

  const dueCards = useMemo(() => {
    const overdueReviewed: WardCard[] = [];
    const neverReviewed: WardCard[] = [];

    for (const card of cards) {
      const state = cardStates[card.id];
      if (!isCardDue(state, nowMs)) continue;
      if (state?.lastReviewedAt) {
        overdueReviewed.push(card);
      } else {
        neverReviewed.push(card);
      }
    }

    return [...overdueReviewed, ...neverReviewed];
  }, [cards, cardStates, nowMs]);

  const filteredCards = useMemo(() => {
    return cards.filter((card) => {
      if (categoryFilter !== 'all' && card.category !== categoryFilter) {
        return false;
      }
      if (onlyBookmarked && cardStates[card.id]?.bookmarkedFlag !== 1) {
        return false;
      }
      const ann = annotationsByCardId.get(card.id);
      if (onlyHighPriority && ann?.priority !== 'high') {
        return false;
      }
      if (onlyHighlights && (!ann || ann.highlights.length === 0)) {
        return false;
      }
      return matchesWardQuery(card, searchQuery);
    });
  }, [
    cards,
    categoryFilter,
    onlyBookmarked,
    onlyHighPriority,
    onlyHighlights,
    cardStates,
    annotationsByCardId,
    searchQuery,
  ]);

  const hasActiveFilters =
    categoryFilter !== 'all' ||
    searchQuery.trim().length > 0 ||
    onlyBookmarked ||
    onlyHighPriority ||
    onlyHighlights;

  const clearFilters = () => {
    setCategoryFilter('all');
    setSearchQuery('');
    setOnlyBookmarked(false);
    setOnlyHighPriority(false);
    setOnlyHighlights(false);
  };

  const handleToggleBookmark = async (cardId: string) => {
    if (savingCardId === cardId) return;
    setSavingCardId(cardId);
    setActionError(null);
    try {
      const updated = await wardRepo.toggleBookmark(cardId);
      setCardStates((prev) => ({
        ...prev,
        [cardId]: updated,
      }));
    } catch {
      setActionError('Could not update bookmark right now. Please try again.');
    } finally {
      setSavingCardId(null);
    }
  };

  const handlePriorityChange = (
    cardId: string,
    nextPriority: StudyPriorityLevel,
  ) => {
    setAnnotations((prev) => {
      const targetId = `ward:${cardId}`;
      const existingIndex = prev.findIndex((item) => item.id === targetId);
      if (existingIndex >= 0) {
        const next = [...prev];
        next[existingIndex] = {
          ...next[existingIndex],
          priority: nextPriority,
        };
        return next;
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
          entityType: 'ward',
          entityId: cardId,
          priority: nextPriority,
          highlights: [],
          personalTips: [],
        },
      ];
    });
  };

  const handleToggleQuickReview = () => {
    setQuickReviewMode((prev) => !prev);
    setAnswerRevealed(false);
    setReviewFeedback(null);
    setActionError(null);
    setNowMs(Date.now());
  };

  const handleRecordReview = async (cardId: string, outcome: LeitnerOutcome) => {
    if (savingCardId === cardId) return;
    setSavingCardId(cardId);
    setActionError(null);
    const currentNowMs = Date.now();
    try {
      const saved = await wardRepo.recordSrsReview(
        cardId,
        outcome,
        new Date(currentNowMs).toISOString(),
      );
      setCardStates((prev) => ({
        ...prev,
        [cardId]: saved,
      }));
      setNowMs(currentNowMs);
      setReviewedThisSession((count) => count + 1);
      setAnswerRevealed(false);
      setReviewFeedback(formatSavedIntervalFeedback(outcome, saved.leitnerBox));
    } catch {
      setActionError('Could not save your review right now. Please try again.');
    } finally {
      setSavingCardId(null);
    }
  };

  const activeReviewCard = dueCards[0] ?? null;

  return (
    <AppShell
      activeNav="ward"
      title="Ward Quick-Cards"
      subtitle="High-yield monitoring thresholds, rating scales, and ICD-11 vs DSM-5-TR differences built for quick OPD breaks — saved on this device."
    >
      {/* Top Action & Quick Review Toggle Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={quickReviewMode}
            onClick={handleToggleQuickReview}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ${
              quickReviewMode
                ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                : 'border-[var(--primary)]/35 bg-[var(--primary-soft)] text-[var(--primary)] hover:border-[var(--primary)]/60'
            }`}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span className="tabular-nums">
              Quick Review ({dueCards.length} due)
            </span>
          </button>

          {!quickReviewMode && (
            <>
              <button
                type="button"
                aria-pressed={onlyBookmarked}
                onClick={() => setOnlyBookmarked((prev) => !prev)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                  onlyBookmarked
                    ? 'border-[var(--amber)]/45 bg-[var(--amber-soft)] text-[var(--amber)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Bookmarked</span>
              </button>

              <button
                type="button"
                aria-pressed={onlyHighPriority}
                onClick={() => {
                  const next = !onlyHighPriority;
                  setOnlyHighPriority(next);
                  if (next) void refreshAnnotations();
                }}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                  onlyHighPriority
                    ? 'border-[var(--amber)]/45 bg-[var(--amber-soft)] text-[var(--amber)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <Star className="h-3.5 w-3.5" aria-hidden="true" />
                <span>High Priority</span>
              </button>

              <button
                type="button"
                aria-pressed={onlyHighlights}
                onClick={() => {
                  const next = !onlyHighlights;
                  setOnlyHighlights(next);
                  if (next) void refreshAnnotations();
                }}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                  onlyHighlights
                    ? 'border-[var(--primary)]/40 bg-[var(--primary-soft)] text-[var(--primary)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <Highlighter className="h-3.5 w-3.5" aria-hidden="true" />
                <span>My Highlights</span>
              </button>
            </>
          )}
        </div>

        {quickReviewMode && (
          <button
            type="button"
            onClick={handleToggleQuickReview}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-soft)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to All Cards</span>
          </button>
        )}
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-4 py-3 text-sm text-[var(--amber)]"
        >
          {actionError}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--muted)]">
          Loading ward quick-cards...
        </div>
      ) : quickReviewMode ? (
        <section
          aria-label="Quick Review session"
          className="flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[var(--muted)]">
            <span className="tabular-nums">
              Reviewed this session: {reviewedThisSession} · {dueCards.length}{' '}
              left today
            </span>
            {reviewFeedback && (
              <span className="rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 font-semibold text-[var(--primary)]">
                {reviewFeedback}
              </span>
            )}
          </div>

          {!activeReviewCard ? (
            <div className="flex flex-col items-center gap-4 rounded-2xl border border-[var(--primary)]/25 bg-[var(--surface)] p-8 text-center shadow-sm">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-1">
                <h2 className="text-xl font-semibold text-[var(--text)]">
                  You&apos;re all caught up for today
                </h2>
                <p className="max-w-md text-sm leading-relaxed text-[var(--muted)]">
                  Every card in your deck has a scheduled check-in. Browse any
                  card below for quick ward reference anytime.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleQuickReview}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95"
              >
                Back to All Cards
              </button>
            </div>
          ) : (
            <article className="flex flex-col gap-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-7">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-2">
                  <span className="inline-flex w-fit items-center rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                    {CATEGORY_LABELS[activeReviewCard.category]}
                  </span>
                  <h2 className="text-xl font-semibold leading-snug text-[var(--text)] sm:text-2xl">
                    {activeReviewCard.title}
                  </h2>
                  <p className="text-sm leading-relaxed text-[var(--muted)]">
                    {activeReviewCard.subtitle}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={savingCardId === activeReviewCard.id}
                  aria-pressed={
                    cardStates[activeReviewCard.id]?.bookmarkedFlag === 1
                  }
                  aria-label={
                    cardStates[activeReviewCard.id]?.bookmarkedFlag === 1
                      ? `Remove bookmark for ${activeReviewCard.title}`
                      : `Bookmark ${activeReviewCard.title}`
                  }
                  onClick={() => handleToggleBookmark(activeReviewCard.id)}
                  className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border transition-colors ${
                    cardStates[activeReviewCard.id]?.bookmarkedFlag === 1
                      ? 'border-[var(--amber)]/45 bg-[var(--amber-soft)] text-[var(--amber)]'
                      : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <Star
                    className="h-4.5 w-4.5"
                    fill={
                      cardStates[activeReviewCard.id]?.bookmarkedFlag === 1
                        ? 'currentColor'
                        : 'none'
                    }
                    aria-hidden="true"
                  />
                </button>
              </div>

              {!answerRevealed ? (
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-soft)]/50 px-5 py-8 text-center">
                  <p className="max-w-md text-sm text-[var(--muted)]">
                    Try recalling the key cutoffs, monitoring steps, or
                    diagnostic differences before revealing the card.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAnswerRevealed(true)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-6 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>Show Answer</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-5 border-t border-[var(--border)] pt-4">
                  <p className="text-sm leading-relaxed text-[var(--text)]">
                    {activeReviewCard.summary}
                  </p>

                  <div className="flex flex-col gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                      Key Reference Points
                    </h3>
                    <div className="grid gap-2">
                      {activeReviewCard.keyRows.map((row, idx) => {
                        const tone = row.tone ?? 'normal';
                        const toneStyle = KEY_ROW_TONE_STYLES[tone];
                        return (
                          <div
                            key={`${activeReviewCard.id}-rev-row-${idx}`}
                            data-tone={tone}
                            className={`flex flex-col gap-0.5 rounded-xl border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${toneStyle.container}`}
                          >
                            <span
                              className={`text-xs font-semibold ${toneStyle.label}`}
                            >
                              {row.label}
                            </span>
                            <span
                              className={`text-sm font-medium tabular-nums sm:text-right ${toneStyle.value}`}
                            >
                              {row.value}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {activeReviewCard.memoryTips.length > 0 && (
                    <div className="rounded-2xl border border-[var(--primary)]/20 bg-[var(--primary-soft)]/50 p-4">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--primary)]">
                        Tips to Remember
                      </h3>
                      <ul className="mt-2 flex flex-col gap-1.5 text-sm leading-relaxed text-[var(--text)]">
                        {activeReviewCard.memoryTips.map((tip, idx) => (
                          <li
                            key={`${activeReviewCard.id}-rev-tip-${idx}`}
                            className="flex items-start gap-2"
                          >
                            <span
                              className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary)]"
                              aria-hidden="true"
                            />
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <button
                      type="button"
                      disabled={savingCardId === activeReviewCard.id}
                      onClick={() =>
                        handleRecordReview(activeReviewCard.id, 'again')
                      }
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-[var(--amber)]/40 bg-[var(--amber-soft)] px-4 text-sm font-semibold text-[var(--amber)] transition-opacity hover:opacity-95 disabled:opacity-60"
                    >
                      Review Again (Tomorrow)
                    </button>
                    <button
                      type="button"
                      disabled={savingCardId === activeReviewCard.id}
                      onClick={() =>
                        handleRecordReview(activeReviewCard.id, 'good')
                      }
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95 disabled:opacity-60"
                    >
                      Got It
                    </button>
                  </div>

                  <div className="border-t border-[var(--border)]/80 pt-3">
                    <AuditStampBadge
                      editorial={activeReviewCard.editorial}
                      compact
                    />
                  </div>
                </div>
              )}
            </article>
          )}
        </section>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Category Pills & Search */}
          <section
            aria-label="Filter ward quick-cards"
            className="flex flex-col gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
          >
            <div
              role="group"
              aria-label="Card categories"
              className="flex flex-wrap gap-2"
            >
              <button
                type="button"
                aria-pressed={categoryFilter === 'all'}
                onClick={() => setCategoryFilter('all')}
                className={`inline-flex min-h-[44px] items-center rounded-xl border px-3.5 text-xs font-semibold transition-colors tabular-nums sm:text-sm ${
                  categoryFilter === 'all'
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                    : 'border-[var(--border)] bg-[var(--surface-soft)]/50 text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                All ({cards.length})
              </button>

              {CATEGORY_ORDER.map((category) => {
                const selected = categoryFilter === category;
                return (
                  <button
                    key={category}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setCategoryFilter(category)}
                    className={`inline-flex min-h-[44px] items-center rounded-xl border px-3.5 text-xs font-semibold transition-colors tabular-nums sm:text-sm ${
                      selected
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                        : 'border-[var(--border)] bg-[var(--surface-soft)]/50 text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {CATEGORY_LABELS[category]} ({categoryCounts[category]})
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
                aria-label="Search ward cards"
                placeholder="Search Clozapine, Lithium, PANSS, HAM-D, ICD-11, NMS..."
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-10 pr-4 text-sm text-[var(--text)] placeholder:text-[var(--muted)]"
              />
            </div>
          </section>

          <div className="flex items-center justify-between gap-2 px-1 text-xs text-[var(--muted)]">
            <span className="tabular-nums">
              Showing {filteredCards.length} of {cards.length} cards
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

          {filteredCards.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
              <p className="text-sm font-semibold text-[var(--text)]">
                No ward cards match your current filters.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--primary)]/40"
              >
                Show all cards
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {filteredCards.map((card) => {
                const state = cardStates[card.id];
                const isBookmarked = state?.bookmarkedFlag === 1;
                const nextReviewHint = formatNextReviewHint(state, nowMs);
                const highlightCount =
                  annotationsByCardId.get(card.id)?.highlights.length ?? 0;

                return (
                  <article
                    key={card.id}
                    className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:p-6"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                            {CATEGORY_LABELS[card.category]}
                          </span>
                          {nextReviewHint && (
                            <span className="inline-flex items-center rounded-full bg-[var(--surface-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--muted)] tabular-nums">
                              {nextReviewHint}
                            </span>
                          )}
                          {highlightCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary)] tabular-nums">
                              <Highlighter
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              <span>{highlightCount}</span>
                            </span>
                          )}
                        </div>

                        <h2 className="text-lg font-semibold leading-snug text-[var(--text)] sm:text-xl">
                          {card.title}
                        </h2>
                        <p className="text-sm leading-relaxed text-[var(--muted)]">
                          {card.subtitle}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={savingCardId === card.id}
                        aria-pressed={isBookmarked}
                        aria-label={
                          isBookmarked
                            ? `Remove bookmark for ${card.title}`
                            : `Bookmark ${card.title}`
                        }
                        onClick={() => handleToggleBookmark(card.id)}
                        className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border transition-colors ${
                          isBookmarked
                            ? 'border-[var(--amber)]/45 bg-[var(--amber-soft)] text-[var(--amber)]'
                            : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        <Star
                          className="h-4.5 w-4.5"
                          fill={isBookmarked ? 'currentColor' : 'none'}
                          aria-hidden="true"
                        />
                      </button>
                    </div>

                    <PriorityPicker
                      entityType="ward"
                      entityId={card.id}
                      compact
                      onChange={(next) => handlePriorityChange(card.id, next)}
                    />

                    <QuickSummaryAndTips
                      entityType="ward"
                      entityId={card.id}
                      summary={card.summary}
                      memoryTips={card.memoryTips}
                    />

                    {/* Scannable Key Rows */}
                    <section className="flex flex-col gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                        Quick Reference
                      </h3>
                      <div className="grid gap-2">
                        {card.keyRows.map((row, idx) => {
                          const tone = row.tone ?? 'normal';
                          const toneStyle = KEY_ROW_TONE_STYLES[tone];
                          return (
                            <div
                              key={`${card.id}-row-${idx}`}
                              data-tone={tone}
                              className={`flex flex-col gap-0.5 rounded-xl border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${toneStyle.container}`}
                            >
                              <span
                                className={`text-xs font-semibold ${toneStyle.label}`}
                              >
                                {row.label}
                              </span>
                              <span
                                className={`text-sm font-medium tabular-nums sm:text-right ${toneStyle.value}`}
                              >
                                {row.value}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    {/* Highlightable Clinical Pearls */}
                    <section className="flex flex-col gap-2.5">
                      <h3 className="text-sm font-semibold text-[var(--text)]">
                        Clinical Pearls
                      </h3>
                      <div className="flex flex-col gap-2">
                        {card.clinicalPearls.map((pearl, idx) => (
                          <HighlightableBlock
                            key={`${card.id}-pearl-${idx}`}
                            entityType="ward"
                            entityId={card.id}
                            blockKey={`pearl-${idx}`}
                            text={pearl}
                          />
                        ))}
                      </div>
                    </section>

                    <SuggestedVideosSection
                      entityType="ward"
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
      )}
    </AppShell>
  );
}
