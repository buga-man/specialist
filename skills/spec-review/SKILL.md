---
name: spec-review
description: Review an implementation against its specs criterion by criterion — read specs, plan, diff, and executor report; produce passed / failed / unverifiable verdicts with evidence and a deviations list; the stand mode runs live acceptance on the project's local docker stand for what a local run cannot prove. Use when a branch or diff is ready for acceptance or a change must be checked on the stand. Design conformance is arch-review; bugs are root-cause. Best in a fresh session — the author should not review.
---

# Spec review

Check an implementation against its specs. The specs are the oracle — the same hierarchy
as in implementation: **spec > test > code**. The reviewer's value is independence: the
executor already believes the code is right; this skill assumes nothing is right until
evidence says so.

## Flow

```
1 gather context → 2 verify criterion by criterion → 3 scan for unrequested behavior
→ 4 audit the executor's report → 5 verdict & report
```

## 1. Gather the context

- All specs (business, system, repo), the implementation plan, the diff (branch against
  base, or the commits), test results, and the executor's final report.
- A missing artifact → stop and ask for it. Reviewing without the repo spec means
  guessing the criteria.
- Traceability metadata, end-to-end: every artifact's `parent` appears in that parent's
  `children`, and every `children` entry resolves to an existing file. A desync is a
  finding (documentation defect) — reported, never silently fixed here. Task checkboxes
  and `- Done:` markers are the executor's claims, not evidence — the walk re-verifies
  regardless of their state.

## 2. Verify criterion by criterion

- Walk the acceptance criteria of the business spec and the changes of the system and
  repo specs. For each: examine the tests that claim to cover it, then the code, then
  the running behavior where reachable.
- A criterion carrying `Verify:` is checked by running exactly that command (or the named
  manual observation) — the verdict cites the run, not an impression. A must
  criterion without a runnable `Verify:` is unverifiable by default; flag it as a spec
  defect (proposed amendment), not a code failure.
- A cases artifact for the feature (`docs/chains/<slug>/tests/cases-<repo>.md` or legacy `docs/tests/*-cases.md`; the `test-design` skill)
  is the verification walk's spine: run it TEST-ID by TEST-ID, each case producing its
  own evidence-backed result, and the per-criterion table cites the cases that decided
  it. A criterion with cases but no case result is a gap in this review, not in the
  artifact.
- Verdict per item:
  - **passed** — with evidence: a test, a code location, or an observed behavior;
  - **failed** — what differs from the spec and where;
  - **unverifiable** — cannot be checked from here; name exactly what is needed
    (a live environment, a manual step, a missing test).
- A criterion with no test and no observable behavior is unverifiable, never passed.
- Every failed criterion and every deviation carries a **gap class** — `missing` /
  `partial` / `contradicts` / `unrequested`: *missing* — the required behavior is
  absent from the code; *partial* — present, but short of what the criterion's words
  demand; *contradicts* — the code does the opposite, or conflicts a recorded
  decision; *unrequested* — behavior no spec asked for (§3). The class is the axis
  the fix routes by: missing and partial go back into the plan as tasks, contradicts
  is a deviation the user must rule on, unrequested is justified or removed — and
  a verdict without its gap class is an impression, not a verdict.
- **A green run is not evidence by itself — a pass ≠ a verified criterion.** The
  evidence is the *match* between the test's assertions and the criterion: cite the
  assertion against the criterion's words. A suite green because the covering test
  asserts less than the criterion demands (the status code, not the payload the
  criterion names; the happy path, not the error contract) is a passed run over
  an uncovered criterion — verdict unverifiable, and the gap becomes a proposed
  amendment sharpening the test, not a quiet pass. The expectation side gets
  test-design's rule — an expectation recomputed by the algorithm the implementation
  runs verifies nothing by construction.
