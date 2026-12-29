import type { WardCard } from '@/domain/kb/schemas';
import { advanceLeitnerCard, type LeitnerOutcome } from '@/domain/srs/scheduler';
import { ensureDeviceId, getDb, type WardCardStateRecord } from '../db';
import { buildSyncEnvelope, createOutboxItem } from '../sync-envelope';

export const wardRepo = {
  async listCards(category?: WardCard['category']): Promise<WardCard[]> {
    const db = await getDb();
    if (category) {
      return db.getAllFromIndex('kb_ward_cards', 'by_category', category);
    }
    return db.getAll('kb_ward_cards');
  },

  async getCardStateMap(): Promise<Record<string, WardCardStateRecord>> {
    const db = await getDb();
    const states = await db.getAll('ward_card_state');
    const map: Record<string, WardCardStateRecord> = {};
    for (const state of states) {
      if (state.deletedAt === null) {
        map[state.cardId] = state;
      }
    }
    return map;
  },

  async toggleBookmark(cardId: string): Promise<WardCardStateRecord> {
    const db = await getDb();
    const deviceId = await ensureDeviceId(db);
    const nowIso = new Date().toISOString();

    const tx = db.transaction(['ward_card_state', 'sync_outbox'], 'readwrite');
    const store = tx.objectStore('ward_card_state');
    const existing = await store.get(cardId);

    const record: WardCardStateRecord = {
      ...buildSyncEnvelope({
        id: cardId,
        deviceId,
        existing,
        nowIso,
        syncStatus: 'pending',
      }),
      cardId,
      bookmarkedFlag: existing?.bookmarkedFlag === 1 ? 0 : 1,
      leitnerBox: existing?.leitnerBox ?? 1,
      dueAtIso: existing?.dueAtIso ?? null,
      lastReviewedAt: existing?.lastReviewedAt ?? null,
    };

    await store.put(record);
    await tx
      .objectStore('sync_outbox')
      .put(
        createOutboxItem('ward_card_state', cardId, 'upsert', record, nowIso),
      );
    await tx.done;

    return record;
  },

  async recordSrsReview(
    cardId: string,
    outcome: LeitnerOutcome,
    nowIso = new Date().toISOString(),
  ): Promise<WardCardStateRecord> {
    const db = await getDb();
    const deviceId = await ensureDeviceId(db);

    const tx = db.transaction(['ward_card_state', 'sync_outbox'], 'readwrite');
    const store = tx.objectStore('ward_card_state');
    const existing = await store.get(cardId);

    const { nextBox, dueAtIso } = advanceLeitnerCard(
      existing?.leitnerBox ?? 1,
      outcome,
      nowIso,
    );

    const record: WardCardStateRecord = {
      ...buildSyncEnvelope({
        id: cardId,
        deviceId,
        existing,
        nowIso,
        syncStatus: 'pending',
      }),
      cardId,
      bookmarkedFlag: existing?.bookmarkedFlag ?? 0,
      leitnerBox: nextBox,
      dueAtIso,
      lastReviewedAt: nowIso,
    };

    await store.put(record);
    await tx
      .objectStore('sync_outbox')
      .put(
        createOutboxItem('ward_card_state', cardId, 'upsert', record, nowIso),
      );
    await tx.done;

    return record;
  },
};
