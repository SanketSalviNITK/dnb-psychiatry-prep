export type PyqPaper = 'Paper I' | 'Paper II' | 'Paper III' | 'Paper IV';

export type PyqFrequencyTier = 'high' | 'medium' | 'emerging';

export type PyqSubpartPattern = '5+5' | '3+3+4' | '2+4+4' | '2+8' | 'other';

export type StudyPriorityLevel =
  | 'none'
  | 'high'
  | 'medium'
  | 'low'
  | 'mastered';

export interface PyqAnalysisInputItem {
  id: string;
  paper: PyqPaper;
  topic: string;
  frequencyTier: PyqFrequencyTier;
  subpartPattern: PyqSubpartPattern;
}

export interface PyqAttemptSummary {
  pyqId: string;
  status: 'draft' | 'graded';
  scoreAwarded: number;
  sectionScores: Record<string, number>;
}

export interface PaperAnalysisSummary {
  paper: PyqPaper;
  totalQuestions: number;
  attemptedCount: number;
  avgScoreOutOf10: number | null;
  projectedPaperScoreOutOf100: number | null;
}

export interface SubpartPatternBreakdown {
  pattern: PyqSubpartPattern;
  count: number;
  percentage: number;
}

export interface PyqPriorityQueueItem {
  id: string;
  paper: PyqPaper;
  topic: string;
  frequencyTier: PyqFrequencyTier;
  subpartPattern: PyqSubpartPattern;
  priority: StudyPriorityLevel;
  latestScore: number | null;
  status: 'unattempted' | 'draft' | 'graded';
}

export interface PyqAnalysisSummary {
  papers: PaperAnalysisSummary[];
  projectedTheoryTotalOutOf400: number | null;
  subpartPatterns: SubpartPatternBreakdown[];
  priorityQueue: PyqPriorityQueueItem[];
}

const PAPERS_ORDER: PyqPaper[] = [
  'Paper I',
  'Paper II',
  'Paper III',
  'Paper IV',
];

const PATTERNS_ORDER: PyqSubpartPattern[] = [
  '5+5',
  '3+3+4',
  '2+4+4',
  '2+8',
  'other',
];

const PRIORITY_RANK: Record<StudyPriorityLevel, number> = {
  high: 0,
  medium: 1,
  none: 2,
  low: 3,
  mastered: 4,
};

const FREQUENCY_RANK: Record<PyqFrequencyTier, number> = {
  high: 0,
  medium: 1,
  emerging: 2,
};

/**
 * Computes exact section-wise marks for a PYQ essay from checked rubric item IDs.
 * Deduplicates IDs, ignores unknown IDs, and clamps each section to `[0, subpart.marks]`.
 */
export function computeSectionMarks(
  subparts: Array<{
    id: string;
    marks: number;
    rubricItems: Array<{ id: string; marks: number }>;
  }>,
  checkedIds: string[],
): {
  sectionScores: Record<string, number>;
  totalScore: number;
  maxScore: number;
} {
  const checkedSet = new Set(checkedIds);
  const sectionScores: Record<string, number> = {};
  let totalScore = 0;
  let maxScore = 0;

  for (const subpart of subparts) {
    const safeSubpartMax = Number.isFinite(subpart.marks)
      ? Math.max(0, subpart.marks)
      : 0;
    let rawSectionScore = 0;
    for (const item of subpart.rubricItems) {
      if (checkedSet.has(item.id) && Number.isFinite(item.marks)) {
        rawSectionScore += Math.max(0, item.marks);
      }
    }
    const clampedScore = Math.min(safeSubpartMax, rawSectionScore);
    sectionScores[subpart.id] = clampedScore;
    totalScore += clampedScore;
    maxScore += safeSubpartMax;
  }

  return { sectionScores, totalScore, maxScore };
}

/**
 * Aggregates cross-paper NBEMS PYQ analytics, subpart pattern distribution,
 * projected 400-mark theory readiness, and a ranked revision priority queue.
 */
