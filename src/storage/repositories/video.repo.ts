import type { VideoLesson } from '@/domain/kb/schemas';
import { parseYouTubeVideoId } from '@/domain/video/youtube';
import {
  ensureDeviceId,
  getDb,
  type CustomVideoRecord,
  type VideoProgressRecord,
} from '../db';
import { buildSyncEnvelope, createOutboxItem } from '../sync-envelope';
import { createId } from '../uuid';

function sortByUpdatedDesc<T extends { updatedAt: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export const videoRepo = {
  async listVideos(): Promise<VideoLesson[]> {
    const db = await getDb();
    return db.getAll('kb_videos');
  },

  async listVideosForEntity(entityId: string): Promise<VideoLesson[]> {
    const db = await getDb();
    const videos = await db.getAll('kb_videos');
    return videos.filter((video) => video.linkedEntityIds.includes(entityId));
  },

  async getProgressMap(): Promise<Record<string, VideoProgressRecord>> {
    const db = await getDb();
    const rows = await db.getAll('video_progress');
    const map: Record<string, VideoProgressRecord> = {};
    for (const row of rows) {
      if (row.deletedAt === null) {
        map[row.videoId] = row;
      }
    }
    return map;
  },

  async markWatched(videoId: string): Promise<VideoProgressRecord> {
    const db = await getDb();
    const deviceId = await ensureDeviceId(db);
    const nowIso = new Date().toISOString();

    const tx = db.transaction(['video_progress', 'sync_outbox'], 'readwrite');
    const store = tx.objectStore('video_progress');
    const existing = await store.get(videoId);

    const record: VideoProgressRecord = {
      ...buildSyncEnvelope({
        id: videoId,
        deviceId,
        existing,
        nowIso,
        syncStatus: 'pending',
      }),
      videoId,
      watchedFlag: 1,
      watchedAt: existing?.watchedAt ?? nowIso,
      quizAttemptsCount: existing?.quizAttemptsCount ?? 0,
      lastQuizAnswers: existing?.lastQuizAnswers ?? {},
      bestScore: existing?.bestScore ?? 0,
      lastScore: existing?.lastScore ?? 0,
      totalQuestions: existing?.totalQuestions ?? 0,
      quizPassedFlag: existing?.quizPassedFlag ?? 0,
      lastQuizAt: existing?.lastQuizAt ?? null,
    };

    await store.put(record);
    await tx
      .objectStore('sync_outbox')
      .put(
        createOutboxItem('video_progress', videoId, 'upsert', record, nowIso),
      );
    await tx.done;

    return record;
  },

  async saveQuizResult(
    videoId: string,
    answers: Record<string, number>,
    score: number,
    totalQuestions: number,
  ): Promise<VideoProgressRecord> {
    const db = await getDb();
    const deviceId = await ensureDeviceId(db);
    const nowIso = new Date().toISOString();
    const passed = totalQuestions > 0 && score / totalQuestions >= 0.66;

    const tx = db.transaction(['video_progress', 'sync_outbox'], 'readwrite');
    const store = tx.objectStore('video_progress');
    const existing = await store.get(videoId);

    const record: VideoProgressRecord = {
      ...buildSyncEnvelope({
        id: videoId,
        deviceId,
        existing,
        nowIso,
        syncStatus: 'pending',
      }),
      videoId,
      watchedFlag: existing?.watchedFlag ?? 0,
      watchedAt: existing?.watchedAt ?? null,
      quizAttemptsCount: (existing?.quizAttemptsCount ?? 0) + 1,
      lastQuizAnswers: { ...answers },
      bestScore: Math.max(existing?.bestScore ?? 0, score),
      lastScore: score,
      totalQuestions,
      quizPassedFlag: existing?.quizPassedFlag === 1 || passed ? 1 : 0,
      lastQuizAt: nowIso,
    };

    await store.put(record);
    await tx
      .objectStore('sync_outbox')
      .put(
        createOutboxItem('video_progress', videoId, 'upsert', record, nowIso),
      );
    await tx.done;

    return record;
  },

  async listCustomVideos(entityKey?: string): Promise<CustomVideoRecord[]> {
    const db = await getDb();
    const rows = entityKey
      ? await db.getAllFromIndex('custom_videos', 'by_entity_key', entityKey)
      : await db.getAll('custom_videos');
    return sortByUpdatedDesc(rows.filter((row) => row.deletedAt === null));
  },

  async addCustomVideo(
    entityKey: string,
    youtubeId: string,
    title: string,
  ): Promise<CustomVideoRecord> {
    const normalizedKey = entityKey.trim();
    const normalizedTitle = title.trim();
    const parsedVideoId = parseYouTubeVideoId(youtubeId);

    if (!normalizedKey) {
      throw new Error('Entity key cannot be empty.');
    }
    if (!normalizedTitle) {
      throw new Error('Video title cannot be empty.');
    }
    if (!parsedVideoId) {
      throw new Error('Please provide a valid YouTube video URL or 11-character ID.');
    }

    const db = await getDb();
    const deviceId = await ensureDeviceId(db);
    const nowIso = new Date().toISOString();
    const id = createId();

    const record: CustomVideoRecord = {
      ...buildSyncEnvelope({
        id,
        deviceId,
        nowIso,
        syncStatus: 'pending',
      }),
      entityKey: normalizedKey,
      youtubeId: parsedVideoId,
      title: normalizedTitle,
      watchedFlag: 0,
      watchedAt: null,
      reflectionNote: null,
    };

    const tx = db.transaction(['custom_videos', 'sync_outbox'], 'readwrite');
    await tx.objectStore('custom_videos').put(record);
    await tx
      .objectStore('sync_outbox')
      .put(createOutboxItem('custom_video', id, 'upsert', record, nowIso));
    await tx.done;

    return record;
  },

  async markCustomVideoWatched(
    id: string,
    reflectionNote?: string,
  ): Promise<CustomVideoRecord | null> {
    const db = await getDb();
    const deviceId = await ensureDeviceId(db);
    const nowIso = new Date().toISOString();

    const tx = db.transaction(['custom_videos', 'sync_outbox'], 'readwrite');
    const store = tx.objectStore('custom_videos');
    const existing = await store.get(id);

    if (!existing || existing.deletedAt !== null) {
      await tx.done;
      return null;
    }

    const record: CustomVideoRecord = {
      ...existing,
      ...buildSyncEnvelope({
        id,
        deviceId,
        existing,
        nowIso,
        syncStatus: 'pending',
      }),
      watchedFlag: 1,
      watchedAt: existing.watchedAt ?? nowIso,
      reflectionNote:
        reflectionNote !== undefined
          ? reflectionNote.trim() || null
          : existing.reflectionNote,
    };

    await store.put(record);
    await tx
      .objectStore('sync_outbox')
      .put(createOutboxItem('custom_video', id, 'upsert', record, nowIso));
    await tx.done;

    return record;
  },

  async deleteCustomVideo(id: string): Promise<void> {
    const db = await getDb();
    const deviceId = await ensureDeviceId(db);
    const nowIso = new Date().toISOString();

    const tx = db.transaction(['custom_videos', 'sync_outbox'], 'readwrite');
    const store = tx.objectStore('custom_videos');
    const existing = await store.get(id);

    if (!existing || existing.deletedAt !== null) {
      await tx.done;
      return;
    }

    const tombstoned: CustomVideoRecord = {
      ...existing,
      ...buildSyncEnvelope({
        id,
        deviceId,
        existing,
        nowIso,
        syncStatus: 'pending',
        deletedAt: nowIso,
      }),
    };

    await store.put(tombstoned);
    await tx
      .objectStore('sync_outbox')
      .put(createOutboxItem('custom_video', id, 'delete', tombstoned, nowIso));
    await tx.done;
  },
};
