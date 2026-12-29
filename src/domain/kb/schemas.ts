import { z } from 'zod';

const MARKS_SUM_EPSILON = 1e-6;

export const EditorialMetaSchema = z.object({
  lastVerified: z.string().regex(/^\d{4}-\d{2}$/, 'Must be YYYY-MM'),
  standardRef: z.string().min(4),
  confidenceTier: z.enum([
    'VERIFIED_PRIMARY',
    'VERIFIED_SECONDARY',
    'INFERRED',
    'UNVERIFIED',
  ]),
  reviewStatus: z.enum(['pending_sme_signoff', 'sme_verified']),
  disclaimerKey: z.literal('edu_prep_only'),
  caveatNote: z.string().min(1).optional(),
});
export type EditorialMeta = z.infer<typeof EditorialMetaSchema>;

export const PyqRubricItemSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(4),
  marks: z.number().positive(),
});
export type PyqRubricItem = z.infer<typeof PyqRubricItemSchema>;

export const PyqSubpartSchema = z
  .object({
    id: z.string().min(1),
    label: z.string().min(1),
    prompt: z.string().min(5),
    marks: z.number().int().min(1).max(10),
    suggestedMinutes: z.number().positive(),
    rubricItems: z.array(PyqRubricItemSchema).min(1),
  })
  .refine(
    (s) => {
      const sum = s.rubricItems.reduce((acc, item) => acc + item.marks, 0);
      return Math.abs(sum - s.marks) < MARKS_SUM_EPSILON;
    },
    {
      message: 'PYQ subpart rubricItems marks MUST sum strictly to subpart.marks',
    },
  );
export type PyqSubpart = z.infer<typeof PyqSubpartSchema>;

export const PyqQuestionSchema = z
  .object({
    id: z.string().min(3),
    packVersion: z.number().int().positive(),
    paper: z.enum(['Paper I', 'Paper II', 'Paper III', 'Paper IV']),
    sessionRef: z.string().min(4),
    topic: z.string().min(2),
    title: z.string().min(5),
    frequencyTier: z.enum(['high', 'medium', 'emerging']),
    subpartPattern: z.enum(['5+5', '3+3+4', '2+4+4', '2+8', 'other']),
    totalMarks: z.literal(10),
    summary: z.string().min(10),
    memoryTips: z.array(z.string().min(4)).min(1),
    subparts: z.array(PyqSubpartSchema).min(1),
    digitalEvalDiagramHint: z.string().min(5),
    editorial: EditorialMetaSchema,
  })
  .refine((q) => q.subparts.reduce((sum, s) => sum + s.marks, 0) === 10, {
    message: 'PYQ subpart marks MUST sum to exactly 10',
  })
  .refine(
    (q) => {
      const ids = q.subparts.flatMap((s) => s.rubricItems.map((r) => r.id));
      return new Set(ids).size === ids.length;
    },
    { message: 'PYQ rubric item IDs must be unique within a question' },
  )
  .refine(
    (q) => {
      const ids = q.subparts.map((s) => s.id);
      return new Set(ids).size === ids.length;
    },
    { message: 'PYQ subpart IDs must be unique within a question' },
  );
export type PyqQuestion = z.infer<typeof PyqQuestionSchema>;

export const OsceBucketSchema = z.enum([
  'psychopathology_vignette',
  'rating_scale_psychometry',
  'investigations_monitoring',
  'acute_pharmacology_ect',
  'mhca_ethics_communication',
]);
export type OsceBucket = z.infer<typeof OsceBucketSchema>;

export const OsceStimulusSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('none') }),
  z.object({
    kind: z.literal('lab_panel'),
    title: z.string().min(2),
    rows: z
      .array(
        z.object({
          analyte: z.string().min(1),
          value: z.string().min(1),
          referenceRange: z.string().min(1),
          flag: z.enum(['high', 'low', 'critical']).optional(),
        }),
      )
      .min(1),
  }),
  z.object({
    kind: z.literal('scale_excerpt'),
    scaleName: z.string().min(2),
    items: z
      .array(
        z.object({
          label: z.string().min(1),
          scoreOrFinding: z.string().min(1),
        }),
      )
      .min(1),
  }),
  z.object({
    kind: z.literal('schematic'),
    schematicId: z.enum([
      'clozapine_anc',
      'ect_setup',
      'lithium_range',
      'mhca_admission',
      'neuro_pathway',
    ]),
    caption: z.string().min(4),
    attribution: z.string().min(4),
  }),
]);
export type OsceStimulus = z.infer<typeof OsceStimulusSchema>;

export const OsceRubricItemSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().min(1).max(5),
  criterion: z.string().min(5),
  examinerAnchor: z.string().min(5),
  marks: z.literal(1),
  isCriticalSafetyPoint: z.boolean().optional(),
});
export type OsceRubricItem = z.infer<typeof OsceRubricItemSchema>;

