import type { PyqFrequencyTier, PyqPaper } from '@/domain/analytics/pyq-analysis';
import type { PyqQuestion } from '@/domain/kb/schemas';
import { ensureDeviceId, getDb, type PyqAttemptRecord } from '../db';
import { buildSyncEnvelope, createOutboxItem } from '../sync-envelope';
import { createId } from '../uuid';

export interface PyqFilter {
  paper?: PyqPaper;
  frequencyTier?: PyqFrequencyTier;
}

export interface PyqAttemptDraftInput {
  id?: string;
  pyqId: string;
  subpartDrafts: Record<string, string>;
  checkedRubricIds: string[];
  sectionScores: Record<string, number>;
  scoreAwarded: number;
  elapsedSec: number;
}

function sortByUpdatedDesc<T extends { updatedAt: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export const pyqRepo = {
  async listPyqs(filter?: PyqFilter): Promise<PyqQuestion[]> {
    const db = await getDb();
    if (filter?.paper) {
      const byPaper = await db.getAllFromIndex(
        'kb_pyqs',
        'by_paper',
        filter.paper,
      );
      if (filter.frequencyTier) {
        return byPaper.filter(
          (item) => item.frequencyTier === filter.frequencyTier,
        );
      }
      return byPaper;
    }

    if (filter?.frequencyTier) {
      return db.getAllFromIndex(
        'kb_pyqs',
        'by_frequency',
        filter.frequencyTier,
      );
    }

    return db.getAll('kb_pyqs');
  },

  async getPyq(id: string): Promise<PyqQuestion | null> {
    const db = await getDb();
    return (await db.get('kb_pyqs', id)) ?? null;
  },

  async getLatestAttempt(pyqId: string): Promise<PyqAttemptRecord | null> {
    const db = await getDb();
    const matches = await db.getAllFromIndex(
      'pyq_attempts',
      'by_pyq_id',
      pyqId,
    );
    const active = matches.filter((item) => item.deletedAt === null);
    return sortByUpdatedDesc(active)[0] ?? null;
  },

  async listAllAttempts(): Promise<PyqAttemptRecord[]> {
    const db = await getDb();
    const all = await db.getAll('pyq_attempts');
    return sortByUpdatedDesc(all.filter((item) => item.deletedAt === null));
  },

  /**
   * Saves an in-progress essay draft locally WITHOUT writing to `sync_outbox`.
   */
  async saveDraft(draft: PyqAttemptDraftInput): Promise<PyqAttemptRecord> {
    const db = await getDb();
    const deviceId = await ensureDeviceId(db);
    const nowIso = new Date().toISOString();
    const id = draft.id ?? createId();

    const tx = db.transaction('pyq_attempts', 'readwrite');
    const store = tx.objectStore('pyq_attempts');
    const existing = await store.get(id);

    const record: PyqAttemptRecord = {
      ...buildSyncEnvelope({
        id,
        deviceId,
        existing,
        nowIso,
        syncStatus: 'local',
      }),
      pyqId: draft.pyqId,
      status: 'draft',
      subpartDrafts: { ...draft.subpartDrafts },
      checkedRubricIds: [...draft.checkedRubricIds],
      sectionScores: { ...draft.sectionScores },
      scoreAwarded: draft.scoreAwarded,
      elapsedSec: draft.elapsedSec,
    };

    await store.put(record);
    await tx.done;
    return record;
  },

  /**
   * Saves a graded essay attempt and coalesces a `pyq_attempt` outbox mutation
   * inside one atomic `readwrite` transaction.
   */
  async saveGradedAttempt(
    attempt: PyqAttemptDraftInput,
  ): Promise<PyqAttemptRecord> {
    const db = await getDb();
    const deviceId = await ensureDeviceId(db);
    const nowIso = new Date().toISOString();
    const id = attempt.id ?? createId();

    const tx = db.transaction(['pyq_attempts', 'sync_outbox'], 'readwrite');
    const store = tx.objectStore('pyq_attempts');
    const existing = await store.get(id);

    const record: PyqAttemptRecord = {
      ...buildSyncEnvelope({
        id,
        deviceId,
        existing,
        nowIso,
        syncStatus: 'pending',
      }),
      pyqId: attempt.pyqId,
      status: 'graded',
      subpartDrafts: { ...attempt.subpartDrafts },
      checkedRubricIds: [...attempt.checkedRubricIds],
      sectionScores: { ...attempt.sectionScores },
      scoreAwarded: attempt.scoreAwarded,
      elapsedSec: attempt.elapsedSec,
    };

    await store.put(record);
    await tx
      .objectStore('sync_outbox')
      .put(createOutboxItem('pyq_attempt', id, 'upsert', record, nowIso));
    await tx.done;
    return record;
  },
};
