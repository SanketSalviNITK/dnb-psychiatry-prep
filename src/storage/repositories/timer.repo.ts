import type { PersistedTimerAnchor } from '@/domain/timer/clock';
import { getDb } from '../db';

/**
 * Ephemeral local-only repository for wall-clock timer anchors.
 * Intentionally NEVER writes to `sync_outbox`.
 */
export const timerRepo = {
  async getTimer(sessionId: string): Promise<PersistedTimerAnchor | null> {
    const db = await getDb();
    return (await db.get('active_timers', sessionId)) ?? null;
  },

  async listActiveTimers(): Promise<PersistedTimerAnchor[]> {
    const db = await getDb();
    return db.getAll('active_timers');
  },

  async saveTimer(anchor: PersistedTimerAnchor): Promise<PersistedTimerAnchor> {
    const db = await getDb();
    await db.put('active_timers', anchor);
    return anchor;
  },

  async deleteTimer(sessionId: string): Promise<void> {
    const db = await getDb();
    await db.delete('active_timers', sessionId);
  },
};
