import { describe, expect, it } from 'vitest';
import {
  computePyqAnalysis,
  computeSectionMarks,
  type PyqAnalysisInputItem,
  type PyqAttemptSummary,
  type StudyPriorityLevel,
} from './pyq-analysis';

describe('PYQ section marking & analytics (pyq-analysis.ts)', () => {
  it('computes exact section marks per subpart and safely dedupes, ignores unknown IDs, and clamps overflow', () => {
    const subparts = [
      {
        id: 'part-a',
        marks: 3,
        rubricItems: [
          { id: 'a1', marks: 1 },
          { id: 'a2', marks: 1 },
          { id: 'a3', marks: 1 },
        ],
      },
      {
        id: 'part-b',
        marks: 3,
        rubricItems: [
          { id: 'b1', marks: 2 },
          { id: 'b2', marks: 2 }, // intentionally sum > subpart.marks to verify clamping
        ],
      },
      {
        id: 'part-c',
        marks: 4,
        rubricItems: [
          { id: 'c1', marks: 2 },
          { id: 'c2', marks: 2 },
        ],
      },
    ];

    const result = computeSectionMarks(subparts, [
      'a1',
      'a1', // duplicate
      'a2',
      'b1',
      'b2', // 4 -> clamped to 3
      'c1',
      'unknown-id',
    ]);

    expect(result).toEqual({
      sectionScores: {
        'part-a': 2,
        'part-b': 3,
        'part-c': 2,
      },
      totalScore: 7,
      maxScore: 10,
    });
  });

  it('aggregates Paper I-IV metrics, subpart percentages, and priority-ranked revision queue', () => {
    const pyqs: PyqAnalysisInputItem[] = [
      { id: 'p1-1', paper: 'Paper I', topic: 'Limbic Circuitry', frequencyTier: 'high', subpartPattern: '5+5' },
      { id: 'p2-1', paper: 'Paper II', topic: 'Treatment-Resistant Schizophrenia', frequencyTier: 'high', subpartPattern: '3+3+4' },
      { id: 'p2-2', paper: 'Paper II', topic: 'Bipolar Maintenance', frequencyTier: 'medium', subpartPattern: '3+3+4' },
      { id: 'p3-1', paper: 'Paper III', topic: 'BNS Sec 22 & MHCA', frequencyTier: 'high', subpartPattern: '2+4+4' },
      { id: 'p4-1', paper: 'Paper IV', topic: 'Autoimmune Encephalitis', frequencyTier: 'emerging', subpartPattern: '2+8' },
    ];

    const attempts: PyqAttemptSummary[] = [
      { pyqId: 'p1-1', status: 'graded', scoreAwarded: 8, sectionScores: { a: 4, b: 4 } },
      { pyqId: 'p2-1', status: 'graded', scoreAwarded: 5, sectionScores: { a: 2, b: 1, c: 2 } },
      { pyqId: 'p2-2', status: 'draft', scoreAwarded: 0, sectionScores: {} },
    ];

    const priorities: Record<string, StudyPriorityLevel> = {
      'p1-1': 'mastered',
      'p2-1': 'high',
      'p3-1': 'high',
    };

    const summary = computePyqAnalysis(pyqs, attempts, priorities);

    const paper1 = summary.papers.find((p) => p.paper === 'Paper I');
    const paper2 = summary.papers.find((p) => p.paper === 'Paper II');
    const paper3 = summary.papers.find((p) => p.paper === 'Paper III');

    expect(paper1).toEqual({
      paper: 'Paper I',
      totalQuestions: 1,
      attemptedCount: 1,
      avgScoreOutOf10: 8,
      projectedPaperScoreOutOf100: 80,
    });
    expect(paper2).toEqual({
      paper: 'Paper II',
      totalQuestions: 2,
      attemptedCount: 2,
      avgScoreOutOf10: 5,
      projectedPaperScoreOutOf100: 50,
    });
    expect(paper3?.avgScoreOutOf10).toBeNull();
    expect(paper3?.projectedPaperScoreOutOf100).toBeNull();

    expect(summary.projectedTheoryTotalOutOf400).toBe(260);

    const split334 = summary.subpartPatterns.find((s) => s.pattern === '3+3+4');
    expect(split334).toEqual({ pattern: '3+3+4', count: 2, percentage: 40 });

    // Priority queue: 'high' priority items first; unattempted p3-1 before graded p2-1
    expect(summary.priorityQueue[0].id).toBe('p3-1');
    expect(summary.priorityQueue[1].id).toBe('p2-1');
    // 'mastered' item last
    expect(summary.priorityQueue[summary.priorityQueue.length - 1].id).toBe('p1-1');

    // Returns null projectedTheoryTotalOutOf400 when no graded attempts exist
    const emptySummary = computePyqAnalysis(pyqs, [], {});
    expect(emptySummary.projectedTheoryTotalOutOf400).toBeNull();
  });
});
