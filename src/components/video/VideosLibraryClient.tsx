'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/common/AppShell';
import { useKbReady } from '@/components/common/KbBootProvider';
import type { VideoCategory, VideoLesson } from '@/domain/kb/schemas';
import {
  buildYouTubeSearchUrl,
  buildYouTubeWatchUrl,
  parseYouTubeVideoId,
} from '@/domain/video/youtube';
import type { CustomVideoRecord, VideoProgressRecord } from '@/storage/db';
import { videoRepo } from '@/storage/repositories/video.repo';
import { VIDEO_CATEGORY_LABELS, VideoLessonCard } from './VideoLessonCard';
import { YouTubeEmbedPlayer } from './YouTubeEmbedPlayer';

type StatusFilter = 'all' | 'unwatched' | 'watched' | 'quiz_done';
type CategoryFilter = 'all' | VideoCategory;

const CATEGORY_ORDER: VideoCategory[] = [
  'law_forensic',
  'neurobiology_mse',
  'psychopharm_disorders',
  'emergencies',
  'therapy_ect',
];

function matchesVideoSearch(video: VideoLesson, rawQuery: string): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;
  const haystack = [
    video.title,
    video.channel,
    video.summary,
    video.durationHint,
    VIDEO_CATEGORY_LABELS[video.category],
    ...video.keyTakeaways,
  ]
    .join(' ')
    .toLowerCase();
  const tokens = query.split(/\s+/).filter(Boolean);
  return tokens.every((token) => haystack.includes(token));
}

