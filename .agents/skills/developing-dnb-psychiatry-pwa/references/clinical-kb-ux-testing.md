# Clinical Knowledge Base, Ward UX & Testing Contracts

## Contents
- Build-Time Zod KB Schemas
- Mandatory Clinical & Legal Provenance UI
- Deterministic Domain Calculators (IDEAS & NBEMS)
- Ward-Mobile Ergonomics & Accessibility Checklist
- Required Automated Test Matrix

---

## Build-Time Zod KB Schemas

Every JSON file in `src/content/kb/` MUST pass Zod validation via `npm run validate:kb` before `next build` runs.

```ts
// src/domain/kb/schemas.ts
import { z } from 'zod';

export const EditorialMetaSchema = z.object({
  lastVerified: z.string().regex(/^\d{4}-\d{2}$/, 'Must be YYYY-MM'),
  standardRef: z.string().min(4),
  confidenceTier: z.enum([
    'VERIFIED_PRIMARY',
    'VERIFIED_SECONDARY',
    'INFERRED',
    'UNVERIFIED',
  ]),
  disclaimerKey: z.literal('edu_prep_only'),
  caveatNote: z.string().optional(),
});

export const StatuteCitationSchema = z.object({
  act: z.string().min(2),
  sections: z.array(z.string().min(1)).min(1),
  summary: z.string().min(8),
});

export const StatuteCrosswalkSchema = z.object({
  id: z.string().min(3),
  packVersion: z.number().int().positive(),
  domain: z.enum([
    'insanity_defense',
    'attempted_suicide',
    'fitness_to_stand_trial',
    'expert_witness',
    'witness_competency',
    'capacity_admission',
    'disability_certification',
    'substance_child_protection',
  ]),
  title: z.string().min(3),
  currentStatute: StatuteCitationSchema,
  legacyEquivalent: StatuteCitationSchema.optional(),
  examPrinciple: z.string().min(10),
  vivaBullets: z.array(z.string().min(4)).min(1),
  searchTokens: z.array(z.string().min(1)).min(1),
  editorial: EditorialMetaSchema,
});

export const PyqSubpartSchema = z.object({
  id: z.string(),
  prompt: z.string().min(5),
  marks: z.number().int().min(1).max(10),
  suggestedMinutes: z.number().positive(),
  rubricPoints: z.array(z.string().min(4)).min(1),
});

export const PyqQuestionSchema = z.object({
  id: z.string().min(3),
  packVersion: z.number().int().positive(),
  paper: z.enum(['Paper I', 'Paper II', 'Paper III', 'Paper IV']),
  sessionRef: z.string().min(4), // e.g. "NBEMS DNB Psychiatry Dec 2023"
  topic: z.string().min(2),
  frequencyTier: z.enum(['high', 'medium', 'emerging']),
  totalMarks: z.literal(10),
  subparts: z.array(PyqSubpartSchema).min(1),
  digitalEvalDiagramHint: z.string().min(5),
  editorial: EditorialMetaSchema,
}).refine(
  (q) => q.subparts.reduce((sum, s) => sum + s.marks, 0) === 10,
  { message: 'PYQ subpart marks MUST sum to exactly 10' }
);

export const OsceStationSchema = z.object({
  id: z.string().min(3),
  packVersion: z.number().int().positive(),
  title: z.string().min(3),
  bucket: z.enum([
    'psychopathology_vignette',
    'rating_scale_psychometry',
    'investigations_monitoring',
    'acute_pharmacology_ect',
    'mhca_ethics_communication',
  ]),
  durationSec: z.literal(240),
  candidateStem: z.string().min(15),
  taskInstructions: z.array(z.string().min(5)).min(1),
  rubricItems: z.array(
    z.object({
      id: z.string(),
      order: z.number().int().min(1).max(5),
      criterion: z.string().min(5),
      examinerAnchor: z.string().min(5),
      marks: z.literal(1),
      isCriticalSafetyPoint: z.boolean().optional(),
    })
  ).length(5, 'Each OSCE station MUST have exactly 5 rubric items (5 x 1 mark)'),
  editorial: EditorialMetaSchema,
});
```

**Originality & Copyright Check:**
- Every PYQ entry attributes `sessionRef` cleanly (`natboard.edu.in`); all `rubricPoints`, `candidateStem`, and `digitalEvalDiagramHint` text MUST be original—zero verbatim textbook copying.
- Clinical imaging/EEG assets must carry explicit open-license attribution (`attribution` field required on `asset_ref` stimuli).

---

## Mandatory Clinical & Legal Provenance UI

Every PYQ rubric, OSCE station, Medico-Legal card, and Ward Card screen MUST render two shared components:
1. **`<AuditStampBadge editorial={item.editorial} />`:** Displays `Last Verified: YYYY-MM · Standard: ...` plus a visible amber pill if `confidenceTier === 'INFERRED'` or `'UNVERIFIED'` (rendering `caveatNote` when present).
2. **`<DualCodeBadge current={item.currentStatute} legacy={item.legacyEquivalent} />`:** Always renders current 2023 code prominently with legacy code alongside (e.g., `BNS Sec 22 (formerly IPC Sec 84)`), searchable by BOTH old and new section numbers.
3. **Educational Disclaimer:** Persistent, unobtrusive footer/banner on clinical & legal views: *"For DNB Psychiatry examination preparation only; not a clinical decision support tool or legal advice."*

