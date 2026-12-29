# DNB Psychiatry Prep Offline-First PWA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete V1 offline-first Next.js + TypeScript + IndexedDB PWA for Indian NBEMS DNB Psychiatry exam preparation (**Quiet Eucalyptus** theme, Approach A P0 MVP suite), deployable to GitHub Pages at `/dnb-psychiatry-prep/`.

**Architecture:** Fully static Next.js App Router export (`output: 'export'`, `trailingSlash: true`, subpath-aware `NEXT_PUBLIC_BASE_PATH`) paired with `@serwist/next` (`reloadOnOnline: false`, Webpack production build) and client-side IndexedDB (`idb`) behind cloud-sync-ready repositories (`SyncEnvelope` + coalesced `sync_outbox`). All clinical, statutory, PYQ, and OSCE knowledge lives in Zod-validated JSON packs under `src/content/kb/`, separated strictly from pure domain logic (`src/domain/`) and `'use client'` UI shells (`src/components/`, `src/app/`).

**Tech Stack:** Next.js (App Router, static export), React, TypeScript (`strict: true`), Tailwind CSS, `lucide-react`, `idb`, `zod`, `@serwist/next`, `serwist`, `tsx`, Vitest, `fake-indexeddb`, `@testing-library/react`, Playwright.

**Spec:** [docs/superpowers/specs/2026-12-29-dnb-psychiatry-pwa-design.md](../specs/2026-12-29-dnb-psychiatry-pwa-design.md)  
**Platform Skill:** `.agents/skills/developing-dnb-psychiatry-pwa/SKILL.md`

---

## Global Constraints

- **Offline-first static export:** `output: 'export'`, `trailingSlash: true`, `images: { unoptimized: true }`, zero runtime API routes or live RSC fetches for core study flows; all dynamic drill routes use static shell pages + query params with `<Suspense>` around `useSearchParams()`.
- **Subpath HTTPS (GitHub Pages):** Respect `NEXT_PUBLIC_BASE_PATH` (`''` locally, `'/dnb-psychiatry-prep'` in GitHub Pages builds) across `next.config.ts`, `manifest.ts`, Serwist `swUrl`/`scope`, and `public/.nojekyll`.
- **Serwist bundler discipline:** Never use `next-pwa`; set `reloadOnOnline: false` and `disable: process.env.NODE_ENV === 'development'`; production build runs `"npm run validate:kb && next build --webpack"`.
- **Storage discipline:** Zero `localStorage` for domain state or progress; zero raw `boolean` keys in IndexedDB `createIndex()` calls (use `0 | 1` numeric flags); ephemeral `active_timers` never writes to `sync_outbox`; milestone saves write domain + coalesced `sync_outbox` (`keyPath: 'outboxKey' = "${entityType}:${entityId}"`) in one `readwrite` transaction; never call raw `crypto.randomUUID()` without `getRandomValues` fallback.
- **Wall-clock timers:** Zero `setInterval` counter decrementing; compute remaining time purely via `computeTimerSnapshot(anchor, Date.now())` and reconcile on `visibilitychange`, `focus`, and reload; OSCE uses station-by-station 4-min anchors (expired restore holds on Station N `rubric_grading`), PYQ Essay uses continuous multi-segment 18-min anchors.
- **Clinical & legal provenance:** Zero hardcoded drug thresholds, rating-scale cutoffs, or statutory citations in React JSX; every KB record validates at build time with `EditorialMetaSchema` (`reviewStatus: 'pending_sme_signoff'` for V1 starter pack, `disclaimerKey: 'edu_prep_only'`); every clinical/legal/OSCE card renders `<AuditStampBadge />` and the exam-prep disclaimer; PYQ prompts use honest `"Representative NBEMS-pattern prompt (Paper X)"` labels.
- **Visual & ward ergonomics (Quiet Eucalyptus):** Daylight `#F6F8F6` / `#FFFFFF` / `#1F6B5C`, Night-Duty Dark `#0F171A` / `#162226` / `#4DB89E`, crimson (`#A93226` / `#F28B82`) strictly for critical safety alerts, amber (`#9A5B13` / `#F0B45B`) for 30s warnings & caveats, `tabular-nums` on clocks/scores, `>=44×44px` tap targets.
- **Plain, intuitive UI copy (Zero Tech Jargon):** Never render developer/schema jargon (`IndexedDB`, `KB v1`, `VERIFIED_PRIMARY`, `Leitner SRS`, `Deterministic`, `Sync Queue`, `Outbox`, `Noop`) in visible UI copy. Use clear, doctor-friendly labels (`Works Offline`, `Quick Review`, `Examiner Checklist`, `Section Marks`, `New Law (2023)` / `Old Law`, `60-Sec Summary`, `Tips to Remember`, `Highlight`, `Priority`), and keep provenance badges calm and human-readable (`Updated Dec 2026 · Study draft`) rather than screaming uppercase enum tags.
- **V1 free & deterministic:** 100% free and unlocked with zero LLM calls, auth, or paywalls.

## Review Focus

1. **Device clock skew (`nowMs < startedAtMs`):** `computeTimerSnapshot` clamps `elapsedMs >= 0` and never returns negative elapsed time or `NaN` -> pinned in Task 2 (`clock.test.ts`).
2. **Corrupt / incompatible JSON backup import:** `importUserDataJson` validates syntax + Zod schema before touching IDB and leaves existing records intact on failure -> pinned in Task 4 (`storage.test.ts`).
3. **Invalid or missing query params on shell routes (`/pyq/drill/?id=missing`, `/osce/session/`):** renders calm recovery UI with link back to directory instead of infinite spinner or crash -> pinned in Tasks 6 & 7.
4. **Mid-drill resume after phone sleep past expiry (`remainingMs <= 0`):** immediately lands on `rubric_grading` with `"Time expired"` while preserving essay drafts and holding OSCE Station 2 until explicit `"Save & Next Station"` -> pinned in Tasks 6, 7 & 10.
5. **Subpath deployment asset & SW resolution (`/dnb-psychiatry-prep/`):** manifest `start_url`/`scope`/icons, internal links, and offline SW precaching work with zero 404s under subpath -> pinned in Tasks 1 & 10.

---

## File Map

