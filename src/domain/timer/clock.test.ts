import { describe, expect, it } from 'vitest';
import {
  buildEssaySegments,
  buildOsceSegment,
  computeTimerSnapshot,
  formatMmSs,
  type PersistedTimerAnchor,
} from './clock';

describe('wall-clock timer (clock.ts)', () => {
  it('returns idle state with full duration when startedAtMs is null', () => {
    const segments = buildEssaySegments([
      { id: 'a', label: 'Part A', marks: 5 },
      { id: 'b', label: 'Part B', marks: 5 },
    ]);
    const anchor: PersistedTimerAnchor = {
      sessionId: 'pyq-1',
      kind: 'essay_18m',
      startedAtMs: null,
      pausedAtMs: null,
      accumulatedPauseMs: 0,
      segments,
    };

    const snap = computeTimerSnapshot(anchor, 1_000_000);
    expect(snap).toEqual({
      status: 'idle',
      elapsedMs: 0,
      remainingTotalMs: 1_080_000,
      currentSegmentIndex: 0,
      segmentRemainingMs: 540_000,
      isExpired: false,
    });
  });

  it('allocates proportional 18-minute essay segments and adjusts final segment for rounding', () => {
    const segs334 = buildEssaySegments([
      { id: 'a', label: 'Part A', marks: 3 },
      { id: 'b', label: 'Part B', marks: 3 },
      { id: 'c', label: 'Part C', marks: 4 },
    ]);
    expect(segs334.map((s) => s.durationMs)).toEqual([324_000, 324_000, 432_000]);

    const segsUneven = buildEssaySegments(
      [
        { id: 'a', label: 'Part A', marks: 1 },
        { id: 'b', label: 'Part B', marks: 1 },
        { id: 'c', label: 'Part C', marks: 1 },
      ],
      1_000,
    );
    expect(segsUneven.reduce((sum, s) => sum + s.durationMs, 0)).toBe(1_000);
  });

  it('handles pause and resume with accumulatedPauseMs accurately', () => {
    const segments = buildOsceSegment('st-1', 'Lithium Toxicity');
    expect(segments).toEqual([
      { id: 'st-1', label: 'Lithium Toxicity', durationMs: 240_000 },
    ]);

    const pausedAnchor: PersistedTimerAnchor = {
      sessionId: 'osce-1',
      kind: 'osce_4m',
      startedAtMs: 100_000,
      pausedAtMs: 160_000,
      accumulatedPauseMs: 10_000,
      segments,
    };

    const pausedSnap = computeTimerSnapshot(pausedAnchor, 500_000);
    expect(pausedSnap).toEqual({
      status: 'paused',
      elapsedMs: 50_000,
      remainingTotalMs: 190_000,
      currentSegmentIndex: 0,
      segmentRemainingMs: 190_000,
      isExpired: false,
    });

    const resumedAnchor: PersistedTimerAnchor = {
      sessionId: 'osce-1',
      kind: 'osce_4m',
      startedAtMs: 100_000,
      pausedAtMs: null,
      accumulatedPauseMs: 50_000,
      segments,
    };
    const runningSnap = computeTimerSnapshot(resumedAnchor, 200_000);
    expect(runningSnap).toEqual({
      status: 'running',
      elapsedMs: 50_000,
      remainingTotalMs: 190_000,
      currentSegmentIndex: 0,
      segmentRemainingMs: 190_000,
      isExpired: false,
    });
  });

  it('advances across 18-min essay multi-segments on +8 min phone sleep jump (3+3+4)', () => {
    const segments = buildEssaySegments([
      { id: 'a', label: 'Part A', marks: 3 },
      { id: 'b', label: 'Part B', marks: 3 },
      { id: 'c', label: 'Part C', marks: 4 },
    ]);
    const startedAtMs = 1_000_000;
    const anchor: PersistedTimerAnchor = {
      sessionId: 'pyq-334',
      kind: 'essay_18m',
      startedAtMs,
      pausedAtMs: null,
      accumulatedPauseMs: 0,
      segments,
    };

    const eightMinLater = startedAtMs + 8 * 60_000;
    const snap = computeTimerSnapshot(anchor, eightMinLater);
    expect(snap.status).toBe('running');
    expect(snap.isExpired).toBe(false);
    expect(snap.elapsedMs).toBe(480_000);
    expect(snap.remainingTotalMs).toBe(600_000);
    expect(snap.currentSegmentIndex).toBe(1);
    expect(snap.segmentRemainingMs).toBe(168_000);
  });

  it('marks 4-min OSCE station expired on +6 min sleep jump', () => {
    const segments = buildOsceSegment('st-2', 'Clozapine ANC');
    const startedAtMs = 2_000_000;
    const anchor: PersistedTimerAnchor = {
      sessionId: 'osce-run-1',
      kind: 'osce_4m',
      startedAtMs,
      pausedAtMs: null,
      accumulatedPauseMs: 0,
      segments,
    };

    const snap = computeTimerSnapshot(anchor, startedAtMs + 6 * 60_000);
    expect(snap.status).toBe('expired');
    expect(snap.isExpired).toBe(true);
    expect(snap.remainingTotalMs).toBe(0);
    expect(snap.segmentRemainingMs).toBe(0);
    expect(formatMmSs(snap.remainingTotalMs)).toBe('00:00');
  });

  it('clamps elapsedMs >= 0 under negative device clock skew (nowMs < startedAtMs) without NaN', () => {
    const segments = buildOsceSegment('st-skew', 'Clock Skew Test');
    const startedAtMs = 5_000_000;
    const anchor: PersistedTimerAnchor = {
      sessionId: 'osce-skew',
      kind: 'osce_4m',
      startedAtMs,
      pausedAtMs: null,
      accumulatedPauseMs: 0,
      segments,
    };

    const snap = computeTimerSnapshot(anchor, startedAtMs - 15_000);
    expect(snap.status).toBe('running');
    expect(snap.elapsedMs).toBe(0);
    expect(Number.isNaN(snap.elapsedMs)).toBe(false);
    expect(snap.remainingTotalMs).toBe(240_000);
    expect(snap.segmentRemainingMs).toBe(240_000);
    expect(snap.isExpired).toBe(false);
    expect(formatMmSs(snap.remainingTotalMs)).toBe('04:00');
  });

  it('formats remaining milliseconds safely with ceil rounding and clamps <=0 or non-finite to 00:00', () => {
    expect(formatMmSs(1_080_000)).toBe('18:00');
    expect(formatMmSs(1_001)).toBe('00:02');
    expect(formatMmSs(1)).toBe('00:01');
    expect(formatMmSs(0)).toBe('00:00');
    expect(formatMmSs(-5_000)).toBe('00:00');
    expect(formatMmSs(Number.NaN)).toBe('00:00');
    expect(formatMmSs(Number.POSITIVE_INFINITY)).toBe('00:00');
  });
});
