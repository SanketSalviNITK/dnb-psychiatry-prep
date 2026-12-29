---
name: developing-dnb-psychiatry-pwa
description: Use when scaffolding, architecting, implementing, or reviewing code, schemas, timers, offline storage, or UI components for the DNB Psychiatry Prep Next.js + TypeScript + IndexedDB PWA, or when tempted to use SSR API routes, localStorage, setInterval timers, or hardcoded clinical/legal copy.
---

# Developing the DNB Psychiatry Offline-First PWA

## Overview

**Core principle:** Every feature in this Next.js + TypeScript + IndexedDB PWA MUST work reliably in **zero-signal Indian hospital wards**, enforce **wall-clock exam timing**, isolate **Zod-verified clinical/legal knowledge from UI**, and persist all user state through **cloud-sync-ready local repositories**.

Violating the letter of offline-first or clinical-data isolation violates its spirit. "Shipping fast with `localStorage`, API routes, `setInterval`, or inline legal text and fixing it later" creates broken airplane-mode exams, silent Safari crashes, and untrusted clinical content.

## When to Use

Use this skill when:
- Scaffolding the Next.js App Router PWA, Service Worker, or IndexedDB storage layer
- Implementing P0/P1 modules (18-Min PYQ Essay Architect, 4-Min OSCE Runner, BNS/BNSS/BSA & MHCA Cross-Walk, IDEAS Calculator, Offline Ward Cards, Residency Gatekeeper)
- Authoring or updating clinical/statutory JSON knowledge-base packs
- Reviewing PRs, writing tests, or troubleshooting offline/Safari/timer bugs

**Do NOT use when:**
- Doing initial exam/competitor product research (use `researching-dnb-psychiatry-features`)
- Building native Flutter/React Native/Kotlin apps (this skill is specific to the Next.js + TypeScript + IndexedDB Web PWA)

## Mandatory Engineering Workflow

Follow this exact sequence for every feature or module:

```
DNB Psychiatry PWA Development Checklist:
- [ ] Step 1: Model domain & KB types + Zod schemas in src/domain/ (zero React imports)
- [ ] Step 2: Implement/update IndexedDB schema & repository in src/storage/ (sync-ready + Safari-safe)
- [ ] Step 3: Build pure domain logic (timers, IDEAS, rubrics, SRS) with deterministic unit tests
- [ ] Step 4: Build static-safe `'use client'` UI consuming repositories & mandatory clinical badges
- [ ] Step 5: Verify Service Worker precaching, build-time KB validation, and offline airplane-mode tests
```

Load platform & storage implementation patterns from [references/pwa-offline-sync-patterns.md](references/pwa-offline-sync-patterns.md).
Load clinical KB schemas, ward UX rules, and testing contracts from [references/clinical-kb-ux-testing.md](references/clinical-kb-ux-testing.md).

## Non-Negotiable Architecture Rules

### 1. Offline-First Next.js App Router Discipline
- **Zero runtime API routes or live RSC fetches for core study/exam flows.** Configure Next.js static export (`output: 'export'`, consistent `trailingSlash: true`, `images: { unoptimized: true }`) so every core screen hydrates from precached static assets + IndexedDB.
- **Avoid dynamic `[id]` offline 404s:** For user-created or pack-updated drills, route via static shell pages with query params (e.g., `/pyq/drill/?id=...`, `/osce/session/?id=...`) OR pre-generate all fixed params via `generateStaticParams()`.
- **Serwist + Bundler Rule:** Use `@serwist/next` (never unmaintained `next-pwa`). Because `@serwist/next` relies on Webpack plugins, disable SW in `next dev` (`disable: process.env.NODE_ENV === 'development'`) and run production PWA builds via Webpack (`next build --webpack` when Next.js defaults to Turbopack) so `public/sw.js` is always emitted and verified.
- **Safe Client Guards:** Never access `window`, `indexedDB`, or `navigator` at module load or during SSR prerender. Always wrap UUID generation with a `crypto.getRandomValues` fallback (never raw `crypto.randomUUID()`, which crashes on non-HTTPS LAN devices).

### 2. Local-First, Cloud-Sync-Ready IndexedDB Contract
- **No `localStorage` for domain state or progress.** Use IndexedDB (`idb`) behind typed repository interfaces in `src/storage/repositories/` so a future cloud sync adapter plugs in without touching React components.
- **Separate read-only KB from mutable user state:** Hydrate versioned JSON packs into `kb_*` stores idempotently by `packVersion` without touching user progress stores.
- **Sync Envelope + Outbox Coalescing:** Every user-owned record MUST include `{ id, schemaVersion, createdAt, updatedAt, deletedAt, syncStatus, deviceId }`. Domain writes and `sync_outbox` updates share ONE `readwrite` transaction. **Coalesce outbox entries by `[entityType, entityId]`** and NEVER push ephemeral timer ticks or raw keystrokes into `sync_outbox`.
- **iOS Safari / WebKit Safety:**
  - NEVER index raw `boolean` fields in IndexedDB (`DataError` in WebKit); store `0 | 1` or filter in memory.
  - Request `navigator.storage?.persist?.()` gracefully and provide **JSON Export/Import backup** for user progress to mitigate Safari's 7-day storage eviction.

