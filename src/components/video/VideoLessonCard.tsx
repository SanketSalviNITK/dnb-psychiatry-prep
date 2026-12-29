'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Lock,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { AuditStampBadge } from '@/components/common/AuditStampBadge';
import type { VideoCategory, VideoLesson } from '@/domain/kb/schemas';
import {
  buildYouTubeWatchUrl,
  scoreVideoQuiz,
  type VideoQuizScoreResult,
} from '@/domain/video/youtube';
import type { VideoProgressRecord } from '@/storage/db';
import { videoRepo } from '@/storage/repositories/video.repo';
import { YouTubeEmbedPlayer } from './YouTubeEmbedPlayer';

export const VIDEO_CATEGORY_LABELS: Record<VideoCategory, string> = {
  law_forensic: 'Laws & Forensic',
  neurobiology_mse: 'Brain & MSE',
  psychopharm_disorders: 'Meds & Disorders',
  emergencies: 'Emergencies',
  therapy_ect: 'Therapy & ECT',
};

export interface VideoLessonCardProps {
  video: VideoLesson;
  progress?: VideoProgressRecord | null;
  onProgressChange?: (next: VideoProgressRecord) => void;
  compact?: boolean;
}

export function VideoLessonCard({
  video,
  progress = null,
  onProgressChange,
  compact = false,
}: VideoLessonCardProps) {
  const [localProgress, setLocalProgress] =
    useState<VideoProgressRecord | null>(progress);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submittedResult, setSubmittedResult] =
    useState<VideoQuizScoreResult | null>(null);
  const [savingWatched, setSavingWatched] = useState(false);
  const [savingQuiz, setSavingQuiz] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setLocalProgress(progress);
  }, [progress]);

  const isWatched = localProgress?.watchedFlag === 1;
  const quizAttemptsCount = localProgress?.quizAttemptsCount ?? 0;
  const quizDone = quizAttemptsCount > 0;
  const bestScore = localProgress?.bestScore ?? 0;
  const totalQuestions = video.quiz.length;
  const allAnswered = video.quiz.every((q) =>
    Object.prototype.hasOwnProperty.call(answers, q.id),
  );

  const handleUnlockAndMarkWatched = async () => {
    setErrorMessage(null);
    if (!isWatched) {
      setSavingWatched(true);
      try {
        const updated = await videoRepo.markWatched(video.id);
        setLocalProgress(updated);
        onProgressChange?.(updated);
      } catch {
        setErrorMessage(
          'Could not save watch progress on this device, but you can still practice the questions below.',
        );
      } finally {
        setSavingWatched(false);
      }
    }
    setQuizOpen(true);
  };

  const handleVideoEnded = () => {
    void handleUnlockAndMarkWatched();
  };

  const handleSelectOption = (questionId: string, optionIndex: number) => {
    if (submittedResult) return;
    setErrorMessage(null);
    setAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
  };

  const handleSubmitQuiz = async () => {
    if (!allAnswered || savingQuiz) return;
    setErrorMessage(null);
    setSavingQuiz(true);
    const result = scoreVideoQuiz(video.quiz, answers);
    setSubmittedResult(result);

    try {
      const updated = await videoRepo.saveQuizResult(
        video.id,
        answers,
        result.correctCount,
        result.totalCount,
      );
      setLocalProgress(updated);
      onProgressChange?.(updated);
    } catch {
      setErrorMessage(
        'Your score is shown below, but could not be saved on this device right now.',
      );
    } finally {
      setSavingQuiz(false);
    }
  };

  const handleRetryQuiz = () => {
    setAnswers({});
    setSubmittedResult(null);
    setErrorMessage(null);
    setQuizOpen(true);
  };

  return (
    <article
      data-video-id={video.id}
      className={`flex flex-col gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] ${
        compact ? 'p-4' : 'p-4 shadow-sm sm:p-6'
      }`}
    >
      {/* Header badges & progress */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
            {VIDEO_CATEGORY_LABELS[video.category]}
          </span>
          <span className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--muted)]">
            {video.durationHint}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {quizDone ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary)] tabular-nums">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              <span>
                Quiz Done · Best {bestScore} / {totalQuestions}
              </span>
            </span>
          ) : isWatched ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary)]">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              <span>Watched</span>
            </span>
          ) : null}
        </div>
      </div>

      {/* Title, channel & summary */}
      <div className="flex flex-col gap-1">
        <h3
          className={`font-semibold leading-snug text-[var(--text)] ${
            compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
          }`}
        >
          {video.title}
        </h3>
        <p className="text-xs font-medium text-[var(--primary)]">
          {video.channel}
        </p>
        <p className="mt-0.5 text-sm leading-relaxed text-[var(--muted)]">
          {video.summary}
        </p>
      </div>

      {/* Watch / Open on YouTube actions */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-expanded={playerOpen}
          onClick={() => setPlayerOpen((prev) => !prev)}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
            playerOpen
              ? 'border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]'
              : 'bg-[var(--primary)] text-[var(--on-primary)] hover:opacity-95'
          }`}
        >
          {playerOpen ? (
            <>
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Hide Video</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Watch Video</span>
            </>
          )}
        </button>

        <a
          href={buildYouTubeWatchUrl(video.youtubeId)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--primary)]/40"
        >
          <span>Open on YouTube</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {/* Lazy-mounted video player */}
      {playerOpen && (
        <div className="flex flex-col gap-2.5">
          <YouTubeEmbedPlayer
            videoId={video.youtubeId}
            title={video.title}
            onEnded={handleVideoEnded}
            onUnlockOffline={() => {
              void handleUnlockAndMarkWatched();
            }}
          />
          {!isWatched && (
            <button
              type="button"
              disabled={savingWatched}
              onClick={() => {
                void handleUnlockAndMarkWatched();
              }}
              className="inline-flex min-h-[44px] w-fit items-center justify-center gap-2 rounded-xl border border-[var(--primary)]/35 bg-[var(--primary-soft)] px-4 text-sm font-semibold text-[var(--primary)] transition-colors hover:border-[var(--primary)]/60 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {savingWatched
                  ? 'Unlocking...'
                  : 'I finished watching — Unlock Questions'}
              </span>
            </button>
          )}
        </div>
      )}

      {errorMessage && (
        <p
          role="alert"
          className="rounded-xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-3.5 py-2.5 text-xs text-[var(--amber)] sm:text-sm"
        >
          {errorMessage}
        </p>
      )}

      {/* Locked / Ready Quiz Gate */}
      {!quizOpen && (
        <div className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/55 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface)] text-[var(--primary)]">
              {isWatched ? (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Lock className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
              )}
            </span>
            <div className="flex flex-col gap-0.5">
              <p className="text-xs font-semibold text-[var(--text)] sm:text-sm">
                Check Your Understanding ({totalQuestions} questions)
              </p>
              <p className="text-xs leading-relaxed text-[var(--muted)]">
                {isWatched
                  ? quizDone
                    ? `Completed — best score ${bestScore} / ${totalQuestions}. Retake anytime for revision.`
                    : 'Unlocked and ready — test your recall right here.'
                  : 'Finish watching this video to unlock the 3-question check.'}
              </p>
            </div>
          </div>

          {!isWatched ? (
            !playerOpen && (
              <button
                type="button"
                disabled={savingWatched}
                onClick={() => {
                  void handleUnlockAndMarkWatched();
                }}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--primary)]/35 bg-[var(--primary-soft)] px-3.5 text-xs font-semibold text-[var(--primary)] transition-colors hover:border-[var(--primary)]/60 disabled:opacity-60 sm:text-sm"
              >
                {savingWatched
                  ? 'Unlocking...'
                  : 'I finished watching — Unlock Questions'}
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={handleRetryQuiz}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--primary)]/35 bg-[var(--primary-soft)] px-4 text-xs font-semibold text-[var(--primary)] transition-colors hover:border-[var(--primary)]/60 sm:text-sm"
            >
              {quizDone ? 'Retake Quiz' : 'Start Questions'}
            </button>
          )}
        </div>
      )}

      {/* Unlocked 3-Question Check Your Understanding Quiz */}
      {quizOpen && (
        <section
          aria-label={`Check Your Understanding for ${video.title}`}
          className="flex flex-col gap-4 rounded-xl border border-[var(--primary)]/25 bg-[var(--surface-soft)]/45 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-[var(--text)] sm:text-base">
              Check Your Understanding
            </h4>
            {submittedResult && (
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
                  submittedResult.passed
                    ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                    : 'bg-[var(--amber-soft)] text-[var(--amber)]'
                }`}
              >
                {submittedResult.correctCount} / {submittedResult.totalCount}
              </span>
            )}
          </div>

          {video.keyTakeaways.length > 0 && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--primary)]">
                Key Takeaways
              </p>
              <ul className="mt-2 flex flex-col gap-1.5 text-xs leading-relaxed text-[var(--text)] sm:text-sm">
                {video.keyTakeaways.map((point, idx) => (
                  <li
                    key={`${video.id}-takeaway-${idx}`}
                    className="flex items-start gap-2"
                  >
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary)]"
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {submittedResult && (
            <div
              className={`rounded-xl border px-4 py-3 text-sm font-medium ${
                submittedResult.passed
                  ? 'border-[var(--primary)]/30 bg-[var(--primary-soft)] text-[var(--primary)]'
                  : 'border-[var(--amber)]/35 bg-[var(--amber-soft)] text-[var(--amber)]'
              }`}
            >
              {submittedResult.passed ? (
                <span>
                  Well done — {submittedResult.correctCount} /{' '}
                  {submittedResult.totalCount} correct. Saved on this device.
                </span>
              ) : (
                <span>
                  Good check-in — {submittedResult.correctCount} /{' '}
                  {submittedResult.totalCount} correct. Review the notes below
                  and try again whenever you&apos;re ready.
                </span>
              )}
            </div>
          )}

          <div className="flex flex-col gap-4">
            {video.quiz.map((question, qIdx) => {
              const selectedIdx = answers[question.id];
              const isAnsweredCorrectly =
                submittedResult !== null &&
                selectedIdx === question.correctIndex;

              return (
                <fieldset
                  key={question.id}
                  className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
                >
                  <legend className="px-1 text-sm font-semibold leading-snug text-[var(--text)]">
                    <span className="tabular-nums text-[var(--primary)]">
                      {qIdx + 1}.{' '}
                    </span>
                    {question.prompt}
                  </legend>

                  <div className="flex flex-col gap-2 pt-1">
                    {question.options.map((option, optIdx) => {
                      const isSelected = selectedIdx === optIdx;
                      const isCorrectOption = optIdx === question.correctIndex;

                      let optionClass =
                        'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--primary)]/40';
                      if (submittedResult) {
                        if (isCorrectOption) {
                          optionClass =
                            'border-[var(--primary)]/50 bg-[var(--primary-soft)] text-[var(--text)]';
                        } else if (isSelected && !isCorrectOption) {
                          optionClass =
                            'border-[var(--amber)]/50 bg-[var(--amber-soft)] text-[var(--text)]';
                        } else {
                          optionClass =
                            'border-[var(--border)] bg-[var(--surface-soft)]/40 text-[var(--muted)]';
                        }
                      } else if (isSelected) {
                        optionClass =
                          'border-[var(--primary)] bg-[var(--primary-soft)]/70 text-[var(--text)]';
                      }

                      return (
                        <label
                          key={`${question.id}-opt-${optIdx}`}
                          className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm transition-colors ${optionClass}`}
                        >
                          <input
                            type="radio"
                            name={question.id}
                            value={optIdx}
                            checked={isSelected}
                            disabled={submittedResult !== null}
                            onChange={() =>
                              handleSelectOption(question.id, optIdx)
                            }
                            className="h-4 w-4 shrink-0 accent-[var(--primary)]"
                          />
                          <span className="flex-1 leading-snug">{option}</span>
                        </label>
                      );
                    })}
                  </div>

                  {submittedResult && (
                    <div
                      className={`mt-1 rounded-xl border px-3 py-2 text-xs leading-relaxed sm:text-sm ${
                        isAnsweredCorrectly
                          ? 'border-[var(--primary)]/25 bg-[var(--primary-soft)]/60 text-[var(--text)]'
                          : 'border-[var(--amber)]/35 bg-[var(--amber-soft)]/75 text-[var(--text)]'
                      }`}
                    >
                      <span
                        className={`font-semibold ${
                          isAnsweredCorrectly
                            ? 'text-[var(--primary)]'
                            : 'text-[var(--amber)]'
                        }`}
                      >
                        {isAnsweredCorrectly ? 'Correct: ' : 'Review: '}
                      </span>
                      <span>{question.explanation}</span>
                    </div>
                  )}
                </fieldset>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!submittedResult ? (
              <>
                <button
                  type="button"
                  disabled={!allAnswered || savingQuiz}
                  onClick={() => {
                    void handleSubmitQuiz();
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95 disabled:opacity-50"
                >
                  {savingQuiz ? 'Checking...' : 'Check Answers'}
                </button>
                {!allAnswered && (
                  <span className="text-xs text-[var(--muted)]">
                    Answer all {totalQuestions} questions to check your score.
                  </span>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={handleRetryQuiz}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-soft)]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Try Again</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setQuizOpen(false)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)]"
            >
              Collapse
            </button>
          </div>
        </section>
      )}

      <div className="border-t border-[var(--border)]/75 pt-2.5">
        <AuditStampBadge editorial={video.editorial} compact={compact} />
      </div>
    </article>
  );
}
