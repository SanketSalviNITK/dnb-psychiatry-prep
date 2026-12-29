import { describe, expect, it } from 'vitest';
import {
  EditorialMetaSchema,
  IpsCpgSchema,
  KbManifestSchema,
  LegalCardSchema,
  MhcaFlowSchema,
  OsceStationSchema,
  PyqQuestionSchema,
  StatuteCrosswalkSchema,
  UserBackupSnapshotSchema,
  VideoLessonSchema,
  WardCardSchema,
} from './schemas';

const validEditorial = {
  lastVerified: '2026-12',
  standardRef: 'NBEMS DNB Psychiatry Blueprint',
  confidenceTier: 'VERIFIED_SECONDARY' as const,
  reviewStatus: 'pending_sme_signoff' as const,
  disclaimerKey: 'edu_prep_only' as const,
};

const validPyq = {
  id: 'pyq-p1-01',
  packVersion: 1,
  paper: 'Paper I' as const,
  sessionRef: 'Representative NBEMS-pattern prompt (Paper I)',
  topic: 'Neurobiology of Schizophrenia',
  title: 'Dopamine and Glutamate Hypotheses of Schizophrenia',
  frequencyTier: 'high' as const,
  subpartPattern: '5+5' as const,
  totalMarks: 10 as const,
  summary:
    'Synthesizes mesolimbic, mesocortical, nigrostriatal, and tuberoinfundibular pathways with NMDA hypofunction.',
  memoryTips: [
    'Mesolimbic excess drives positive symptoms; mesocortical deficit drives negative symptoms.',
    'Ketamine models NMDA hypofunction on GABAergic interneurons.',
  ],
  subparts: [
    {
      id: 'a',
      label: 'Part A',
      prompt: 'Outline the revised dopamine hypothesis with receptor targets.',
      marks: 5,
      suggestedMinutes: 9,
      rubricItems: [
        { id: 'a1', text: 'Four classic dopamine pathways and symptom links', marks: 2 },
        { id: 'a2', text: 'Presynaptic striatal dopamine synthesis elevation', marks: 1.5 },
        { id: 'a3', text: 'D2 receptor occupancy window and side-effect link', marks: 1.5 },
      ],
    },
    {
      id: 'b',
      label: 'Part B',
      prompt: 'Explain the glutamate NMDA hypofunction model.',
      marks: 5,
      suggestedMinutes: 9,
      rubricItems: [
        { id: 'b1', text: 'Parvalbumin GABA interneuron disinhibition cascade', marks: 2 },
        { id: 'b2', text: 'Links to negative and cognitive symptom domains', marks: 1.5 },
        { id: 'b3', text: 'Pharmacological challenge evidence (ketamine/PCP)', marks: 1.5 },
      ],
    },
  ],
  digitalEvalDiagramHint:
    'Draw a clean boxed two-column pathway table comparing D2 pathways and NMDA cortical-brainstem loops.',
  editorial: validEditorial,
};

const validOsce = {
  id: 'osce-inv-01',
  packVersion: 1,
  title: 'Clozapine Neutropenia Monitoring',
  bucket: 'investigations_monitoring' as const,
  durationSec: 240 as const,
  candidateStem:
    'A 28-year-old man on clozapine 300 mg/day for 10 weeks presents for routine blood monitoring.',
  taskInstructions: [
    'Interpret the CBC report accurately.',
    'State the immediate medication action and follow-up schedule.',
  ],
  stimulus: {
    kind: 'lab_panel' as const,
    title: 'Week 10 Clozapine CBC',
    rows: [
      { analyte: 'WBC', value: '3,100 /uL', referenceRange: '4,000–11,000 /uL', flag: 'low' as const },
      { analyte: 'ANC', value: '1,150 /uL', referenceRange: '>=1,500 /uL', flag: 'critical' as const },
    ],
  },
  rubricItems: [
    {
      id: 'r1',
      order: 1,
      criterion: 'Identifies moderate neutropenia (ANC 1,000–1,499 /uL)',
      examinerAnchor: 'States ANC 1,150 /uL falls in the amber/moderate neutropenia zone',
      marks: 1 as const,
      isCriticalSafetyPoint: true,
    },
    {
      id: 'r2',
      order: 2,
      criterion: 'Assesses fever, sore throat, and infection red flags',
      examinerAnchor: 'Explicitly screens for sepsis or agranulocytosis symptoms',
      marks: 1 as const,
      isCriticalSafetyPoint: true,
    },
    {
      id: 'r3',
      order: 3,
      criterion: 'Recommends guideline-based clozapine action',
      examinerAnchor: 'Holds or intensifies monitoring per local/Maudsley protocol and stops if ANC <1,000 /uL',
      marks: 1 as const,
    },
    {
      id: 'r4',
      order: 4,
      criterion: 'Schedules daily/frequent repeat CBC and haematology consultation',
      examinerAnchor: 'Repeats CBC promptly to track trend and rules out benign ethnic neutropenia',
      marks: 1 as const,
    },
    {
      id: 'r5',
      order: 5,
      criterion: 'Counsels patient and caregiver on warning signs and relapse monitoring',
      examinerAnchor: 'Gives written fever/infection return precautions and documents clearly',
      marks: 1 as const,
    },
  ],
  summary: 'Moderate clozapine neutropenia demands immediate trend monitoring and infection screening.',
  memoryTips: ['Screen fever and sore throat first before trusting a reassuring appearance.'],
  modelTakeaway: 'Flag ANC thresholds early and never ignore downward trends.',
  editorial: validEditorial,
};

