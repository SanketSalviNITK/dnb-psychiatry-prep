# PWA, Offline Storage, Sync & Timer Patterns

## Contents
- Next.js App Router + Serwist Static Export Setup
- Recommended Project Structure
- IndexedDB Schema & Safari/WebKit Guardrails
- Sync Envelope & Outbox Coalescing Pattern
- Safe UUID Helper (Non-HTTPS LAN Safe)
- Wall-Clock Timer State Machine & Expired-Restore Contract

---

## Next.js App Router + Serwist Static Export Setup

Use `@serwist/next` + `serwist` (never legacy `next-pwa`).

```ts
// next.config.ts
import type { NextConfig } from 'next';
import withSerwistInit from '@serwist/next';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

const withSerwist = withSerwistInit({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  swUrl: `${basePath}/sw.js`,
  scope: `${basePath}/`,
  reloadOnOnline: false, // Never force-reload mid-OSCE or mid-essay when signal flickers!
  disable: process.env.NODE_ENV === 'development',
});

const nextConfig: NextConfig = {
  output: 'export',
  basePath: basePath || undefined,
  assetPrefix: basePath || undefined,
  trailingSlash: true, // Prevents offline SW route mismatch 404s
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default withSerwist(nextConfig);
```

*(For GitHub Pages subpath hosting, include `public/.nojekyll` so `_next/` chunks are served, and prefix `start_url`, `scope`, and icon `src` paths in `src/app/manifest.ts` with `process.env.NEXT_PUBLIC_BASE_PATH ?? ''`.)*

**Build scripts (`package.json`):**
```json
{
  "scripts": {
    "dev": "next dev --turbopack",
    "validate:kb": "tsx src/domain/kb/validate-kb.ts",
    "build": "npm run validate:kb && next build --webpack",
    "test": "vitest run"
  }
}
```

**Critical PWA Rule (`reloadOnOnline: false`):** Hospital corridors constantly flip between offline and 1-bar signal. Setting `reloadOnOnline: true` would wipe an active 18-minute essay or 4-minute OSCE screen mid-drill. Surface a subtle non-blocking offline/online pill instead.

**Static Shell Routing:** Prefer query-param shell routes (`/pyq/drill/?id=...`, `/osce/session/?id=...`) or pre-generated `generateStaticParams()` so any hydrated KB item opens cleanly offline without RSC network round-trips. Always wrap any `'use client'` component calling `useSearchParams()` inside a `<Suspense>` boundary in its `page.tsx`, otherwise `next build` fails under `output: 'export'`.

---

## Recommended Project Structure

```text
src/
├── app/                         # Static App Router shell pages + manifest.ts + sw.ts
│   ├── layout.tsx               # App shell, SW bootstrap, offline pill, disclaimer footer
│   ├── manifest.ts              # Next.js PWA manifest (display: 'standalone')
│   ├── page.tsx                 # Track-aware dashboard (3-Yr | 2-Yr | Practical-Only)
│   ├── onboarding/page.tsx
│   ├── pyq/page.tsx & pyq/drill/page.tsx
│   ├── osce/page.tsx & osce/session/page.tsx
│   ├── medico-legal/page.tsx & mhca/page.tsx & ideas/page.tsx
│   └── ward-cards/page.tsx
├── content/kb/                  # Versioned, Zod-validated JSON Knowledge Base (SSOT)
│   ├── manifest.json            # kbVersion, publishedAt, counts
│   ├── pyqs/                    # paper-1.json .. paper-4.json
│   ├── osce/stations.json
│   ├── legal/                   # statutes-crosswalk.json, mhca-flows.json, ips-cpgs.json
│   └── ward-cards/              # psychopharm.json, rating-scales.json, nosology-diffs.json
├── domain/                      # Pure TypeScript (ZERO React/window/IDB imports)
│   ├── kb/schemas.ts & validate-kb.ts
│   ├── timer/clock.ts           # Pure wall-clock math (computeTimerSnapshot)
│   ├── ideas/calculator.ts      # Pure IDEAS >=40% scoring
│   ├── scoring/nbems.ts         # Pure 200/400 theory & 150/300 practical checks
│   └── srs/scheduler.ts         # Supporting Leitner/SM-2 interval math
├── storage/                     # IndexedDB (idb), hydration, repositories & sync contract
│   ├── db.ts
│   ├── uuid.ts                  # Safe UUID with getRandomValues fallback
│   ├── sync-envelope.ts
│   ├── kb-hydrator.ts
│   ├── backup.ts                # JSON export/import for resident device safety
│   └── repositories/            # Domain repos (UI imports ONLY these, never raw idb)
└── components/                  # Pure UI components + AuditStampBadge + DualCodeBadge
```

---

## IndexedDB Schema & Safari/WebKit Guardrails

1. **Separate Stores by Lifecycle:**
   - **Read-only KB:** `kb_meta`, `kb_pyqs`, `kb_osce_stations`, `kb_legal_cards`, `kb_ward_cards` (idempotently refreshed when `manifest.kbVersion` increments).
   - **Mutable User State:** `user_profile`, `pyq_attempts`, `osce_sessions`, `reference_user_state`, `ideas_assessments`, `srs_progress`.
   - **Ephemeral Local-Only Checkpoints:** `active_timers` (NOT pushed to `sync_outbox` on pause/resume).
   - **Sync Queue:** `sync_outbox`.
