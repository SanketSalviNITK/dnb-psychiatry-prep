import type { OsceBucket, OsceStation } from '@/domain/kb/schemas';
import {
  ensureDeviceId,
  getDb,
  type OsceSessionRecord,
  type OsceStationAttempt,
} from '../db';
import { buildSyncEnvelope, createOutboxItem } from '../sync-envelope';
import { createId } from '../uuid';

export interface OsceSessionDraftInput {
  id?: string;
  mode: OsceSessionRecord['mode'];
  stationIds: string[];
  currentIndex: number;
  status: OsceSessionRecord['status'];
  attemptsByStationId: Record<string, OsceStationAttempt>;
  totalScore: number;
  maxScore: number;
}

function sortByUpdatedDesc<T extends { updatedAt: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export const osceRepo = {
  async listStations(buckets?: OsceBucket[]): Promise<OsceStation[]> {
    const db = await getDb();
    if (!buckets || buckets.length === 0) {
      return db.getAll('kb_osce_stations');
    }
    if (buckets.length === 1) {
      return db.getAllFromIndex('kb_osce_stations', 'by_bucket', buckets[0]);
    }

    const tx = db.transaction('kb_osce_stations', 'readonly');
    const index = tx.objectStore('kb_osce_stations').index('by_bucket');
    const groups = await Promise.all(
      buckets.map((bucket) => index.getAll(bucket)),
    );
    await tx.done;

    const seen = new Set<string>();
    const merged: OsceStation[] = [];
    for (const group of groups) {
      for (const station of group) {
        if (!seen.has(station.id)) {
          seen.add(station.id);
          merged.push(station);
        }
      }
    }
    return merged;
  },

  async getStationsByIds(ids: string[]): Promise<OsceStation[]> {
    if (ids.length === 0) {
      return [];
    }
    const db = await getDb();
    const tx = db.transaction('kb_osce_stations', 'readonly');
    const store = tx.objectStore('kb_osce_stations');
    const found = await Promise.all(ids.map((id) => store.get(id)));
    await tx.done;
    return found.filter((station): station is OsceStation => Boolean(station));
  },

  async getLatestInProgressSession(): Promise<OsceSessionRecord | null> {
    const db = await getDb();
    const matches = await db.getAllFromIndex(
      'osce_sessions',
      'by_status',
      'in_progress',
    );
    const active = matches.filter((item) => item.deletedAt === null);
    return sortByUpdatedDesc(active)[0] ?? null;
  },

  async getSession(id: string): Promise<OsceSessionRecord | null> {
    const db = await getDb();
    return (await db.get('osce_sessions', id)) ?? null;
  },

  async listSessions(): Promise<OsceSessionRecord[]> {
    const db = await getDb();
    const all = await db.getAll('osce_sessions');
    return sortByUpdatedDesc(all.filter((item) => item.deletedAt === null));
  },

  async saveSession(
    draft: OsceSessionDraftInput,
    enqueueOutbox = true,
  ): Promise<OsceSessionRecord> {
    const db = await getDb();
    const deviceId = await ensureDeviceId(db);
    const nowIso = new Date().toISOString();
    const id = draft.id ?? createId();

    const storeNames = enqueueOutbox
      ? (['osce_sessions', 'sync_outbox'] as const)
      : (['osce_sessions'] as const);
    const tx = db.transaction(storeNames, 'readwrite');
    const sessionStore = tx.objectStore('osce_sessions');
    const existing = await sessionStore.get(id);

    const record: OsceSessionRecord = {
      ...buildSyncEnvelope({
        id,
        deviceId,
        existing,
        nowIso,
        syncStatus: enqueueOutbox ? 'pending' : 'local',
      }),
      mode: draft.mode,
      stationIds: [...draft.stationIds],
      currentIndex: draft.currentIndex,
      status: draft.status,
      attemptsByStationId: { ...draft.attemptsByStationId },
      totalScore: draft.totalScore,
      maxScore: draft.maxScore,
    };

    await sessionStore.put(record);
    if (enqueueOutbox) {
      await tx
        .objectStore('sync_outbox')
        .put(createOutboxItem('osce_session', id, 'upsert', record, nowIso));
    }
    await tx.done;

    return record;
  },
};