---

## Deterministic Domain Calculators (IDEAS & NBEMS)

### IDEAS (Indian Disability Evaluation and Assessment Scale — RPWD Act 2016)
- **Domains (each `0..4`):** Self-Care, Interpersonal Activities, Communication & Understanding, Work -> `TDS = sum (0..16)`.
- **Duration of Illness (DOI) Weight:** `<2y = 1`, `2–5y = 2`, `6–10y = 3`, `>10y = 4`.
- **Global Disability Score (GDS):** If `TDS === 0`, `GDS = 0` (`0% — No Disability`); otherwise `GDS = TDS + DOI (1..20)`.
- **RPWD Benchmark Threshold:**
  - `0` -> `0%` (No Disability)
  - `1..6` -> `<40%` (Mild — **Below Benchmark**)
  - `7..13` -> `40%–70%` (Moderate — **Meets >=40% Benchmark**)
  - `14..19` -> `71%–99%` (Severe — **Meets >=40% Benchmark**)
  - `20` -> `100%` (Profound — **Meets >=40% Benchmark**)

### NBEMS Passing & Residency Gate Math (`src/domain/scoring/nbems.ts`)
- **Theory:** 4 papers × 100 = 400; pass threshold `>= 200/400` (50% aggregate). Flag per-paper floor note as session-bulletin configurable (`[UNVERIFIED]` default caveat).
- **Practical:** 300 marks total; pass threshold `>= 150/300` (50% aggregate, zero grace marks).
- **Track Deadlines:**
  - `3yr_primary`: Thesis protocol = `joiningDate + 180 days`, Full thesis = `joiningDate + 26 months` (`+27m` late window), External FAT = Year 2.
  - `2yr_pdcet`: Thesis protocol = `joiningDate + 90 days`, Full thesis = `joiningDate + 15 months` (`+16m` late window), External FAT = Year 1.

---

## Ward-Mobile Ergonomics & Accessibility Checklist

- **One-handed mobile layout:** Primary action buttons (Pause/Resume, Next Station, Save Rubric, Quick Search) positioned comfortably within thumb reach (`min-h-[44px] min-w-[44px]`).
- **Low-glare dark mode:** Respect `prefers-color-scheme` with manual light/dark toggle for night-duty reading without harsh white glare.
- **Stable numeric layout:** Apply `tabular-nums` (`font-variant-numeric: tabular-nums`) to every `18:00` and `04:00` timer so digits never jump horizontally.
- **Draft safety:** Debounce-autosave active 18-minute essay outlines to IndexedDB every ~1.5s (local store only, NOT outbox) and attach `beforeunload` warning when an active timed drill is running.
- **Accessible timers:** Use `aria-live="polite"` at warning milestones (e.g., 30s remaining) rather than announcing every second.

---

## Required Automated Test Matrix

| Layer | Tool | Mandatory Test Cases |
|---|---|---|
| **KB Integrity** | `tsx` + Zod (`npm run validate:kb`) | Rejects missing `auditStamp`, invalid `YYYY-MM`, PYQ subparts not summing to `10`, OSCE stations without exactly `5 × 1m` items, or missing `disclaimerKey`. |
| **Wall-Clock Timers** | Vitest (`src/domain/timer/*.test.ts`) | Exact remaining ms across pause/resume; `+6 min` phone-sleep jump auto-advancing across OSCE stations; reload when `remainingMs <= 0` returning `isExpired: true` cleanly; subpart time proportions for `5+5`, `3+3+4`, `2+4+4`. |
| **Clinical & Exam Math** | Vitest (`src/domain/ideas/*.test.ts`, `nbems.test.ts`) | IDEAS boundary values (`TDS=0 -> GDS=0`, `GDS=6 -> false`, `GDS=7 -> true`, `GDS=13 -> Moderate`, `GDS=14 -> Severe`, `GDS=20 -> 100%`); 3-Yr vs 2-Yr thesis deadline arithmetic; `199/400` vs `200/400` and `149/300` vs `150/300`. |
| **IndexedDB & Outbox** | Vitest + `fake-indexeddb` | Idempotent KB re-hydration preserves user attempts; repeated saves to same `osce_session` coalesce to 1 `sync_outbox` record; zero boolean index keys in DB schema; JSON backup export/import round-trip. |
| **Offline PWA E2E** | Playwright (`context.setOffline(true)`) | Load app online -> switch offline -> reload mid-18-min essay & mid-4-min OSCE -> confirm recovery, dual-code `IPC 84` -> `BNS 22` search, and IDEAS `GDS=7` calculation with zero network requests. |