2. **NO Boolean Index Keys:** Never call `store.createIndex('by_bookmarked', 'isBookmarked')` when `isBookmarked` is `boolean`. Use `bookmarkedFlag: 0 | 1` or filter in memory.
3. **Storage Persistence & Backup:**
   - Call `navigator.storage?.persist?.()` once after user completes onboarding (non-blocking, wrapped in `try/catch`).
   - Ship `exportUserDataJson()` and `importUserDataJson()` in `src/storage/backup.ts` so residents can back up attempts/notes across devices or before clearing browser data.

---

## Sync Envelope & Outbox Coalescing Pattern

Every mutable user record embeds `SyncEnvelope`:

```ts
export type SyncStatus = 'local' | 'pending' | 'synced' | 'conflict';

export interface SyncEnvelope {
  id: string;
  schemaVersion: number;
  createdAt: string;       // ISO-8601 UTC
  updatedAt: string;       // ISO-8601 UTC
  deletedAt: string | null; // Tombstone for future cloud sync
  syncStatus: SyncStatus;
  serverVersion: number;   // 0 until first cloud ACK
  deviceId: string;
}

export interface SyncOutboxItem {
  /** Deterministic key `${entityType}:${entityId}` to coalesce repeated updates */
  outboxKey: string;
  mutationId: string;
  entityType: 'user_profile' | 'pyq_attempt' | 'osce_session' | 'reference_user_state' | 'ideas_assessment' | 'srs_progress';
  entityId: string;
  op: 'upsert' | 'delete';
  payload: unknown;
  updatedAt: string;
  retryCount: number;
}
```

**Why `keyPath: 'outboxKey'` (`${entityType}:${entityId}`):**
Calling `tx.objectStore('sync_outbox').put(...)` inside the same `readwrite` transaction as the domain store automatically **coalesces** multiple edits to the same entity into a single latest mutation, preventing outbox bloat without extra queries.

**Cloud Sync Boundary (V2 Ready):**
Define `CloudSyncAdapter` in `src/storage/sync-adapter.ts` (`pushOutbox`, `pullDelta`). V1 binds a `NoopLocalSyncAdapter`; V2 swaps in Supabase/REST with zero UI or domain changes.

---

## Safe UUID Helper (Non-HTTPS LAN Safe)

Never call `crypto.randomUUID()` directly (throws on `http://192.168.x.x` mobile LAN testing):

```ts
// src/storage/uuid.ts
export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
```

---

## Wall-Clock Timer State Machine & Expired-Restore Contract

Keep all timing math pure in `src/domain/timer/clock.ts` so Vitest can test sleep jumps deterministically without fake timers:

```ts
// src/domain/timer/clock.ts
export interface TimerSegment {
  id: string;
  label: string;
  durationMs: number;
}

export interface PersistedTimerAnchor {
  sessionId: string;
  startedAtMs: number | null;
  pausedAtMs: number | null;
  accumulatedPauseMs: number;
  segments: TimerSegment[];
}

export interface TimerSnapshot {
  status: 'idle' | 'running' | 'paused' | 'expired';
  elapsedMs: number;
  remainingTotalMs: number;
  currentSegmentIndex: number;
  segmentRemainingMs: number;
  isExpired: boolean;
}

export function computeTimerSnapshot(
  anchor: PersistedTimerAnchor,
  nowMs: number
): TimerSnapshot {
  const totalDurationMs = anchor.segments.reduce((sum, s) => sum + s.durationMs, 0);
  if (anchor.startedAtMs === null) {
    return {
      status: 'idle',
      elapsedMs: 0,
      remainingTotalMs: totalDurationMs,
      currentSegmentIndex: 0,
      segmentRemainingMs: anchor.segments[0]?.durationMs ?? 0,
      isExpired: false,
    };
  }

  const effectiveNow = anchor.pausedAtMs ?? nowMs;
  const elapsedMs = Math.max(0, effectiveNow - anchor.startedAtMs - anchor.accumulatedPauseMs);
  const remainingTotalMs = Math.max(0, totalDurationMs - elapsedMs);

  if (remainingTotalMs === 0) {
    return {
      status: 'expired',
      elapsedMs: totalDurationMs,
      remainingTotalMs: 0,
      currentSegmentIndex: Math.max(0, anchor.segments.length - 1),
      segmentRemainingMs: 0,
      isExpired: true,
    };
  }

  let cursor = 0;
  let segIdx = 0;
  let segRemaining = 0;
  for (let i = 0; i < anchor.segments.length; i++) {
    const segEnd = cursor + anchor.segments[i].durationMs;
    if (elapsedMs < segEnd) {
      segIdx = i;
      segRemaining = segEnd - elapsedMs;
      break;
    }
    cursor = segEnd;
  }

  return {
    status: anchor.pausedAtMs !== null ? 'paused' : 'running',
    elapsedMs,
    remainingTotalMs,
    currentSegmentIndex: segIdx,
    segmentRemainingMs: segRemaining,
    isExpired: false,
  };
}
```

**Mandatory UI Integration Rules:**
1. **Restore check:** When booting an OSCE or Essay runner from `active_timers`, compute `const snap = computeTimerSnapshot(saved, Date.now())` FIRST. If `snap.isExpired` is `true`, transition immediately to `'rubric_grading'` (or `'completed'`)—never render `'station_active'` at `00:00`.
2. **Explicit duration on advance:** `startStation(nextStation.durationSec * 1000)` MUST accept duration as a parameter rather than reading a React state variable updated earlier in the same event handler.
3. **Wakeup reconciliation:** Recompute on `visibilitychange` (`visible`) and `window.focus`; use a `250ms` UI interval strictly to re-run `computeTimerSnapshot(anchor, Date.now())`.
