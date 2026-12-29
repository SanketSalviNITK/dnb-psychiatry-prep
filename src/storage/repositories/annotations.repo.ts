import type { StudyPriorityLevel } from '@/domain/analytics/pyq-analysis';
import {
  ensureDeviceId,
  getDb,
  type HighlightColor,
  type StudyAnnotationRecord,
  type StudyEntityType,
} from '../db';
import { buildSyncEnvelope, createOutboxItem } from '../sync-envelope';
import { createId } from '../uuid';

export function buildAnnotationId(
  entityType: StudyEntityType,
  entityId: string,
): string {
  return `${entityType}:${entityId}`;
}

function sortByUpdatedDesc<T extends { updatedAt: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

async function mutateAnnotation(
  entityType: StudyEntityType,
  entityId: string,
  updater: (
    current: StudyAnnotationRecord,
    nowIso: string,
  ) => StudyAnnotationRecord | null,
): Promise<StudyAnnotationRecord> {
  const db = await getDb();
  const deviceId = await ensureDeviceId(db);
  const nowIso = new Date().toISOString();
  const id = buildAnnotationId(entityType, entityId);

  const tx = db.transaction(['study_annotations', 'sync_outbox'], 'readwrite');
  const store = tx.objectStore('study_annotations');
  const existing = await store.get(id);

  const base: StudyAnnotationRecord = existing ?? {
    ...buildSyncEnvelope({
      id,
      deviceId,
      nowIso,
      syncStatus: 'pending',
    }),
    entityType,
    entityId,
    priority: 'none',
    highlights: [],
    personalTips: [],
  };

  const next = updater(base, nowIso);
  if (!next) {
    await tx.done;
    return base;
  }

  const record: StudyAnnotationRecord = {
    ...next,
    ...buildSyncEnvelope({
      id,
      deviceId,
      existing,
      nowIso,
      syncStatus: 'pending',
    }),
    entityType,
    entityId,
  };

  await store.put(record);
  await tx
    .objectStore('sync_outbox')
    .put(createOutboxItem('study_annotation', id, 'upsert', record, nowIso));
  await tx.done;

  return record;
}

export const annotationsRepo = {
  async getAnnotation(
    entityType: StudyEntityType,
    entityId: string,
  ): Promise<StudyAnnotationRecord | null> {
    const db = await getDb();
    const record = await db.get(
      'study_annotations',
      buildAnnotationId(entityType, entityId),
    );
    return record && record.deletedAt === null ? record : null;
  },

  async listAllAnnotations(): Promise<StudyAnnotationRecord[]> {
    const db = await getDb();
    const all = await db.getAll('study_annotations');
    return sortByUpdatedDesc(all.filter((item) => item.deletedAt === null));
  },

  async listByPriority(
    priority: StudyPriorityLevel,
  ): Promise<StudyAnnotationRecord[]> {
    const db = await getDb();
    const matches = await db.getAllFromIndex(
      'study_annotations',
      'by_priority',
      priority,
    );
    return sortByUpdatedDesc(matches.filter((item) => item.deletedAt === null));
  },

  async setPriority(
    entityType: StudyEntityType,
    entityId: string,
    priority: StudyPriorityLevel,
  ): Promise<StudyAnnotationRecord> {
    return mutateAnnotation(entityType, entityId, (current) => ({
      ...current,
      priority,
    }));
  },

  async toggleHighlight(
    entityType: StudyEntityType,
    entityId: string,
    blockKey: string,
    snippet: string,
    color: HighlightColor,
  ): Promise<StudyAnnotationRecord> {
    const normalizedSnippet = snippet.trim();
    if (!normalizedSnippet) {
      throw new Error('Highlight snippet cannot be empty.');
    }

    return mutateAnnotation(entityType, entityId, (current, nowIso) => {
      const existingIndex = current.highlights.findIndex(
        (h) => h.blockKey === blockKey && h.snippet === normalizedSnippet,
      );
      if (existingIndex >= 0) {
        const nextHighlights = current.highlights.filter(
          (_, idx) => idx !== existingIndex,
        );
        return { ...current, highlights: nextHighlights };
      }

      return {
        ...current,
        highlights: [
          ...current.highlights,
          {
            id: createId(),
            blockKey,
            snippet: normalizedSnippet,
            color,
            createdAt: nowIso,
          },
        ],
      };
    });
  },

  async addPersonalTip(
    entityType: StudyEntityType,
    entityId: string,
    tip: string,
  ): Promise<StudyAnnotationRecord> {
    const trimmed = tip.trim();
    if (!trimmed) {
      throw new Error('Personal tip cannot be empty.');
    }

    return mutateAnnotation(entityType, entityId, (current) => ({
      ...current,
      personalTips: [...current.personalTips, trimmed],
    }));
  },

  async removePersonalTip(
    entityType: StudyEntityType,
    entityId: string,
    index: number,
  ): Promise<StudyAnnotationRecord> {
    return mutateAnnotation(entityType, entityId, (current) => {
      if (index < 0 || index >= current.personalTips.length) {
        return null;
      }
      return {
        ...current,
        personalTips: current.personalTips.filter((_, idx) => idx !== index),
      };
    });
  },
};
