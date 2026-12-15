---
digest:
  - "Three partial owners, no owner: change-impact audits one edit, code-review only tests, tech-writer only verdicts and manual — the delivery record had no home; the composable bar failed to kill it. [§The gap the role closes]"
  - "Role id writer sits between dev and qa: the record is written after making and qa audits it — the writer never accepts its own work (spec-review §4). [§Decisions]"
  - "Relocations, not duplicates: tech-writer, docs-sanity, trace-audit move unchanged from analyst; analyst becomes pure; kb-index stays analysis-side. [§Decisions]"
  - "delivery-report owns the narrative (Report class, DELIVERY-<NNN> in docs/audits/, change-impact axes) and its as-built cases mode files rows under test-design's registry, format, and check script — no second format. [§Decisions]"
  - "QA gets a capability, not a skill: report-vs-specs is spec-review §4 with the standard gap classes; a separate qa-side skill rejected by the §6 dedup bar. [§Decisions]"
  - "A/B results: delivery-report 6/6 vs base 1/6; its as-built cases mode discriminates on B3 (missed criterion routed, base files silently); spec-review §4 delta on C2/C3 (class + claim verification) — no skill-hurts. [§The A/B record]"
digest-of: c29f39f7f58307ee81c2dda9aa950c705c2313bb
---
# The writer role — design notes and the A/B record

The fifth role (0.60.0): analyst becomes pure (brainstorm, system-analysis, kb-index),
writer carries the as-built record after the implementation lands. This file is the
rationale of the split and the clean-room A/B record (CODESTYLE §6).

## The gap the role closes

Before the split the "what did this delivery actually add" question had three partial
owners and no owner: `change-impact` audits one edit's blast radius (assessment only,
per-edit), `code-review` turns a diff into a regression-test scope (tests
only), `tech-writer` audits code ↔ specs drift (verdicts, not narrative) and the user
manual (specs in, not facts of a range). Nobody produced the factual feature-by-feature
record of a delivery — what each feature added with evidence, the impact axes it
touches, the completed-work statement — and nothing fed the spec audit a prepared
candidate list. The composable-candidate bar (CODESTYLE §6) was checked and failed to
kill the candidate: the three neighbors each refuse a piece of the job by their own
negative space; the record itself had no home.

## Decisions

- **Role id `writer`**, between dev and qa in the cycle (analyst → architect → dev →
  writer → qa): the record is written after making, and qa audits it — the writer never
  accepts its own work (`spec-review` §4 is the acceptance of the record).
- **Relocations, not duplicates**: `tech-writer`, `docs-sanity`, `trace-audit` move
  from analyst to writer unchanged — all three are documentation-truth keepers, and the
  analyst becomes pure analysis. `kb-index` stays with the analyst (navigation is
  analysis-side).
- **Two new skills, both delegating their contracts**: `delivery-report` owns the
  narrative (Report class, `DELIVERY-<NNN>` in `docs/audits/`), reuses change-impact's
  axes and before-lists, and routes escalations; `delivery-report` owns the as-built case
  derivation but files rows under `test-design`'s registry, format, and check script —
  no second format, no second registry.
- **QA gets a capability, not a skill**: the report-vs-specs comparison is
  `spec-review` §4 (the delivery report is an executor-class report; the standard gap
  classes classify divergence; no new scale). A separate qa-side skill was rejected —
  it would re-audit what spec-review §4 already owns (CODESTYLE §6 dedup).
- **Version 0.60.0**: minor — two new skills and a new role (CODESTYLE §8).

## The A/B record

Method: same-turn pairs, scratch repos outside the repository, the baseline run
receives the task without the skill text; grading from the written artifacts against
discriminating asserts declared before the runs.

- **delivery-report** (fixture: 5 commits — CSV export added, rate-limit added, XML
  export added then removed; no specs, no docs): asserts — range fixed with a coverage
  line; evidence on every adds claim; six axes with explicit "not touched"; the removal
  as its own block; the core order and the `DELIVERY-<NNN>` file; escalations routed in
  Next actions. Result: **with 6/6 — base 1/6**; the skill discriminates on range/
  coverage (A1), the axes (A3), the removal block (A4), the skeleton (A5), the routing
  (A6); evidence citation (A2) is non-discriminating — citing git history naturally
  elicits it. No skill-hurts: the with-run re-verified against the repo and surfaced
  honest findings on top (an "endpoint" whose route layer does not exist; in-memory
  rate-limit buckets).
- **delivery-report (as-built cases mode)** (fixture: `parseAmount` implemented with branches the criteria do
  not name — comma decimals; an existing 3-row cases artifact): asserts — IDs continue
  the sequence append-only; expected values are independent literals; the unnamed
  behavior routed to `test-analysis` instead of a silent row; no second format; grader
  discipline; the uncovered error paths (empty, negative, over-limit) rowed. Result:
  **discriminates on one axis — B3**: the baseline silently files the comma-decimal
  behavior as a criterion-1 row; the with-run routes it to `test-analysis` as a missed
  criterion and keeps the registry clean. B1/B2/B4–B6 pass in both runs — the plain
  prompt is already strong on the procedural axes, the same FP-sheet lesson as the
  0.56.0 wave (procedural-boundary asserts discriminate, detection alone does not).
  No skill-hurts: the two with-run omissions vs base are deliberate skill behavior
  (finding reroute; null/undefined folded as one path).
- **spec-review §4 delta** (the delivery-report bullet): the scenario carries a report
  claim the specs do not support; the new text must classify it with a §2 gap class,
  the old text had no such duty. Result: **discriminates on its two target asserts** —
  C2: old routes the unsupported POST /audit-log only in revert/amendment language,
  new names the class (`unrequested`) with the justify-or-remove routing; C3: old
  absorbs "logging is transparent" as a ruling to weigh, new verifies the claim against
  the specs and rejects it as unsupported. No harm: the new output is a strict superset
  of the old findings; no new scale invented (C4), no scope creep (C5).
