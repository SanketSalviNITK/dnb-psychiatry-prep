import {
  UserBackupSnapshotSchema,
  type UserBackupSnapshot,
} from '@/domain/kb/schemas';
import { getDb } from './db';
import { DEFAULT_PROFILE_ID } from './repositories/profile.repo';
import { createOutboxItem, type SyncEnvelope } from './sync-envelope';

export type ImportBackupResult =
  | {
      ok: true;
      counts: {
        profile: number;
        pyqAttempts: number;
        osceSessions: number;
        wardCardStates: number;
        ideasAssessments: number;
        studyAnnotations: number;
        videoProgress: number;
        customVideos: number;
      };
    }
  | {
      ok: false;
      error: string;
    };

function isIncomingNewerOrEqual(
  existing: SyncEnvelope | undefined,
  incoming: SyncEnvelope,
): boolean {
  if (!existing) {
    return true;
  }
  const existingMs = Date.parse(existing.updatedAt);
  const incomingMs = Date.parse(incoming.updatedAt);
  if (!Number.isFinite(existingMs)) {
    return true;
  }
  if (!Number.isFinite(incomingMs)) {
    return false;
  }
  return incomingMs >= existingMs;
}

export async function exportUserDataJson(): Promise<string> {
  const db = await getDb();
  const tx = db.transaction(
    [
      'user_profile',
      'pyq_attempts',
      'osce_sessions',
      'ward_card_state',
      'ideas_assessments',
      'study_annotations',
      'video_progress',
      'custom_videos',
    ],
    'readonly',
  );

  const [
    profile,
    pyqAttempts,
    osceSessions,
    wardCardStates,
    ideasAssessments,
    studyAnnotations,
    videoProgress,
    customVideos,
  ] = await Promise.all([
    tx.objectStore('user_profile').get(DEFAULT_PROFILE_ID),
    tx.objectStore('pyq_attempts').getAll(),
    tx.objectStore('osce_sessions').getAll(),
    tx.objectStore('ward_card_state').getAll(),
    tx.objectStore('ideas_assessments').getAll(),
    tx.objectStore('study_annotations').getAll(),
    tx.objectStore('video_progress').getAll(),
    tx.objectStore('custom_videos').getAll(),
  ]);
  await tx.done;

  const exportedAt = new Date().toISOString();
  const snapshot: UserBackupSnapshot = UserBackupSnapshotSchema.parse({
    backupSchemaVersion: 1,
    exportedAt,
    profile: profile ?? null,
    pyqAttempts,
    osceSessions,
    wardCardStates,
    ideasAssessments,
    studyAnnotations,
    videoProgress,
    customVideos,
  });

  await db.put('kb_meta', { key: 'lastBackupAt', value: exportedAt });
  return JSON.stringify(snapshot, null, 2);
}

/**
 * Validates JSON syntax and `UserBackupSnapshotSchema` BEFORE touching IndexedDB.
 * On any validation failure, returns `{ ok: false, error }` leaving existing data intact.
 */
