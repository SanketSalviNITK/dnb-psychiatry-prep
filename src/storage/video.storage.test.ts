import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KB_BUNDLE } from '@/content/kb/bundle';
import {
  clearAllUserData,
  exportUserDataJson,
  importUserDataJson,
} from './backup';
import { closeDb, DB_NAME, DB_VERSION, getDb } from './db';
import { hydrateKnowledgeBase } from './kb-hydrator';
import { profileRepo } from './repositories/profile.repo';
import { videoRepo } from './repositories/video.repo';

async function deleteDatabase(): Promise<void> {
  closeDb();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve();
  });
}

describe('video storage (IDB v2 upgrade + videoRepo + backup)', () => {
  beforeEach(async () => {
    await deleteDatabase();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await deleteDatabase();
  });

  it('upgrades an existing v1 IndexedDB database to v2 non-destructively with zero boolean index keys', async () => {
    // Seed a realistic v1 database before opening via getDb() (v2)
    const v1Db = await openDB(DB_NAME, 1, {
      upgrade(db) {
        db.createObjectStore('kb_meta', { keyPath: 'key' });
        const pyqKb = db.createObjectStore('kb_pyqs', { keyPath: 'id' });
        pyqKb.createIndex('by_paper', 'paper');
        pyqKb.createIndex('by_frequency', 'frequencyTier');
        const osceKb = db.createObjectStore('kb_osce_stations', {
          keyPath: 'id',
        });
        osceKb.createIndex('by_bucket', 'bucket');
        const legalKb = db.createObjectStore('kb_legal_cards', {
          keyPath: 'id',
        });
        legalKb.createIndex('by_kind', 'kind');
        const wardKb = db.createObjectStore('kb_ward_cards', { keyPath: 'id' });
        wardKb.createIndex('by_category', 'category');
        db.createObjectStore('user_profile', { keyPath: 'id' });
        const pyqAttempts = db.createObjectStore('pyq_attempts', {
          keyPath: 'id',
        });
        pyqAttempts.createIndex('by_pyq_id', 'pyqId');
        pyqAttempts.createIndex('by_updated_at', 'updatedAt');
        pyqAttempts.createIndex('by_status', 'status');
        const osceSessions = db.createObjectStore('osce_sessions', {
          keyPath: 'id',
        });
        osceSessions.createIndex('by_status', 'status');
        osceSessions.createIndex('by_updated_at', 'updatedAt');
        const wardState = db.createObjectStore('ward_card_state', {
          keyPath: 'cardId',
        });
        wardState.createIndex('by_bookmarked_flag', 'bookmarkedFlag');
        wardState.createIndex('by_due_at', 'dueAtIso');
        const ideas = db.createObjectStore('ideas_assessments', {
          keyPath: 'id',
        });
        ideas.createIndex('by_updated_at', 'updatedAt');
        const annotations = db.createObjectStore('study_annotations', {
          keyPath: 'id',
        });
        annotations.createIndex('by_entity_type', 'entityType');
        annotations.createIndex('by_priority', 'priority');
        annotations.createIndex('by_updated_at', 'updatedAt');
        db.createObjectStore('active_timers', { keyPath: 'sessionId' });
        const outbox = db.createObjectStore('sync_outbox', {
          keyPath: 'outboxKey',
        });
        outbox.createIndex('by_updated_at', 'updatedAt');
      },
    });

    await v1Db.put('user_profile', {
      id: 'default',
      schemaVersion: 1,
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
      deletedAt: null,
      syncStatus: 'pending',
      serverVersion: 0,
      deviceId: 'dev-v1',
      track: '2yr_pdcet',
      joiningDateIso: '2026-01-10',
      targetSession: 'June',
      themePreference: 'dark',
    });
    await v1Db.put('kb_meta', { key: 'installedKbVersion', value: 1 });
    await v1Db.put('kb_meta', { key: 'deviceId', value: 'dev-v1' });
    v1Db.close();

    expect(DB_VERSION).toBe(2);
    const upgraded = await getDb();
    expect(upgraded.version).toBe(2);

    expect(Array.from(upgraded.objectStoreNames)).toEqual(
      expect.arrayContaining([
        'kb_videos',
        'video_progress',
        'custom_videos',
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

    const progressStore = upgraded
      .transaction('video_progress', 'readonly')
      .objectStore('video_progress');
    expect(Array.from(progressStore.indexNames)).toEqual(
      expect.arrayContaining(['by_watched_flag', 'by_updated_at']),
    );
    expect(Array.from(progressStore.indexNames)).not.toContain('by_watched');

    const customStore = upgraded
      .transaction('custom_videos', 'readonly')
      .objectStore('custom_videos');
    expect(Array.from(customStore.indexNames)).toEqual(
      expect.arrayContaining([
        'by_entity_key',
        'by_watched_flag',
        'by_updated_at',
      ]),
    );
    expect(Array.from(customStore.indexNames)).not.toContain('by_watched');

    // Existing v1 user data and deviceId MUST survive upgrade untouched
    const survivingProfile = await profileRepo.getProfile();
    expect(survivingProfile?.track).toBe('2yr_pdcet');
    expect(survivingProfile?.joiningDateIso).toBe('2026-01-10');
    expect(survivingProfile?.deviceId).toBe('dev-v1');
    expect((await upgraded.get('kb_meta', 'deviceId'))?.value).toBe('dev-v1');

    // Hydrating v2 KB populates kb_videos without wiping v1 profile
    const hydrated = await hydrateKnowledgeBase(KB_BUNDLE);
    expect(hydrated).toEqual({ hydrated: true, kbVersion: 2 });
    expect((await videoRepo.listVideos())).toHaveLength(15);
    expect((await profileRepo.getProfile())?.track).toBe('2yr_pdcet');
  });

  it('hydrates 15 verified videos and filters videos by linked entity ID', async () => {
    await hydrateKnowledgeBase(KB_BUNDLE);

    const all = await videoRepo.listVideos();
    expect(all).toHaveLength(15);

    const mhcaLinked = await videoRepo.listVideosForEntity('mhca-sec-89');
    expect(mhcaLinked.map((v) => v.id)).toEqual(['vid-mhca-nimhans']);

    const sczPyqLinked = await videoRepo.listVideosForEntity('pyq-p1-01');
    expect(sczPyqLinked.map((v) => v.id).sort()).toEqual([
      'vid-dopamine-scz',
      'vid-glutamate-scz',
    ]);

    expect(await videoRepo.listVideosForEntity('nonexistent-id')).toEqual([]);
  });

  it('tracks watchedFlag (0|1) and quiz attempts with sync_outbox coalescing', async () => {
    await hydrateKnowledgeBase(KB_BUNDLE);
    const videoId = 'vid-mhca-nimhans';

    const watched = await videoRepo.markWatched(videoId);
    expect(watched.watchedFlag).toBe(1);
    expect(typeof watched.watchedFlag).toBe('number');
    expect(watched.watchedAt).not.toBeNull();
    expect(watched.quizAttemptsCount).toBe(0);

    const failAttempt = await videoRepo.saveQuizResult(
      videoId,
      { q1: 0, q2: 0, q3: 0 },
      1,
      3,
    );
    expect(failAttempt.watchedFlag).toBe(1);
    expect(failAttempt.quizAttemptsCount).toBe(1);
    expect(failAttempt.lastScore).toBe(1);
    expect(failAttempt.bestScore).toBe(1);
    expect(failAttempt.totalQuestions).toBe(3);
    expect(failAttempt.quizPassedFlag).toBe(0);

    const passAttempt = await videoRepo.saveQuizResult(
      videoId,
      { q1: 0, q2: 1, q3: 2 },
      3,
      3,
    );
    expect(passAttempt.quizAttemptsCount).toBe(2);
    expect(passAttempt.lastScore).toBe(3);
    expect(passAttempt.bestScore).toBe(3);
    expect(passAttempt.quizPassedFlag).toBe(1);

    const lowerRetry = await videoRepo.saveQuizResult(
      videoId,
      { q1: 0, q2: 0, q3: 0 },
      0,
      3,
    );
    expect(lowerRetry.bestScore).toBe(3);
    expect(lowerRetry.lastScore).toBe(0);
    expect(lowerRetry.quizPassedFlag).toBe(1);

    const map = await videoRepo.getProgressMap();
    expect(map[videoId]?.bestScore).toBe(3);

    const db = await getDb();
    const outbox = await db.getAll('sync_outbox');
    expect(outbox).toHaveLength(1);
    expect(outbox[0].outboxKey).toBe(`video_progress:${videoId}`);
    expect(
      await db.getAllFromIndex('video_progress', 'by_watched_flag', 1),
    ).toHaveLength(1);
  });

  it('supports custom videos CRUD, reflection notes, soft delete, and outbox coalescing', async () => {
    await hydrateKnowledgeBase(KB_BUNDLE);

    const added = await videoRepo.addCustomVideo(
      'pyq:pyq-p1-01',
      'https://youtu.be/tSHbTdXr6qo?t=30',
      'NMDA Receptor Notes',
    );
    expect(added.youtubeId).toBe('tSHbTdXr6qo');
    expect(added.entityKey).toBe('pyq:pyq-p1-01');
    expect(added.watchedFlag).toBe(0);
    expect(added.reflectionNote).toBeNull();

    const watched = await videoRepo.markCustomVideoWatched(
      added.id,
      'Review parvalbumin interneuron loop before exam.',
    );
    expect(watched?.watchedFlag).toBe(1);
    expect(watched?.watchedAt).not.toBeNull();
    expect(watched?.reflectionNote).toBe(
      'Review parvalbumin interneuron loop before exam.',
    );

    expect(await videoRepo.listCustomVideos('pyq:pyq-p1-01')).toHaveLength(1);
    expect(await videoRepo.listCustomVideos('osce:osce-psy-01')).toHaveLength(
      0,
    );
    expect(await videoRepo.listCustomVideos()).toHaveLength(1);

    expect(await videoRepo.markCustomVideoWatched('missing-id')).toBeNull();

    const db = await getDb();
    let outbox = await db.getAll('sync_outbox');
    expect(outbox).toHaveLength(1);
    expect(outbox[0].outboxKey).toBe(`custom_video:${added.id}`);
    expect(outbox[0].op).toBe('upsert');

    await videoRepo.deleteCustomVideo(added.id);
    expect(await videoRepo.listCustomVideos('pyq:pyq-p1-01')).toHaveLength(0);

    outbox = await db.getAll('sync_outbox');
    expect(outbox).toHaveLength(1);
    expect(outbox[0].op).toBe('delete');

    await expect(
      videoRepo.addCustomVideo('pyq:pyq-p1-01', 'not-a-valid-url', 'Bad Video'),
    ).rejects.toThrow();
  });

  it('round-trips videoProgress and customVideos in backup and accepts legacy v1 backups without them', async () => {
    await hydrateKnowledgeBase(KB_BUNDLE);

    await videoRepo.markWatched('vid-ect-ucdavis');
    await videoRepo.saveQuizResult(
      'vid-ect-ucdavis',
      { q1: 1, q2: 2, q3: 0 },
      2,
      3,
    );
    const custom = await videoRepo.addCustomVideo(
      'ward:ward-ect-rtms',
      'eP83fh2FswU',
      'ECT Consent Pearl',
    );
    await videoRepo.markCustomVideoWatched(custom.id, 'MHCA Sec 95 bans unmodified ECT.');

    const exported = await exportUserDataJson();
    await clearAllUserData();

    expect(await videoRepo.getProgressMap()).toEqual({});
    expect(await videoRepo.listCustomVideos()).toEqual([]);
    // Read-only KB videos survive clearAllUserData
    expect(await videoRepo.listVideos()).toHaveLength(15);

    const restored = await importUserDataJson(exported, 'replace');
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.counts.videoProgress).toBe(1);
      expect(restored.counts.customVideos).toBe(1);
    }

    const progressMap = await videoRepo.getProgressMap();
    expect(progressMap['vid-ect-ucdavis']?.bestScore).toBe(2);
    expect(progressMap['vid-ect-ucdavis']?.quizPassedFlag).toBe(1);
    const restoredCustom = await videoRepo.listCustomVideos('ward:ward-ect-rtms');
    expect(restoredCustom).toHaveLength(1);
    expect(restoredCustom[0].reflectionNote).toBe(
      'MHCA Sec 95 bans unmodified ECT.',
    );

    // Backward-compatible legacy v1 backup omitting videoProgress & customVideos
    const legacyV1Backup = JSON.stringify({
      backupSchemaVersion: 1,
      exportedAt: '2026-12-20T09:00:00.000Z',
      profile: {
        id: 'default',
        schemaVersion: 1,
        createdAt: '2026-12-20T08:00:00.000Z',
        updatedAt: '2026-12-20T08:00:00.000Z',
        deletedAt: null,
        syncStatus: 'pending',
        serverVersion: 0,
        deviceId: 'dev-legacy',
        track: '3yr_primary',
        joiningDateIso: '2025-07-01',
        targetSession: 'December',
        themePreference: 'light',
      },
      pyqAttempts: [],
      osceSessions: [],
      wardCardStates: [],
      ideasAssessments: [],
      studyAnnotations: [],
    });

    const legacyResult = await importUserDataJson(legacyV1Backup, 'merge');
    expect(legacyResult.ok).toBe(true);
    if (legacyResult.ok) {
      expect(legacyResult.counts.videoProgress).toBe(0);
      expect(legacyResult.counts.customVideos).toBe(0);
      expect(legacyResult.counts.profile).toBe(1);
    }
    expect((await profileRepo.getProfile())?.track).toBe('3yr_primary');
    // Merge preserves existing video records when legacy backup omits them
    expect((await videoRepo.getProgressMap())['vid-ect-ucdavis']?.bestScore).toBe(
      2,
    );
  });
});
