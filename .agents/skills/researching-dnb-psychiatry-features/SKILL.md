---
name: researching-dnb-psychiatry-features
description: Use when planning, scoping, auditing, or prioritizing features for a Psychiatry DNB (NBEMS India) exam preparation app, or when tempted to borrow generic NEET-PG, MCQ, or flashcard patterns without verifying current Indian DNB exam rules and resident pain points.
---

# Researching DNB Psychiatry App Features

## Overview

**Core principle:** Product features for a Psychiatry DNB (India) exam prep app MUST be derived from **live-verified NBEMS exam mechanics, real Indian resident pain points, and documented gaps in existing study stacks**—never from memory or NEET-PG/MCQ analogies.

Violating the letter of live verification violates its spirit. A fast, plausible-sounding feature list built from memory bakes in stale exam formats, obsolete Indian statutes, and NEET-PG habits that fail DNB exit candidates.

## When to Use

Use this skill when:
- Scoping v1 or v2 features for a DNB Psychiatry exam preparation app in India
- Auditing a proposed feature list, PRD, or competitor pitch for DNB Psychiatry
- Pressured to "quickly list features" based on Marrow/PrepLadder/Anki patterns
- Re-validating features after NBEMS curriculum, OSCE, or Indian medico-legal updates

**Do NOT use when:**
- Implementing UI components, database schemas, or code (use implementation/design skills after research is approved)
- Researching exclusively NEET-PG / INI-CET UG-to-PG entrance apps

## Mandatory Research Workflow

Copy and complete every step in order before recommending features:

```
DNB Psychiatry Feature Research Checklist:
- [ ] Step 1: Verify official NBEMS DNB Psychiatry exam blueprint, pass rules, and milestones
- [ ] Step 2: Research real resident pain points across Post-MBBS (3-yr) & Post-Diploma (2-yr) tracks
- [ ] Step 3: Verify current Indian clinical, statutory, and nosology anchors
- [ ] Step 4: Tear down existing Indian PG Psychiatry prep platforms, books, and informal workflows
- [ ] Step 5: Map evidence to prioritized features, anti-features, and content/IP/safety guardrails
- [ ] Step 6: Pass the Verification Gate before delivering the report
```

Load the domain checklist and query playbook from [references/research-dimensions.md](references/research-dimensions.md).
Format the final deliverable strictly using [references/report-template.md](references/report-template.md).

### Source & Confidence Discipline

1. **Primary sources first:** Verify NBEMS rules against `natboard.edu.in` (DNB Psychiatry curriculum PDF, Information Bulletin, official PYQ repository, pass-rate notices) and statutory/clinical updates against Indian legislation & IPS Clinical Practice Guidelines.
2. **No cross-specialty leakage:** NEVER cite a Pediatrics, Medicine, or Surgery DNB OSCE/practical breakdown as `[VERIFIED]` for DNB Psychiatry. If only a general or other-specialty NBEMS pattern is found, tag it `[INFERRED — cross-specialty NBEMS pattern]` and flag Psychiatry-specific confirmation as an open blocker.
3. **Tag every factual claim** with its source tier and exact URL (or exact document title + year if deep URL is unavailable—never bare domains like `youtube.com` or `scribd.com`):
   - `[VERIFIED — PRIMARY]` — Official NBEMS (`natboard.edu.in`), Government/Statute (IndiaCode/MoHFW/PRS), or IPS/WHO official publication fetched live.
   - `[VERIFIED — SECONDARY]` — Reputable Indian medical portal, competitor product page, or corroborated resident/faculty source (explicitly note when primary NBEMS PDF was not directly retrieved).
   - `[INFERRED]` — Multi-source synthesis or cross-specialty NBEMS extrapolation (state exact basis).
   - `[UNVERIFIED]` — Could not confirm via live search; flag as requiring faculty/NBEMS confirmation before designing around it.
4. **Never ship unverified exam numbers or laws as fact.** Under severe time pressure (e.g., 15-minute sprint kickoff), deliver a clearly labeled **Preliminary Scope + Verification Blockers** rather than presenting memory-guessed paper splits, mark distributions, or legal sections as verified truth.

### Mandatory Coverage Check (Non-Negotiable Pillars)

