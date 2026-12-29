import { ensureDeviceId, getDb, type UserProfileRecord } from '../db';
import { buildSyncEnvelope, createOutboxItem } from '../sync-envelope';

export const DEFAULT_PROFILE_ID = 'default' as const;

export type UserProfilePatch = Partial<
  Pick<
    UserProfileRecord,
    'track' | 'joiningDateIso' | 'targetSession' | 'themePreference'
  >
>;

export const profileRepo = {
  async getProfile(): Promise<UserProfileRecord | null> {
    const db = await getDb();
    const record = await db.get('user_profile', DEFAULT_PROFILE_ID);
    return record ?? null;
  },

  async saveProfile(patch: UserProfilePatch): Promise<UserProfileRecord> {
    const db = await getDb();
    const deviceId = await ensureDeviceId(db);
    const nowIso = new Date().toISOString();

    const tx = db.transaction(['user_profile', 'sync_outbox'], 'readwrite');
    const profileStore = tx.objectStore('user_profile');
    const existing = await profileStore.get(DEFAULT_PROFILE_ID);

    const record: UserProfileRecord = {
      ...buildSyncEnvelope({
        id: DEFAULT_PROFILE_ID,
        deviceId,
        existing,
        nowIso,
        syncStatus: 'pending',
      }),
      id: DEFAULT_PROFILE_ID,
      track: patch.track ?? existing?.track ?? '3yr_primary',
      joiningDateIso:
        patch.joiningDateIso !== undefined
          ? patch.joiningDateIso
          : (existing?.joiningDateIso ?? null),
      targetSession:
        patch.targetSession !== undefined
          ? patch.targetSession
          : (existing?.targetSession ?? null),
      themePreference:
        patch.themePreference ?? existing?.themePreference ?? 'system',
    };

    await profileStore.put(record);
    await tx
      .objectStore('sync_outbox')
      .put(
        createOutboxItem(
          'user_profile',
          DEFAULT_PROFILE_ID,
          'upsert',
          record,
          nowIso,
        ),
      );
    await tx.done;

    return record;
  },
};
