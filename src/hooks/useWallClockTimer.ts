'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeTimerSnapshot,
  formatMmSs,
  type PersistedTimerAnchor,
  type TimerSegment,
  type TimerSnapshot,
} from '@/domain/timer/clock';
import { timerRepo } from '@/storage/repositories/timer.repo';

export interface UseWallClockTimerOptions {
  sessionId: string;
  kind: PersistedTimerAnchor['kind'];
  initialSegments: TimerSegment[];
  onExpire?: (snapshot: TimerSnapshot) => void;
}

export interface UseWallClockTimerResult {
  snapshot: TimerSnapshot;
  formattedTotal: string;
  formattedSegment: string;
  isWarning: boolean;
  anchor: PersistedTimerAnchor;
  start: (overrideSegments?: TimerSegment[]) => PersistedTimerAnchor;
  pause: () => PersistedTimerAnchor | null;
  resume: () => PersistedTimerAnchor | null;
  restore: (savedAnchor: PersistedTimerAnchor) => TimerSnapshot;
}

const WARNING_THRESHOLD_MS = 60_000;
const RECONCILE_INTERVAL_MS = 250;

export function useWallClockTimer({
  sessionId,
  kind,
  initialSegments,
  onExpire,
}: UseWallClockTimerOptions): UseWallClockTimerResult {
  const initialAnchorRef = useRef<PersistedTimerAnchor | null>(null);
  if (initialAnchorRef.current === null) {
    initialAnchorRef.current = {
      sessionId,
      kind,
      startedAtMs: null,
      pausedAtMs: null,
      accumulatedPauseMs: 0,
      segments: initialSegments,
    };
  }

  const [anchor, setAnchor] = useState<PersistedTimerAnchor>(
    initialAnchorRef.current,
  );
  const [snapshot, setSnapshot] = useState<TimerSnapshot>(() =>
    computeTimerSnapshot(initialAnchorRef.current!, Date.now()),
  );

  const anchorRef = useRef<PersistedTimerAnchor>(anchor);
  const sessionIdRef = useRef(sessionId);
  const kindRef = useRef(kind);
  const initialSegmentsRef = useRef(initialSegments);
  const onExpireRef = useRef(onExpire);
  const expiredNotifiedRef = useRef(false);

  anchorRef.current = anchor;
  sessionIdRef.current = sessionId;
  kindRef.current = kind;
  initialSegmentsRef.current = initialSegments;
  onExpireRef.current = onExpire;

  const reconcile = useCallback(() => {
    const current = anchorRef.current;
    if (current.startedAtMs === null || current.pausedAtMs !== null) {
      return;
    }

    const nextSnapshot = computeTimerSnapshot(current, Date.now());
    setSnapshot(nextSnapshot);

    if (nextSnapshot.isExpired && !expiredNotifiedRef.current) {
      expiredNotifiedRef.current = true;
      onExpireRef.current?.(nextSnapshot);
    }
  }, []);

  useEffect(() => {
    const isRunning =
      anchor.startedAtMs !== null &&
      anchor.pausedAtMs === null &&
      !snapshot.isExpired;

    if (!isRunning) {
      return;
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        reconcile();
      }
    };

    const handleFocus = () => {
      reconcile();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    const intervalId = window.setInterval(reconcile, RECONCILE_INTERVAL_MS);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
      window.clearInterval(intervalId);
    };
  }, [anchor.startedAtMs, anchor.pausedAtMs, snapshot.isExpired, reconcile]);

  const start = useCallback(
    (overrideSegments?: TimerSegment[]): PersistedTimerAnchor => {
      const nowMs = Date.now();
      const segmentsToUse = overrideSegments ?? initialSegmentsRef.current;
      const nextAnchor: PersistedTimerAnchor = {
        sessionId: sessionIdRef.current,
        kind: kindRef.current,
        startedAtMs: nowMs,
        pausedAtMs: null,
        accumulatedPauseMs: 0,
        segments: segmentsToUse,
      };

      anchorRef.current = nextAnchor;
      expiredNotifiedRef.current = false;
      const nextSnapshot = computeTimerSnapshot(nextAnchor, nowMs);
      setAnchor(nextAnchor);
      setSnapshot(nextSnapshot);

      if (nextAnchor.sessionId) {
        void timerRepo.saveTimer(nextAnchor).catch(() => {});
      }

      return nextAnchor;
    },
    [],
  );

  const pause = useCallback((): PersistedTimerAnchor | null => {
    const current = anchorRef.current;
    if (current.startedAtMs === null || current.pausedAtMs !== null) {
      return null;
    }

    const nowMs = Date.now();
    const checkSnapshot = computeTimerSnapshot(current, nowMs);
    if (checkSnapshot.isExpired) {
      setSnapshot(checkSnapshot);
      if (!expiredNotifiedRef.current) {
        expiredNotifiedRef.current = true;
        onExpireRef.current?.(checkSnapshot);
      }
      return null;
    }

    const nextAnchor: PersistedTimerAnchor = {
      ...current,
      pausedAtMs: nowMs,
    };

    anchorRef.current = nextAnchor;
    const nextSnapshot = computeTimerSnapshot(nextAnchor, nowMs);
    setAnchor(nextAnchor);
    setSnapshot(nextSnapshot);

    if (nextAnchor.sessionId) {
      void timerRepo.saveTimer(nextAnchor).catch(() => {});
    }

    return nextAnchor;
  }, []);

  const resume = useCallback((): PersistedTimerAnchor | null => {
    const current = anchorRef.current;
    if (current.startedAtMs === null || current.pausedAtMs === null) {
      return null;
    }

    const nowMs = Date.now();
    const pauseDeltaMs = Math.max(0, nowMs - current.pausedAtMs);
    const nextAnchor: PersistedTimerAnchor = {
      ...current,
      pausedAtMs: null,
      accumulatedPauseMs: current.accumulatedPauseMs + pauseDeltaMs,
    };

    anchorRef.current = nextAnchor;
    const nextSnapshot = computeTimerSnapshot(nextAnchor, nowMs);
    setAnchor(nextAnchor);
    setSnapshot(nextSnapshot);

    if (nextAnchor.sessionId) {
      void timerRepo.saveTimer(nextAnchor).catch(() => {});
    }

    if (nextSnapshot.isExpired && !expiredNotifiedRef.current) {
      expiredNotifiedRef.current = true;
      onExpireRef.current?.(nextSnapshot);
    }

    return nextAnchor;
  }, []);

  const restore = useCallback(
    (savedAnchor: PersistedTimerAnchor): TimerSnapshot => {
      const nextSnapshot = computeTimerSnapshot(savedAnchor, Date.now());
      anchorRef.current = savedAnchor;
      expiredNotifiedRef.current = nextSnapshot.isExpired;
      setAnchor(savedAnchor);
      setSnapshot(nextSnapshot);
      return nextSnapshot;
    },
    [],
  );

  const isWarning =
    (snapshot.status === 'running' || snapshot.status === 'paused') &&
    snapshot.remainingTotalMs > 0 &&
    snapshot.remainingTotalMs <= WARNING_THRESHOLD_MS;

  return {
    snapshot,
    formattedTotal: formatMmSs(snapshot.remainingTotalMs),
    formattedSegment: formatMmSs(snapshot.segmentRemainingMs),
    isWarning,
    anchor,
    start,
    pause,
    resume,
    restore,
  };
}