### 3. Wall-Clock Exam Timers (Zero `setInterval` Drift)
- **Never decrement a counter with `setInterval`.** Persist timestamp anchors (`startedAtEpochMs`, `accumulatedPausedMs`, `pausedAtEpochMs`, `segments[]`) in IndexedDB and compute `remainingMs` purely from `Date.now()`.
- **Wakeup & Expired-Restore Handling:** Reconcile on `visibilitychange`, `focus`, and page reload. If a restored station/essay already expired while the phone screen was locked (`remainingMs <= 0`), the UI MUST transition immediately into rubric/completion state—never leave the resident stuck on an expired `00:00` active screen.
- **No Stale Closure on Station Advance:** Pass explicit `durationSec` arguments when resetting and immediately starting the next OSCE station in one handler; never read a `useState` value updated in the same tick.

### 4. Clinical, Legal & Copyright Data Isolation
- **Single Source of Truth in `src/content/kb/`:** NEVER hardcode BNS/BNSS/BSA/MHCA sections, Clozapine/Lithium ranges, rating-scale cutoffs, or PYQ rubrics inside React JSX.
- **Build-Time Zod Validation Gate:** `npm run validate:kb` MUST run before `next build` and fail on missing `auditStamp` (`lastVerified`, `standardRef`, `confidenceTier`), missing dual-code fields on statutory items (`currentStatute` + `legacyEquivalent`), or broken cross-references.
- **Mandatory UI Provenance:** Every clinical/legal/OSCE card MUST render its `AuditStampBadge` (`Last Verified: YYYY-MM | Standard: ...`) and educational disclaimer (*"For DNB Psychiatry examination preparation only; not clinical decision support or legal advice."*).
- **Deterministic V1 Scoring:** All rubric totals, IDEAS `>=40%` calculations, and NBEMS `200/400` / `150/300` pass checks MUST be pure, unit-tested TypeScript functions—zero unconstrained LLM output.

### 5. Ward-Mobile Ergonomics
- Design mobile-first for one-handed 5–15 minute OPD/ward breaks: `>=44×44px` tap targets, dark/low-glare night-duty theme, `font-variant-numeric: tabular-nums` on all countdown clocks, `aria-live="polite"` timer warnings, and debounced local draft autosave + `beforeunload` protection on active 18-minute essays.

## Verification Gate (Before Marking Any Feature Done)

Every feature PR / milestone MUST pass all checks:
- [ ] `npm run validate:kb` passes (100% Zod schema compliance, zero missing audit stamps).
- [ ] `npm run test` (Vitest) passes: wall-clock timer sleep-jump & expired-restore tests, IDEAS boundary tests (`0, 6, 7, 13, 14, 19, 20`), outbox coalescing tests, and zero boolean IDB index keys.
- [ ] `npm run build` succeeds with `public/sw.js` generated and zero SSR `window`/`indexedDB` errors.
- [ ] Airplane-mode verification (Playwright or DevTools Offline): reload mid-18-min essay and mid-4-min OSCE station, confirm state recovery + dual-code search + IDEAS calc with network disabled.

## Rationalizations to Reject

| Excuse | Reality |
|--------|---------|
| "Use `localStorage` for MVP, migrate to IndexedDB later" | `localStorage` blocks the main thread, breaks structured OSCE/essay queries, lacks transactions/outbox, and forces a full storage rewrite. `idb` takes <1 hour to wire once. |
| "Just use Next.js API routes & Server Components—we'll add offline later" | Online-first RSC + API routes fundamentally break hospital-ward offline usage and require re-architecting every data hook later. |
| "`setInterval` is fine for a simple 4-minute countdown" | Mobile browsers throttle/freeze intervals when locked. Residents lose accurate OSCE/essay pacing on the first phone lock. |
| "Inline the BNS/MHCA and Clozapine text in React cards for speed" | Duplicating clinical/legal constants across JSX breaks medical auditing, drops `Last Verified` stamps, and risks stale or inconsistent thresholds. |
| "Boolean IndexedDB index works on Chrome desktop" | WebKit/iOS Safari throws `DataError` on boolean IDB index keys, breaking iPhone/iPad residents silently. |
| "Append every save/pause to `sync_outbox`—sync will dedupe later" | High-frequency timer checkpoints and typing saves bloat IndexedDB and cause sync storms. Coalesce outbox entries by `[entityType, entityId]`. |

## Red Flags — STOP and Fix Immediately

- Importing `idb` or accessing `window`/`localStorage`/`crypto.randomUUID()` directly inside a React Server Component or top-level module scope
- Using `next-pwa` instead of `@serwist/next`, or building with Turbopack without verifying `public/sw.js` emission
- Decrementing a `secondsLeft` state variable inside `setInterval`
- Putting `isBookmarked: boolean` in an IndexedDB `createIndex()` call
- Writing drug dosages, Clozapine ANC thresholds, Lithium toxicity cutoffs, or BNS/MHCA sections directly as JSX strings
- Shipping a clinical/legal card without `AuditStampBadge` and the exam-prep disclaimer
- Restoring an expired timer (`remainingMs <= 0`) without transitioning the runner UI out of active mode
