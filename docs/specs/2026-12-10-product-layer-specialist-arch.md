---
id: 2026-12-10-product-layer-specialist-arch
date: 2026-12-10
type: arch-review — pre-build pass (the plan against the system spec)
spec: docs/product-layer-design.md
plan: docs/plans/2026-12-10-product-layer-062.md (16 tasks, feat/product-layer-062)
corpus: docs/decisions/ (ADR-0001 + README) and the spec header's rulings of 2026-12-10
status: findings — walk 3 (converged; walks 1-2 of 2026-12-10 are the predecessors)
---

# Arch review — the product-layer 0.62 plan against the product-layer spec (specialist, pre-build)

## Summary

Verdict deltas against walk 2: **both open notes closed — 0 blockers, 0 worth fixing,
0 notes open.** No regressions; nothing new. This walk is terminal:

**Converged: walk 3.**

Walk 3 verified the two one-edit fixes and confirmed nothing else moved in either
file. The plan grew by exactly the three new `- Interfaces:` lines (413 → 418 lines;
grep: lines 104, 124, 141, 161, 194, 214, 231, 243, 267, 296 — Tasks 2 through 11, the
ten interface-bearing tasks), and the spec grew by exactly the Limits bullet (309 → 311
lines; the §3 block re-digested, `digest-of: 580b62a8…`; every sentinel region — §9.1's
switch sentence, Task 16's ADR amendment step, all six Decision log entries, Task 10's
five Verify cases — reads identical to walk 2).