```text
.github/workflows/deploy-pages.yml          # CI validate:kb + test + subpath build + Pages deploy
next.config.ts                              # output:'export', basePath, trailingSlash, @serwist/next
vitest.config.ts                            # Vitest + jsdom + fake-indexeddb setup
playwright.config.ts                        # Offline subpath E2E runner
public/.nojekyll                            # GitHub Pages _next/ static serving marker
public/icons/icon-192.png & icon-512.png    # Quiet Eucalyptus PWA manifest icons
src/lib/base-path.ts                        # getBasePath() & withBasePath(path)
src/app/globals.css                         # Quiet Eucalyptus daylight & night-duty CSS tokens
src/app/manifest.ts                         # Subpath-aware PWA manifest
src/app/sw.ts                               # Serwist service worker precache & runtime caching
src/app/layout.tsx                          # Root shell, metadata, ThemeProvider, KbBootProvider
src/app/page.tsx                            # Track-aware dashboard / onboarding gate
src/app/onboarding/page.tsx                 # Track & joining date setup
src/app/pyq/page.tsx & pyq/drill/page.tsx   # PYQ directory & <Suspense> 18-min drill shell
src/app/osce/page.tsx & osce/session/page.tsx # OSCE launcher & <Suspense> 4-min session shell
src/app/medico-legal/page.tsx               # <Suspense> tabbed Cross-Walk, MHCA, IDEAS, IPS CPG
src/app/ward-cards/page.tsx                 # Offline Ward Quick-Cards & Leitner SRS
src/app/settings/page.tsx                   # Track, Theme, KB Provenance Audit, JSON Backup
src/domain/timer/clock.ts                   # Pure wall-clock math & segment builders
src/domain/ideas/calculator.ts              # Pure RPWD IDEAS >=40% calculator
src/domain/scoring/nbems.ts                 # Theory 200/400, Practical 150/300 & track dates
src/domain/srs/scheduler.ts                 # Leitner 4-box scheduler (1d/3d/7d/21d)
src/domain/kb/schemas.ts                    # Zod schemas for all KB packs & user backup
src/domain/kb/validate-kb.ts                # CLI build gate (`npm run validate:kb`)
src/content/kb/...                          # Versioned V1 starter seed JSON packs + bundle.ts
src/storage/uuid.ts                         # LAN-safe createId()
src/storage/sync-envelope.ts                # SyncEnvelope & SyncOutboxItem types/helpers
src/storage/sync-adapter.ts                 # CloudSyncAdapter interface + NoopLocalSyncAdapter
src/storage/db.ts                           # IndexedDB `dnb_psych_v1` schema (zero boolean indexes)
src/storage/kb-hydrator.ts                  # Idempotent KB pack hydration
src/storage/backup.ts                       # exportUserDataJson & importUserDataJson
src/storage/repositories/*.repo.ts          # profile, pyq, osce, legal, ward, timer repos
src/hooks/useWallClockTimer.ts              # Shared wall-clock React hook (visibilitychange + focus)
src/components/common/*                     # AppShell, ThemeProvider, KbBootProvider, AuditStampBadge, DualCodeBadge, DisclaimerFooter
src/components/{onboarding,dashboard,pyq,osce,legal,ward,settings}/* # Feature client views
e2e/offline-pwa.spec.ts                     # Playwright subpath airplane-mode E2E suite
```

---

### Task 1: Project Scaffold, Subpath PWA Config & Quiet Eucalyptus Tokens

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `playwright.config.ts`
- Create: `public/.nojekyll`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `scripts/generate-icons.mjs` (or static generated PNGs)
- Create: `src/lib/base-path.ts`, `src/app/globals.css`, `src/app/manifest.ts`, `src/app/sw.ts`, `src/app/layout.tsx`, `src/app/page.tsx` (minimal placeholder shell)
- Test: `src/lib/base-path.test.ts`

**Interfaces:**
- Produces:
  - `getBasePath(): string` and `withBasePath(path: string): string` in `src/lib/base-path.ts`
  - `manifest(): MetadataRoute.Manifest` in `src/app/manifest.ts`
  - Quiet Eucalyptus CSS custom properties (`--bg`, `--surface`, `--surface-soft`, `--border`, `--text`, `--muted`, `--primary`, `--primary-soft`, `--on-primary`, `--accent`, `--accent-soft`, `--amber`, `--amber-soft`, `--crimson`, `--crimson-soft`) in `src/app/globals.css` with `.dark` night-duty overrides
  - Scripts in `package.json`: `dev`, `validate:kb` (stubbed until Task 3), `build`, `test`, `test:e2e`

- [ ] **Step 1: Initialize `package.json`, install dependencies, and write base configs (`tsconfig.json`, `postcss.config.mjs`, `next.config.ts`, `vitest.config.ts`, `playwright.config.ts`)**

Install Next.js, React, React DOM, `idb`, `zod`, `lucide-react`, `@serwist/next` (runtime) and `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `tailwindcss`, `@tailwindcss/postcss`, `serwist`, `tsx`, `vitest`, `@vitejs/plugin-react`, `jsdom`, `fake-indexeddb`, `@testing-library/react`, `@testing-library/jest-dom`, `@playwright/test` (devDependencies).
Pin `next.config.ts` to read `const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? ''`, set `output: 'export'`, `basePath: basePath || undefined`, `assetPrefix: basePath || undefined`, `trailingSlash: true`, `images: { unoptimized: true }`, and wrap with `withSerwistInit({ swSrc: 'src/app/sw.ts', swDest: 'public/sw.js', swUrl: `${basePath}/sw.js`, scope: `${basePath}/`, reloadOnOnline: false, disable: process.env.NODE_ENV === 'development' })`. Create empty `public/.nojekyll` and Quiet Eucalyptus `192×192` & `512×512` PNG icons in `public/icons/`.

- [ ] **Step 2: Write the failing test `src/lib/base-path.test.ts`**

```ts
import { describe, expect, it, afterEach } from 'vitest';
import { getBasePath, withBasePath } from './base-path';
import manifest from '@/app/manifest';