const validEnvelope = {
  id: 'rec-1',
  schemaVersion: 1 as const,
  createdAt: '2026-12-29T08:00:00.000Z',
  updatedAt: '2026-12-29T08:05:00.000Z',
  deletedAt: null,
  syncStatus: 'pending' as const,
  serverVersion: 0,
  deviceId: 'dev-123',
};

describe('KB Zod schemas', () => {
  it('validates EditorialMetaSchema and rejects bad dates, reviewStatus, and disclaimerKey', () => {
    expect(EditorialMetaSchema.safeParse(validEditorial).success).toBe(true);
    expect(
      EditorialMetaSchema.safeParse({ ...validEditorial, lastVerified: '2026/12' }).success,
    ).toBe(false);
    expect(
      EditorialMetaSchema.safeParse({ ...validEditorial, lastVerified: '26-12' }).success,
    ).toBe(false);
    expect(
      EditorialMetaSchema.safeParse({ ...validEditorial, reviewStatus: 'approved' }).success,
    ).toBe(false);
    expect(
      EditorialMetaSchema.safeParse({ ...validEditorial, disclaimerKey: 'clinical_use' }).success,
    ).toBe(false);
    expect(
      EditorialMetaSchema.safeParse({ ...validEditorial, confidenceTier: 'MADE_UP' }).success,
    ).toBe(false);
  });

  it('validates PyqQuestionSchema and enforces subpart sum === 10 and rubric sum === subpart.marks', () => {
    expect(PyqQuestionSchema.safeParse(validPyq).success).toBe(true);

    // Subparts summing to 9
    const sumNine = {
      ...validPyq,
      subparts: [
        validPyq.subparts[0],
        {
          ...validPyq.subparts[1],
          marks: 4,
          rubricItems: [{ id: 'b1', text: 'NMDA model overview and evidence', marks: 4 }],
        },
      ],
    };
    expect(PyqQuestionSchema.safeParse(sumNine).success).toBe(false);

    // Subparts summing to 11
    const sumEleven = {
      ...validPyq,
      subparts: [
        validPyq.subparts[0],
        {
          ...validPyq.subparts[1],
          marks: 6,
          rubricItems: [{ id: 'b1', text: 'NMDA model overview and evidence', marks: 6 }],
        },
      ],
    };
    expect(PyqQuestionSchema.safeParse(sumEleven).success).toBe(false);

    // Rubric items summing to 4 inside a 5-mark subpart
    const rubricMismatch = {
      ...validPyq,
      subparts: [
        {
          ...validPyq.subparts[0],
          rubricItems: [
            { id: 'a1', text: 'Four classic dopamine pathways and symptom links', marks: 2 },
            { id: 'a2', text: 'Presynaptic striatal dopamine synthesis elevation', marks: 2 },
          ],
        },
        validPyq.subparts[1],
      ],
    };
    expect(PyqQuestionSchema.safeParse(rubricMismatch).success).toBe(false);
  });

  it('validates OsceStationSchema durationSec === 240 and strictly 5 x 1-mark rubric items ordered 1..5', () => {
    expect(OsceStationSchema.safeParse(validOsce).success).toBe(true);

    expect(
      OsceStationSchema.safeParse({ ...validOsce, durationSec: 180 }).success,
    ).toBe(false);
    expect(
      OsceStationSchema.safeParse({ ...validOsce, rubricItems: validOsce.rubricItems.slice(0, 4) })
        .success,
    ).toBe(false);
    expect(
      OsceStationSchema.safeParse({
        ...validOsce,
        rubricItems: [
          ...validOsce.rubricItems,
          {
            id: 'r6',
            order: 5,
            criterion: 'Extra rubric item exceeding cap',
            examinerAnchor: 'Should be rejected by length(5)',
            marks: 1,
          },
        ],
      }).success,
    ).toBe(false);
    expect(
      OsceStationSchema.safeParse({
        ...validOsce,
        rubricItems: validOsce.rubricItems.map((item, idx) =>
          idx === 0 ? { ...item, marks: 2 } : item,
        ),
      }).success,
    ).toBe(false);
    expect(
      OsceStationSchema.safeParse({
        ...validOsce,
        rubricItems: validOsce.rubricItems.map((item, idx) =>
          idx === 4 ? { ...item, order: 4 } : item,
        ),
      }).success,
    ).toBe(false);
  });

  it('validates StatuteCrosswalkSchema, MhcaFlowSchema decisionNote, IpsCpgSchema, and LegalCardSchema union', () => {
    const statute = {
      id: 'stat-bns-22',
      kind: 'statute_crosswalk' as const,
      packVersion: 1,
      domain: 'insanity_defense' as const,
      title: 'Unsoundness of Mind (Insanity Defense)',
      currentStatute: {
        act: 'BNS 2023',
        sections: ['Section 22'],
        summary: 'No offence if person of unsound mind cannot know nature or wrongness of act.',
      },
      legacyEquivalent: {
        act: 'IPC 1860',
        sections: ['Section 84'],
        summary: 'Colonial provision embodying the McNaughten cognitive test.',
      },
      summary: 'Retains the cognitive McNaughten test under the 2023 Bharatiya Nyaya Sanhita.',
      examPrinciple: 'Always distinguish clinical/medical insanity from legal insanity at the time of the act.',
      vivaBullets: ['State both BNS 22 and IPC 84 clearly.', 'Focus on cognition at the time of offence.'],
      commonPitfalls: ['Equating any psychosis diagnosis automatically with legal insanity.'],
      memoryTips: ['IPC 84 -> BNS 22: cognition at the time of crime.'],
      searchTokens: ['BNS 22', 'IPC 84', 'insanity', 'McNaughten'],
      editorial: { ...validEditorial, confidenceTier: 'VERIFIED_PRIMARY' as const },
    };
    expect(StatuteCrosswalkSchema.safeParse(statute).success).toBe(true);
    expect(LegalCardSchema.safeParse(statute).success).toBe(true);

    const flow = {
      id: 'mhca-sec-89',
      kind: 'mhca_workflow' as const,
      packVersion: 1,
      title: 'Supported Admission (Up to 30 Days)',
      statuteRef: 'MHCA 2017 · Section 89',
      triggerScenario: 'Patient lacks capacity for admission decision and requires high-support care.',
      summary: 'Initial non-independent admission pathway capped at 30 days with dual assessment.',
      steps: [
        {
          stepNumber: 1,
          title: 'Capacity & Risk Assessment',
          statuteRef: 'MHCA Sec 4 & Sec 89(1)',
          requirement: 'Confirm inability to make independent admission decision plus risk of harm or severe self-neglect.',
          timelineOrLimit: 'Before admission',
          decisionNote: {
            question: 'Does the patient retain capacity to consent independently?',
            ifYes: 'Offer independent admission under Sec 86.',
            ifNo: 'Proceed with Nominated Representative application under Sec 89.',
          },
        },
      ],
      prohibitedActions: ['Admitting without dual independent clinical examination.'],
      memoryTips: ['Sec 89 = up to 30 days; notify MHRB within 7 days.'],
      searchTokens: ['MHCA 89', 'supported admission', '30 days'],
      editorial: { ...validEditorial, confidenceTier: 'VERIFIED_PRIMARY' as const },
    };
    expect(MhcaFlowSchema.safeParse(flow).success).toBe(true);
    expect(LegalCardSchema.safeParse(flow).success).toBe(true);

    // Incomplete decisionNote should fail
    const badFlow = {
      ...flow,
      steps: [
        {
          ...flow.steps[0],
          decisionNote: { question: 'Has capacity?', ifYes: 'Sec 86' },
        },
      ],
    };
    expect(MhcaFlowSchema.safeParse(badFlow).success).toBe(false);

    const cpg = {
      id: 'cpg-scz-2025',
      kind: 'ips_cpg_brief' as const,
      packVersion: 1,
      title: 'IPS 2025 CPG: Schizophrenia',
      condition: 'Schizophrenia',
      guidelineYear: 2025,
      summary: 'Updated Indian Psychiatric Society guideline for acute, maintenance, and TRS care.',
      firstLineSummary: ['Initiate second-generation antipsychotic guided by side-effect profile.'],
      monitoringThresholds: [
        { parameter: 'Metabolic (BMI, glucose, lipids)', threshold: 'Baseline, 3m, annual', action: 'Lifestyle & medication review' },
      ],
      specialPopulations: ['Pregnancy: weigh relapse risk versus teratogenicity carefully.'],
      memoryTips: ['Define TRS after two adequate antipsychotic trials before clozapine.'],
      searchTokens: ['IPS 2025', 'schizophrenia', 'clozapine'],
      editorial: { ...validEditorial, confidenceTier: 'VERIFIED_PRIMARY' as const },
    };
    expect(IpsCpgSchema.safeParse(cpg).success).toBe(true);
    expect(LegalCardSchema.safeParse(cpg).success).toBe(true);
  });

  it('validates WardCardSchema and KbManifestSchema', () => {
    const ward = {
      id: 'ward-lithium',
      packVersion: 1,
      category: 'psychopharm_emergency' as const,
      title: 'Lithium Levels & Toxicity',
      subtitle: 'Therapeutic range, trough timing, and emergency triggers',
      summary: 'Narrow therapeutic index requiring 12-hour trough monitoring and renal/thyroid surveillance.',
      keyRows: [
        { label: 'Maintenance trough', value: '0.6–0.8 mEq/L', tone: 'calm' as const },
        { label: 'Moderate toxicity', value: '2.0–2.5 mEq/L', tone: 'critical' as const },
      ],
      clinicalPearls: ['NSAIDs, thiazides, and ACE inhibitors elevate serum lithium.'],
      memoryTips: ['Check level 12 hours post-evening dose.'],
      searchTokens: ['lithium', 'toxicity', '0.6', '2.0'],
      editorial: validEditorial,
    };
    expect(WardCardSchema.safeParse(ward).success).toBe(true);

    expect(
      KbManifestSchema.safeParse({
        kbVersion: 2,
        publishedAt: '2026-12',
        counts: {
          pyqs: 20,
          osceStations: 20,
          statuteCards: 8,
          mhcaFlows: 6,
          ipsCpgs: 6,
          wardCards: 24,
          videoLessons: 15,
        },
      }).success,
    ).toBe(true);
  });

  it('validates VideoLessonSchema with 11-char youtubeId and exactly 3 quiz questions', () => {
    const validVideo = {
      id: 'vid-mhca-nimhans',
      packVersion: 2,
      youtubeId: 'wBtpyKK2GF4',
      title: 'The Mental Healthcare Act, 2017 (MHCA 2017) of India',
      channel: 'Prof. Suresh Bada Math (NIMHANS)',
      category: 'law_forensic' as const,
      durationHint: 'Full lecture',
      summary: 'Covers capacity, advance directives, nominated representatives, and admission safeguards.',
      keyTakeaways: [
        'Adults can execute an Advance Directive that activates only if capacity is lost.',
        'Section 95 prohibits unmodified ECT across all age groups.',
      ],
      linkedEntityIds: ['pyq-p3-03', 'mhca-sec-89'],
      quiz: [
        {
          id: 'q1',
          prompt: 'When does a valid Advance Directive under MHCA 2017 take effect?',
          options: [
            'Whenever the family disagrees',
            'Only when the patient lacks capacity',
            'On the day it is signed',
            'Only during emergency care',
          ],
          correctIndex: 1,
          explanation: 'While capacity is intact, the patient decides directly.',
        },
        {
          id: 'q2',
          prompt: 'What is the maximum initial duration of Section 89 supported admission?',
          options: ['7 days', '14 days', '30 days', '90 days'],
          correctIndex: 2,
          explanation: 'Section 89 allows supported admission for up to 30 days.',
        },
        {
          id: 'q3',
          prompt: 'Which procedure is banned under Section 95 of MHCA 2017?',
          options: [
            'Unmodified ECT',
            'Oral benzodiazepines',
            'Family counselling',
            'Modified ECT for adults',
          ],
          correctIndex: 0,
          explanation: 'Unmodified ECT without muscle relaxants and anaesthesia is prohibited.',
        },
      ],
      editorial: validEditorial,
    };

    expect(VideoLessonSchema.safeParse(validVideo).success).toBe(true);
    expect(
      VideoLessonSchema.safeParse({ ...validVideo, youtubeId: 'short' }).success,
    ).toBe(false);
    expect(
      VideoLessonSchema.safeParse({
        ...validVideo,
        quiz: validVideo.quiz.slice(0, 2),
      }).success,
    ).toBe(false);
    expect(
      VideoLessonSchema.safeParse({
        ...validVideo,
        quiz: [
          { ...validVideo.quiz[0], correctIndex: 4 },
          validVideo.quiz[1],
          validVideo.quiz[2],
        ],
      }).success,
    ).toBe(false);
    expect(
      VideoLessonSchema.safeParse({
        ...validVideo,
        linkedEntityIds: ['mhca-sec-89', 'mhca-sec-89'],
      }).success,
    ).toBe(false);
  });

  it('defaults optional videoProgress and customVideos on legacy v1 backups', () => {
    const legacyParsed = UserBackupSnapshotSchema.safeParse({
      backupSchemaVersion: 1,
      exportedAt: '2026-12-29T08:10:00.000Z',
      profile: null,
      pyqAttempts: [],
      osceSessions: [],
      wardCardStates: [],
      ideasAssessments: [],
      studyAnnotations: [],
    });
    expect(legacyParsed.success).toBe(true);
    if (legacyParsed.success) {
      expect(legacyParsed.data.videoProgress).toEqual([]);
      expect(legacyParsed.data.customVideos).toEqual([]);
    }
  });

  it('validates UserBackupSnapshotSchema and rejects wrong backupSchemaVersion or boolean flags', () => {
    const snapshot = {
      backupSchemaVersion: 1 as const,
      exportedAt: '2026-12-29T08:10:00.000Z',
      profile: {
        ...validEnvelope,
        id: 'default',
        track: '3yr_primary' as const,
        joiningDateIso: '2025-07-01',
        targetSession: 'June' as const,
        themePreference: 'system' as const,
      },
      pyqAttempts: [
        {
          ...validEnvelope,
          id: 'att-1',
          pyqId: 'pyq-p1-01',
          status: 'graded' as const,
          subpartDrafts: { a: 'Pathways', b: 'NMDA' },
          checkedRubricIds: ['a1', 'b1'],
          sectionScores: { a: 2, b: 2 },
          scoreAwarded: 4,
          elapsedSec: 900,
        },
      ],
      osceSessions: [
        {
          ...validEnvelope,
          id: 'osce-run-1',
          mode: 'sprint_1' as const,
          stationIds: ['osce-inv-01'],
          currentIndex: 0,
          status: 'completed' as const,
          attemptsByStationId: {
            'osce-inv-01': {
              stationId: 'osce-inv-01',
              checkedRubricIds: ['r1', 'r2'],
              scoreAwarded: 2,
              elapsedSec: 240,
            },
          },
          totalScore: 2,
          maxScore: 5,
        },
      ],
      wardCardStates: [
        {
          ...validEnvelope,
          id: 'ward-lithium',
          cardId: 'ward-lithium',
          bookmarkedFlag: 1 as const,
          leitnerBox: 2 as const,
          dueAtIso: '2027-01-01T08:00:00.000Z',
          lastReviewedAt: '2026-12-29T08:00:00.000Z',
        },
      ],
      ideasAssessments: [
        {
          ...validEnvelope,
          id: 'ideas-1',
          caseLabel: 'Long Case Practice #1',
          input: {
            selfCare: 1 as const,
            interpersonalActivities: 2 as const,
            communicationUnderstanding: 1 as const,
            work: 2 as const,
            durationBand: '2_to_5y' as const,
          },
          result: {
            domainSum: 6,
            doiWeight: 2 as const,
            globalScore: 8,
            severity: 'moderate' as const,
            percentBandLabel: '40%–70%',
            meetsRpwdBenchmark: true,
          },
        },
      ],
      studyAnnotations: [
        {
          ...validEnvelope,
          id: 'pyq:pyq-p1-01',
          entityType: 'pyq' as const,
          entityId: 'pyq-p1-01',
          priority: 'high' as const,
          highlights: [
            {
              id: 'hl-1',
              blockKey: 'summary',
              snippet: 'NMDA hypofunction',
              color: 'sage' as const,
              createdAt: '2026-12-29T08:05:00.000Z',
            },
          ],
          personalTips: ['Link D2 blockade to tuberoinfundibular prolactin rise.'],
        },
      ],
    };

    expect(UserBackupSnapshotSchema.safeParse(snapshot).success).toBe(true);
    expect(
      UserBackupSnapshotSchema.safeParse({ ...snapshot, backupSchemaVersion: 2 }).success,
    ).toBe(false);
    expect(
      UserBackupSnapshotSchema.safeParse({
        ...snapshot,
        wardCardStates: [{ ...snapshot.wardCardStates[0], bookmarkedFlag: true }],
      }).success,
    ).toBe(false);
  });
});
