import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KB_BUNDLE } from '@/content/kb/bundle';
import { computeIdeasScore } from '@/domain/ideas/calculator';
import type { KbBundle } from '@/domain/kb/schemas';
import {
  clearAllUserData,
  exportUserDataJson,
  importUserDataJson,
} from './backup';
import { closeDb, DB_NAME, getDb } from './db';
import { hydrateKnowledgeBase } from './kb-hydrator';
import { annotationsRepo } from './repositories/annotations.repo';
import { legalRepo } from './repositories/legal.repo';
import { osceRepo } from './repositories/osce.repo';
import { profileRepo } from './repositories/profile.repo';
import { pyqRepo } from './repositories/pyq.repo';
import { timerRepo } from './repositories/timer.repo';
import { wardRepo } from './repositories/ward.repo';
import { createId } from './uuid';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function deleteDatabase(): Promise<void> {
  closeDb();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve();
  });
}

describe('storage layer (IndexedDB + outbox coalescing + backup)', () => {
  beforeEach(async () => {
    await deleteDatabase();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await deleteDatabase();
  });

  it('generates valid UUID v4 via getRandomValues fallback when crypto.randomUUID is undefined', () => {
    const originalCrypto = globalThis.crypto;
    const mockGetRandomValues = vi.fn((arr: Uint8Array) => {
      for (let i = 0; i < arr.length; i += 1) {
        arr[i] = (i * 17 + 23) % 256;
      }
      return arr;
    });

    vi.stubGlobal('crypto', {
      getRandomValues: mockGetRandomValues,
      randomUUID: undefined,
    });

    try {
      const id = createId();
      expect(id).toMatch(UUID_V4_REGEX);
      expect(mockGetRandomValues).toHaveBeenCalledTimes(1);
    } finally {
      vi.stubGlobal('crypto', originalCrypto);
    }
  });

  it('creates all required object stores with zero boolean index keys', async () => {
    const db = await getDb();
    const storeNames = Array.from(db.objectStoreNames);

    expect(storeNames).toEqual(
      expect.arrayContaining([
        'kb_meta',
        'kb_pyqs',
        'kb_osce_stations',
        'kb_legal_cards',
        'kb_ward_cards',
        'user_profile',
        'pyq_attempts',
        'osce_sessions',
        'ward_card_state',
        'ideas_assessments',
        'study_annotations',
        'active_timers',
        'sync_outbox',
      ]),
    );

    const wardStore = db
      .transaction('ward_card_state', 'readonly')
      .objectStore('ward_card_state');
    expect(Array.from(wardStore.indexNames)).toEqual(
      expect.arrayContaining(['by_bookmarked_flag', 'by_due_at']),
    );
    expect(Array.from(wardStore.indexNames)).not.toContain('by_bookmarked');
  });

  it('hydrates KB idempotently and preserves user data and deviceId on version bump', async () => {
    const first = await hydrateKnowledgeBase(KB_BUNDLE);
    expect(first).toEqual({
      hydrated: true,
      kbVersion: KB_BUNDLE.manifest.kbVersion,
    });

    const db = await getDb();
    const initialDeviceMeta = await db.get('kb_meta', 'deviceId');
    await profileRepo.saveProfile({
      track: '2yr_pdcet',
      joiningDateIso: '2026-01-15',
      targetSession: 'June',
      themePreference: 'dark',
    });

    const second = await hydrateKnowledgeBase(KB_BUNDLE);
    expect(second).toEqual({
      hydrated: false,
      kbVersion: KB_BUNDLE.manifest.kbVersion,
    });

    expect((await pyqRepo.listPyqs()).length).toBe(KB_BUNDLE.pyqs.length);
    expect((await osceRepo.listStations()).length).toBe(
      KB_BUNDLE.osceStations.length,
    );
    expect((await legalRepo.listStatutes()).length).toBe(
      KB_BUNDLE.statuteCards.length,
    );
    expect((await legalRepo.listMhcaFlows()).length).toBe(
      KB_BUNDLE.mhcaFlows.length,
    );
    expect((await legalRepo.listIpsCpgs()).length).toBe(
      KB_BUNDLE.ipsCpgs.length,
    );
    expect((await wardRepo.listCards()).length).toBe(KB_BUNDLE.wardCards.length);

    const bumpedBundle: KbBundle = {
      ...KB_BUNDLE,
      manifest: {
        ...KB_BUNDLE.manifest,
        kbVersion: KB_BUNDLE.manifest.kbVersion + 1,
      },
    };
    const third = await hydrateKnowledgeBase(bumpedBundle);
    expect(third).toEqual({
      hydrated: true,
      kbVersion: bumpedBundle.manifest.kbVersion,
    });

    const profileAfterBump = await profileRepo.getProfile();
    expect(profileAfterBump?.track).toBe('2yr_pdcet');
    expect(profileAfterBump?.joiningDateIso).toBe('2026-01-15');

    const installedMeta = await db.get('kb_meta', 'installedKbVersion');
    expect(installedMeta?.value).toBe(bumpedBundle.manifest.kbVersion);
    if (initialDeviceMeta) {
      const deviceAfterBump = await db.get('kb_meta', 'deviceId');
      expect(deviceAfterBump?.value).toBe(initialDeviceMeta.value);
    }
  });

  it('stores numeric 0 | 1 bookmarkedFlag queryable via by_bookmarked_flag and advances SRS', async () => {
    await hydrateKnowledgeBase(KB_BUNDLE);
    const cardId = KB_BUNDLE.wardCards[0].id;

    const on = await wardRepo.toggleBookmark(cardId);
    expect(on.bookmarkedFlag).toBe(1);
    expect(typeof on.bookmarkedFlag).toBe('number');

    const db = await getDb();
    const bookmarked = await db.getAllFromIndex(
      'ward_card_state',
      'by_bookmarked_flag',
      1,
    );
    expect(bookmarked.map((row) => row.cardId)).toEqual([cardId]);

    const reviewed = await wardRepo.recordSrsReview(
      cardId,
      'good',
      '2026-12-29T08:00:00.000Z',
    );
    expect(reviewed.leitnerBox).toBe(2);
    expect(reviewed.bookmarkedFlag).toBe(1);
    expect(reviewed.dueAtIso).toBe('2027-01-01T08:00:00.000Z');

    const off = await wardRepo.toggleBookmark(cardId);
    expect(off.bookmarkedFlag).toBe(0);
    expect(
      await db.getAllFromIndex('ward_card_state', 'by_bookmarked_flag', 1),
    ).toHaveLength(0);

    const outbox = await db.getAll('sync_outbox');
    expect(outbox).toHaveLength(1);
    expect(outbox[0].outboxKey).toBe(`ward_card_state:${cardId}`);
  });

  it('coalesces 4 saves on the same OSCE session into exactly 1 sync_outbox entry', async () => {
    await hydrateKnowledgeBase(KB_BUNDLE);
    const stationId = KB_BUNDLE.osceStations[0].id;
    const sessionId = 'osce-session-coalesce-1';

    await osceRepo.saveSession({
      id: sessionId,
      mode: 'sprint_1',
      stationIds: [stationId],
      currentIndex: 0,
      status: 'in_progress',
      attemptsByStationId: {},
      totalScore: 0,
      maxScore: 5,
    });
    await osceRepo.saveSession({
      id: sessionId,
      mode: 'sprint_1',
      stationIds: [stationId],
      currentIndex: 0,
      status: 'in_progress',
      attemptsByStationId: {
        [stationId]: {
          stationId,
          checkedRubricIds: ['r1'],
          scoreAwarded: 1,
        },
      },
      totalScore: 1,
      maxScore: 5,
    });
    await osceRepo.saveSession({
      id: sessionId,
      mode: 'sprint_1',
      stationIds: [stationId],
      currentIndex: 0,
      status: 'in_progress',
      attemptsByStationId: {
        [stationId]: {
          stationId,
          checkedRubricIds: ['r1', 'r2'],
          scoreAwarded: 2,
        },
      },
      totalScore: 2,
      maxScore: 5,
    });
    const finalSession = await osceRepo.saveSession({
      id: sessionId,
      mode: 'sprint_1',
      stationIds: [stationId],
      currentIndex: 0,
      status: 'completed',
      attemptsByStationId: {
        [stationId]: {
          stationId,
          checkedRubricIds: ['r1', 'r2', 'r3', 'r4'],
          scoreAwarded: 4,
          completedAt: '2026-12-29T09:00:00.000Z',
        },
      },
      totalScore: 4,
      maxScore: 5,
    });

    const db = await getDb();
    const outbox = await db.getAll('sync_outbox');
    expect(outbox).toHaveLength(1);
    expect(outbox[0].outboxKey).toBe(`osce_session:${sessionId}`);
    expect((outbox[0].payload as { totalScore: number }).totalScore).toBe(4);
    expect((await osceRepo.getSession(sessionId))?.status).toBe(
      finalSession.status,
    );
  });

  it('never writes active_timers or pyq drafts to sync_outbox, but enqueues graded PYQ attempts', async () => {
    await hydrateKnowledgeBase(KB_BUNDLE);
    const pyqId = KB_BUNDLE.pyqs[0].id;

    await timerRepo.saveTimer({
      sessionId: 'timer-1',
      kind: 'essay_18m',
      startedAtMs: 1_700_000_000_000,
      pausedAtMs: null,
      accumulatedPauseMs: 0,
      segments: [{ id: 's1', label: 'Part A', durationMs: 600_000 }],
    });
    expect(await timerRepo.getTimer('timer-1')).not.toBeNull();
    expect(await timerRepo.listActiveTimers()).toHaveLength(1);

    const draft = await pyqRepo.saveDraft({
      id: 'attempt-1',
      pyqId,
      subpartDrafts: { a: 'Draft outline' },
      checkedRubricIds: [],
      sectionScores: {},
      scoreAwarded: 0,
      elapsedSec: 120,
    });
    expect(draft.status).toBe('draft');
    expect(draft.syncStatus).toBe('local');

    const db = await getDb();
    expect(await db.getAll('sync_outbox')).toHaveLength(0);

    const graded = await pyqRepo.saveGradedAttempt({
      id: 'attempt-1',
      pyqId,
      subpartDrafts: { a: 'Final structured essay' },
      checkedRubricIds: [KB_BUNDLE.pyqs[0].subparts[0].rubricItems[0].id],
      sectionScores: { [KB_BUNDLE.pyqs[0].subparts[0].id]: 1 },
      scoreAwarded: 1,
      elapsedSec: 980,
    });
    expect(graded.status).toBe('graded');
    expect(graded.syncStatus).toBe('pending');
    expect(graded.createdAt).toBe(draft.createdAt);

    const outboxAfterGrade = await db.getAll('sync_outbox');
    expect(outboxAfterGrade).toHaveLength(1);
    expect(outboxAfterGrade[0].outboxKey).toBe('pyq_attempt:attempt-1');

    await timerRepo.deleteTimer('timer-1');
    expect(await timerRepo.getTimer('timer-1')).toBeNull();
  });

  it('supports study annotations CRUD, by_priority index, and outbox coalescing', async () => {
    await hydrateKnowledgeBase(KB_BUNDLE);
    const pyqId = KB_BUNDLE.pyqs[0].id;
    const osceId = KB_BUNDLE.osceStations[0].id;

    await annotationsRepo.setPriority('pyq', pyqId, 'high');
    await annotationsRepo.toggleHighlight(
      'pyq',
      pyqId,
      'summary',
      'Core diagnostic triad',
      'amber',
    );
    await annotationsRepo.addPersonalTip(
      'pyq',
      pyqId,
      'Draw the neurocircuit diagram first.',
    );
    await annotationsRepo.addPersonalTip(
      'pyq',
      pyqId,
      'Cite updated IPS CPG 2024 year.',
    );
    await annotationsRepo.setPriority('osce', osceId, 'mastered');

    let pyqAnn = await annotationsRepo.getAnnotation('pyq', pyqId);
    expect(pyqAnn?.priority).toBe('high');
    expect(pyqAnn?.highlights).toHaveLength(1);
    expect(pyqAnn?.highlights[0].color).toBe('amber');
    expect(pyqAnn?.personalTips).toEqual([
      'Draw the neurocircuit diagram first.',
      'Cite updated IPS CPG 2024 year.',
    ]);

    const highPriority = await annotationsRepo.listByPriority('high');
    expect(highPriority.map((item) => item.id)).toEqual([`pyq:${pyqId}`]);

    // Toggle same highlight off and remove first tip
    await annotationsRepo.toggleHighlight(
      'pyq',
      pyqId,
      'summary',
      'Core diagnostic triad',
      'amber',
    );
    pyqAnn = await annotationsRepo.removePersonalTip('pyq', pyqId, 0);
    expect(pyqAnn.highlights).toHaveLength(0);
    expect(pyqAnn.personalTips).toEqual(['Cite updated IPS CPG 2024 year.']);

    const db = await getDb();
    const outbox = await db.getAll('sync_outbox');
    const keys = outbox.map((item) => item.outboxKey).sort();
    expect(keys).toEqual([
      `study_annotation:osce:${osceId}`,
      `study_annotation:pyq:${pyqId}`,
    ]);
  });

  it('round-trips full user data via exportUserDataJson -> clearAllUserData -> importUserDataJson replace', async () => {
    await hydrateKnowledgeBase(KB_BUNDLE);
    const pyqId = KB_BUNDLE.pyqs[0].id;
    const stationId = KB_BUNDLE.osceStations[0].id;
    const wardId = KB_BUNDLE.wardCards[0].id;

    await profileRepo.saveProfile({
      track: '3yr_primary',
      joiningDateIso: '2025-07-01',
      targetSession: 'December',
      themePreference: 'light',
    });
    await pyqRepo.saveGradedAttempt({
      id: 'pyq-att-1',
      pyqId,
      subpartDrafts: { a: 'Answer A' },
      checkedRubricIds: [],
      sectionScores: {},
      scoreAwarded: 7,
      elapsedSec: 1020,
    });
    await osceRepo.saveSession({
      id: 'osce-sess-1',
      mode: 'mini_circuit_5',
      stationIds: [stationId],
      currentIndex: 1,
      status: 'completed',
      attemptsByStationId: {
        [stationId]: {
          stationId,
          checkedRubricIds: ['r1', 'r2', 'r3'],
          scoreAwarded: 3,
          expired: false,
        },
      },
      totalScore: 3,
      maxScore: 5,
    });
    await wardRepo.toggleBookmark(wardId);
    const ideasInput = {
      selfCare: 2 as const,
      interpersonalActivities: 2 as const,
      communicationUnderstanding: 1 as const,
      work: 2 as const,
      durationBand: '2_to_5y' as const,
    };
    const ideasSaved = await legalRepo.saveIdeasAssessment(
      'Case Alpha',
      ideasInput,
      computeIdeasScore(ideasInput),
    );
    await annotationsRepo.setPriority('ward', wardId, 'medium');
    await annotationsRepo.addPersonalTip('ward', wardId, 'Check ANC weekly');
    await timerRepo.saveTimer({
      sessionId: 'ephemeral-1',
      kind: 'osce_4m',
      startedAtMs: 1_700_000_000_000,
      pausedAtMs: null,
      accumulatedPauseMs: 0,
      segments: [{ id: stationId, label: 'Station 1', durationMs: 240_000 }],
    });

    const exportedJson = await exportUserDataJson();

    await clearAllUserData();
    expect(await profileRepo.getProfile()).toBeNull();
    expect(await pyqRepo.listAllAttempts()).toHaveLength(0);
    expect(await osceRepo.listSessions()).toHaveLength(0);
    expect(await wardRepo.getCardStateMap()).toEqual({});
    expect(await legalRepo.listIdeasAssessments()).toHaveLength(0);
    expect(await annotationsRepo.listAllAnnotations()).toHaveLength(0);
    expect(await timerRepo.listActiveTimers()).toHaveLength(0);
    // KB remains intact
    expect((await pyqRepo.listPyqs()).length).toBe(KB_BUNDLE.pyqs.length);

    const importResult = await importUserDataJson(exportedJson, 'replace');
    expect(importResult.ok).toBe(true);

    expect((await profileRepo.getProfile())?.targetSession).toBe('December');
    expect((await pyqRepo.getLatestAttempt(pyqId))?.scoreAwarded).toBe(7);
    expect((await osceRepo.getSession('osce-sess-1'))?.totalScore).toBe(3);
    expect((await wardRepo.getCardStateMap())[wardId]?.bookmarkedFlag).toBe(1);
    expect((await legalRepo.listIdeasAssessments())[0]?.id).toBe(ideasSaved.id);
    expect(
      (await annotationsRepo.getAnnotation('ward', wardId))?.personalTips,
    ).toEqual(['Check ANC weekly']);

    // Delete tombstones IDEAS record and writes delete mutation to outbox
    const deleted = await legalRepo.deleteIdeasAssessment(ideasSaved.id);
    expect(deleted).toBe(true);
    expect(await legalRepo.listIdeasAssessments()).toHaveLength(0);
    const db = await getDb();
    const ideasOutbox = await db.get(
      'sync_outbox',
      `ideas_assessment:${ideasSaved.id}`,
    );
    expect(ideasOutbox?.op).toBe('delete');
  });

  it('rejects malformed JSON and invalid backupSchemaVersion without touching existing profile', async () => {
    await profileRepo.saveProfile({
      track: 'practical_repeater',
      joiningDateIso: null,
      targetSession: 'June',
      themePreference: 'dark',
    });

    const badSyntax = await importUserDataJson('{not valid json', 'replace');
    expect(badSyntax.ok).toBe(false);
    if (!badSyntax.ok) {
      expect(badSyntax.error.length).toBeGreaterThan(0);
    }

    const wrongVersion = await importUserDataJson(
      JSON.stringify({
        backupSchemaVersion: 99,
        exportedAt: '2026-12-29T09:00:00.000Z',
        profile: null,
        pyqAttempts: [],
        osceSessions: [],
        wardCardStates: [],
        ideasAssessments: [],
        studyAnnotations: [],
      }),
      'replace',
    );
    expect(wrongVersion.ok).toBe(false);
    if (!wrongVersion.ok) {
      expect(wrongVersion.error.length).toBeGreaterThan(0);
    }

    const profile = await profileRepo.getProfile();
    expect(profile?.track).toBe('practical_repeater');
    expect(profile?.targetSession).toBe('June');
    expect(profile?.themePreference).toBe('dark');
  });
});
