import type { SyncEnvelope, SyncOutboxItem } from './sync-envelope';

export interface PushOutboxResult {
  acknowledgedKeys: string[];
  failedKeys: string[];
}

export interface PullDeltaResult {
  records: SyncEnvelope[];
  cursorIso: string | null;
}

export interface CloudSyncAdapter {
  pushOutbox(items: SyncOutboxItem[]): Promise<PushOutboxResult>;
  pullDelta(sinceIso: string | null): Promise<PullDeltaResult>;
}

/**
 * V1 local-only adapter keeping the cloud sync boundary cleanly decoupled
 * from repositories and UI components.
 */
export class NoopLocalSyncAdapter implements CloudSyncAdapter {
  async pushOutbox(_items: SyncOutboxItem[]): Promise<PushOutboxResult> {
    return { acknowledgedKeys: [], failedKeys: [] };
  }

  async pullDelta(sinceIso: string | null): Promise<PullDeltaResult> {
    return { records: [], cursorIso: sinceIso };
  }
}

export const defaultSyncAdapter: CloudSyncAdapter = new NoopLocalSyncAdapter();