describe('base-path & subpath manifest', () => {
  const original = process.env.NEXT_PUBLIC_BASE_PATH;
  afterEach(() => {
    process.env.NEXT_PUBLIC_BASE_PATH = original;
  });

  it('normalizes empty and subpath NEXT_PUBLIC_BASE_PATH values', () => {
    process.env.NEXT_PUBLIC_BASE_PATH = '';
    expect(getBasePath()).toBe('');
    expect(withBasePath('/icons/icon-192.png')).toBe('/icons/icon-192.png');

    process.env.NEXT_PUBLIC_BASE_PATH = '/dnb-psychiatry-prep/';
    expect(getBasePath()).toBe('/dnb-psychiatry-prep');
    expect(withBasePath('/sw.js')).toBe('/dnb-psychiatry-prep/sw.js');
    expect(withBasePath('icons/icon-512.png')).toBe('/dnb-psychiatry-prep/icons/icon-512.png');
  });

  it('prefixes manifest start_url, scope, and icon paths under subpath', () => {
    process.env.NEXT_PUBLIC_BASE_PATH = '/dnb-psychiatry-prep';
    const m = manifest();
    expect(m.start_url).toBe('/dnb-psychiatry-prep/');
    expect(m.scope).toBe('/dnb-psychiatry-prep/');
    expect(m.display).toBe('standalone');
    expect(m.icons?.every((i) => i.src.startsWith('/dnb-psychiatry-prep/icons/'))).toBe(true);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npm test -- src/lib/base-path.test.ts`
Expected: FAIL (module `./base-path` not found).

- [ ] **Step 4: Implement `src/lib/base-path.ts`, `src/app/manifest.ts`, `src/app/sw.ts`, `src/app/globals.css`, minimal `src/app/layout.tsx` & `src/app/page.tsx`**

Define `getBasePath(): string` (strips trailing slash, ensures leading slash when non-empty) and `withBasePath(path: string): string`. Write `src/app/sw.ts` using `Serwist` + `defaultCache` (`skipWaiting: true`, `clientsClaim: true`, `navigationPreload: false` for reliable offline static shell serving). Define Quiet Eucalyptus light & `.dark` tokens verbatim from spec §5.1 plus `.tabular-nums` and subtle radial mist background utility in `src/app/globals.css`.

- [ ] **Step 5: Run unit test and subpath static build check**

Run: `npm test -- src/lib/base-path.test.ts`
Expected: PASS.
Run: `$env:NEXT_PUBLIC_BASE_PATH='/dnb-psychiatry-prep'; npx next build --webpack; Test-Path out/.nojekyll; Test-Path public/sw.js`
Expected: Build exits `0`, both `out/.nojekyll` and `public/sw.js` return `True`.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: scaffold Next.js static PWA with Serwist subpath config and Quiet Eucalyptus tokens"
```

---

### Task 2: Pure Domain Logic (Wall-Clock Timer, IDEAS Calculator, NBEMS Milestones, PYQ Analysis & Leitner SRS)

**Files:**
- Create: `src/domain/timer/clock.ts`, `src/domain/ideas/calculator.ts`, `src/domain/scoring/nbems.ts`, `src/domain/analytics/pyq-analysis.ts`, `src/domain/srs/scheduler.ts`
- Test: `src/domain/timer/clock.test.ts`, `src/domain/ideas/calculator.test.ts`, `src/domain/scoring/nbems.test.ts`, `src/domain/analytics/pyq-analysis.test.ts`, `src/domain/srs/scheduler.test.ts`

**Interfaces:**
- Consumes: none (pure TypeScript, zero React/DOM/IDB imports)
- Produces:
  - `TimerSegment`, `PersistedTimerAnchor`, `TimerSnapshot`, `computeTimerSnapshot(anchor: PersistedTimerAnchor, nowMs: number): TimerSnapshot`, `buildEssaySegments(subparts: Array<{ id: string; label: string; marks: number }>, totalDurationMs?: number): TimerSegment[]`, `buildOsceSegment(stationId: string, label: string, durationSec?: number): TimerSegment[]`, `formatMmSs(remainingMs: number): string`
  - `IdeasDomainScore` (`0|1|2|3|4`), `IdeasDurationBand` (`'lt_2y'|'2_to_5y'|'6_to_10y'|'gt_10y'`), `IdeasInput`, `IdeasComputedResult`, `computeIdeasScore(input: IdeasInput): IdeasComputedResult`
  - `ResidencyTrack` (`'3yr_primary'|'2yr_pdcet'|'practical_repeater'`), `TrackMilestone`, `computeTrackMilestones(track: ResidencyTrack, joiningDateIso: string | null, referenceDateIso?: string): TrackMilestone[]`, `evaluateTheoryAggregate(paperScores: [number, number, number, number]): { total: number; max: 400; percent: number; passedAggregate: boolean }`, `evaluatePracticalScore(score: number, max?: number): { score: number; max: number; percent: number; passed: boolean }`
  - `computeSectionMarks(subparts: Array<{ id: string; marks: number; rubricItems: Array<{ id: string; marks: number }> }>, checkedIds: string[]): { sectionScores: Record<string, number>; totalScore: number; maxScore: number }` and `computePyqAnalysis(pyqs, attempts, annotations): PyqAnalysisSummary` (Paper I–IV counts/coverage/avg marks/projected 400-mark total, subpart pattern distribution `5+5`/`3+3+4`/`2+4+4`/`2+8`, ranked high-yield & high-priority revision queue)
  - `LeitnerBox` (`1|2|3|4`), `LeitnerOutcome` (`'again'|'good'`), `advanceLeitnerCard(currentBox: LeitnerBox, outcome: LeitnerOutcome, nowIso: string): { nextBox: LeitnerBox; intervalDays: number; dueAtIso: string }`

- [ ] **Step 1: Write all five failing domain test files**

Include assertions for:
- `clock.test.ts`:
  - `idle` returns full duration and `isExpired: false`.
  - Pause/resume accumulates `accumulatedPauseMs` accurately.
  - **18-min essay multi-segment sleep jump:** `3+3+4` (`324_000ms`, `324_000ms`, `432_000ms`), `+8 min` jump lands in segment index `1` (`segmentRemainingMs = 168_000`).
  - **4-min OSCE single-station sleep jump:** `+6 min` jump returns `status: 'expired'`, `isExpired: true`, `remainingTotalMs: 0`.
  - **Review Focus #1 (negative clock skew):** `nowMs = startedAtMs - 15_000` clamps `elapsedMs: 0`, `remainingTotalMs === totalDurationMs`, `formatMmSs` never emits `NaN`.
- `calculator.test.ts`:
  - Boundary checks: `TDS=0` (any DOI) → `globalScore: 0`, `severity: 'no_disability'`, `meetsRpwdBenchmark: false`; `GDS=6` → `'mild'`, `false`; `GDS=7` → `'moderate'`, `'40%–70%'`, `true`; `GDS=13` → `'moderate'`, `true`; `GDS=14` → `'severe'`, `'71%–99%'`, `true`; `GDS=19` → `'severe'`, `true`; `GDS=20` → `'profound'`, `'100%'`, `true`.
  - Rejects out-of-range domain values (`<0` or `>4` or non-integer) by throwing `RangeError`.
- `nbems.test.ts`:
  - `evaluateTheoryAggregate([50, 50, 50, 49])` → `199/400`, `passedAggregate: false`; `[50, 50, 50, 50]` → `200/400`, `passedAggregate: true`.
  - `evaluatePracticalScore(149, 300)` → `false`; `(150, 300)` → `true`.
  - `computeTrackMilestones('3yr_primary', '2025-07-01', '2025-08-01')` returns Thesis Protocol at `+180 days`, External FAT Year 2, Full Thesis at `+26 months` (`+27m` late window).
  - `computeTrackMilestones('2yr_pdcet', '2025-07-01', '2025-08-01')` returns Thesis Protocol at `+90 days`, External FAT Year 1, Full Thesis at `+15 months` (`+16m` late window).
  - `computeTrackMilestones('practical_repeater', null)` returns Practical-only `>=150/300 (zero grace)` milestone without crashing on `null` date; invalid date string `'not-a-date'` degrades gracefully without `NaN` days.
- `pyq-analysis.test.ts`:
  - `computeSectionMarks` awards exact marks per subpart (`Part A: 2/3`, `Part B: 3/3`, `Part C: 2/4` → `totalScore: 7`, `maxScore: 10`) and clamps duplicate/unknown rubric IDs safely.
  - `computePyqAnalysis` aggregates Paper I–IV averages, calculates subpart pattern percentages (`5+5`, `3+3+4`, `2+4+4`, `2+8`), and ranks `'high'` user-priority unattempted/low-score items first.
- `scheduler.test.ts`:
  - Box intervals `1→1d`, `2→3d`, `3→7d`, `4→21d`; `'good'` advances `1→2→3→4→4`; `'again'` resets any box to `1` (`1d`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/domain/`
Expected: FAIL (domain files not found).

- [ ] **Step 3: Implement `clock.ts`, `calculator.ts`, `nbems.ts`, `pyq-analysis.ts`, and `scheduler.ts`**

Keep every function pure and deterministic. For `buildEssaySegments`, allocate `Math.round((subpart.marks / totalMarks) * totalDurationMs)` and adjust the final segment by any rounding delta so segments sum strictly to `totalDurationMs` (`1_080_000ms` default).

- [ ] **Step 4: Run tests to verify all domain tests pass**

Run: `npm test -- src/domain/`
Expected: PASS (all 5 test files green).

- [ ] **Step 5: Commit**

```bash
git add src/domain/
git commit -m "feat(domain): add wall-clock timer, IDEAS calculator, NBEMS milestones, PYQ analytics, and Leitner SRS"
```

---

### Task 3: Zod KB Schemas, Build-Time Validator & Full V1 Starter Seed Pack

**Files:**
- Create: `src/domain/kb/schemas.ts`, `src/domain/kb/validate-kb.ts`
- Create: `src/content/kb/manifest.json`
- Create: `src/content/kb/pyqs/paper-1.json`, `paper-2.json`, `paper-3.json`, `paper-4.json` (5 PYQs each = 20 total)
- Create: `src/content/kb/osce/stations.json` (20 stations = 4 per bucket)
- Create: `src/content/kb/legal/statutes-crosswalk.json` (8 cards), `mhca-flows.json` (6 flows), `ips-cpgs.json` (6 briefs)
- Create: `src/content/kb/ward-cards/ward-cards.json` (24 cards: 10 Psychopharm/Emergencies, 7 Rating Scales, 7 ICD-11 vs DSM-5-TR)
- Create: `src/content/kb/bundle.ts`
- Modify: `package.json` (`"validate:kb": "tsx src/domain/kb/validate-kb.ts"`, `"build": "npm run validate:kb && next build --webpack"`)
- Test: `src/domain/kb/schemas.test.ts`

**Interfaces:**
- Produces:
  - Zod schemas & inferred TS types in `src/domain/kb/schemas.ts`: `EditorialMeta`, `PyqQuestion`, `PyqSubpart`, `OsceStation`, `OsceBucket`, `OsceStimulus`, `StatuteCrosswalkCard`, `MhcaFlowCard`, `IpsCpgBrief`, `WardCard`, `KbManifest`, `UserBackupSnapshot`
  - `KB_BUNDLE` (`{ manifest, pyqs, osceStations, statuteCards, mhcaFlows, ipsCpgs, wardCards }`) in `src/content/kb/bundle.ts`

- [ ] **Step 1: Write failing schema tests (`src/domain/kb/schemas.test.ts`)**

Test that:
- `EditorialMetaSchema` requires `lastVerified` matching `/^\d{4}-\d{2}$/`, `standardRef`, `confidenceTier`, `reviewStatus: 'pending_sme_signoff' | 'sme_verified'`, and `disclaimerKey: 'edu_prep_only'`.
- `PyqQuestionSchema` rejects subparts summing to `9` or `11` (must equal `10`).
- `OsceStationSchema` rejects `durationSec !== 240` and rejects `4` or `6` rubric items (must equal `5` with `marks: 1` each).
- `MhcaFlowSchema` validates `steps[]` with optional `decisionNote: { question, ifYes, ifNo }`.
- `StatuteCrosswalkSchema` validates `currentStatute`, optional `legacyEquivalent`, and non-empty `searchTokens`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/domain/kb/schemas.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/domain/kb/schemas.ts` and `src/domain/kb/validate-kb.ts`**

`validate-kb.ts` loads every JSON file in `src/content/kb/`, validates each record with Zod, asserts zero duplicate `id`s across each collection, asserts exact manifest count alignment, and exits with code `1` + clear field paths on any error. Wire `validate:kb` and `build` in `package.json`.

- [ ] **Step 4: Author the complete, original V1 starter seed JSON packs + `src/content/kb/bundle.ts`**

Author high-yield, clinically accurate, 100% original exam-prep packs matching spec §6 counts:
- **20 PYQs** (5 per Paper I–IV) with honest `sessionRef: "Representative NBEMS-pattern prompt (Paper X)"`, `subpartPattern` (`'5+5'|'3+3+4'|'2+4+4'|'2+8'`), `summary` (60-second rapid summary), `memoryTips[]` (high-yield mnemonics), per-subpart `rubricItems[]` whose individual marks sum strictly to each subpart's marks (and total `10`), and `digitalEvalDiagramHint`.
- **20 OSCE Stations** (4 per bucket: `psychopathology_vignette`, `rating_scale_psychometry`, `investigations_monitoring`, `acute_pharmacology_ect`, `mhca_ethics_communication`), each with `durationSec: 240`, structured `lab_panel`/`scale_excerpt`/`schematic` (`schematicId`) stimuli, `5 × 1m` rubric items with `isCriticalSafetyPoint` flags, `summary`, `memoryTips[]`, and `modelTakeaway`.
- **8 Statute Crosswalk Cards** (`BNS 22 / IPC 84`, `MHCA 115 + BNS 226 / IPC 309`, `BNSS 367–369 / CrPC 328–330`, `BNSS 373 / CrPC 334`, `BSA 39 / IEA 45`, `BSA 124 / IEA 118`, `RPWD 2016 / IDEAS`, `NDPS 1985 & POCSO 2012`), each with `summary` and `memoryTips[]`.
- **6 MHCA 2017 Flows** (Sec 5, Sec 14, Sec 89, Sec 90, Sec 95, Sec 115 + BNS 226) with inline `decisionNote` blocks, `summary`, and `memoryTips[]`.
- **6 IPS 2025 CPG & National Program Briefs** (Schizophrenia, Bipolar, Depression, OCD, Cognition, and NMHP/DMHP/Tele-MANAS/NMHS), each with `summary` and `memoryTips[]`.
- **24 Ward Cards** (10 Psychopharm & Emergencies, 7 Rating Scales, 7 ICD-11 vs. DSM-5-TR Diffs) with structured monitoring rows/bullets, `summary`, and `memoryTips[]`.
- Every record carries honest `confidenceTier` (`VERIFIED_PRIMARY` only for live-verified statutory/IDEAS/NBEMS facts; `VERIFIED_SECONDARY`/`INFERRED` for clinical synthesis), `reviewStatus: 'pending_sme_signoff'`, and `disclaimerKey: 'edu_prep_only'`. Surface `[UNVERIFIED]` session caveats (per-paper theory floor, Psychiatry OSCE center count variation) via `caveatNote`.

- [ ] **Step 5: Run schema tests & `npm run validate:kb`**

Run: `npm test -- src/domain/kb/schemas.test.ts; npm run validate:kb`
Expected: Both PASS (`validate:kb` logs exact counts: `20 PYQs, 20 OSCE, 8 Statutes, 6 MHCA, 6 CPGs, 24 Ward Cards`).

- [ ] **Step 6: Commit**

```bash
git add src/domain/kb/ src/content/kb/ package.json
git commit -m "feat(kb): add Zod schemas, validate:kb gate, and full V1 starter seed knowledge base"
```

---

### Task 4: Local-First IndexedDB Layer, Outbox Coalescing & JSON Backup

**Files:**
- Create: `src/storage/uuid.ts`, `src/storage/sync-envelope.ts`, `src/storage/sync-adapter.ts`, `src/storage/db.ts`, `src/storage/kb-hydrator.ts`, `src/storage/backup.ts`
- Create: `src/storage/repositories/profile.repo.ts`, `pyq.repo.ts`, `osce.repo.ts`, `legal.repo.ts`, `ward.repo.ts`, `timer.repo.ts`, `annotations.repo.ts`
- Test: `src/storage/storage.test.ts`

**Interfaces:**
- Consumes: `KB_BUNDLE` (Task 3), domain types (Tasks 2–3)
- Produces:
  - `createId(): string` in `src/storage/uuid.ts`
  - `SyncEnvelope`, `SyncOutboxItem`, `OutboxEntityType` in `src/storage/sync-envelope.ts`
  - `CloudSyncAdapter`, `noopSyncAdapter` in `src/storage/sync-adapter.ts`
  - `getDb()`, `resetDbForTesting()`, `DB_NAME = 'dnb_psych_v1'` in `src/storage/db.ts`
  - `hydrateKnowledgeBase(bundle?): Promise<{ kbVersion: number; hydrated: boolean }>` in `src/storage/kb-hydrator.ts`
  - Repositories:
    - `profileRepo`: `getProfile()`, `saveProfile(patch)`
    - `pyqRepo`: `listPyqs(filter?)`, `getPyq(id)`, `getLatestAttempt(pyqId)`, `listAllAttempts()`, `saveDraft(attempt)` *(local-only, no outbox spam)*, `saveGradedAttempt(attempt)` *(coalesced outbox)*
    - `osceRepo`: `listStations(buckets?)`, `getStationsByIds(ids)`, `getLatestInProgressSession()`, `getSession(id)`, `listSessions()`, `saveSession(draft, enqueueOutbox?)`
    - `legalRepo`: `listStatutes()`, `listMhcaFlows()`, `listIpsCpgs()`, `saveIdeasAssessment(caseLabel, input, result)`, `listIdeasAssessments()`
    - `wardRepo`: `listCards(category?)`, `getCardStateMap()`, `toggleBookmark(cardId)` *(stores `bookmarkedFlag: 0 | 1`)*, `recordSrsReview(cardId, outcome, nowIso?)`
    - `timerRepo`: `getTimer(sessionId)`, `listActiveTimers()`, `saveTimer(anchor)` *(ephemeral local-only, NEVER writes `sync_outbox`)*, `deleteTimer(sessionId)`
    - `annotationsRepo`: `getAnnotation(entityType, entityId)`, `listAllAnnotations()`, `listByPriority(priority)`, `setPriority(entityType, entityId, priority)`, `toggleHighlight(entityType, entityId, blockKey, snippet, color)`, `addPersonalTip(entityType, entityId, tip)`, `removePersonalTip(entityType, entityId, index)` *(all persisted in `study_annotations` + coalesced `sync_outbox` + included in JSON backup)*
  - `exportUserDataJson(): Promise<string>`, `importUserDataJson(raw: string, mode: 'merge' | 'replace'): Promise<{ ok: true; importedCounts: Record<string, number> } | { ok: false; error: string }>`, `clearAllUserData(): Promise<void>` in `src/storage/backup.ts`

- [ ] **Step 1: Write failing storage & backup tests (`src/storage/storage.test.ts` using `fake-indexeddb/auto`)**

Test:
- `createId()` succeeds even when `crypto.randomUUID` is temporarily `undefined` (falls back to `getRandomValues`).
- `hydrateKnowledgeBase(KB_BUNDLE)` populates all 5 KB stores; bumping `kbVersion` refreshes KB stores WITHOUT overwriting existing `user_profile` or `pyq_attempts`.
- Zero boolean index keys: `wardRepo.toggleBookmark(cardId)` stores numeric `bookmarkedFlag` (`1` / `0`) and querying `by_bookmarked_flag` index with `1` succeeds cleanly.
- Outbox coalescing: saving the same `osce_session` 4 times creates exactly **1** record in `sync_outbox` (`outboxKey: "osce_session:<id>"`).
- Ephemeral timer isolation: `timerRepo.saveTimer(...)` writes to `active_timers` and writes **0** entries to `sync_outbox`.
- Backup round-trip: `exportUserDataJson()` → `clearAllUserData()` → `importUserDataJson(json, 'replace')` restores profile, attempts (`sectionScores`), OSCE sessions, ward bookmarks, IDEAS assessments, and `study_annotations` (priorities, highlights, personal tips).
- Study annotations (`annotationsRepo`): `setPriority`, `toggleHighlight`, and `addPersonalTip` persist offline with Safari-safe string `by_priority` index and coalesce into 1 `sync_outbox` record per entity.
- **Review Focus #2 (corrupt JSON backup):** `importUserDataJson('{bad json', 'replace')` and `importUserDataJson('{"schemaVersion":999}', 'replace')` both return `{ ok: false, error: ... }` and preserve existing `user_profile` intact.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/storage/storage.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `uuid.ts`, `sync-envelope.ts`, `sync-adapter.ts`, `db.ts`, `kb-hydrator.ts`, all 6 repositories, and `backup.ts`**

Enforce `typeof window === 'undefined' && typeof indexedDB === 'undefined'` guard in `getDb()` (allow `fake-indexeddb` in Vitest while safely blocking Next.js SSR prerendering). Every milestone write runs in a single `db.transaction([storeName, 'sync_outbox'], 'readwrite')`.

- [ ] **Step 4: Run tests to verify storage layer passes**

Run: `npm test -- src/storage/storage.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/storage/
git commit -m "feat(storage): add local-first IndexedDB layer, coalesced sync outbox, and JSON backup"
```

---

### Task 5: Shared Quiet Eucalyptus App Shell, Theme Provider, Provenance Badges, Onboarding & Dashboard

**Files:**
- Create: `src/components/common/ThemeProvider.tsx`, `KbBootProvider.tsx`, `AppShell.tsx`, `AuditStampBadge.tsx`, `DualCodeBadge.tsx`, `DisclaimerFooter.tsx`, `StudyToolkit.tsx` (`PriorityPicker`, `HighlightableBlock`, `QuickSummaryAndTips`)
- Create: `src/components/onboarding/OnboardingClient.tsx`, `src/components/dashboard/DashboardClient.tsx`
- Modify: `src/app/layout.tsx`, `src/app/page.tsx`
- Create: `src/app/onboarding/page.tsx`
- Test: `src/components/common/provenance.test.tsx`, `src/components/dashboard/DashboardClient.test.tsx`

**Interfaces:**
- Consumes: `hydrateKnowledgeBase`, `profileRepo`, `pyqRepo`, `osceRepo`, `wardRepo`, `timerRepo`, `computeTrackMilestones`, `computeTimerSnapshot`
- Produces:
  - `<AppShell activeNav={'home' | 'pyq' | 'osce' | 'legal' | 'ward' | 'settings'}>`
  - `<AuditStampBadge editorial={EditorialMeta} compact?: boolean />`
  - `<DualCodeBadge current={StatuteCitation} legacy?: StatuteCitation />`
  - `<DisclaimerFooter />`
  - `<PriorityPicker entityType entityId />`, `<HighlightableBlock entityType entityId blockKey colorDefault?>`, and `<QuickSummaryAndTips entityType entityId summary memoryTips />` in `src/components/common/StudyToolkit.tsx`
  - `useTheme()` (`{ mode, toggleMode, setThemePreference }`) and `useKbReady()` (`{ ready, kbVersion }`)

- [ ] **Step 1: Write failing component tests (`provenance.test.tsx` & `DashboardClient.test.tsx`)**

Test:
- `<AuditStampBadge />` displays `Last Verified: YYYY-MM`, `standardRef`, `"Pending SME Sign-Off"` when `reviewStatus === 'pending_sme_signoff'`, and renders `caveatNote` when present.
- `<DualCodeBadge />` renders `"BNS 2023 · Sec 22"` alongside `"formerly IPC · Sec 84"`.
- `<DashboardClient />` renders Onboarding Gate when no profile exists; when `track === 'practical_repeater'`, renders the **4-Min OSCE Simulator** card first and shows `>=150 / 300 (Zero Grace)` target; when an active timer exists in `active_timers`, shows the Resume banner.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/components/common/provenance.test.tsx src/components/dashboard/DashboardClient.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement shared UI shell, ThemeProvider, KbBootProvider, Onboarding, and Dashboard**

Match the approved **Quiet Eucalyptus** illustrations (calm eucalyptus/alabaster light + midnight-pine dark, offline/online live status pill via `navigator.onLine` + `online`/`offline` events, mobile 5-tab bottom bar with `min-h-[44px]` targets, desktop left rail, optional joining date & target session in Onboarding triggering `navigator.storage?.persist?.()`).

- [ ] **Step 4: Run component tests**

Run: `npm test -- src/components/common/provenance.test.tsx src/components/dashboard/DashboardClient.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/common/ src/components/onboarding/ src/components/dashboard/ src/app/layout.tsx src/app/page.tsx src/app/onboarding/
git commit -m "feat(ui): build Quiet Eucalyptus shell, provenance badges, onboarding, and dashboard"
```

---

### Task 6: P0-1 — NBEMS PYQ 10-Mark Essay Architect, Section-Wise Marking & All-Papers Analysis

**Files:**
- Create: `src/hooks/useWallClockTimer.ts`
- Create: `src/components/pyq/PyqDirectoryClient.tsx`, `src/components/pyq/PyqAnalysisTab.tsx`, `src/components/pyq/PyqDrillClient.tsx`
- Create: `src/app/pyq/page.tsx`, `src/app/pyq/drill/page.tsx` (wraps `PyqDrillClient` in `<Suspense>`)
- Test: `src/components/pyq/PyqDrillClient.test.tsx`

**Interfaces:**
- Consumes: `computeTimerSnapshot`, `buildEssaySegments`, `formatMmSs`, `computeSectionMarks`, `computePyqAnalysis`, `pyqRepo`, `timerRepo`, `annotationsRepo`, `AppShell`, `AuditStampBadge`, `StudyToolkit`, `DisclaimerFooter`
- Produces:
  - `useWallClockTimer({ sessionId, initialSegments, onExpire })` returning `{ snapshot, formattedTotal, formattedSegment, isWarning, start(overrideSegments?), pause(), resume(), restore(anchor) }` — passes explicit `overrideSegments` into `start()` so callers never hit stale React state closures.

- [ ] **Step 1: Write failing tests (`src/components/pyq/PyqDrillClient.test.tsx`)**

Test:
- **Review Focus #3 (missing/invalid `?id=`):** renders calm `"Question not found"` recovery view with link to `/pyq/`.
- **Review Focus #4 (expired-restore mid-essay):** pre-seeds an expired `active_timers` anchor (`startedAtMs = Date.now() - 20 * 60_000`) + saved draft in `pyq_attempts`; mounting `PyqDrillClient` immediately opens the **Examiner Rubric** view with `"Time expired (18:00)"`, displays the preserved draft bullets, renders **60-Second Summary**, **Tips to Remember**, `<AuditStampBadge />`, and `"Draw This Diagram / Table for Digital Evaluators"`, computes exact **section-wise marks** per subpart (`Part A: X/3`, `Part B: Y/3`, `Part C: Z/4`, total `/10`), and persists highlight + priority toggles via `annotationsRepo`.
- `PyqAnalysisTab`: renders Paper I–IV distribution, subpart pattern breakdown (`5+5`, `3+3+4`, `2+4+4`, `2+8`), section-wise average marks vs `200/400` threshold, and High-Priority queue.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/pyq/PyqDrillClient.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `useWallClockTimer.ts`, `PyqDirectoryClient.tsx`, `PyqAnalysisTab.tsx`, `PyqDrillClient.tsx`, and `/pyq/` routes**

Ensure `PyqDrillClient` uses `tabular-nums`, `1500ms` debounced local draft autosave (NOT outbox), `beforeunload` warning while `snapshot.status === 'running'`, proportional subpart pacing bar without locking textarea editing, section-wise marks calculation (`sectionScores`), `<QuickSummaryAndTips />`, `<HighlightableBlock />`, `<PriorityPicker />`, and coalesced outbox persistence on `"Save Graded Score"`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/components/pyq/PyqDrillClient.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/hooks/useWallClockTimer.ts src/components/pyq/ src/app/pyq/
git commit -m "feat(pyq): implement 18-min PYQ essay architect, section-wise marking, and PYQ papers analysis"
```

---

### Task 7: P0-2 — Timed 4-Min Psychiatry OSCE Simulator

**Files:**
- Create: `src/components/osce/StimulusRenderer.tsx` (`lab_panel`, `scale_excerpt`, clean original SVG `schematic`)
- Create: `src/components/osce/OsceLauncherClient.tsx`, `src/components/osce/OsceSessionClient.tsx`
- Create: `src/app/osce/page.tsx`, `src/app/osce/session/page.tsx` (wraps `OsceSessionClient` in `<Suspense>`)
- Test: `src/components/osce/OsceFlow.test.tsx`

**Interfaces:**
- Consumes: `useWallClockTimer`, `buildOsceSegment`, `osceRepo`, `timerRepo`, `annotationsRepo`, `evaluatePracticalScore`, `AppShell`, `AuditStampBadge`, `StudyToolkit`, `DisclaimerFooter`
- Produces: `/osce/` launcher + `/osce/session/?runId=...` station-by-station runner

- [ ] **Step 1: Write failing tests (`src/components/osce/OsceFlow.test.tsx`)**

Test:
- **Single-bucket Mini-Circuit cap:** selecting `5-Station Mini-Circuit` and narrowing filter to a single bucket (4 seeded stations) updates Launch CTA to `"Start 4-Station Drill (16m)"` and creates a 4-station session (`maxScore: 20`).
- **Review Focus #3 (missing/invalid `?runId=`):** renders calm recovery view with link to `/osce/`.
- **Review Focus #4 (station-by-station expired restore):** pre-seeds a 2-station session on Station 1 with `active_timers` expired by 6 minutes; mounting `OsceSessionClient` immediately lands on Station 1's `5 × 1 mark` rubric (`"Time expired (04:00)"`) highlighting `isCriticalSafetyPoint` items, does NOT skip Station 1, and clicking `"Save & Next Station"` persists Station 1's score and starts Station 2 with a fresh `04:00` timer.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/osce/OsceFlow.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `StimulusRenderer.tsx`, `OsceLauncherClient.tsx`, `OsceSessionClient.tsx`, and `/osce/` routes**

Ensure `tabular-nums`, amber `<=30s` `aria-live="polite"` cue, crimson badge strictly on `isCriticalSafetyPoint`, explicit `buildOsceSegment(next.id, next.title, next.durationSec)` passed directly to `timer.start(...)`, and Circuit Summary showing total score, `>=50%` pass cue, per-bucket breakdown, and missed critical safety points.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/components/osce/OsceFlow.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/osce/ src/app/osce/
git commit -m "feat(osce): implement timed 4-min psychiatry OSCE simulator and 5-mark rubric runner"
```

---

### Task 8: P0-3 — Indian Medico-Legal, MHCA 2017 Flows, IDEAS Calculator & IPS 2025 CPGs

**Files:**
- Create: `src/components/legal/StatuteCrosswalkTab.tsx`, `MhcaFlowsTab.tsx`, `IdeasCalculatorTab.tsx`, `IpsCpgTab.tsx`, `MedicoLegalClient.tsx`
- Create: `src/app/medico-legal/page.tsx` (wraps `MedicoLegalClient` in `<Suspense>`)
- Test: `src/components/legal/MedicoLegalClient.test.tsx`

**Interfaces:**
- Consumes: `legalRepo`, `annotationsRepo`, `computeIdeasScore`, `AppShell`, `AuditStampBadge`, `DualCodeBadge`, `StudyToolkit`, `DisclaimerFooter`
- Produces: `/medico-legal/?tab=crosswalk|mhca|ideas|cpg`

- [ ] **Step 1: Write failing tests (`src/components/legal/MedicoLegalClient.test.tsx`)**

Test:
- Typing `"IPC 84"` in Cross-Walk search matches and displays **BNS 2023 · Sec 22** with `<DualCodeBadge />` and `<AuditStampBadge />`.
- Switching to `MHCA Flows` renders all **6** flows including `Sec 115 + BNS 226` and inline `If Yes` / `If No` decision notes.
- Switching to `IDEAS Calculator` shows `Below 40% Benchmark` at `GDS=6` and transitions live to `Meets >=40% Benchmark` at `GDS=7`, and saving a non-PHI study case persists to `ideas_assessments`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/legal/MedicoLegalClient.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement all 4 tabs, `MedicoLegalClient.tsx`, and `/medico-legal/page.tsx`**

Match Quiet Eucalyptus visual design with `<DualCodeBadge />`, `<AuditStampBadge />`, and `<DisclaimerFooter />` on every card/tab.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- src/components/legal/MedicoLegalClient.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/legal/ src/app/medico-legal/
git commit -m "feat(legal): add BNS/BNSS/BSA crosswalk, 6 MHCA flows, IDEAS calculator, and IPS 2025 CPGs"
```

---

### Task 9: P0-4 — Offline Ward Quick-Cards, Secondary Leitner SRS & Settings/Backup

**Files:**
- Create: `src/components/ward/WardCardsClient.tsx`, `src/components/settings/SettingsClient.tsx`
- Create: `src/app/ward-cards/page.tsx`, `src/app/settings/page.tsx`
- Test: `src/components/ward/WardCardsClient.test.tsx`, `src/components/settings/SettingsClient.test.tsx`

**Interfaces:**
- Consumes: `wardRepo`, `profileRepo`, `annotationsRepo`, `exportUserDataJson`, `importUserDataJson`, `clearAllUserData`, `useTheme`, `useKbReady`, `AppShell`, `AuditStampBadge`, `StudyToolkit`, `DisclaimerFooter`
- Produces: `/ward-cards/` and `/settings/`

- [ ] **Step 1: Write failing tests (`WardCardsClient.test.tsx` & `SettingsClient.test.tsx`)**

Test:
- `WardCardsClient`: category filter (`Psychopharmacology & Emergencies`, `Rating Scales`, `ICD-11 vs. DSM-5-TR`), **Priority** & **"My Highlights"** filters, offline search `"Clozapine"`, `<QuickSummaryAndTips />` + `<HighlightableBlock />` + `<PriorityPicker />`, bookmark toggle persists numeric `bookmarkedFlag: 1` and filters via `"Bookmarked Only"`, Leitner review advances box on `"Got It"` and resets to Box 1 on `"Again"`.
- `SettingsClient`: displays installed KB Pack Version + `"Pending SME Sign-Off"` audit note, triggers JSON export, and shows clear inline validation error when importing malformed JSON.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/components/ward/WardCardsClient.test.tsx src/components/settings/SettingsClient.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `WardCardsClient.tsx`, `SettingsClient.tsx`, `/ward-cards/page.tsx`, and `/settings/page.tsx`**

Include explicit confirmation dialog before `Replace` import or `Clear Local Data`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- src/components/ward/WardCardsClient.test.tsx src/components/settings/SettingsClient.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/ward/ src/components/settings/ src/app/ward-cards/ src/app/settings/
git commit -m "feat(ward-settings): add offline ward quick-cards with Leitner SRS and settings JSON backup"
```

---

### Task 10: GitHub Pages CI Workflow & Playwright Subpath Airplane-Mode E2E Verification

**Files:**
- Create: `.github/workflows/deploy-pages.yml`
- Create: `scripts/serve-subpath.mjs` (tiny static server mounting `out/` at `/dnb-psychiatry-prep/` for Playwright E2E)
- Create: `e2e/offline-pwa.spec.ts`

**Interfaces:**
- Consumes: full built static export `out/` with `NEXT_PUBLIC_BASE_PATH=/dnb-psychiatry-prep`
- Produces: reproducible CI deployment workflow + automated airplane-mode E2E gate

- [ ] **Step 1: Write GitHub Pages deployment workflow (`.github/workflows/deploy-pages.yml`)**

Triggers on push to `main` and manual `workflow_dispatch`: runs `npm ci`, `npm run validate:kb`, `npm test`, `NEXT_PUBLIC_BASE_PATH=/dnb-psychiatry-prep npm run build`, uploads `out/` artifact via `actions/upload-pages-artifact`, deploys via `actions/deploy-pages`.

- [ ] **Step 2: Write `scripts/serve-subpath.mjs` and `e2e/offline-pwa.spec.ts` (Review Focus #4 & #5)**

Playwright test sequence:
1. Launch static build mounted at `http://127.0.0.1:4173/dnb-psychiatry-prep/`.
2. Wait for Service Worker registration (`navigator.serviceWorker.ready`) and KB hydration, verify zero 404 responses on manifest/icons/chunks.
3. Complete Track Onboarding (`3-Yr Primary`).
4. Flip `await context.setOffline(true)` (true airplane mode).
5. Reload `/dnb-psychiatry-prep/` → confirm dashboard renders offline with `Offline` badge and saved track.
6. Navigate to `/dnb-psychiatry-prep/pyq/` → open a Paper II PYQ → start 18-min timer → type outline bullets → wait for autosave → **reload page offline** → confirm drafted bullets & running timer recover cleanly.
7. Navigate to `/dnb-psychiatry-prep/osce/` → start a 5-station mini-circuit → verify `04:00` countdown → simulate expired timer anchor in IDB + reload offline → confirm immediate transition to Station 1 `5 × 1 mark` rubric (holding Station 2 until `"Save & Next Station"`).
8. Navigate to `/dnb-psychiatry-prep/medico-legal/` → search `"IPC 84"` → assert `BNS 2023` & `Sec 22` visible → switch to `IDEAS Calculator` → set `TDS=5, DOI=2` (`GDS=7`) → assert `Meets >=40% Benchmark` visible.

- [ ] **Step 3: Run full verification gate**

Run:
1. `npm run validate:kb`
2. `npm test`
3. `$env:NEXT_PUBLIC_BASE_PATH='/dnb-psychiatry-prep'; npm run build`
4. `npm run test:e2e`

Expected: All 4 commands pass with zero errors.

- [ ] **Step 4: Commit & push**

```bash
git add .github/ scripts/serve-subpath.mjs e2e/
git commit -m "test(e2e): add subpath airplane-mode Playwright tests and GitHub Pages CI workflow"
git push origin main
```