export function VideosLibraryClient() {
  const { kbVersion } = useKbReady();
  const [loading, setLoading] = useState(true);
  const [videos, setVideos] = useState<VideoLesson[]>([]);
  const [progressMap, setProgressMap] = useState<
    Record<string, VideoProgressRecord>
  >({});
  const [customVideos, setCustomVideos] = useState<CustomVideoRecord[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');

  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const [openCustomId, setOpenCustomId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;

    async function loadLibrary() {
      try {
        const [loadedVideos, loadedProgress, loadedCustom] = await Promise.all([
          videoRepo.listVideos(),
          videoRepo.getProgressMap(),
          videoRepo.listCustomVideos(),
        ]);
        if (!active) return;
        setVideos(loadedVideos);
        setProgressMap(loadedProgress);
        setCustomVideos(loadedCustom);
        const notes: Record<string, string> = {};
        for (const item of loadedCustom) {
          notes[item.id] = item.reflectionNote ?? '';
        }
        setNoteDrafts(notes);
      } catch {
        // Leave calm fallback if local storage cannot be read.
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadLibrary();
    return () => {
      active = false;
    };
  }, [kbVersion]);

  const counts = useMemo(() => {
    let watched = 0;
    let quizDone = 0;
    for (const video of videos) {
      const p = progressMap[video.id];
      if (p?.watchedFlag === 1) watched += 1;
      if ((p?.quizAttemptsCount ?? 0) > 0) quizDone += 1;
    }
    return {
      total: videos.length,
      watched,
      unwatched: Math.max(0, videos.length - watched),
      quizDone,
    };
  }, [videos, progressMap]);

  const filteredVideos = useMemo(() => {
    return videos.filter((video) => {
      const p = progressMap[video.id];
      const isWatched = p?.watchedFlag === 1;
      const isQuizDone = (p?.quizAttemptsCount ?? 0) > 0;

      if (statusFilter === 'unwatched' && isWatched) return false;
      if (statusFilter === 'watched' && !isWatched) return false;
      if (statusFilter === 'quiz_done' && !isQuizDone) return false;
      if (categoryFilter !== 'all' && video.category !== categoryFilter) {
        return false;
      }

      return matchesVideoSearch(video, searchQuery);
    });
  }, [videos, progressMap, statusFilter, categoryFilter, searchQuery]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== 'all' ||
    categoryFilter !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setCategoryFilter('all');
  };

  const handleAddCustomVideo = async (event: React.FormEvent) => {
    event.preventDefault();
    if (adding) return;
    setFormError(null);

    const parsedId = parseYouTubeVideoId(urlInput);
    if (!parsedId) {
      setFormError(
        'Please enter a valid YouTube link (youtube.com or youtu.be) or 11-character video ID.',
      );
      return;
    }

    const trimmedTitle = titleInput.trim();
    if (!trimmedTitle) {
      setFormError('Please enter a short title for this video.');
      return;
    }

    setAdding(true);
    try {
      const added = await videoRepo.addCustomVideo(
        'library:general',
        urlInput,
        trimmedTitle,
      );
      setCustomVideos((prev) => [added, ...prev]);
      setNoteDrafts((prev) => ({ ...prev, [added.id]: '' }));
      setUrlInput('');
      setTitleInput('');
    } catch {
      setFormError(
        'Could not save that YouTube link right now. Please try again.',
      );
    } finally {
      setAdding(false);
    }
  };

  const handleMarkCustomWatched = async (id: string, note?: string) => {
    const updated = await videoRepo.markCustomVideoWatched(id, note);
    if (!updated) return;
    setCustomVideos((prev) =>
      prev.map((item) => (item.id === id ? updated : item)),
    );
    setNoteDrafts((prev) => ({
      ...prev,
      [id]: updated.reflectionNote ?? '',
    }));
  };

  const handleDeleteCustom = async (id: string) => {
    await videoRepo.deleteCustomVideo(id);
    setCustomVideos((prev) => prev.filter((item) => item.id !== id));
    if (openCustomId === id) setOpenCustomId(null);
  };

  const progressPercent =
    counts.total > 0 ? Math.round((counts.watched / counts.total) * 100) : 0;

  return (
    <AppShell
      activeNav="videos"
      title="Suggested Videos & Quizzes"
      subtitle="Hand-picked psychiatry lectures paired with 3-question check-ins. Videos stream online while your questions and progress stay saved on this device."
    >
      {/* Progress Overview */}
      <section
        aria-label="Video study progress"
        className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 text-sm font-semibold text-[var(--text)] tabular-nums">
            <span>
              {counts.watched} / {counts.total} watched
            </span>
            <span aria-hidden="true" className="text-[var(--muted)]">
              ·
            </span>
            <span className="text-[var(--primary)]">
              {counts.quizDone} / {counts.total} quizzes done
            </span>
          </div>
          <span className="rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--primary)]">
            Saved on this device
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Videos watched progress"
          className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-soft)]"
        >
          <div
            style={{ width: `${progressPercent}%` }}
            className="h-full rounded-full bg-[var(--primary)] transition-all"
          />
        </div>
      </section>

      {/* Search & Filters */}
      <section
        aria-label="Search and filter videos"
        className="flex flex-col gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search videos"
              placeholder="Search MHCA, BNS, Schizophrenia, Lithium, OCD, ECT..."
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-10 pr-4 text-sm text-[var(--text)] placeholder:text-[var(--muted)]"
            />
          </div>

          <a
            href={buildYouTubeSearchUrl(
              searchQuery.trim()
                ? `${searchQuery.trim()} psychiatry DNB`
                : 'DNB psychiatry lecture India',
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--primary)]/40 sm:text-sm"
          >
            <span>Search YouTube for more</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <div
          role="group"
          aria-label="Filter videos by progress"
          className="flex flex-wrap gap-2"
        >
          {(
            [
              ['all', `All (${counts.total})`],
              ['unwatched', `Unwatched (${counts.unwatched})`],
              ['watched', `Watched (${counts.watched})`],
              ['quiz_done', `Quiz Done (${counts.quizDone})`],
            ] as Array<[StatusFilter, string]>
          ).map(([key, label]) => {
            const active = statusFilter === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(key)}
                className={`inline-flex min-h-[44px] items-center rounded-xl border px-3.5 text-xs font-semibold transition-colors tabular-nums sm:text-sm ${
                  active
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                    : 'border-[var(--border)] bg-[var(--surface-soft)]/50 text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Filter videos by topic"
          className="flex flex-wrap gap-2"
        >
          <button
            type="button"
            aria-pressed={categoryFilter === 'all'}
            onClick={() => setCategoryFilter('all')}
            className={`inline-flex min-h-[44px] items-center rounded-xl border px-3 text-xs font-semibold transition-colors ${
              categoryFilter === 'all'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            All Topics
          </button>
          {CATEGORY_ORDER.map((category) => {
            const active = categoryFilter === category;
            return (
              <button
                key={category}
                type="button"
                aria-pressed={active}
                onClick={() => setCategoryFilter(category)}
                className={`inline-flex min-h-[44px] items-center rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {VIDEO_CATEGORY_LABELS[category]}
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex items-center justify-between gap-2 px-1 text-xs text-[var(--muted)]">
        <span className="tabular-nums">
          Showing {filteredVideos.length} of {videos.length} videos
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

      {loading ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--muted)]">
          Loading suggested videos...
        </div>
      ) : filteredVideos.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm font-semibold text-[var(--text)]">
            No videos match your current filters.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 text-xs font-semibold text-[var(--text)] hover:border-[var(--primary)]/40"
          >
            Show all videos
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {filteredVideos.map((video) => (
            <VideoLessonCard
              key={video.id}
              video={video}
              progress={progressMap[video.id] ?? null}
              onProgressChange={(next) =>
                setProgressMap((prev) => ({
                  ...prev,
                  [next.videoId]: next,
                }))
              }
            />
          ))}
        </div>
      )}

      {/* Add Custom Video + Saved YouTube Links */}
      <section
        aria-label="Add your own YouTube links"
        className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-col gap-1">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--text)]">
            <Plus className="h-4.5 w-4.5 text-[var(--primary)]" aria-hidden="true" />
            <span>Add Your Own YouTube Link</span>
          </h2>
          <p className="text-sm text-[var(--muted)]">
            Keep favorite lectures, journal-club talks, or class recordings
            alongside your study notes on this device.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            void handleAddCustomVideo(e);
          }}
          noValidate
          className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/45 p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--muted)]">
              <span>YouTube link or video ID</span>
              <input
                type="text"
                value={urlInput}
                onChange={(e) => {
                  setFormError(null);
                  setUrlInput(e.target.value);
                }}
                placeholder="https://youtu.be/..."
                className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)]"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--muted)]">
              <span>Video title</span>
              <input
                type="text"
                value={titleInput}
                onChange={(e) => {
                  setFormError(null);
                  setTitleInput(e.target.value);
                }}
                placeholder="Short lecture title"
                className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)]"
              />
            </label>
          </div>

          {formError && (
            <p
              role="alert"
              className="rounded-xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] px-3 py-2 text-xs text-[var(--amber)] sm:text-sm"
            >
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={adding}
            className="inline-flex min-h-[44px] w-fit items-center justify-center rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {adding ? 'Saving...' : 'Save Video Link'}
          </button>
        </form>

        {customVideos.length > 0 && (
          <div className="flex flex-col gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
              Your Saved YouTube Links ({customVideos.length})
            </h3>
            {customVideos.map((record) => {
              const isOpen = openCustomId === record.id;
              const isWatched = record.watchedFlag === 1;
              return (
                <div
                  key={record.id}
                  data-custom-video={record.id}
                  className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/35 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      {isWatched && (
                        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary)]">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          <span>Watched</span>
                        </span>
                      )}
                      <p className="text-sm font-semibold text-[var(--text)]">
                        {record.title}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${record.title}`}
                      onClick={() => {
                        void handleDeleteCustom(record.id);
                      }}
                      className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setOpenCustomId(isOpen ? null : record.id)
                      }
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-semibold text-[var(--on-primary)] sm:text-sm"
                    >
                      {isOpen ? (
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
                      href={buildYouTubeWatchUrl(record.youtubeId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)]"
                    >
                      <span>Open on YouTube</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                    {!isWatched && (
                      <button
                        type="button"
                        onClick={() => {
                          void handleMarkCustomWatched(record.id);
                        }}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--primary)]/35 bg-[var(--primary-soft)] px-3.5 text-xs font-semibold text-[var(--primary)]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Mark Watched &amp; Add Note</span>
                      </button>
                    )}
                  </div>

                  {isOpen && (
                    <YouTubeEmbedPlayer
                      videoId={record.youtubeId}
                      title={record.title}
                      onEnded={() => {
                        void handleMarkCustomWatched(record.id);
                      }}
                      onUnlockOffline={() => {
                        void handleMarkCustomWatched(record.id);
                      }}
                    />
                  )}

                  {isWatched && (
                    <div className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                      <label
                        htmlFor={`lib-note-${record.id}`}
                        className="text-xs font-semibold text-[var(--text)]"
                      >
                        Your Takeaway Note
                      </label>
                      <textarea
                        id={`lib-note-${record.id}`}
                        rows={2}
                        value={noteDrafts[record.id] ?? ''}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({
                            ...prev,
                            [record.id]: e.target.value,
                          }))
                        }
                        placeholder="Write a 1–2 line takeaway to remember..."
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 text-xs text-[var(--text)] sm:text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          void handleMarkCustomWatched(
                            record.id,
                            noteDrafts[record.id] ?? '',
                          );
                        }}
                        className="inline-flex min-h-[44px] w-fit items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-xs font-semibold text-[var(--on-primary)]"
                      >
                        Save Note
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </AppShell>
  );
}
