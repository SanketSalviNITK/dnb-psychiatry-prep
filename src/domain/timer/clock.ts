export interface TimerSegment {
  id: string;
  label: string;
  durationMs: number;
}

export interface PersistedTimerAnchor {
  sessionId: string;
  kind: 'essay_18m' | 'osce_4m';
  startedAtMs: number | null;
  pausedAtMs: number | null;
  accumulatedPauseMs: number;
  segments: TimerSegment[];
}

export interface TimerSnapshot {
  status: 'idle' | 'running' | 'paused' | 'expired';
  elapsedMs: number;
  remainingTotalMs: number;
  currentSegmentIndex: number;
  segmentRemainingMs: number;
  isExpired: boolean;
}

const DEFAULT_ESSAY_DURATION_MS = 18 * 60 * 1000; // 1,080,000 ms
const DEFAULT_OSCE_DURATION_SEC = 240;

/**
 * Computes a deterministic wall-clock timer snapshot from a persisted timestamp anchor.
 * Guards against negative clock skew (`nowMs < startedAtMs`) and non-finite timestamps.
 */
export function computeTimerSnapshot(
  anchor: PersistedTimerAnchor,
  nowMs: number,
): TimerSnapshot {
  const safeSegments = anchor.segments.map((seg) => ({
    ...seg,
    durationMs: Number.isFinite(seg.durationMs) ? Math.max(0, seg.durationMs) : 0,
  }));
  const totalDurationMs = safeSegments.reduce((sum, seg) => sum + seg.durationMs, 0);

  if (anchor.startedAtMs === null || !Number.isFinite(anchor.startedAtMs)) {
    return {
      status: 'idle',
      elapsedMs: 0,
      remainingTotalMs: totalDurationMs,
      currentSegmentIndex: 0,
      segmentRemainingMs: safeSegments[0]?.durationMs ?? 0,
      isExpired: false,
    };
  }

  const isPaused =
    anchor.pausedAtMs !== null && Number.isFinite(anchor.pausedAtMs);
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : anchor.startedAtMs;
  const effectiveEndMs = isPaused
    ? (anchor.pausedAtMs as number)
    : safeNowMs;
  const safeAccumulatedPauseMs = Number.isFinite(anchor.accumulatedPauseMs)
    ? Math.max(0, anchor.accumulatedPauseMs)
    : 0;

  const rawElapsedMs =
    effectiveEndMs - anchor.startedAtMs - safeAccumulatedPauseMs;
  // Clamp elapsedMs >= 0 so backward device clock skew never yields negative values or NaN.
  const elapsedMs = Number.isFinite(rawElapsedMs)
    ? Math.max(0, rawElapsedMs)
    : 0;

  const remainingTotalMs = Math.max(0, totalDurationMs - elapsedMs);
  const isExpired = totalDurationMs <= 0 ? true : elapsedMs >= totalDurationMs;

  if (isExpired) {
    return {
      status: 'expired',
      elapsedMs,
      remainingTotalMs: 0,
      currentSegmentIndex: Math.max(0, safeSegments.length - 1),
      segmentRemainingMs: 0,
      isExpired: true,
    };
  }

  let accumulatedMs = 0;
  let currentSegmentIndex = 0;
  let segmentRemainingMs = 0;

  for (let i = 0; i < safeSegments.length; i += 1) {
    const segDur = safeSegments[i].durationMs;
    if (elapsedMs < accumulatedMs + segDur) {
      currentSegmentIndex = i;
      segmentRemainingMs = accumulatedMs + segDur - elapsedMs;
      break;
    }
    accumulatedMs += segDur;
  }

  return {
    status: isPaused ? 'paused' : 'running',
    elapsedMs,
    remainingTotalMs,
    currentSegmentIndex,
    segmentRemainingMs,
    isExpired: false,
  };
}

/**
 * Proportionally allocates essay timer segments across subparts and adjusts the
 * final segment so durations sum strictly to `totalDurationMs`.
 */
export function buildEssaySegments(
  subparts: Array<{ id: string; label: string; marks: number }>,
  totalDurationMs = DEFAULT_ESSAY_DURATION_MS,
): TimerSegment[] {
  const safeTotalMs = Number.isFinite(totalDurationMs)
    ? Math.max(0, Math.round(totalDurationMs))
    : DEFAULT_ESSAY_DURATION_MS;

  if (subparts.length === 0) {
    return [{ id: 'essay', label: 'Full Essay', durationMs: safeTotalMs }];
  }

  const sanitizedMarks = subparts.map((part) =>
    Number.isFinite(part.marks) ? Math.max(0, part.marks) : 0,
  );
  const totalMarks = sanitizedMarks.reduce((sum, m) => sum + m, 0);

  const segments: TimerSegment[] = [];
  let allocatedMs = 0;

  for (let i = 0; i < subparts.length; i += 1) {
    const part = subparts[i];
    if (i === subparts.length - 1) {
      segments.push({
        id: part.id,
        label: part.label,
        durationMs: Math.max(0, safeTotalMs - allocatedMs),
      });
    } else {
      const ratio =
        totalMarks > 0
          ? sanitizedMarks[i] / totalMarks
          : 1 / subparts.length;
      const rawDur = Math.round(ratio * safeTotalMs);
      const boundedDur = Math.min(
        Math.max(0, rawDur),
        Math.max(0, safeTotalMs - allocatedMs),
      );
      allocatedMs += boundedDur;
      segments.push({
        id: part.id,
        label: part.label,
        durationMs: boundedDur,
      });
    }
  }

  return segments;
}

/**
 * Builds a single-segment wall-clock timer configuration for a 4-minute OSCE station.
 */
export function buildOsceSegment(
  stationId: string,
  label: string,
  durationSec = DEFAULT_OSCE_DURATION_SEC,
): TimerSegment[] {
  const safeSec = Number.isFinite(durationSec)
    ? Math.max(0, durationSec)
    : DEFAULT_OSCE_DURATION_SEC;

  return [
    {
      id: stationId,
      label,
      durationMs: Math.round(safeSec * 1000),
    },
  ];
}

/**
 * Formats remaining milliseconds as `MM:SS` using ceil-second rounding,
 * clamping `<= 0` or non-finite values safely to `'00:00'`.
 */
export function formatMmSs(remainingMs: number): string {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
    return '00:00';
  }
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