export async function importUserDataJson(
  raw: string,
  mode: 'merge' | 'replace',
): Promise<ImportBackupResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Malformed JSON';
    return { ok: false, error: `Invalid JSON backup file: ${detail}` };
  }

  const validation = UserBackupSnapshotSchema.safeParse(parsed);
  if (!validation.success) {
    const summary = validation.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join('; ');
    return { ok: false, error: `Invalid backup schema: ${summary}` };
  }

  const snapshot = validation.data;
  const db = await getDb();
  const tx = db.transaction(
    [
      'user_profile',
      'pyq_attempts',
      'osce_sessions',
      'ward_card_state',
      'ideas_assessments',
      'study_annotations',
      'video_progress',
      'custom_videos',
      'sync_outbox',
    ],
    'readwrite',
  );

  const profileStore = tx.objectStore('user_profile');
  const pyqStore = tx.objectStore('pyq_attempts');
  const osceStore = tx.objectStore('osce_sessions');
  const wardStore = tx.objectStore('ward_card_state');
  const ideasStore = tx.objectStore('ideas_assessments');
  const annotationsStore = tx.objectStore('study_annotations');
  const videoProgressStore = tx.objectStore('video_progress');
  const customVideosStore = tx.objectStore('custom_videos');
  const outboxStore = tx.objectStore('sync_outbox');

  if (mode === 'replace') {
    await Promise.all([
      profileStore.clear(),
      pyqStore.clear(),
      osceStore.clear(),
      wardStore.clear(),
      ideasStore.clear(),
      annotationsStore.clear(),
      videoProgressStore.clear(),
      customVideosStore.clear(),
      outboxStore.clear(),
    ]);
  }

  let profileCount = 0;
  if (snapshot.profile) {
    const existing =
      mode === 'merge'
        ? await profileStore.get(DEFAULT_PROFILE_ID)
        : undefined;
    if (mode === 'replace' || isIncomingNewerOrEqual(existing, snapshot.profile)) {
      const normalizedProfile = { ...snapshot.profile, id: DEFAULT_PROFILE_ID };
      await profileStore.put(normalizedProfile);
      await outboxStore.put(
        createOutboxItem(
          'user_profile',
          DEFAULT_PROFILE_ID,
          normalizedProfile.deletedAt ? 'delete' : 'upsert',
          normalizedProfile,
          normalizedProfile.updatedAt,
        ),
      );
      profileCount = 1;
    }
  }

  let pyqCount = 0;
  for (const item of snapshot.pyqAttempts) {
    const existing = mode === 'merge' ? await pyqStore.get(item.id) : undefined;
    if (mode === 'replace' || isIncomingNewerOrEqual(existing, item)) {
      await pyqStore.put(item);
      await outboxStore.put(
        createOutboxItem(
          'pyq_attempt',
          item.id,
          item.deletedAt ? 'delete' : 'upsert',
          item,
          item.updatedAt,
        ),
      );
      pyqCount += 1;
    }
  }

  let osceCount = 0;
  for (const item of snapshot.osceSessions) {
    const existing = mode === 'merge' ? await osceStore.get(item.id) : undefined;
    if (mode === 'replace' || isIncomingNewerOrEqual(existing, item)) {
      await osceStore.put(item);
      await outboxStore.put(
        createOutboxItem(
          'osce_session',
          item.id,
          item.deletedAt ? 'delete' : 'upsert',
          item,
          item.updatedAt,
        ),
      );
      osceCount += 1;
    }
  }

  let wardCount = 0;
  for (const item of snapshot.wardCardStates) {
    const existing =
      mode === 'merge' ? await wardStore.get(item.cardId) : undefined;
    if (mode === 'replace' || isIncomingNewerOrEqual(existing, item)) {
      await wardStore.put(item);
      await outboxStore.put(
        createOutboxItem(
          'ward_card_state',
          item.cardId,
          item.deletedAt ? 'delete' : 'upsert',
          item,
          item.updatedAt,
        ),
      );
      wardCount += 1;
    }
  }

  let ideasCount = 0;
  for (const item of snapshot.ideasAssessments) {
    const existing =
      mode === 'merge' ? await ideasStore.get(item.id) : undefined;
    if (mode === 'replace' || isIncomingNewerOrEqual(existing, item)) {
      await ideasStore.put(item);
      await outboxStore.put(
        createOutboxItem(
          'ideas_assessment',
          item.id,
          item.deletedAt ? 'delete' : 'upsert',
          item,
          item.updatedAt,
        ),
      );
      ideasCount += 1;
    }
  }

  let annotationsCount = 0;
  for (const item of snapshot.studyAnnotations) {
    const existing =
      mode === 'merge' ? await annotationsStore.get(item.id) : undefined;
    if (mode === 'replace' || isIncomingNewerOrEqual(existing, item)) {
      await annotationsStore.put(item);
      await outboxStore.put(
        createOutboxItem(
          'study_annotation',
          item.id,
          item.deletedAt ? 'delete' : 'upsert',
          item,
          item.updatedAt,
        ),
      );
      annotationsCount += 1;
    }
  }

  let videoProgressCount = 0;
  for (const item of snapshot.videoProgress) {
    const existing =
      mode === 'merge' ? await videoProgressStore.get(item.videoId) : undefined;
    if (mode === 'replace' || isIncomingNewerOrEqual(existing, item)) {
      await videoProgressStore.put(item);
      await outboxStore.put(
        createOutboxItem(
          'video_progress',
          item.videoId,
          item.deletedAt ? 'delete' : 'upsert',
          item,
          item.updatedAt,
        ),
      );
      videoProgressCount += 1;
    }
  }

  let customVideosCount = 0;
  for (const item of snapshot.customVideos) {
    const existing =
      mode === 'merge' ? await customVideosStore.get(item.id) : undefined;
    if (mode === 'replace' || isIncomingNewerOrEqual(existing, item)) {
      await customVideosStore.put(item);
      await outboxStore.put(
        createOutboxItem(
          'custom_video',
          item.id,
          item.deletedAt ? 'delete' : 'upsert',
          item,
          item.updatedAt,
        ),
      );
      customVideosCount += 1;
    }
  }

  await tx.done;

  return {
    ok: true,
    counts: {
      profile: profileCount,
      pyqAttempts: pyqCount,
      osceSessions: osceCount,
      wardCardStates: wardCount,
      ideasAssessments: ideasCount,
      studyAnnotations: annotationsCount,
      videoProgress: videoProgressCount,
      customVideos: customVideosCount,
    },
  };
}

/**
 * Clears all mutable user data, ephemeral timers, and sync outbox entries.
 * Read-only `kb_*` stores remain intact.
 */
export async function clearAllUserData(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(
    [
      'user_profile',
      'pyq_attempts',
      'osce_sessions',
      'ward_card_state',
      'ideas_assessments',
      'study_annotations',
      'video_progress',
      'custom_videos',
      'active_timers',
      'sync_outbox',
    ],
    'readwrite',
  );

  await Promise.all([
    tx.objectStore('user_profile').clear(),
    tx.objectStore('pyq_attempts').clear(),
    tx.objectStore('osce_sessions').clear(),
    tx.objectStore('ward_card_state').clear(),
    tx.objectStore('ideas_assessments').clear(),
    tx.objectStore('study_annotations').clear(),
    tx.objectStore('video_progress').clear(),
    tx.objectStore('custom_videos').clear(),
    tx.objectStore('active_timers').clear(),
    tx.objectStore('sync_outbox').clear(),
  ]);

  await tx.done;
}