export const OsceStationSchema = z
  .object({
    id: z.string().min(3),
    packVersion: z.number().int().positive(),
    title: z.string().min(3),
    bucket: OsceBucketSchema,
    durationSec: z.literal(240),
    candidateStem: z.string().min(15),
    taskInstructions: z.array(z.string().min(5)).min(1),
    stimulus: OsceStimulusSchema,
    rubricItems: z
      .array(OsceRubricItemSchema)
      .length(5, 'Each OSCE station MUST have exactly 5 rubric items (5 x 1 mark)'),
    summary: z.string().min(10),
    memoryTips: z.array(z.string().min(4)).min(1),
    modelTakeaway: z.string().min(5),
    editorial: EditorialMetaSchema,
  })
  .refine(
    (s) => {
      const orders = [...s.rubricItems.map((r) => r.order)].sort((a, b) => a - b);
      return orders.every((val, idx) => val === idx + 1);
    },
    { message: 'OSCE rubric items MUST have unique orders 1 through 5' },
  )
  .refine(
    (s) => new Set(s.rubricItems.map((r) => r.id)).size === s.rubricItems.length,
    { message: 'OSCE rubric item IDs must be unique within a station' },
  );
export type OsceStation = z.infer<typeof OsceStationSchema>;

export const StatuteCitationSchema = z.object({
  act: z.string().min(2),
  sections: z.array(z.string().min(1)).min(1),
  summary: z.string().min(8),
});
export type StatuteCitation = z.infer<typeof StatuteCitationSchema>;

export const StatuteCrosswalkSchema = z.object({
  id: z.string().min(3),
  kind: z.literal('statute_crosswalk'),
  packVersion: z.number().int().positive(),
  domain: z.enum([
    'insanity_defense',
    'attempted_suicide',
    'fitness_to_stand_trial',
    'expert_witness',
    'witness_competency',
    'capacity_admission',
    'disability_certification',
    'substance_child_protection',
  ]),
  title: z.string().min(3),
  currentStatute: StatuteCitationSchema,
  legacyEquivalent: StatuteCitationSchema.optional(),
  summary: z.string().min(10),
  examPrinciple: z.string().min(10),
  vivaBullets: z.array(z.string().min(4)).min(1),
  commonPitfalls: z.array(z.string().min(4)).min(1),
  memoryTips: z.array(z.string().min(4)).min(1),
  searchTokens: z.array(z.string().min(1)).min(1),
  editorial: EditorialMetaSchema,
});
export type StatuteCrosswalkCard = z.infer<typeof StatuteCrosswalkSchema>;

export const MhcaDecisionNoteSchema = z.object({
  question: z.string().min(4),
  ifYes: z.string().min(2),
  ifNo: z.string().min(2),
});

export const MhcaFlowStepSchema = z.object({
  stepNumber: z.number().int().positive(),
  title: z.string().min(2),
  statuteRef: z.string().min(2),
  requirement: z.string().min(8),
  timelineOrLimit: z.string().min(1).optional(),
  decisionNote: MhcaDecisionNoteSchema.optional(),
});

export const MhcaFlowSchema = z.object({
  id: z.string().min(3),
  kind: z.literal('mhca_workflow'),
  packVersion: z.number().int().positive(),
  title: z.string().min(3),
  statuteRef: z.string().min(3),
  triggerScenario: z.string().min(10),
  summary: z.string().min(10),
  steps: z.array(MhcaFlowStepSchema).min(1),
  prohibitedActions: z.array(z.string().min(4)).min(1).optional(),
  memoryTips: z.array(z.string().min(4)).min(1),
  searchTokens: z.array(z.string().min(1)).min(1),
  editorial: EditorialMetaSchema,
});
export type MhcaFlowCard = z.infer<typeof MhcaFlowSchema>;

export const IpsCpgSchema = z.object({
  id: z.string().min(3),
  kind: z.literal('ips_cpg_brief'),
  packVersion: z.number().int().positive(),
  title: z.string().min(3),
  condition: z.string().min(2),
  guidelineYear: z.number().int().min(2000).max(2035),
  summary: z.string().min(10),
  firstLineSummary: z.array(z.string().min(4)).min(1),
  monitoringThresholds: z
    .array(
      z.object({
        parameter: z.string().min(2),
        threshold: z.string().min(1),
        action: z.string().min(4),
      }),
    )
    .min(1),
  specialPopulations: z.array(z.string().min(4)).min(1),
  memoryTips: z.array(z.string().min(4)).min(1),
  searchTokens: z.array(z.string().min(1)).min(1),
  editorial: EditorialMetaSchema,
});
export type IpsCpgBrief = z.infer<typeof IpsCpgSchema>;

