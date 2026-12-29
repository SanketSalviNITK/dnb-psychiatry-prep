import type { KbBundle } from '@/domain/kb/schemas';
import { getDb } from './db';

export interface HydrateKbResult {
  hydrated: boolean;
  kbVersion: number;
}

/**
 * Idempotently hydrates read-only `kb_*` stores from a versioned KB bundle.
 * Never modifies mutable user stores, active timers, sync outbox, or `deviceId`.
 */
export async function hydrateKnowledgeBase(
  bundle: KbBundle,
): Promise<HydrateKbResult> {
  const db = await getDb();
  const targetVersion = bundle.manifest.kbVersion;
  const currentMeta = await db.get('kb_meta', 'installedKbVersion');

  if (currentMeta?.value === targetVersion) {
    return { hydrated: false, kbVersion: targetVersion };
  }

  const tx = db.transaction(
    [
      'kb_meta',
      'kb_pyqs',
      'kb_osce_stations',
      'kb_legal_cards',
      'kb_ward_cards',
      'kb_videos',
    ],
    'readwrite',
  );

  const pyqStore = tx.objectStore('kb_pyqs');
  const osceStore = tx.objectStore('kb_osce_stations');
  const legalStore = tx.objectStore('kb_legal_cards');
  const wardStore = tx.objectStore('kb_ward_cards');
  const videoStore = tx.objectStore('kb_videos');
  const metaStore = tx.objectStore('kb_meta');

  await Promise.all([
    pyqStore.clear(),
    osceStore.clear(),
    legalStore.clear(),
    wardStore.clear(),
    videoStore.clear(),
  ]);

  await Promise.all([
    ...bundle.pyqs.map((item) => pyqStore.put(item)),
    ...bundle.osceStations.map((item) => osceStore.put(item)),
    ...bundle.statuteCards.map((item) => legalStore.put(item)),
    ...bundle.mhcaFlows.map((item) => legalStore.put(item)),
    ...bundle.ipsCpgs.map((item) => legalStore.put(item)),
    ...bundle.wardCards.map((item) => wardStore.put(item)),
    ...bundle.videos.map((item) => videoStore.put(item)),
  ]);

  await Promise.all([
    metaStore.put({ key: 'installedKbVersion', value: targetVersion }),
    metaStore.put({ key: 'hydratedAt', value: new Date().toISOString() }),
  ]);

  await tx.done;
  return { hydrated: true, kbVersion: targetVersion };
}
