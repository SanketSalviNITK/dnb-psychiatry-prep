import { describe, expect, it } from 'vitest';
import { advanceLeitnerCard } from './scheduler';

describe('Leitner 4-box SRS scheduler (scheduler.ts)', () => {
  const nowIso = '2026-12-29T08:00:00.000Z';

  it('advances boxes on good outcome with 1d, 3d, 7d, 21d intervals and caps at Box 4', () => {
    expect(advanceLeitnerCard(1, 'good', nowIso)).toEqual({
      nextBox: 2,
      intervalDays: 3,
      dueAtIso: '2027-01-01T08:00:00.000Z',
    });

    expect(advanceLeitnerCard(2, 'good', nowIso)).toEqual({
      nextBox: 3,
      intervalDays: 7,
      dueAtIso: '2027-01-05T08:00:00.000Z',
    });

    expect(advanceLeitnerCard(3, 'good', nowIso)).toEqual({
      nextBox: 4,
      intervalDays: 21,
      dueAtIso: '2027-01-19T08:00:00.000Z',
    });

    expect(advanceLeitnerCard(4, 'good', nowIso)).toEqual({
      nextBox: 4,
      intervalDays: 21,
      dueAtIso: '2027-01-19T08:00:00.000Z',
    });
  });

  it('resets any box back to Box 1 (1d) on again outcome', () => {
    for (const box of [1, 2, 3, 4] as const) {
      expect(advanceLeitnerCard(box, 'again', nowIso)).toEqual({
        nextBox: 1,
        intervalDays: 1,
        dueAtIso: '2026-12-30T08:00:00.000Z',
      });
    }
  });
});
