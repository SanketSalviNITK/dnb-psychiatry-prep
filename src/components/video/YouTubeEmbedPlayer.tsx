'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ExternalLink, WifiOff } from 'lucide-react';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeWatchUrl,
} from '@/domain/video/youtube';

interface YtPlayerInstance {
  destroy?: () => void;
}

interface YtWindow {
  YT?: {
    Player?: new (
      el: HTMLElement | string,
      options: {
        events?: {
          onStateChange?: (event: { data?: number }) => void;
        };
      },
    ) => YtPlayerInstance;
  };
  onYouTubeIframeAPIReady?: () => void;
}

const TRUSTED_YOUTUBE_ORIGINS = new Set([
  'https://www.youtube-nocookie.com',
  'https://www.youtube.com',
]);

const YOUTUBE_PLAYER_SCRIPT_SRC = 'https://www.youtube.com/iframe_api';

function ensureYouTubePlayerScript(onReady: () => void): () => void {
  const ytWin = window as unknown as YtWindow;
  if (ytWin.YT?.Player) {
    onReady();
    return () => {};
  }

  let cancelled = false;
  const previousReady = ytWin.onYouTubeIframeAPIReady;
  const chainedReady = () => {
    previousReady?.();
    if (!cancelled) {
      onReady();
    }
  };
  ytWin.onYouTubeIframeAPIReady = chainedReady;

  const existing = document.querySelector<HTMLScriptElement>(
    `script[src="${YOUTUBE_PLAYER_SCRIPT_SRC}"]`,
  );
  if (!existing) {
    const script = document.createElement('script');
    script.src = YOUTUBE_PLAYER_SCRIPT_SRC;
    script.async = true;
    document.head.appendChild(script);
  }

  return () => {
    cancelled = true;
  };
}

export interface YouTubeEmbedPlayerProps {
  videoId: string;
  title: string;
  onEnded?: () => void;
  onUnlockOffline?: () => void;
}

export function YouTubeEmbedPlayer({
  videoId,
  title,
  onEnded,
  onUnlockOffline,
}: YouTubeEmbedPlayerProps) {
  const reactId = useId();
  const iframeId = `yt-player-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const playerRef = useRef<YtPlayerInstance | null>(null);
  const onEndedRef = useRef(onEnded);
  const endedFiredRef = useRef(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );

  onEndedRef.current = onEnded;

  useEffect(() => {
    endedFiredRef.current = false;
  }, [videoId]);

  useEffect(() => {
    const syncOnline = () => {
      setIsOnline(typeof navigator === 'undefined' ? true : navigator.onLine);
    };
    syncOnline();
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);
    return () => {
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
    };
  }, []);

  useEffect(() => {
    if (!isOnline) return;

    const triggerEnded = () => {
      if (endedFiredRef.current) return;
      endedFiredRef.current = true;
      onEndedRef.current?.();
    };

    const handleMessage = (event: MessageEvent) => {
      if (!TRUSTED_YOUTUBE_ORIGINS.has(event.origin)) {
        return;
      }

      const iframeWindow = iframeRef.current?.contentWindow;
      if (iframeWindow && event.source && event.source !== iframeWindow) {
        return;
      }

      let payload: unknown = event.data;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }

      if (!payload || typeof payload !== 'object') {
        return;
      }

      const message = payload as {
        event?: string;
        info?: number | { playerState?: number };
      };

      const isEnded =
        (message.event === 'onStateChange' && message.info === 0) ||
        (message.event === 'infoDelivery' &&
          typeof message.info === 'object' &&
          message.info !== null &&
          message.info.playerState === 0);

      if (isEnded) {
        triggerEnded();
      }
    };

    window.addEventListener('message', handleMessage);

    const cancelScriptCallback = ensureYouTubePlayerScript(() => {
      const ytWin = window as unknown as YtWindow;
      const el = iframeRef.current;
      if (!el || !ytWin.YT?.Player || playerRef.current) {
        return;
      }
      try {
        playerRef.current = new ytWin.YT.Player(el, {
          events: {
            onStateChange: (event) => {
              if (event.data === 0) {
                triggerEnded();
              }
            },
          },
        });
      } catch {
        // Fallback postMessage listener stays active if player wiring fails.
      }
    });

    return () => {
      window.removeEventListener('message', handleMessage);
      cancelScriptCallback();
      try {
        playerRef.current?.destroy?.();
      } catch {
        // Ignore teardown issues on unmounted iframes.
      }
      playerRef.current = null;
    };
  }, [isOnline, videoId]);

  const watchUrl = buildYouTubeWatchUrl(videoId);

  if (!isOnline) {
    return (
      <div
        role="region"
        aria-label="Offline video notice"
        className="flex flex-col gap-3 rounded-xl border border-[var(--amber)]/35 bg-[var(--amber-soft)] p-4 sm:p-5"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--amber)]">
            <WifiOff className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold text-[var(--text)]">
              Connect to Wi-Fi to stream video — questions still work offline
            </p>
            <p className="text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
              Your key takeaways and 3-question check stay ready right here on
              this device without internet.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:pl-12">
          {onUnlockOffline && (
            <button
              type="button"
              onClick={onUnlockOffline}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)] transition-opacity hover:opacity-95"
            >
              Unlock Questions Offline
            </button>
          )}
          <a
            href={watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--primary)]/40"
          >
            <span>Open on YouTube</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]">
      <iframe
        ref={iframeRef}
        id={iframeId}
        src={buildYouTubeEmbedUrl(videoId)}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        className="h-full w-full border-0"
      />
    </div>
  );
}