- **Non-functional criteria must be measurable to be verifiable**: performance,
  availability, capacity, resilience criteria carry **criterion + measurement method +
  threshold + environment** (e.g. "p95 response ≤ 500 ms — k6 load test, 100 concurrent
  users, staging"). Missing any of the four → unverifiable, and the amendment proposes
  the four fields — "fast" and "reliable" are wishes, not criteria.
- **Attack the criteria.** After the walk, try to name a plausible wrong implementation
  that would pass every criterion — the shape-checks trap from shallow oracles. If one
  exists, the implementation may still be accepted, but the criteria set is weaker than
  it looks: report the gap with a proposed sharper criterion (amendment) — shaped per
  references/ears-patterns.md (EARS stems + the quality bar) — so the next
  feature inherits teeth.

### Scouts — parallel criterion walks (a wide spec)

Every criterion yields its own evidence-backed verdict, and the cases spine runs
TEST-ID by TEST-ID — independent rows. A wide spec (many criteria, a long cases
artifact) may fan the walk out read-only through the `scouts` skill (grant first;
no grant — sequential): one scout per criterion group or per cases section, each
producing verdict rows with their evidence. What stays central regardless: the
verdict table, the amendment lifecycle (the user approves — never a scout),
questions for the user, and the "attack the criteria" pass (it judges the set,
not the rows).

## 3. Scan for unrequested behavior

- Read the diff for what it does **beyond** the specs: extra behavior, changed behavior
  nobody asked for, sneak-in refactors, dead code, dependency changes, widened security
  surface (permissions, data exposure).
- Read the tests for what they fail to do: tautological tests that pass but check nothing,
  and gaps the executor's "close the gaps" step should have caught — error paths,
  boundary values, null and empty cases.
- Where the repo carries `CODESTYLE.md`, scan the diff against it: code visibly departing
  from the documented conventions (naming, idioms, structure) is a finding — a note,
  never a failed criterion on its own. A `## Principles` section there, where the
  project keeps one, outranks style: a diff violating a MUST principle is
  **changes required** on that alone — the deviation names the principle and carries
  the gap class `contradicts`; a violated SHOULD principle is a normal finding.
- **Terminology drift**: the business spec's glossary is the canon — one concept,
  one name. A downstream artifact (plan, cases artifact, tests) renaming a defined
  term, or the spec itself carrying two names for one concept, is a documentation
  finding: propose the amendment that restores the one name, never adopt the drift.
  The canon is maintained inline as terms resolve — a glossary written in a burst at
  the end is a session summary, not the session's output; it lists rejected synonyms
  (`Avoid:`) at the naming boundaries (modules, tables, status enums, CLI commands),
  carries only concepts unique to this context, and the reviewer quotes the code back
  wherever code and terms disagree.
- Grep the diff's new symbols against the repo: code duplicating existing functionality is
  a finding even when the spec ordered it — the spec's `searched:` failed; propose the
  amendment (extend the existing piece instead), never pass it silently.
- **Architectural changes carry their record**: a diff touching a public contract, a
  schema, a migration, or a documented boundary is checked against the decision corpus
  (`docs/decisions/`, when the project keeps one) and the system spec's hard-to-reverse
  list. An architectural change with no record behind it is a finding naming the record
  that must exist — the `decision-record` (technical mode) skill writes it, this review never edits the corpus; the
  design-conformance pass itself is `arch-review`'s — this line only catches the
  missing record.

## 4. Audit the executor's report

- **Decisions the specs did not cover**: consistent with the specs' intent? Which need
  explicit user sign-off?
- **Ambiguous readings**: does the implemented reading match what the user actually
  meant? This is where the user is genuinely needed.
- **Rulings and deviations from the plan**: reasonable, or should be reverted?
- **The writer's delivery report** (`docs/audits/`, `DELIVERY-<NNN>`) is an
  executor-class report: audit its Adds/Impact claims against the specs — a claim
  the specs do not support takes a standard §2 gap class; no new scale.
- **Spec drift**: a divergence between code and specs with no amendment behind it is a
  failed criterion — flag it. And the reverse: where the code proved the spec outdated,
  propose an amendment (the reviewer proposes, the user approves — never applies silently).

## 5. Verdict & report

Report core: Summary / Findings / Verdict / Next actions.

Run `node scripts/check-report.mjs <report-path>` before handoff (exit 0 clean, 1 findings naming the heading).

- Persist the report as `docs/chains/YYYY-MM-DD-<topic>/reports/<repo>-review.md` (legacy flat name: `docs/specs/YYYY-MM-DD-<topic>-<repo>-review.md`), next to the
  spec it reviews — verdicts, proposed amendments, and open items must stay navigable,
  not live in chat.
- The sections, in the report contract's fixed order (`sh-contracts`'s `references/report-contract.md`):
- The sections, in the report contract's fixed order (`sh-contracts`'s `references/report-contract.md`):
  `## Summary` (the BLUF and the cycle line) → `## Findings` (the per-criterion
  table, then the deviations with their gap class) → `## Verdict` (accepted /
  accepted with notes / changes required, and the convergence marker) → the
  **impact zone** (the proposed spec amendments and their statuses) →
  `## Next actions` (the changes-required items back into the plan as tasks) →
  `## Set aside` (optional, one line each).
- What each section carries — the amendment lifecycle, the re-review delta lines,
  the routing of the next actions — is
  [references/report-sections.md](references/report-sections.md).

## Stand mode

When criteria are unverifiable locally, apply `references/stand.md` — live
acceptance on the project's docker stand: evidence-backed PASS/FAIL lines,
READY / NOT READY verdict, exploratory charters. The environment-readiness
sub-mode (`references/environment-readiness.md`) checks services, databases,
accounts, config, tools and ports before a run.

## Rules

- **Evidence, not impressions**: every verdict cites a test, a code location, or an
  observation. "Looks fine" is not a verdict.
- **The reviewer does not fix**: fixes return to the plan and the executor. Fixing what
  you review destroys that independence.
- **A failure is not negotiable silently**: if the user overrides a failed criterion,
  record it as an accepted deviation — never reclassify it as passed.

## Next

Passed → merge is the user's call. Unverifiable criteria → the stand mode on the
stand; a deeper quality pass → `review-code`; bugs and security → `review-code (hunt mode)`. Failed
findings return to the plan and the executor.