Every research report MUST investigate and document all 7 pillars (details in [references/research-dimensions.md](references/research-dimensions.md)):
1. **NBEMS Theory Exam Physics:** Exact 4-paper syllabus split, 10×10-mark subpart structure, time budget, passing criteria, and scanned digital evaluation mechanics.
2. **NBEMS Practical, OSCE & Neurology Reality:** Long case, Psychiatry short cases, **Neurology short case**, centralized OSCE stations, ward rounds/viva, and pass-rate bottlenecks.
3. **Full Residency Milestones:** Post-MBBS (3-year) vs. Post-Diploma/Secondary (2-year) DNB tracks, **FAT (Formative Assessment Test)**, **Thesis/Dissertation** approval & defense, and **Logbook** requirements.
4. **DNB-Specific Institutional Pain Points:** Academic isolation in private/corporate/standalone DNB hospitals vs. premier MD institutes (NIMHANS/AIIMS/PGIMER), heavy clinical duty hours, transition shock from NEET-PG MCQs to descriptive essays and phenomenology precision (*Fish's* / *Sims'*).
5. **Current Indian Legal, Policy & Guideline Anchors:** MHCA 2017, RPWD Act 2016, NDPS, POCSO, **BNS/BNSS 2023 replacements for IPC/CrPC** (e.g., insanity defense & fitness to stand trial), IPS CPGs, NMHP/DMHP, Tele-MANAS, NMHS data, and ICD-11 vs. DSM-5-TR transitions.
6. **Competitive & Informal Stack Teardown:** Real paid platforms (eConceptual/Conceptual Psychiatry, DocTutorials PG Residency, White Army, Marrow/PrepLadder spillover), popular PYQ books, and WhatsApp/Telegram PDF study workflows—with concrete strengths, pricing/positioning where available, and unmet gaps.
7. **Content Accuracy, IP & Clinical Safety Guardrails:** Legal sourcing of NBEMS PYQs, avoiding copyrighted textbook/competitor scraping, preventing AI hallucinations on drug doses/legal sections, and medical-education disclaimers.

## Verification Gate (Before Delivering Output)

Verify every item before finalizing:
- [ ] Every NBEMS exam rule (papers, marks, passing criteria, OSCE, FAT, thesis) uses the 4-tier tag (`[VERIFIED — PRIMARY]`, `[VERIFIED — SECONDARY]`, `[INFERRED]`, or `[UNVERIFIED]`) with zero cross-specialty leakage.
- [ ] Both Post-MBBS (3-yr) and Post-Diploma (2-yr) DNB candidates (plus Practical-Only Repeaters) are accounted for.
- [ ] Neurology clinical case and Indian statutory updates (including BNS/BNSS/BSA 2023 vs. IPC/CrPC/IEA) were explicitly checked.
- [ ] Every P0/P1 feature links directly to a documented exam weight + resident pain point + competitor gap in the Traceability Matrix, with verified arithmetic and explicit rationale for any tier override.
- [ ] Source Index lists specific URLs or exact document titles/years—no generic bare domains (`reddit.com`, `youtube.com`).
- [ ] Explicit **Anti-Features / Traps to Avoid** section is included.
- [ ] Zero generic "build an MCQ Q-bank + Anki clone" defaults without proving how they serve DNB exit mechanics.

## Rationalizations to Reject

| Excuse | Reality |
|--------|---------|
| "Kickoff is in 15 minutes—no time to search" | Wrong assumptions ruin sprints faster than a 3-minute live check. Verify core rules or explicitly flag `[UNVERIFIED]` blockers—never pass memory off as fact. |
| "I already know DNB Psychiatry has 4 papers and a practical" | NBEMS updates paper boundaries, passing thresholds, OSCE counts, and FAT rules. Memory drifts and mixes MD with DNB rules. |
| "Medical PG prep is all MCQs and spaced repetition" | That is NEET-PG/INI-CET. DNB Final is descriptive 10-mark essays, bedside clinicals (including Neurology), OSCEs, and external viva. |
| "Competitor analysis isn't needed for feature ideas" | Without checking Conceptual Psychiatry, DocTutorials, PYQ books, and Telegram stacks, you build redundant video libraries instead of high-moat features. |
| "Laws and guidelines are minor details for later" | Indian forensic psychiatry statutes (e.g., BNS/BNSS replacing IPC/CrPC) and IPS CPGs are directly tested and a major trust differentiator. |
| "URLs and verification tags clutter the report" | Unsourced research cannot be audited or trusted by product, engineering, or faculty reviewers. |
| "Pediatrics/Medicine DNB OSCE rules are the same for Psychiatry" | NBEMS OSCE station counts, timings, and clinical mark splits can vary by specialty and session. Never mark cross-specialty sources `[VERIFIED]` for Psychiatry—tag as `[INFERRED — cross-specialty]`. |

## Red Flags — STOP and Re-Check

- Proposing an MCQ Q-bank as the #1 hero feature for DNB Final Psychiatry
- Writing paper I–IV syllabi or passing percentages without a live NBEMS source
- Marking a Pediatrics/Medicine DNB article as `[VERIFIED]` for Psychiatry practical/OSCE rules
- Listing bare root domains (`youtube.com`, `scribd.com`) instead of specific URLs or document titles in the Source Index
- Citing only IPC/CrPC sections without verifying current BNS/BNSS equivalents
- Forgetting FAT, Thesis, Logbook, Neurology short case, or Post-Diploma (2-yr) DNB residents
- Listing features without tracing each to an exam weight, resident pain point, and competitor gap
- Copying textbook or competitor content into your product plan without an original-content/IP strategy