export const LegalCardSchema = z.discriminatedUnion('kind', [
  StatuteCrosswalkSchema,
  MhcaFlowSchema,
  IpsCpgSchema,
]);
export type LegalCard = z.infer<typeof LegalCardSchema>;

export const WardCardSchema = z.object({
  id: z.string().min(3),
  packVersion: z.number().int().positive(),
  category: z.enum(['psychopharm_emergency', 'rating_scale', 'nosology_diff']),
  title: z.string().min(3),
  subtitle: z.string().min(4),
  summary: z.string().min(10),
  keyRows: z
    .array(
      z.object({
        label: z.string().min(1),
        value: z.string().min(1),
        tone: z.enum(['normal', 'calm', 'caution', 'critical']).optional(),
      }),
    )
    .min(1),
  clinicalPearls: z.array(z.string().min(4)).min(1),
  memoryTips: z.array(z.string().min(4)).min(1),
  searchTokens: z.array(z.string().min(1)).min(1),
  editorial: EditorialMetaSchema,
});
export type WardCard = z.infer<typeof WardCardSchema>;

export const VideoCategorySchema = z.enum([
  'law_forensic',
  'neurobiology_mse',
  'psychopharm_disorders',
  'emergencies',
  'therapy_ect',
]);
export type VideoCategory = z.infer<typeof VideoCategorySchema>;

export const VideoQuizQuestionSchema = z.object({
  id: z.string().min(1),
  prompt: z.string().min(8),
  options: z.array(z.string().min(1)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(10),
});
export type VideoQuizQuestion = z.infer<typeof VideoQuizQuestionSchema>;

export const VideoLessonSchema = z
  .object({
    id: z.string().min(3),
    packVersion: z.number().int().positive(),
    youtubeId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{11}$/, 'Must be an 11-character YouTube video ID'),
    title: z.string().min(5),
    channel: z.string().min(2),
    category: VideoCategorySchema,
    durationHint: z.string().min(2),
    summary: z.string().min(10),
    keyTakeaways: z.array(z.string().min(5)).min(2),
    linkedEntityIds: z.array(z.string().min(3)).min(1),
    quiz: z
      .array(VideoQuizQuestionSchema)
      .length(3, 'Each video lesson MUST have exactly 3 post-watch questions'),
    editorial: EditorialMetaSchema,
  })
  .refine(
    (v) => new Set(v.quiz.map((q) => q.id)).size === v.quiz.length,
    { message: 'Video quiz question IDs must be unique within a video lesson' },
  )
  .refine(
    (v) => new Set(v.linkedEntityIds).size === v.linkedEntityIds.length,
    { message: 'Video linkedEntityIds must be unique within a video lesson' },
  );
export type VideoLesson = z.infer<typeof VideoLessonSchema>;

export const KbManifestSchema = z.object({
  kbVersion: z.number().int().positive(),
  publishedAt: z.string().regex(/^\d{4}-\d{2}$/, 'Must be YYYY-MM'),
  counts: z.object({
    pyqs: z.number().int().nonnegative(),
    osceStations: z.number().int().nonnegative(),
    statuteCards: z.number().int().nonnegative(),
    mhcaFlows: z.number().int().nonnegative(),
    ipsCpgs: z.number().int().nonnegative(),
    wardCards: z.number().int().nonnegative(),
    videoLessons: z.number().int().nonnegative(),
  }),
});
export type KbManifest = z.infer<typeof KbManifestSchema>;

const SyncEnvelopeSchema = z.object({
  id: z.string().min(1),
  schemaVersion: z.literal(1),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  deletedAt: z.string().nullable(),
  syncStatus: z.enum(['local', 'pending', 'synced', 'conflict']),
  serverVersion: z.number().int().nonnegative(),
  deviceId: z.string().min(1),
});

export const UserProfileBackupSchema = SyncEnvelopeSchema.extend({
  track: z.enum(['3yr_primary', '2yr_pdcet', 'practical_repeater']),
  joiningDateIso: z.string().nullable(),
  targetSession: z.enum(['June', 'December']).nullable(),
  themePreference: z.enum(['system', 'light', 'dark']),
});

export const PyqAttemptBackupSchema = SyncEnvelopeSchema.extend({
  pyqId: z.string().min(1),
  status: z.enum(['draft', 'graded']),
  subpartDrafts: z.record(z.string(), z.string()),
  checkedRubricIds: z.array(z.string()),
  sectionScores: z.record(z.string(), z.number().nonnegative()),
  scoreAwarded: z.number().min(0).max(10),
  elapsedSec: z.number().nonnegative(),
});

export const OsceStationAttemptBackupSchema = z.object({
  stationId: z.string().min(1),
  checkedRubricIds: z.array(z.string()),
  scoreAwarded: z.number().min(0).max(5),
  elapsedSec: z.number().nonnegative().optional(),
  expired: z.boolean().optional(),
  completedAt: z.string().optional(),
});

