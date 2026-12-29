# DNB Psychiatry Prep PWA — V1 Design Specification

**Date:** 2026-12-29  
**Status:** Approved (Quiet Eucalyptus Theme Locked)  
**Source Research:** [2026-12-29-dnb-psychiatry-feature-research.md](file:///c:/Users/sanke/OneDrive/Documents/Antigravity%20Projects/DNB_Pschiatry_Prep_App/docs/research/2026-12-29-dnb-psychiatry-feature-research.md)  
**Platform & Engineering Skill:** [developing-dnb-psychiatry-pwa](file:///c:/Users/sanke/OneDrive/Documents/Antigravity%20Projects/DNB_Pschiatry_Prep_App/.agents/skills/developing-dnb-psychiatry-pwa/SKILL.md)  
**Working App Name (Proposed):** **DNB Psych** *(builder/user can rename prior to branding)*

---

## 1. Intent & The Why

Indian Psychiatry DNB trainees (both **3-Year Primary Post-MBBS** and **2-Year Secondary Post-Diploma / PDCET**, plus **Practical-Only Repeaters**) face a fundamentally different examination than NEET-PG or INI-CET:

- **NBEMS Final Theory** is **400 marks** across **4 handwritten descriptive papers** (`10 × 10-mark` questions per paper, 3 hours = 18 min/question, typically split `5+5`, `3+3+4`, `2+4+4`, or `2+8`), digitally scanned and graded by external assessors (`>=200/400` aggregate to pass).
- **NBEMS Final Practical** is **300 marks** (OSCE 100m, Clinical Cases 100m including a Neurology physical exam component, Ward Rounds 40m, Viva 60m; `>=150/300` aggregate with **zero grace marks**). Exhausting practical re-attempts forfeits theory clearance.
- **Institutional Isolation & Statutory Drift:** Residents in standalone/corporate DNB hospitals lack structured daily mock OSCEs and case grilling, while printed PYQ books and Telegram PDFs lag behind India's **BNS/BNSS/BSA 2023** criminal law overhaul, **MHCA 2017**, **RPWD 2016 (IDEAS >=40%)**, **IPS 2025 CPGs**, and **ICD-11 vs. DSM-5-TR**.
- **Hospital Connectivity Reality:** Residents revise in 5–15 minute ward/OPD gaps where hospital basements and corridors frequently drop cellular/Wi-Fi connectivity.

**Why this app exists:** Provide an **active, interactive, offline-first DNB Psychiatry Exam Physics Simulator & Ward Companion**—training timed 10-mark essay structuring, timed 4-minute OSCE execution, dual-code Indian forensic/guideline mastery, and pocket ward recall without competing head-on against ₹20k–₹56k video-lecture libraries or NEET-PG MCQ apps.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals (V1)
1. **True Zero-Signal Offline Operation:** Every V1 flow (onboarding, PYQ essay drills, 4-min OSCE circuits, BNS/BNSS/BSA/MHCA search, IDEAS calculator, ward cards, SRS review, progress history, JSON backup) functions 100% offline after initial load.
2. **Authentic Exam-Physics Training:** Wall-clock accurate **18-minute essay subpart pacing** and **4-minute auto-advancing OSCE circuits** resilient to mobile screen locks, background throttling, and accidental page reloads.
3. **Track-Aware Utility:** Immediate, relevant entry points for **3-Yr Primary**, **2-Yr Post-Diploma (PDCET)**, and **Practical-Only Repeater** cohorts.
4. **Clinical & Legal Auditability:** Every clinical number, scale cutoff, and statutory citation lives in a Zod-validated JSON knowledge base (`src/content/kb/`) displaying `"Last Verified"` stamps, dual statutory codes, and a clear educational disclaimer.
5. **Cloud-Sync-Ready Local Foundation:** Clean IndexedDB repository abstraction with `SyncEnvelope` and coalesced `sync_outbox` so V2 cloud sync attaches without rewriting UI or domain modules.

### Non-Goals (Deferred to V2+)
- **Monetization, paywalls, or entitlement gating** — V1 is **100% free and unlocked** (locked by user) so the pure static offline-first PWA architecture requires zero backend auth or billing infrastructure.
- User authentication, remote cloud database, or real-time cross-device sync (V1 uses local IndexedDB + manual JSON export/import backup).
- AI/LLM-graded free-text essays, voice-simulated viva patients, or open-ended medical chatbots (V1 is 100% deterministic verified rubrics).
- Video lectures, peer chat/mock-viva rooms, or licensed diagnostic MRI/EEG/CT photo libraries (P1/P2 roadmap items; V1 OSCE visual stimuli use structured lab panels, scale excerpts, and original vector SVG schematics).
- Full digital NBEMS logbook PDF generator or Thesis biostatistics assistant (P1/P3 roadmap items).

### Anti-Goals (Failure Conditions Even If Code Compiles)
- Building an MCQ Q-bank or generic Anki clone as the primary workflow.
- Breaking in airplane mode due to Next.js Server Component RSC round-trips, API routes, or `reloadOnOnline: true` wiping an active timed drill.
- Drifting or freezing timers via `setInterval` when a resident locks their phone.
- Crashing silently on iOS Safari due to boolean IndexedDB index keys or throwing on LAN HTTP devices via raw `crypto.randomUUID()`.
- Hardcoding drug dosages, lab monitoring thresholds, or repealed IPC/CrPC sections inside React JSX without `AuditStampBadge` or disclaimer.

---

## 3. Approaches Considered & Decision

| Approach | Summary | Tradeoff | Decision |
|---|---|---|---|
| **Approach A (Selected)** | **Complete P0 MVP Suite** — Track Onboarding + 18-Min PYQ Essay Architect + 4-Min OSCE Simulator (1/5/20 stations) + Indian Medico-Legal/CPG/IDEAS Engine + Offline Ward Quick-Cards (with secondary Leitner SRS), 100% deterministic & offline-first. | Covers every candidate cohort (including Practical-Only Repeaters) with a coherent seeded KB; built in disciplined vertical slices. | **Selected by user** |
| **Approach B** | Narrow Theory PYQ + Medico-Legal wedge only (defer OSCE & Ward Cards to V1.1). | Smaller initial build, but leaves Practical-Only Repeaters without their highest-pain OSCE feature. | Rejected |
| **Approach C** | Full P0 + P1 Residency OS (adding Neurology media spotters, branching Viva, Sims' drills, full Logbook) in V1. | High scope & licensed clinical-media curation bottleneck before proving offline core. | Rejected |

---

## 4. Technical Architecture & Constraints

### 4.1 Stack & Subpath Deployment Architecture (Locked)
- **Framework:** Next.js (App Router) + React + TypeScript (`strict: true`), configured as a fully static offline-first PWA targeting **Subpath HTTPS hosting (e.g., GitHub Pages at `/<repo-name>/`)**:
  - `const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';` (empty `''` in local dev; set to `'/dnb-psychiatry-prep'` in GitHub Pages production builds).
  - `output: 'export'`, `basePath`, `assetPrefix: basePath || undefined`, `trailingSlash: true`, `images: { unoptimized: true }`.
  - Emit `.nojekyll` into `out/` (via `public/.nojekyll`) so GitHub Pages serves `_next/` static chunks cleanly.
- **PWA / Service Worker (Subpath-Aware):** `@serwist/next` + `serwist` (`src/app/sw.ts` → `public/sw.js`), `reloadOnOnline: false`, `disable: process.env.NODE_ENV === 'development'`, `swUrl: `${basePath}/sw.js``, `scope: `${basePath}/``. Production build via `"build": "npm run validate:kb && next build --webpack"`, local dev via `"dev": "next dev --turbopack"`.
- **Web App Manifest (`src/app/manifest.ts`):** Uses `basePath` for `start_url: `${basePath}/``, `scope: `${basePath}/``, and icon URLs (`${basePath}/icons/icon-192.png`, `${basePath}/icons/icon-512.png`), `display: 'standalone'`.
- **Styling:** Tailwind CSS + `lucide-react` icons. Calm clinical slate/emerald palette with automatic + manual **Low-Glare Night-Duty Dark Mode** (`html.dark` persisted in user preferences).
- **Storage:** IndexedDB via `idb` (`src/storage/db.ts`) behind domain repositories (`src/storage/repositories/`). **Zero `localStorage` for domain data or progress**.
- **Validation & Testing:** Zod (`src/domain/kb/schemas.ts`), `tsx` (`npm run validate:kb`), Vitest + `fake-indexeddb`, Playwright (offline airplane-mode E2E tested with subpath `NEXT_PUBLIC_BASE_PATH` enabled).

### 4.2 Routing & Static Export Rules
All dynamic drill views use **static shell pages + query parameters** wrapped in `<Suspense>` inside `page.tsx` (mandatory under Next.js `output: 'export'` when calling `useSearchParams()`), eliminating dynamic `[id]` offline 404s:

| Route | Purpose |
|---|---|
| `/` | Track-Aware Home Dashboard (shows inline Onboarding Gate if no local profile exists) |
| `/onboarding/` | Track selector (`3yr_primary`, `2yr_pdcet`, `practical_repeater`), joining date & target session setup |
| `/pyq/` | Paper I–IV PYQ Directory (filter by Paper, topic, frequency tier, subpart split, attempt status) |
| `/pyq/drill/?id=<pyqId>` | 18-Min PYQ Essay Architect (subpart timer, autosaved outline pad, diagram box, 10-mark rubric scorer) |
| `/osce/` | OSCE Launcher (1-Station Sprint 4m / 5-Station Mini-Circuit 20m / 20-Station Full Circuit 80m, bucket filter, active run resume) |
| `/osce/session/?runId=<runId>` | Active 4-Min Auto-Advancing OSCE Runner + `5 × 1 mark` Rubric Grading + Circuit Summary |
| `/medico-legal/` | Tabbed workspace: `Cross-Walk` (`BNS/BNSS/BSA ↔ IPC/CrPC/IEA`), `MHCA Flows`, `IDEAS Calculator`, `IPS CPG & Programs` (tab state via `?tab=crosswalk|mhca|ideas|cpg`) |
| `/ward-cards/` | Offline Ward Quick-Cards (`Psychopharm`, `Rating Scales`, `ICD-11 vs DSM-5-TR`) + Bookmarks + Leitner 4-Box SRS Review mode |
| `/settings/` | Track & joining-date editor, Dark/Light theme toggle, KB Version & Verification Audit view, Export/Import Progress JSON, Clear Local Data |

### 4.3 IndexedDB Schema & Cloud-Sync-Ready Contract (`dnb_psych_v1`, version `1`)

**Read-Only Knowledge Base Stores** (hydrated idempotently on app boot when `manifest.kbVersion > kb_meta.installedKbVersion`, never touching user stores):
- `kb_meta` (`keyPath: 'key'`) — `installedKbVersion`, `hydratedAt`, `deviceId`, `lastBackupAt`
- `kb_pyqs` (`keyPath: 'id'`, indexes: `by_paper`, `by_frequency`)
- `kb_osce_stations` (`keyPath: 'id'`, indexes: `by_bucket`)
- `kb_legal_cards` (`keyPath: 'id'`, indexes: `by_kind`, `by_domain`)
- `kb_ward_cards` (`keyPath: 'id'`, indexes: `by_category`)

**Mutable User Stores** (every record embeds `SyncEnvelope`: `{ id, schemaVersion: 1, createdAt, updatedAt, deletedAt, syncStatus, serverVersion, deviceId }`):
- `user_profile` (`keyPath: 'id'`, singleton id `'default'`) — `track`, `joiningDateIso`, `targetSession`, `themePreference`
- `pyq_attempts` (`keyPath: 'id'`, indexes: `by_pyq_id`, `by_updated_at`, `by_status`) — `pyqId`, `status` (`'draft' | 'graded'`), `subpartDrafts: Record<string, string>`, `checkedRubricPoints: string[]`, `sectionScores: Record<string, number>` *(exact section-wise marks per subpart)*, `scoreAwarded` (`0..10`), `elapsedSec`
- `osce_sessions` (`keyPath: 'id'`, indexes: `by_status`, `by_updated_at`) — `mode`, `stationIds`, `currentIndex`, `status`, `attemptsByStationId`, `totalScore`, `maxScore`
- `ward_card_state` (`keyPath: 'cardId'`, indexes: `by_bookmarked_flag`, `by_due_at`) — `bookmarkedFlag: 0 | 1` *(strictly numeric — NEVER boolean!)*, `leitnerBox: 1 | 2 | 3 | 4`, `dueAtIso`, `lastReviewedAt`
- `ideas_assessments` (`keyPath: 'id'`, indexes: `by_updated_at`) — non-PHI `caseLabel`, `input`, `result`
- `study_annotations` (`keyPath: 'id'`, where `id = "${entityType}:${entityId}"`, indexes: `by_entity_type`, `by_priority`, `by_updated_at`) — unified offline annotations across PYQs, OSCEs, Medico-Legal cards & Ward Cards: `priority: 'none' | 'high' | 'medium' | 'low' | 'mastered'` *(Safari-safe string index)*, `highlights: Array<{ id, blockKey, snippet, color: 'sage' | 'amber' | 'lavender', createdAt }>`, and `personalTips: string[]` (resident-authored memory hooks). Included in coalesced `sync_outbox` and JSON Export/Import backup.

**Ephemeral Local-Only Store (Excluded from `sync_outbox`):**
- `active_timers` (`keyPath: 'sessionId'`) — `PersistedTimerAnchor` (`sessionId`, `kind: 'essay_18m' | 'osce_4m'`, `startedAtMs`, `pausedAtMs`, `accumulatedPauseMs`, `segments[]`). Updating pause/resume or autosaving mid-essay drafts writes locally WITHOUT polluting `sync_outbox`.

**Coalesced Sync Queue:**
- `sync_outbox` (`keyPath: 'outboxKey'`, indexes: `by_updated_at`) — `outboxKey = "${entityType}:${entityId}"`. All milestone domain saves execute in a single `readwrite` transaction updating the domain store + `sync_outbox.put(...)`, automatically coalescing repeated edits to one latest mutation per entity.
- `src/storage/sync-adapter.ts` defines `CloudSyncAdapter` (`pushOutbox`, `pullDelta`) bound to `NoopLocalSyncAdapter` in V1.
- `src/storage/uuid.ts` provides `createId()` with `crypto.getRandomValues` fallback for non-HTTPS LAN testing.
- `src/storage/backup.ts` provides `exportUserDataJson()` (versioned JSON snapshot of all mutable user stores, excluding read-only KB) and `importUserDataJson(raw, mode: 'merge' | 'replace')` with Zod validation.

---

## 5. Core Module Specifications & User Experience

### 5.1 Visual System & Layout Sketch (Locked: **Quiet Eucalyptus**)
- **Plain, Intuitive UI Copy (Zero Tech Jargon — Locked by User):** Keep every screen clean, warm, and immediately understandable to a Psychiatry resident—NEVER expose engineering terms (`IndexedDB`, `KB v1`, `VERIFIED_PRIMARY`, `Leitner SRS`, `Deterministic`, `Sync Queue`, `Noop adapter`, `Outbox`) in user-facing screens. Use clear, natural study language instead:
  - `"Works Offline"` / `"Saved on this device"` (not `"Offline Ready · KB v1"` or `"IndexedDB"`)
  - `"Quick Review"` (not `"Leitner SRS"`)
  - `"Examiner Checklist"` & `"Section Marks"` (not `"Deterministic Examiner Rubric"`)
  - `"New Law (2023)"` / `"Old Law"` (not `"Dual-Code Cross-Walk"`)
  - Keep clinical provenance clean and unobtrusive: a gentle one-line footer (`"Updated Dec 2026 · IPS / BNS 2023 · Study draft — verify with current NBEMS guidelines"`) instead of noisy uppercase status badges on every card, with full details tucked neatly inside Settings → About & Sources.
- **Palette (Quiet Eucalyptus — Daylight Ward & Low-Glare Night-Duty Dark):**
  - **Daylight Ward:** Warm alabaster canvas (`#F6F8F6`) with subtle `<8%` radial eucalyptus/slate mist wash, pure-crisp card surfaces (`#FFFFFF`, soft surface `#EEF3F0`, sage-tinted border `#DCE5E0`), deep calming **Eucalyptus Sage-Teal** primary (`#1F6B5C`, soft `#E3F2EE`), muted lavender-slate secondary accent (`#4E5D78`, soft `#EBEEF5`), warm ochre (`#9A5B13`, soft `#FEF3DF`) for 30-second timer warnings & provenance caveats, and muted terracotta crimson (`#A93226`, soft `#FDECEB`) reserved strictly for critical clinical safety alerts (Clozapine ANC `<1,500`, Lithium toxicity, unmodified ECT prohibition).
  - **Night-Duty Dark Mode:** Deep calm **Midnight Pine-Slate** canvas (`#0F171A`), elevated pine cards (`#162226`, soft `#1D2C31`, border `#283B41`), warm off-white text (`#E7EFEA`, muted `#96ADA6`), soft eucalyptus mint primary (`#4DB89E`), soft amber (`#F0B45B`), and soft crimson (`#F28B82`)—zero harsh pure-black OLED smearing or blinding glare during night calls.
- **Typography:** Clean sans-serif UI (`Inter` / system-ui fallback offline) + monospace `tabular-nums` on every timer (`18:00`, `04:00`) and score readout (`7/10`, `4/5`, `GDS 7`).
- **Navigation Shell:**
  - **Mobile (`< 768px`):** Sticky compact top bar (App title + Offline/Online pill + Dark mode toggle + Settings gear) + fixed 5-tab bottom navigation bar (`Home`, `PYQ`, `OSCE`, `Legal`, `Ward`), every interactive target `>=44×44px`.
  - **Tablet / Desktop (`>= 768px`):** Fixed left sidebar rail + spacious main workspace (enabling side-by-side outline pad & subpart guide on `/pyq/drill/`).

```text
Mobile Layout (<768px)                    Desktop / Tablet (>=768px)
+-----------------------------------+     +----------+--------------------------------------+
| DNB Psych  [Offline Ready] [🌙][⚙]|     | DNB Psych| Track: 3-Yr Primary  [Offline Ready] |
+-----------------------------------+     | -------- | ------------------------------------ |
| [Resume Active OSCE: 02:14 left ] |     | Home     | [Active Drill Banner (if running)]   |
| Track Milestone Card              |     | PYQ 10m  | +----------------+ +---------------+ |
|   Thesis Protocol: 42d left       |     | OSCE 4m  | | 18-Min PYQ     | | 4-Min OSCE    | |
|   Target: Dec Exam · Theory>=50%  |     | Legal    | | Essay Drills   | | Simulator     | |
| +---------------+ +-------------+ |     | Ward     | +----------------+ +---------------+ |
| | 18m PYQ Drill | | 4m OSCE Run | |     | Settings | +----------------+ +---------------+ |
| +---------------+ +-------------+ |     |          | | BNS/MHCA/IDEAS | | Ward Cards    | |
| +---------------+ +-------------+ |     | [🌙][⚙]  | +----------------+ +---------------+ |
| | BNS/MHCA/IDEAS| | Ward Cards  | |     +----------+--------------------------------------+
| +---------------+ +-------------+ |
+-----------------------------------+
| [Home][PYQ][OSCE][Legal][Ward]    |
+-----------------------------------+
```

### 5.2 Track-Aware Onboarding & Home Prioritization
- **First Visit:** If `user_profile` is absent, `/` presents a clean 1-step Track Picker (accessible anytime via `/onboarding/` or `/settings/`):
  1. **3-Year Primary DNB (Post-MBBS):** Optional joining date → dashboard computes NBEMS milestone cues (**Thesis Protocol +180d**, **External FAT Year 2**, **Full Thesis +26m / +27m late**), leads with **PYQ 10-Mark Architect** & **Ward Cards**, plus **OSCE**.
  2. **2-Year Post-Diploma DNB (PDCET):** Optional joining date → dashboard computes compressed gates (**Thesis Protocol +90d**, **External FAT Year 1**, **Full Thesis +15m / +16m late**), highlights **Update Deltas (BNS/BNSS/BSA + IPS 2025 + ICD-11)** alongside PYQs & OSCE.
  3. **Practical-Only Repeater:** Skips joining-date noise → dashboard puts **4-Min OSCE Simulator** and **Medico-Legal / MHCA / IDEAS** at #1/#2 with a clear `>=150/300 (zero grace marks)` Practical target tracker.
- Completing onboarding invokes `navigator.storage?.persist?.()` silently in the background.

### 5.3 P0-1: NBEMS PYQ 10-Mark Essay Architect & All-Papers Analysis (`/pyq/` & `/pyq/drill/?id=...`)
- **Dual-Tab Hub (`/pyq/`):**
  - **Tab 1 — Question Bank:** Paper I / II / III / IV tabs, search by topic/keyword, filter by frequency (`High`, `Medium`, `Emerging`), subpart pattern (`5+5`, `3+3+4`, `2+4+4`, `2+8`), and **User Priority** (`All` | `High Priority` | `Medium` | `Low` | `Mastered` | `Has Highlights`), showing last section-wise score badge & inline `<PriorityPicker />`.
  - **Tab 2 — Previous Year Question Papers Analysis:** Deterministic cross-paper analytics dashboard showing: (1) Paper I–IV distribution, attempted coverage, and **section-wise average marks** projected toward the **200/400 (50% aggregate)** NBEMS Theory threshold, (2) **Subpart Pattern Breakdown** (`5+5` vs `3+3+4` vs `2+4+4` vs `2+8` counts & shares), (3) **High-Yield Recurring Topic Matrix** ranked by frequency + user priority + lowest section score, and (4) honest provenance banner clarifying starter representative NBEMS-pattern pack vs. multi-year official archive ingestion.
- **18-Min Timed Drill (`/pyq/drill/?id=...`):**
  - Wall-clock `18:00` timer (`computeTimerSnapshot`) segmented proportionally by subpart marks (e.g., `3+3+4` → `5m 24s / 5m 24s / 7m 12s`). Timer highlights the suggested active subpart visually **without locking editing** of earlier/later subpart textareas.
  - Debounced local autosave (`1500ms`) into `pyq_attempts` (`status: 'draft'`) + `beforeunload` confirmation while timer is running.
  - **Wakeup / Expired-Restore:** Reloading or unlocking after `18:00` immediately transitions to the **Examiner Rubric Grading** view while preserving the resident's saved outline draft.
- **Section-Wise Marking, Summaries, Tips & Highlights:**
  - Displays a collapsible **"60-Second Rapid Summary"** and **"Tips to Remember"** (built-in mnemonics + resident's custom personal tips) alongside itemized **Section-Wise Rubric Checkpoints** where each subpart calculates exact section marks (e.g., `Part A: 2/3`, `Part B: 3/3`, `Part C: 3/4` → `Total: 8/10`) saved in `sectionScores`.
  - Every study block & rubric bullet supports calm **1-tap / selection highlighting** (`sage`, `amber`, `lavender` tints adapted for Daylight & Night-Duty Dark) and `<PriorityPicker />`, plus **"Draw This Diagram / Table for Digital Evaluators"**, `<AuditStampBadge />`, and exam-prep disclaimer.

### 5.4 P0-2: Timed 4-Min Psychiatry OSCE Simulator (`/osce/` & `/osce/session/?runId=...`)
- **Launcher:** Choose **1-Station Sprint (4 min)**, **5-Station Mini-Circuit (20 min)**, or **20-Station Full Circuit (80 min / 100 marks)**, with multi-bucket checkbox selection (defaulting to **All Buckets**, yielding 5 mixed stations — 1 per bucket — mirroring the real NBEMS mixed circuit) and automatic resume prompt if an `in_progress` session exists.
  - *(Builder call — Bucket Filter Cap):* Because V1 seeds 4 stations per bucket (20 total), if a resident selects **5-Station Mini-Circuit** and narrows to a single bucket (4 matching stations), the launcher automatically caps the run to the matching count (`4 stations · 16m · 20 marks`) and displays the exact count directly on the Launch button (`"Start 4-Station Drill (16m)"`) rather than silently backfilling from another bucket.
- **Active Station Runner (Station-by-Station Wall-Clock Semantics — Builder Call):**
  - Each station owns its own single-segment `240,000ms` (`04:00`) wall-clock anchor in `active_timers`.
  - Displays Station `N / Total`, bucket badge, `04:00` `tabular-nums` wall-clock timer (amber + `aria-live="polite"` at `<=30s`), clinical stem, task bullets, structured stimulus renderer (`lab_panel` with High/Low/Critical highlights, `scale_excerpt`, or clean original vector SVG schematic with attribution), Pause/Resume, and "Finish & Open 5-Mark Rubric".
  - **Strict Station-Level Auto-Advance & Expired-Restore:** At `00:00`—or if the resident locks their phone for 6 minutes during Station 1 and reopens—`computeTimerSnapshot(anchor, Date.now()).isExpired === true` transitions immediately into Station 1's `rubric_grading` view with `"Time expired (04:00)"`. Station 2's 4-minute clock starts **only** when the resident clicks `"Save & Next Station"` (calling `startStation(nextStation.durationSec * 1000)` with explicit duration—zero stale React closure). This guarantees no station grading is ever skipped on phone sleep.
  - **Rubric Grading:** Exactly `5 × 1 mark` objective checkboxes (with crimson badge on `isCriticalSafetyPoint` items) + `modelTakeaway` + `<AuditStampBadge />`. Clicking `"Save & Next Station"` persists the station attempt + coalesced outbox entry, then initializes Station N+1's fresh `04:00` anchor.
- **Circuit Summary:** Total marks (`X / maxScore`), percentage, NBEMS Practical `>=50%` pass cue, per-bucket accuracy bar, and list of missed critical safety points.

### 5.5 P0-3: Indian Medico-Legal & CPG Engine (`/medico-legal/`)
- **Tab 1 — Dual-Code Statute Cross-Walk:** Instant client-side search matching both **new** (`BNS 22`, `BNS 226`, `BNSS 367–369`, `BNSS 373`, `BSA 39`, `BSA 124`, `MHCA 115`, `RPWD`, `NDPS`, `POCSO`) and **legacy** (`IPC 84`, `IPC 309`, `CrPC 328–330`, `IEA 45`, `IEA 118`) queries. Every card renders `<DualCodeBadge />`, core exam principle, viva bullets, common pitfalls, and `<AuditStampBadge />`.
- **Tab 2 — MHCA 2017 Decision Flows (`6` Structured Stepper Flows — Builder Call):** Interactive linear step-by-step checklists (`MhcaFlowSchema`: `id`, `packVersion`, `title`, `statuteRef`, `triggerScenario`, `steps: Array<{ stepNumber, title, statuteRef, requirement, timelineOrLimit?, decisionNote?: { question, ifYes, ifNo } }>`, `prohibitedActions?`, `editorial`) covering all **6 core exam scenarios**: Advance Directive (`Sec 5`), Nominated Representative (`Sec 14`), Supported Admission <=30d (`Sec 89`), Supported Admission >30d (`Sec 90`), Prohibited Treatments / ECT (`Sec 95`), and Attempted Suicide / Severe Stress (`Sec 115` + `BNS 226`). Linear steppers with inline `ifYes`/`ifNo` decision callouts avoid branching-graph dead-ends while staying fast to scan in wards.
- **Tab 3 — Deterministic IDEAS Calculator (`RPWD Act 2016`):**
  - 4 domain selectors (`0..4` each: Self-Care, Interpersonal Activities, Communication & Understanding, Work) + Duration of Illness selector (`<2y: +1`, `2–5y: +2`, `6–10y: +3`, `>10y: +4`).
  - Live deterministic computation: `TDS (0–16)`, `DOI (1–4)`, `GDS = TDS === 0 ? 0 : TDS + DOI`, disability band (`0% No`, `1–6 Mild <40%`, `7–13 Moderate 40–70%`, `14–19 Severe 71–99%`, `20 Profound 100%`), and prominent **RPWD >=40% Benchmark Eligible (`GDS >= 7`)** badge.
  - Optional "Save Study Case" button storing a **non-PHI** study label (e.g., `"Long Case Practice #1 — Schizophrenia"`) into `ideas_assessments`.
- **Tab 4 — IPS 2025 CPGs & National Programs:** Structured exam-ready briefs for Schizophrenia, Bipolar, Depression, OCD, Cognition (IPS 2025 updates), plus NMHP/DMHP, Tele-MANAS (3-tier), and NMHS treatment-gap data.

### 5.6 P0-4: Offline Ward Quick-Cards, Highlights & Secondary Leitner SRS (`/ward-cards/`)
- **Browse & Filter:** 3 categories (`Psychopharmacology & Emergencies`, `Rating Scales`, `ICD-11 vs. DSM-5-TR`), instant offline search, **Priority filter** (`High` / `Medium` / `Low` / `Mastered`), **"Bookmarked Only"** filter (`bookmarkedFlag: 0 | 1`), and **"My Highlights"** quick filter.
- **Card Format:** Scannable bullet tables (e.g., Clozapine ANC green/amber/red thresholds, Lithium therapeutic vs. toxic levels, NMS vs. Serotonin Syndrome comparison, PANSS/Y-BOCS/HAM-D/MMSE cutoffs, ICD-11 vs. DSM-5-TR duration/specifier diffs) with **60-Second Summary**, **Tips to Remember** (built-in mnemonics + personal notes), **Highlightable blocks**, `<PriorityPicker />`, and `<AuditStampBadge />`.
- **Lightweight Leitner 4-Box SRS Review Mode:** Optional "Review Due Cards" toggle (`Box 1: 1d`, `Box 2: 3d`, `Box 3: 7d`, `Box 4: 21d`; `"Again"` resets to Box 1, `"Got It"` advances 1 box) stored in `ward_card_state` strictly as a secondary retention aid for numbers, cutoffs, and statutes.

### 5.7 Universal Study Toolkit (Across PYQ, OSCE, Medico-Legal & Ward Cards)
- **Content Highlighting:** One-handed tap-to-highlight on any study bullet/card section (plus text-selection highlight on desktop) in 3 calm Quiet Eucalyptus tints (`Sage` pearl, `Amber` caution/cutoff, `Lavender` legal/nosology), persisted offline in `study_annotations` and browsable from the Dashboard's **High-Priority & Highlights** strip.
- **Tips to Remember & Rapid Summaries:** Every PYQ, Statute, CPG brief, and Ward Card ships with a crisp `summary` and high-yield `memoryTips[]`, plus an inline `"+ Add My Tip"` input saved locally.
- **Priority Setting:** Unified `High` / `Medium` / `Low` / `Mastered` priority selector across all content entities so residents can build a personalized final-month high-priority revision queue.

---

## 6. Seed Knowledge Base Scope & Governance (`src/content/kb/`)

All V1 content is an **AI-drafted playable starter seed pack with honest provenance metadata** (locked by user)—100% original exam-prep synthesis anchored to verified NBEMS blueprints, WHO ICD-11, IPS 2025 CPGs, and Indian statutes, with zero verbatim textbook or competitor copying.

**Honest Provenance & SME Sign-Off Contract (`EditorialMetaSchema`):**
- Add `reviewStatus: 'pending_sme_signoff' | 'sme_verified'` to `EditorialMetaSchema` (all V1 builder-drafted packs explicitly carry `reviewStatus: 'pending_sme_signoff'`, surfaced cleanly as a subtle `"Starter Pack · Pending Psychiatrist/SME Review"` badge in `<AuditStampBadge />` and Settings—never falsely claiming faculty sign-off).
- **Statutes, IDEAS, NBEMS Rules & IPS 2025 CPG Briefs:** Use `VERIFIED_PRIMARY` / `VERIFIED_SECONDARY` solely for facts confirmed via live primary/secondary research in `docs/research/2026-12-29-dnb-psychiatry-feature-research.md`.
- **PYQ Prompts:** Label `sessionRef` honestly as `"Representative NBEMS-pattern prompt (Paper I–IV)"` rather than fabricating unverified past-year session dates; clinical rubrics and OSCE vignettes use `INFERRED` / `VERIFIED_SECONDARY` honestly alongside `reviewStatus: 'pending_sme_signoff'`.
- **OSCE Stimuli:** Use text clinical vignettes, structured `lab_panel` tables, `scale_excerpt` sheets, and clean original vector SVG schematics (zero scraped diagnostic MRI/EEG photos).

| Pack File | V1 Seed Count | Coverage |
|---|---|---|
| `manifest.json` | 1 | `kbVersion: 1`, `publishedAt: "2026-12"`, item counts |
| `pyqs/paper-1.json` .. `paper-4.json` | **20 PYQs** (5 per Paper I–IV) | High-frequency representative NBEMS-pattern topics covering `5+5`, `3+3+4`, `2+4+4`, `2+8` splits + digital-eval diagram hints |
| `osce/stations.json` | **20 Stations** (4 per bucket) | Enables a complete 20-station (80m / 100m) circuit out of the box across all 5 buckets (with structured lab panels, scale excerpts & clean SVG schematics) |
| `legal/statutes-crosswalk.json` | **8 Cards** | BNS 22/IPC 84, BNS 226+MHCA 115/IPC 309, BNSS 367–369/CrPC 328–330, BNSS 373/CrPC 334, BSA 39/IEA 45, BSA 124/IEA 118, RPWD 2016/IDEAS, NDPS & POCSO |
| `legal/mhca-flows.json` | **6 Flows** | MHCA Sec 5, Sec 14, Sec 89, Sec 90, Sec 95, and Sec 115 + BNS 226 |
| `legal/ips-cpgs.json` | **6 Briefs** | IPS 2025 CPGs (Schizophrenia, Bipolar, Depression, OCD, Cognition) + National Programs (NMHP/DMHP/Tele-MANAS/NMHS) |
| `ward-cards/ward-cards.json` | **24 Cards** | 10 Psychopharm & Emergencies (Clozapine, Lithium, Valproate, Antipsychotics/QTc, NMS, Serotonin Syndrome, Catatonia, Alcohol Withdrawal/DT, ECT/rTMS, Suicide Risk), 7 Rating Scales (PANSS, HAM-D, HAM-A, Y-BOCS, YMRS, MMSE/MoCA, CIWA-Ar), 7 ICD-11 vs. DSM-5-TR Diffs |

**Mandatory Build Gate & Caveat Transparency:**
- `npm run validate:kb` validates every JSON record against Zod schemas (`PyqQuestionSchema`, `OsceStationSchema`, `StatuteCrosswalkSchema`, `MhcaFlowSchema`, `IpsCpgSchema`, `WardCardSchema`) and fails the build on any missing `auditStamp`, invalid `YYYY-MM`, PYQ subpart sum `!= 10`, OSCE rubric count `!= 5`, or missing `disclaimerKey`.
- Open `[UNVERIFIED]` items from research (e.g., per-paper theory minimum floor check, center-level OSCE station-count variations `10–20`, Neurology short-case sub-mark split) are explicitly surfaced via `caveatNote` inside the relevant NBEMS info/audit badges so residents never mistake session-variable rules for immutable guarantees.

---

## 7. Automated Testing & Verification Strategy

1. **Build-Time KB Integrity (`npm run validate:kb`):** Runs automatically inside `npm run build` before `next build --webpack`; rejects malformed JSON, missing `auditStamp`, broken subpart/rubric math.
2. **Unit & Storage Tests (Vitest + `fake-indexeddb`):**
   - `clock.test.ts`: pause/resume math; **18-min essay multi-segment** phone-sleep jump (`+8 min` crossing from Subpart 1 into Subpart 2/3 for `5+5`, `3+3+4`, `2+4+4`); **4-min OSCE single-station** `+6 min` phone-sleep returning `isExpired: true` without advancing past Station 1 grading.
   - `ideas.test.ts`: boundary assertions for `TDS=0 → GDS=0`, `GDS=6 (false)`, `GDS=7 (true, Moderate)`, `GDS=13`, `GDS=14 (Severe)`, `GDS=19`, `GDS=20 (100% Profound)`.
   - `nbems.test.ts`: `199/400` fail vs `200/400` pass, `149/300` fail vs `150/300` pass, 3-Yr (`180d`, `26m`) vs 2-Yr (`90d`, `15m`) milestone calculations.
   - `srs.test.ts`: Leitner 4-box transitions (`Again` → Box 1, `Got It` → Box +1 capped at 4).
   - `storage.test.ts`: idempotent KB re-hydration preserves user attempts, repeated saves coalesce to 1 `sync_outbox` record, zero boolean index keys in IDB schema, JSON backup export/import round-trip.
3. **Production Build & Subpath SW Check (`npm run build`):** Verifies static export completes cleanly with `NEXT_PUBLIC_BASE_PATH` support, zero SSR `window`/`indexedDB` crashes, `public/sw.js` emitted, and `.nojekyll` present in `out/`.
4. **Offline Airplane-Mode E2E (Playwright):** Serve static `out/` under configured subpath (`NEXT_PUBLIC_BASE_PATH=/dnb-psychiatry-prep`), load online once (SW ready), flip `context.setOffline(true)`, then verify: (a) onboarding + reload, (b) reload mid-18-min PYQ essay retains draft & wall-clock remaining time, (c) reload mid-4-min OSCE + expired-station auto-transition to Station 1 rubric (holding Station 2 until save), (d) `IPC 84` → `BNS 22` dual-code search and IDEAS `GDS=7` benchmark result with zero network requests.

---

## 8. Explicit Boundaries: Locked Decisions vs. Left to Builder

**Locked by User / Research / Platform Skill:**
- Approach A (all 4 P0 pillars + Track Onboarding + Settings/Backup); **100% free & unlocked in V1**; **full playable AI-drafted starter seed pack** with honest `reviewStatus: 'pending_sme_signoff'`, representative NBEMS-pattern PYQ labels, and lab/scale/SVG OSCE stimuli.
- **Subpath HTTPS deployment support** (`NEXT_PUBLIC_BASE_PATH` for GitHub Pages `/<repo-name>/`, `public/.nojekyll`, subpath-aware `manifest.ts` & Serwist `swUrl`/`scope`).
- Next.js App Router static export + TypeScript + `@serwist/next` (`reloadOnOnline: false`, Webpack build) + `idb` IndexedDB (`SyncEnvelope`, coalesced `sync_outbox`, zero boolean indexes, `createId()` fallback).
- Wall-clock `computeTimerSnapshot()` timers (station-by-station for OSCE; multi-segment for 18-min PYQ essay), deterministic V1 rubrics/IDEAS/NBEMS math, Zod `validate:kb` gate, `<AuditStampBadge />`, `<DualCodeBadge />`, persistent educational disclaimer, low-glare dark mode.

**Left to Builder (Reasonable Engineering Discretion):**
- Exact Tailwind component library primitives (vanilla Tailwind vs. lightweight headless primitives like Radix/Base UI—avoid heavy client bundles).
- Exact local SVG icon generation for PWA manifest icons (`192×192`, `512×512`) and OSCE schematic diagrams.
- Exact UI animation/transition polish and typography font bundling (`next/font/google` local self-hosted or system sans/mono stack so fonts work offline cleanly).
- Exact file splitting of seed JSON packs as long as `manifest.json` and `validate:kb` validate 100% of records.