F8's closure evidence: Task 10 now carries `- Interfaces: consumes Task 2's
walkUp and loadProductManifest` (plan:267); Task 3 names its consumers with the
consuming function each — "the exclude union and its fingerprint, consumed by Tasks 5
(the catalog), 7 (`status --why`) and 11 (the gate's fingerprint compare)" (plan:124);
Task 4 names Tasks 5 and 7 (plan:141). Every pair named in walks 1–2 is now
reciprocally named; all ten interface-bearing tasks carry their line.

N1's closure evidence: the §3 contract bar gained the Limits bullet ("none are added at
this layer — the only caps are kb-core's own body-tier limits and §5.1's 1 MiB binary
guard; the scan-scale bound (~10,000 documents per machine, ADR-0001) stays the shared
ceiling. Verified by §12.6.") — the conscious declaration the note routed to, with all
three factual claims verified against the repo: kb-core's body-tier caps exist as
constants (`SECTION_TEXT_LIMIT = 6000`, kb-core.mjs:1162; `DIGEST_LIMITS`, :335); §5.1
carries the 1 MiB magic-bytes guard; ADR-0001 carries the ~10,000-documents bound as an
estimate. "Verified by §12.6" is the honest pointer for a declaration of absence — the
verifying path is the suite and its gates staying green with no cap code landed.

Mechanical check re-run (`node skills/system-thinking/scripts/check-contracts.mjs
docs/product-layer-design.md`, exit 1, 23 rows): every remaining row is the documented
block-scope artifact — the script runs the full six-row checklist on each `- ` bullet
separately, so the section-level Limits bullet reads as "a contract with no fields" and
the four contract bullets read as "no limits" (shape: `contract Limits: no
Fields/parameters row …`; `contract product.json — …: no Limits row …`). The substance
is complete: limits declared, fields and examples in the §3.1/§3.2 subsections, error
and compatibility rows in the bullets, Verified-by pointers present and never flagged.

The F5 corpus route remains the one external owed item: the ADR-0001 amendment lands
via `adr` before the merge (named in Task 16 and Decision log entry 6; ADR-0001 still
"proposed", `Spec: n/a` today). It does not block convergence, per the walk-2 ruling.

Walk coverage: the two fixes verified in place; the untouched regions checked by line
delta and sentinels; `Not walked: none` beyond the claimed edits, by design — the
walk-2 tables stand for everything this walk did not touch.

## Context zone — the walk-3 checks

| # | Check | Result |
|---|---|---|
| 1 | F8 — Task 10's reciprocal line | landed (plan:267: consumes Task 2's `walkUp` and `loadProductManifest` — the two T10 actually consumes) |
| 2 | F8 — Task 3's producer line | landed (plan:124: consumers 5, 7, 11, each with the consuming function named) |
| 3 | F8 — Task 4's producer line | landed (plan:141: consumers 5 and 7) |
| 4 | F8 — the walk-1/walk-2 named pairs | all reciprocally named: T2→T10, T6→T9, T5→{6,7,8,11} — grep-verified |
| 5 | N1 — the Limits bullet | landed (spec §3, the conscious declaration); its three claims verified against kb-core:1162/335, §5.1, ADR-0001; Verified by §12.6 accepted |
| 6 | Mechanical re-run | 23 rows, all block-scope artifacts (per-bullet checklist); no new substance gap |
| 7 | Nothing else changed | line deltas exact (plan +5, spec +2 by count with the bullet's 3 lines balanced by §3's reflow); sentinels identical; spec digest regenerated as expected |

## Findings

Re-verified: 10 closed, 0 not closed, 0 regressions

(cumulative across the report's three walks, the convention walk 2's line set: F1, F2,
F4, F5, F6, F8, F9, F10, F15 from walk 1 and N1 from walk 2 — every finding ever filed
is closed; walk 3 closed the two carried items, F8 and N1, each re-proven in place
above. No open rows remain; the findings table stays empty from here.)

## Verdict

Scale: **blocker / worth fixing / note**. Outcome in that scale's words: no finding of
any severity remains open. The restated plan honors every contract the spec states as
written — schemas, freshness rules, the three exclude layers and their fingerprint, the
three fan-out tiers and their stamps, the init orchestration, the never-blocking gate
across its five hosts, the commands table, the contract bar with its error rows,
compatibility classes, limits declaration and Verified-by pointers — and honors both
decision sources with a decision log that names its records. The plan's own bookkeeping
(interfaces, ordering, review focus, verify ownership, revert contract) is complete.

**Converged: walk 3.** The review is terminal: a re-walk that adds no findings. No
merge verdict is claimed — the go/no-go belongs to spec-review/qa and the user; this
report's findings side is empty.

## Next actions

- No plan-level findings — `Next actions` for this report's own scope: none.
- One external owed item, tracked outside this report: the ADR-0001 amendment (Spec
  line → `docs/product-layer-design.md`; the consequences note for the 2026-12-10
  rulings' narrowing) lands via `adr` before the merge, per Task 16 and the plan's
  Decision log entry 6. The corpus is outside this skill's write boundary; until the
  amendment lands, the corpus remains one step behind the spec's header.

## Set aside

- Three attribution nits newly visible once the Interfaces lines exist, all strictly
  below F8's bar and not raised: (a) Task 2's line attributes `resolveMembers` to Task
  10, whose own line — correctly — names only `walkUp`/`loadProductManifest` (a
  read-only block consumes neither member-path resolution; the over-attribution sits in
  T2's prose, no execution risk); (b) Task 3's line names Task 11 as consumer while
  Task 11's line names Task 5 — the gate's fingerprint compare reaches Task 3 through
  `updateMemberStamp`/`compareCatalog`, so both lines are correct at their own layer
  (direct-vs-transitive attribution); (c) Task 4's line names Task 7 as consumer while
  Task 7's line names Tasks 3 and 5 — Task 7 names Task 4 at its point of use in Do
  step 2 ("depth-one git discovery (Task 4's classification)"), so the interface is
  named in the consumer task; unlike walk 2's Task 10 residual, no line is missing —
  the enumeration is incomplete in a line that exists, with zero fresh-agent risk.
  Should a walk 4 ever run, these are the same class as F8, closed here as below-bar.
- The 23 mechanical rows other than none — all block-scope artifacts of the per-bullet
  checklist (the Limits bullet judged as a contract lacking fields; the four contract
  bullets judged to lack the section-level limits declaration; fields/examples held in
  the §3.1/§3.2 subsections; error/compat semantics stated without the literal stems).
  Substance complete; documented so the artifact is not rediscovered as a gap.
- Carried from walk 2, still standing: Task 11's in-process 25 ms timing vs §12.5's
  "whole hook" wording (a spawned node adapter's startup alone can exceed the budget;
  §9.2 scopes "milliseconds" to the check itself; the plan pins the reading inline and
  Task 14's discriminator names it for qa); the Revert bullets not naming the new
  parity files (the parity gates are map→doc direction — compliance.mjs:918-944 — so
  the post-rollback green promise holds); Task 6's "searchWithBody and the face tier"
  phrasing (the operative instruction — "the exports kb.mjs's search handler drives" —
  is exact against cmdSearch:358).

Recurring: none

<!-- kb-weave:related -->
## Related

- related: [docs/plans/2026-12-10-product-layer-062.md](../plans/2026-12-10-product-layer-062.md) — the plan under review
- related: [docs/product-layer-design.md](../product-layer-design.md) — the spec the plan is judged against
<!-- /kb-weave:related -->
