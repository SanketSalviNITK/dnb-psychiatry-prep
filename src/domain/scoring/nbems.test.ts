import { describe, expect, it } from 'vitest';
import {
  computeTrackMilestones,
  evaluatePracticalScore,
  evaluateTheoryAggregate,
} from './nbems';

describe('NBEMS scoring & track milestones (nbems.ts)', () => {
  it('evaluates theory 400-mark aggregate at 200/400 pass boundary', () => {
    expect(evaluateTheoryAggregate([50, 50, 50, 49])).toEqual({
      total: 199,
      max: 400,
      percent: 49.75,
      passedAggregate: false,
    });

    expect(evaluateTheoryAggregate([50, 50, 50, 50])).toEqual({
      total: 200,
      max: 400,
      percent: 50,
      passedAggregate: true,
    });
  });

  it('evaluates practical 300-mark score at 150/300 with zero grace', () => {
    const fail = evaluatePracticalScore(149, 300);
    expect(fail.score).toBe(149);
    expect(fail.max).toBe(300);
    expect(fail.passed).toBe(false);

    const pass = evaluatePracticalScore(150, 300);
    expect(pass).toEqual({
      score: 150,
      max: 300,
      percent: 50,
      passed: true,
    });
  });

  it('computes 3-year primary milestones (+180d protocol, Year-2 FAT, +26m/+27m thesis)', () => {
    const milestones = computeTrackMilestones('3yr_primary', '2025-07-01', '2025-08-01');
    const protocol = milestones.find((m) => m.id === 'thesis_protocol');
    const fat = milestones.find((m) => m.id === 'external_fat_yr2');
    const thesis = milestones.find((m) => m.id === 'full_thesis');

    expect(protocol).toBeDefined();
    expect(protocol?.dueDateIso).toBe('2025-12-28');
    expect(protocol?.daysRemaining).toBe(149);
    expect(protocol?.status).toBe('upcoming');

    expect(fat).toBeDefined();
    expect(fat?.title).toMatch(/FAT/i);

    expect(thesis).toBeDefined();
    expect(thesis?.dueDateIso).toBe('2027-09-01');
    expect(thesis?.subtitle).toContain('27');
    expect(thesis?.status).toBe('upcoming');
  });

  it('computes 2-year PDCET milestones (+90d protocol, Year-1 FAT, +15m/+16m thesis)', () => {
    const milestones = computeTrackMilestones('2yr_pdcet', '2025-07-01', '2025-08-01');
    const protocol = milestones.find((m) => m.id === 'thesis_protocol');
    const fat = milestones.find((m) => m.id === 'external_fat_yr1');
    const thesis = milestones.find((m) => m.id === 'full_thesis');

    expect(protocol?.dueDateIso).toBe('2025-09-29');
    expect(protocol?.daysRemaining).toBe(59);
    expect(protocol?.status).toBe('upcoming');

    expect(fat).toBeDefined();
    expect(fat?.title).toMatch(/FAT/i);

    expect(thesis?.dueDateIso).toBe('2026-10-01');
    expect(thesis?.subtitle).toContain('16');
  });

  it('handles practical_repeater with null date and degrades invalid date strings safely without NaN', () => {
    const repeater = computeTrackMilestones('practical_repeater', null);
    expect(repeater).toHaveLength(1);
    expect(repeater[0].dueDateIso).toBeNull();
    expect(repeater[0].daysRemaining).toBeNull();
    expect(repeater[0].status).toBe('info');
    expect(repeater[0].subtitle).toContain('150/300');

    const invalidDateMilestones = computeTrackMilestones('3yr_primary', 'not-a-date', '2025-08-01');
    expect(invalidDateMilestones.length).toBeGreaterThan(0);
    for (const m of invalidDateMilestones) {
      expect(m.dueDateIso).toBeNull();
      expect(m.daysRemaining).toBeNull();
      expect(m.status).toBe('info');
    }
  });
});