export function computePyqAnalysis(
  pyqs: PyqAnalysisInputItem[],
  attempts: PyqAttemptSummary[],
  priorityByPyqId: Record<string, StudyPriorityLevel>,
): PyqAnalysisSummary {
  const attemptedPyqIds = new Set<string>();
  const latestGradedByPyqId = new Map<string, PyqAttemptSummary>();

  for (const attempt of attempts) {
    attemptedPyqIds.add(attempt.pyqId);
    if (attempt.status === 'graded') {
      latestGradedByPyqId.set(attempt.pyqId, attempt);
    }
  }

  const papers: PaperAnalysisSummary[] = PAPERS_ORDER.map((paper) => {
    const paperItems = pyqs.filter((q) => q.paper === paper);
    const totalQuestions = paperItems.length;
    const attemptedCount = paperItems.filter((q) =>
      attemptedPyqIds.has(q.id),
    ).length;

    const gradedScores: number[] = [];
    for (const q of paperItems) {
      const graded = latestGradedByPyqId.get(q.id);
      if (graded && Number.isFinite(graded.scoreAwarded)) {
        gradedScores.push(Math.max(0, Math.min(10, graded.scoreAwarded)));
      }
    }

    if (gradedScores.length === 0) {
      return {
        paper,
        totalQuestions,
        attemptedCount,
        avgScoreOutOf10: null,
        projectedPaperScoreOutOf100: null,
      };
    }

    const avg =
      gradedScores.reduce((sum, val) => sum + val, 0) / gradedScores.length;
    const avgScoreOutOf10 = Math.round(avg * 100) / 100;
    const projectedPaperScoreOutOf100 = Math.round(avg * 10 * 10) / 10;

    return {
      paper,
      totalQuestions,
      attemptedCount,
      avgScoreOutOf10,
      projectedPaperScoreOutOf100,
    };
  });

  const gradedPapers = papers.filter(
    (p): p is PaperAnalysisSummary & { projectedPaperScoreOutOf100: number } =>
      p.projectedPaperScoreOutOf100 !== null,
  );
  const projectedTheoryTotalOutOf400 =
    gradedPapers.length === 0
      ? null
      : Math.round(
          (gradedPapers.reduce(
            (sum, p) => sum + p.projectedPaperScoreOutOf100,
            0,
          ) /
            gradedPapers.length) *
            4 *
            10,
        ) / 10;

  const patternCounts = new Map<PyqSubpartPattern, number>();
  for (const pattern of PATTERNS_ORDER) {
    patternCounts.set(pattern, 0);
  }
  for (const q of pyqs) {
    patternCounts.set(q.subpartPattern, (patternCounts.get(q.subpartPattern) ?? 0) + 1);
  }

  const totalPyqs = pyqs.length;
  const subpartPatterns: SubpartPatternBreakdown[] = PATTERNS_ORDER.map(
    (pattern) => {
      const count = patternCounts.get(pattern) ?? 0;
      const percentage =
        totalPyqs === 0 ? 0 : Math.round((count / totalPyqs) * 1000) / 10;
      return { pattern, count, percentage };
    },
  );

  const priorityQueue: PyqPriorityQueueItem[] = pyqs
    .map((q) => {
      const priority: StudyPriorityLevel = priorityByPyqId[q.id] ?? 'none';
      const graded = latestGradedByPyqId.get(q.id);
      const status: PyqPriorityQueueItem['status'] = graded
        ? 'graded'
        : attemptedPyqIds.has(q.id)
          ? 'draft'
          : 'unattempted';
      const latestScore = graded ? graded.scoreAwarded : null;
      return {
        id: q.id,
        paper: q.paper,
        topic: q.topic,
        frequencyTier: q.frequencyTier,
        subpartPattern: q.subpartPattern,
        priority,
        latestScore,
        status,
      };
    })
    .sort((a, b) => {
      const prioDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (prioDiff !== 0) return prioDiff;

      const freqDiff =
        FREQUENCY_RANK[a.frequencyTier] - FREQUENCY_RANK[b.frequencyTier];
      if (freqDiff !== 0) return freqDiff;

      const aGraded = a.status === 'graded' ? 1 : 0;
      const bGraded = b.status === 'graded' ? 1 : 0;
      if (aGraded !== bGraded) return aGraded - bGraded;

      if (a.latestScore !== null && b.latestScore !== null) {
        const scoreDiff = a.latestScore - b.latestScore;
        if (scoreDiff !== 0) return scoreDiff;
      }

      return a.id.localeCompare(b.id);
    });

  return {
    papers,
    projectedTheoryTotalOutOf400,
    subpartPatterns,
    priorityQueue,
  };
}
