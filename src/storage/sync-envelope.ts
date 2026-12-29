import { createId } from './uuid';

export type SyncStatus = 'local' | 'pending' | 'synced' | 'conflict';

export type SyncEntityType =
  | 'user_profile'
  | 'pyq_attempt'
  | 'osce_session'
  | 'ward_card_state'
  | 'ideas_assessment'
  | 'study_annotation'
  | 'video_progress'
  | 'custom_video';

export interface SyncEnvelope {
  id: string;
  schemaVersion: 1;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  syncStatus: SyncStatus;
  serverVersion: number;
  deviceId: string;
}

export interface SyncOutboxItem {
  /** Deterministic key `${entityType}:${entityId}` to coalesce repeated edits */
  outboxKey: string;
  mutationId: string;
  entityType: SyncEntityType;
  entityId: string;
  op: 'upsert' | 'delete';
  payload: unknown;
  updatedAt: string;
  retryCount: number;
}

export function buildOutboxKey(
  entityType: SyncEntityType,
  entityId: string,
): string {
  return `${entityType}:${entityId}`;
}

export function buildSyncEnvelope(params: {
  id: string;
  deviceId: string;
  existing?: SyncEnvelope | null;
  nowIso?: string;
  syncStatus?: SyncStatus;
  deletedAt?: string | null;
}): SyncEnvelope {
  const nowIso = params.nowIso ?? new Date().toISOString();
  return {
    id: params.id,
    schemaVersion: 1,
    createdAt: params.existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
    deletedAt: params.deletedAt ?? null,
    syncStatus: params.syncStatus ?? 'pending',
    serverVersion: params.existing?.serverVersion ?? 0,
    deviceId: params.deviceId,
  };
}

export function createOutboxItem(
  entityType: SyncEntityType,
  entityId: string,
  op: 'upsert' | 'delete',
  payload: unknown,
  updatedAt: string,
): SyncOutboxItem {
  return {
    outboxKey: buildOutboxKey(entityType, entityId),
    mutationId: createId(),
    entityType,
    entityId,
    op,
    payload,
    updatedAt,
    retryCount: 0,
  };
}
