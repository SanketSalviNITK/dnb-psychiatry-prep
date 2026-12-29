'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Play,
  Plus,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type { VideoLesson } from '@/domain/kb/schemas';
import {
  buildYouTubeSearchUrl,
  buildYouTubeWatchUrl,
  parseYouTubeVideoId,
} from '@/domain/video/youtube';
import type { CustomVideoRecord, VideoProgressRecord } from '@/storage/db';
import { videoRepo } from '@/storage/repositories/video.repo';
import { VideoLessonCard } from './VideoLessonCard';
import { YouTubeEmbedPlayer } from './YouTubeEmbedPlayer';

export type VideoEntityType =
  | 'pyq'
  | 'statute'
  | 'mhca'
  | 'cpg'
  | 'ward'
  | 'osce';

export interface SuggestedVideosSectionProps {
  entityType: VideoEntityType;
  entityId: string;
  topicTitle: string;
  collapsible?: boolean;
  defaultExpanded?: boolean;
}

interface CustomVideoItemProps {
  record: CustomVideoRecord;
  onUpdated: (next: CustomVideoRecord) => void;
  onDeleted: (id: string) => void;
}

function CustomVideoItem({
  record,
  onUpdated,
  onDeleted,
}: CustomVideoItemProps) {
  const [playerOpen, setPlayerOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState(record.reflectionNote ?? '');
  const [saving, setSaving] = useState(false);
  const [savedHint, setSavedHint] = useState(false);

  useEffect(() => {
    setNoteDraft(record.reflectionNote ?? '');
  }, [record.reflectionNote]);

  const isWatched = record.watchedFlag === 1;

  const handleMarkWatched = async (note?: string) => {
    if (saving) return;
    setSaving(true);
    setSavedHint(false);
    try {
      const updated = await videoRepo.markCustomVideoWatched(record.id, note);
      if (updated) {
        onUpdated(updated);
        if (note !== undefined) {
          setSavedHint(true);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    await videoRepo.deleteCustomVideo(record.id);
    onDeleted(record.id);
  };

  return (
    <div
      data-custom-video={record.id}
      className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted)]">
              Saved link
            </span>
            {isWatched && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary)]">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>Watched</span>
              </span>
            )}
          </div>
          <p className="text-sm font-semibold text-[var(--text)]">
            {record.title}
          </p>
        </div>

        <button
          type="button"
          aria-label={`Remove ${record.title}`}
          onClick={() => {
            void handleDelete();
          }}
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/60 text-[var(--muted)] hover:text-[var(--text)]"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-expanded={playerOpen}
          onClick={() => setPlayerOpen((prev) => !prev)}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-xs font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95 sm:text-sm"
        >
          {playerOpen ? (
            <>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hide Video</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Watch Video</span>
            </>
          )}
        </button>

        <a
          href={buildYouTubeWatchUrl(record.youtubeId)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--primary)]/40"
        >
          <span>Open on YouTube</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>

        {!isWatched && (
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              void handleMarkWatched();
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--primary)]/35 bg-[var(--primary-soft)] px-3.5 text-xs font-semibold text-[var(--primary)] hover:border-[var(--primary)]/60 disabled:opacity-60"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mark Watched &amp; Add Note</span>
          </button>
        )}
      </div>

      {playerOpen && (
        <YouTubeEmbedPlayer
          videoId={record.youtubeId}
          title={record.title}
          onEnded={() => {
            void handleMarkWatched();
          }}
          onUnlockOffline={() => {
            void handleMarkWatched();
          }}
        />
      )}

      {isWatched && (
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/50 p-3">
          <label
            htmlFor={`note-${record.id}`}
            className="text-xs font-semibold text-[var(--text)]"
          >
            Your Takeaway Note
          </label>
          <textarea
            id={`note-${record.id}`}
            rows={2}
            value={noteDraft}
            onChange={(e) => {
              setSavedHint(false);
              setNoteDraft(e.target.value);
            }}
            placeholder="Write a 1–2 line clinical or exam point to remember..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 text-xs leading-relaxed text-[var(--text)] placeholder:text-[var(--muted)] sm:text-sm"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                void handleMarkWatched(noteDraft);
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-xs font-semibold text-[var(--on-primary)] hover:opacity-95 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Note'}
            </button>
            {savedHint && (
              <span className="text-xs font-medium text-[var(--primary)]">
                Saved on this device
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function SuggestedVideosSection({
  entityType,
  entityId,
  topicTitle,
  collapsible = false,
  defaultExpanded = true,
}: SuggestedVideosSectionProps) {
  const entityKey = `${entityType}:${entityId}`;
  const [expanded, setExpanded] = useState(
    collapsible ? defaultExpanded : true,
  );
  const [loaded, setLoaded] = useState(false);
  const [videos, setVideos] = useState<VideoLesson[]>([]);
  const [progressMap, setProgressMap] = useState<
    Record<string, VideoProgressRecord>
  >({});
  const [customVideos, setCustomVideos] = useState<CustomVideoRecord[]>([]);

  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    let active = true;

    async function load() {
      try {
        const [matchedVideos, loadedProgress, loadedCustom] = await Promise.all(
          [
            videoRepo.listVideosForEntity(entityId),
            videoRepo.getProgressMap(),
            videoRepo.listCustomVideos(entityKey),
          ],
        );
        if (!active) return;
        setVideos(matchedVideos);
        setProgressMap(loadedProgress);
        setCustomVideos(loadedCustom);
      } catch {
        // Leave calm fallback if device storage cannot be read.
      } finally {
        if (active) setLoaded(true);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [expanded, entityId, entityKey]);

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
        entityKey,
        urlInput,
        trimmedTitle,
      );
      setCustomVideos((prev) => [added, ...prev]);
      setUrlInput('');
      setTitleInput('');
    } catch {
      setFormError(
        'Could not save that YouTube link right now. Please check the link and try again.',
      );
    } finally {
      setAdding(false);
    }
  };

  const searchUrl = buildYouTubeSearchUrl(`${topicTitle} psychiatry DNB`);

  const content = (
    <div className="flex flex-col gap-4">
      {!loaded ? (
        <p className="text-xs text-[var(--muted)] sm:text-sm">
          Loading suggested videos...
        </p>
      ) : (
        <>
          {videos.length > 0 ? (
            <div className="flex flex-col gap-3">
              {videos.map((video) => (
                <VideoLessonCard
                  key={video.id}
                  video={video}
                  progress={progressMap[video.id] ?? null}
                  compact
                  onProgressChange={(next) =>
                    setProgressMap((prev) => ({
                      ...prev,
                      [next.videoId]: next,
                    }))
                  }
                />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
              No suggested lecture linked here yet — search YouTube or save your
              own study link below.
            </p>
          )}

          {/* Custom saved videos for this card */}
          {customVideos.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                Your Saved Links
              </p>
              {customVideos.map((record) => (
                <CustomVideoItem
                  key={record.id}
                  record={record}
                  onUpdated={(next) =>
                    setCustomVideos((prev) =>
                      prev.map((item) => (item.id === next.id ? next : item)),
                    )
                  }
                  onDeleted={(id) =>
                    setCustomVideos((prev) =>
                      prev.filter((item) => item.id !== id),
                    )
                  }
                />
              ))}
            </div>
          )}

          {/* Search YouTube & Add Custom Link */}
          <div className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
            <a
              href={searchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] w-fit items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--primary)]/40 sm:text-sm"
            >
              <span>Search YouTube for more on {topicTitle}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>

            <form
              onSubmit={(e) => {
                void handleAddCustomVideo(e);
              }}
              noValidate
              className="flex flex-col gap-2.5 border-t border-[var(--border)]/75 pt-3"
            >
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)] sm:text-sm">
                <Plus className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                <span>Add Your Own YouTube Link</span>
              </p>

              <div className="grid gap-2.5 sm:grid-cols-2">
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
                    className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)]"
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
                    className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)]"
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

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="submit"
                  disabled={adding}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-xs font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95 disabled:opacity-60 sm:text-sm"
                >
                  {adding ? 'Saving...' : 'Save Video Link'}
                </button>
                <span className="text-[11px] text-[var(--muted)]">
                  Saved on this device
                </span>
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  );

  if (collapsible) {
    return (
      <section
        aria-label={`Suggested Video and Quiz for ${topicTitle}`}
        className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/45"
      >
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-soft)]"
        >
          <span className="flex items-center gap-2">
            <Video
              className="h-4 w-4 shrink-0 text-[var(--primary)]"
              aria-hidden="true"
            />
            <span>Suggested Video &amp; Quiz</span>
          </span>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
          )}
        </button>

        {expanded && (
          <div className="border-t border-[var(--border)]/80 p-3.5 sm:p-4">
            {content}
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label={`Suggested Videos for ${topicTitle}`}
      className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/45 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text)] sm:text-base">
          <Video
            className="h-4.5 w-4.5 text-[var(--primary)]"
            aria-hidden="true"
          />
          <span>Suggested Video &amp; Quiz</span>
        </h3>
        <span className="text-xs text-[var(--muted)]">
          Saved on this device
        </span>
      </div>
      {content}
    </section>
  );
}