export const OsceSessionBackupSchema = SyncEnvelopeSchema.extend({
  mode: z.enum(['sprint_1', 'mini_circuit_5', 'full_circuit_20']),
  stationIds: z.array(z.string()),
  currentIndex: z.number().int().nonnegative(),
  status: z.enum(['in_progress', 'completed', 'abandoned']),
  attemptsByStationId: z.record(z.string(), OsceStationAttemptBackupSchema),
  totalScore: z.number().nonnegative(),
  maxScore: z.number().nonnegative(),
});

export const WardCardStateBackupSchema = SyncEnvelopeSchema.extend({
  cardId: z.string().min(1),
  bookmarkedFlag: z.union([z.literal(0), z.literal(1)]),
  leitnerBox: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  dueAtIso: z.string().nullable(),
  lastReviewedAt: z.string().nullable(),
});

const IdeasDomainScoreSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);

export const IdeasAssessmentBackupSchema = SyncEnvelopeSchema.extend({
  caseLabel: z.string().min(1),
  input: z.object({
    selfCare: IdeasDomainScoreSchema,
    interpersonalActivities: IdeasDomainScoreSchema,
    communicationUnderstanding: IdeasDomainScoreSchema,
    work: IdeasDomainScoreSchema,
    durationBand: z.enum(['lt_2y', '2_to_5y', '6_to_10y', 'gt_10y']),
  }),
  result: z.object({
    domainSum: z.number().int().min(0).max(16),
    doiWeight: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    globalScore: z.number().int().min(0).max(20),
    severity: z.enum([
      'no_disability',
      'mild',
      'moderate',
      'severe',
      'profound',
    ]),
    percentBandLabel: z.string().min(1),
    meetsRpwdBenchmark: z.boolean(),
  }),
});

export const StudyHighlightBackupSchema = z.object({
  id: z.string().min(1),
  blockKey: z.string().min(1),
  snippet: z.string().min(1),
  color: z.enum(['sage', 'amber', 'lavender']),
  createdAt: z.string().min(1),
});

export const StudyAnnotationBackupSchema = SyncEnvelopeSchema.extend({
  entityType: z.enum(['pyq', 'osce', 'statute', 'mhca', 'cpg', 'ward']),
  entityId: z.string().min(1),
  priority: z.enum(['none', 'high', 'medium', 'low', 'mastered']),
  highlights: z.array(StudyHighlightBackupSchema),
  personalTips: z.array(z.string()),
});

export const VideoProgressBackupSchema = SyncEnvelopeSchema.extend({
  videoId: z.string().min(1),
  watchedFlag: z.union([z.literal(0), z.literal(1)]),
  watchedAt: z.string().nullable(),
  quizAttemptsCount: z.number().int().nonnegative(),
  lastQuizAnswers: z.record(z.string(), z.number().int().min(0).max(3)),
  bestScore: z.number().int().nonnegative(),
  lastScore: z.number().int().nonnegative(),
  totalQuestions: z.number().int().nonnegative(),
  quizPassedFlag: z.union([z.literal(0), z.literal(1)]),
  lastQuizAt: z.string().nullable(),
});

export const CustomVideoBackupSchema = SyncEnvelopeSchema.extend({
  entityKey: z.string().min(1),
  youtubeId: z
    .string()
    .regex(/^[A-Za-z0-9_-]{11}$/, 'Must be an 11-character YouTube video ID'),
  title: z.string().min(1),
  watchedFlag: z.union([z.literal(0), z.literal(1)]),
  watchedAt: z.string().nullable(),
  reflectionNote: z.string().nullable(),
});

export const UserBackupSnapshotSchema = z.object({
  backupSchemaVersion: z.literal(1),
  exportedAt: z.string().min(10),
  profile: UserProfileBackupSchema.nullable(),
  pyqAttempts: z.array(PyqAttemptBackupSchema),
  osceSessions: z.array(OsceSessionBackupSchema),
  wardCardStates: z.array(WardCardStateBackupSchema),
  ideasAssessments: z.array(IdeasAssessmentBackupSchema),
  studyAnnotations: z.array(StudyAnnotationBackupSchema),
  videoProgress: z.array(VideoProgressBackupSchema).optional().default([]),
  customVideos: z.array(CustomVideoBackupSchema).optional().default([]),
});
export type UserBackupSnapshot = z.infer<typeof UserBackupSnapshotSchema>;

export interface KbBundle {
  manifest: KbManifest;
  pyqs: PyqQuestion[];
  osceStations: OsceStation[];
  statuteCards: StatuteCrosswalkCard[];
  mhcaFlows: MhcaFlowCard[];
  ipsCpgs: IpsCpgBrief[];
  wardCards: WardCard[];
  videos: VideoLesson[];
}
