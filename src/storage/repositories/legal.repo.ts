import type {
  IdeasComputedResult,
  IdeasInput,
} from '@/domain/ideas/calculator';
import type {
  IpsCpgBrief,
  MhcaFlowCard,
  StatuteCrosswalkCard,
} from '@/domain/kb/schemas';
import { ensureDeviceId, getDb, type IdeasAssessmentRecord } from '../db';
import { buildSyncEnvelope, createOutboxItem } from '../sync-envelope';
import { createId } from '../uuid';

function sortByUpdatedDesc<T extends { updatedAt: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export const legalRepo = {
  async listStatutes(): Promise<StatuteCrosswalkCard[]> {
    const db = await getDb();
    const cards = await db.getAllFromIndex(
      'kb_legal_cards',
      'by_kind',
      'statute_crosswalk',
    );
    return cards as StatuteCrosswalkCard[];
  },

  async listMhcaFlows(): Promise<MhcaFlowCard[]> {
    const db = await getDb();
    const cards = await db.getAllFromIndex(
      'kb_legal_cards',
      'by_kind',
      'mhca_workflow',
    );
    return cards as MhcaFlowCard[];
  },

  async listIpsCpgs(): Promise<IpsCpgBrief[]> {
    const db = await getDb();
    const cards = await db.getAllFromIndex(
      'kb_legal_cards',
      'by_kind',
      'ips_cpg_brief',
    );
    return cards as IpsCpgBrief[];
  },

  async saveIdeasAssessment(
    caseLabel: string,
    input: IdeasInput,
    result: IdeasComputedResult,
  ): Promise<IdeasAssessmentRecord> {
    const db = await getDb();
    const deviceId = await ensureDeviceId(db);
    const nowIso = new Date().toISOString();
    const id = createId();

    const record: IdeasAssessmentRecord = {
      ...buildSyncEnvelope({
        id,
        deviceId,
        nowIso,
        syncStatus: 'pending',
      }),
      caseLabel: caseLabel.trim() || 'Untitled Case',
      input: { ...input },
      result: { ...result },
    };

    const tx = db.transaction(
      ['ideas_assessments', 'sync_outbox'],
      'readwrite',
    );
    await tx.objectStore('ideas_assessments').put(record);
    await tx
      .objectStore('sync_outbox')
      .put(createOutboxItem('ideas_assessment', id, 'upsert', record, nowIso));
    await tx.done;

    return record;
  },

  async listIdeasAssessments(): Promise<IdeasAssessmentRecord[]> {
    const db = await getDb();
    const all = await db.getAll('ideas_assessments');
    return sortByUpdatedDesc(all.filter((item) => item.deletedAt === null));
  },

  async deleteIdeasAssessment(id: string): Promise<boolean> {
    const db = await getDb();
    const deviceId = await ensureDeviceId(db);
    const nowIso = new Date().toISOString();

    const tx = db.transaction(
      ['ideas_assessments', 'sync_outbox'],
      'readwrite',
    );
    const store = tx.objectStore('ideas_assessments');
    const existing = await store.get(id);
    if (!existing || existing.deletedAt !== null) {
      await tx.done;
      return false;
    }

    const tombstoned: IdeasAssessmentRecord = {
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
      .put(
        createOutboxItem('ideas_assessment', id, 'delete', tombstoned, nowIso),
      );
    await tx.done;

    return true;
  },
};
