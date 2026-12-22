---
name: test-design
description: The test-design spine — static specification verification — attack draft specifications before code for holes; design manual, charter, and UI-artifact cases; turn approved acceptance criteria and business cases into a TEST-ID'd executable cases artifact, two-phase test-case review, QA plans, and Mermaid diagrams. Use when a spec needs static verification, manual cases, a test-case review, a QA plan, or a diagram. Verdicts are spec-review; test code is qa-test-writer.
---

# Test design

Three modes, one spine — pick by the trigger:

| Mode | Trigger | Artifact |
|---|---|---|
| `analysis` | a draft spec chain or an incoming requirements package needs a static pass before code — holes, missed criteria, contradictions, corner cases | gaps report (`reports/gaps.md`) or a requirements verification report with owner questions |
| `cases` | approved acceptance criteria and business cases exist and the executable cases artifact is wanted | `docs/chains/<slug>/tests/cases-<repo>.md` — TEST-ID'd, grader-typed |
| `manual` | manual cases, exploratory charters, cases from screenshots/mockups/Figma, or a live app to explore first | manual case set, charter, session report, or UI case set |

Supporting modes below: test-case review, QA plans, diagrams. The `cases` mode follows:

Criteria say what must hold; cases say how each is exercised. This skill writes the
bridge: one artifact per feature-repository pair, every case carrying a stable
TEST-ID, a grader, and an input → expected pair concrete enough that a fresh session
can run it without conversation. The registry of IDs is what makes coverage checkable
in both directions — a criterion no case exercises, and a case exercising nothing the
spec asked for, are both findings `docs-audit` (trace mode) can see.

Runs after the criteria are accepted (brainstorm, or the `analysis` mode's accepted amendments)
and before or during implementation — the cases are the material `spec-implementation` turns into red tests first.

## Flow

```
1 gather (criteria, cases, contracts, elements tables, gaps report) → 2 the matrix
→ 3 boundaries and axes → 4 regression section → 5 write the artifact → 6 check
```

## 1. Gather

- The business spec — criteria with must/should marks and their `Verify:` graders.
- Business cases (actor → action → outcome) — each becomes the spine of a scenario.
- The system/repo specs — contract error rows and UI elements tables are pre-made case rows.
- The area's prior `*-audit` / `*-triage` reports — every past defect proposes a
  regression case.
- The `analysis` mode's gaps report for this topic, when one exists — accepted criteria
  arrive with their cases already half-written.

## 2. The scenario matrix

Per business case: **main** (the happy path as specified), **alternate** (each named
alternative flow), **exception** (each failure the spec routes). One row per scenario —
a case with "and" in its title is two rows. Empty cells are written as empty, never
silently skipped: "no alternate flows" is a claim the artifact owns.

## 3. Boundaries and axes

- Every data element the criteria name gets its boundary rows (empty / one / many /
  max / negative / unicode, timezone and DST where time is involved) — enumerated by
  axis, not recalled.
- Dual modes, permissions (actor × action), concurrency (double submit, simultaneous
  edit), state transitions — the five axes of the `analysis` mode (`references/analysis.md` §5, the canonical list:
  boundaries, state transitions, dual modes, permissions, concurrency), now as
  executable rows; that section is the source of truth for the axis set.
- **Formalization**: where the prose is conditional, the artifact carries the decision
  table (conditions × actions); where stateful, the transition table. Each row of
  either IS a case — the table is the spec of the case, prose bows to it.

## 4. The regression section

Cases that exist because something once broke: each prior defect of the area becomes
a row (source: the report that recorded it). The `review-code` stale-impact list
("tests that may now lie") names the rows to re-verify after a change. A regression
case without a source is a guess — cut it or find its report.

## 5. Write the artifact

`docs/chains/YYYY-MM-DD-<topic>/tests/cases-<repo>.md` — a tree of its own inside the
chain dossier (legacy flat name: `docs/tests/YYYY-MM-DD-<topic>-<repo>-cases.md`).
A cases file is not a spec-chain link and must not feed the chain heuristics.

```markdown
# <Topic> — <repo> test cases

- Specs: business <link> · repo <link>
- Cases artifact of the <topic> feature; IDs are stable — a case is never renumbered,
  a removed case leaves its ID retired (not reused).

## Cases

| ID | Criterion | Type | Grader | State / input | Expected |
|---|---|---|---|---|---|
| TEST-<TOPIC>-001 | 1 | main | command | submit form with valid data | record saved, exit 0 |
| TEST-<TOPIC>-002 | 1 | boundary | command | submit with empty required field | rejected with field-level error |
| TEST-<TOPIC>-003 | 2 | exception | stand | API returns 503 on submit | UI shows the retry dialog, data preserved |
| TEST-<TOPIC>-004 | — | regression | command | double-submit the form | one record created (source: 2026-11-05 audit) |

## Decision table — <criterion 4>
| cond A | cond B | action |
|---|---|---|
...

## Re-verify after change
- TEST-<TOPIC>-001, TEST-<TOPIC>-003 — subject touched by the 2026-12-01 diff
```

Rules of the table:

- **Criterion** — the business-spec criterion number(s) this case exercises, `—` for
  a regression case tied to a defect rather than a criterion.
- **Type** — main / alternate / exception / boundary / dual-mode / permission /
  concurrency / state / regression.
- **Grader** — who decides: `command` (deterministic — the default; expected carries
  the command or its observable), `stand` (observed on the live stand),
  `manual` (a named human check), `model` (a judgment call — last resort, marked).
  The same model writing and reviewing shares one blind spot: a case that can be a
  `command` never ships as a `model`.
- **State / input** and **Expected** — concrete enough to run: exact inputs, exact
  observable outcomes. "Works correctly" is not an expected value.
- **The expected value is an independent literal** — a known truth from the spec, a
  document, or a worked example, never recomputed by the same algorithm the code runs:
  a case that derives its expectation the way the code does passes by construction and
  can never disagree.
- **The mutation check**: before writing a case, name the production change that would
  make it fail — then mentally run the realistic mutations (the boundary off by one, the
  branch inverted, the error path skipped) and confirm some case fires for each. A
  mutation nothing catches marks the behavior unprotected or the case as tautological; a
  case that survives an intentional redesign is a change detector — it fires on the
  redesign and sleeps through bugs.
- **Assert behavior, not text**: run the artifact and assert its observable outcome —
  never grep the source for a string the implementation happens to contain.
- **Timing**: wait for the actual condition — a poll with a timeout that names what it
  waited for; a sleep guesses at duration. A timed wait is legitimate only when the
  timing itself is the behavior under test.

The dependency a case touches decides the strategy: in-process — call it directly;
local-substitutable (the clock, the RNG, the filesystem) — substitute with a fixture;
remote-but-owned (the team's own service) — exercise the documented contract; a true
external — mock **at the boundary only**, with the seam named in the row. Never mock
anything the repository owns: a case whose mock reimplements the logic tests the mock.
A case that breaks when the implementation changes but no behavior did is testing past
the interface — rewrite it at the boundary.

## 6. Check — the script

```bash
node "<skill-dir>/scripts/cases.mjs" check docs/chains/<slug>/tests/cases-<repo>.md docs/chains/<slug>/spec.md
```

`<skill-dir>` is the directory of this SKILL.md — the host reports it when the skill
loads; resolve the path from there. The script catches what needs no judgment:
malformed, duplicate, or out-of-order (inserted) IDs, unknown criterion references, missing grader/type/
expected cells, and the coverage both ways — a must criterion no case exercises
(error), a should criterion without one (note). Criterion numbers share one space
across the specs on the command line — a number two given specs both carry is
reported as a collision (pass only the specs whose numbering is global, or renumber).
Exit 1 means the artifact does not yet hold; fix what it names before handing the
file downstream.

## Consumers (what makes the artifact worth writing)

- **spec-review** — the verdict walk runs case by case: each TEST-ID gets its own
  evidence-backed result; the per-criterion table cites the cases that decided it.
- **spec-implementation** — each `command`-graded case is a red-test candidate
  (`Verify (red)`); the executor implements against the same table. A red candidate is
  confirmed to fail **at the commit the executor starts from** — an expected failure
  that cannot happen there verifies nothing.
- **spec-review (stand mode)** — the `stand`-graded rows are the stand script.
- **root-cause** — a fixed defect's regression test joins the registry under its
  TEST-ID (the plan task names it), so the artifact and the suite never drift apart.
- **docs-audit (trace mode)** — criterion ↔ case coverage in both directions, mechanically.

## Analysis and manual modes

- **Analysis** — a static pass before code: apply `references/analysis.md` (Analysis A:
  `scripts/probe.mjs`, holes, missed criteria, corner-case axes, gaps report; Analysis B:
  `references/requirements-verification.md`, owner questions, append-only). Findings and
  questions only — never an invented requirement or a silent spec edit.
- **Manual** — apply `references/manual.md`: Mode A (specification-based models, risk
  prioritization, personas, charters), Mode B (vision analysis of screenshots, mockups,
  Figma), live-app collection through the Playwright MCP; `scripts/check-case.mjs`
  validates the output before handoff.

## Test-case review mode

When asked to check or review a test case, apply `references/case-review.md` — the
author's read-only self-check first, then the independent fresh-context review; finds
coverage misses against the parent criterion, scenario-quality gaps, traceability
desyncs, and contradictions with adjacent specs. Specs are `spec-review`, product code
is `review-code`, test code is `review-code` test-code mode.

## QA plan mode

When a plan document is wanted, apply `references/plan-creation.md` — ten plan types
with Scope, Objectives, Strategy, Schedule (Gantt), Resources, Risks, Deliverables,
and measurable Approval criteria; templates live in `templates/` and per-type deltas in
`references/plan-types.md`.

## Diagram mode

When a Mermaid diagram is wanted — standalone or embedded in a plan/report — apply
`references/diagram-generation.md` with `references/diagram-syntax.md`,
`references/diagram-recipes.md`, and `references/from-screenshot.md`. `system-analysis`
keeps its own deterministic renderer and does not depend on this mode.

## Rules

- **One artifact per feature-repository pair** — never one file for a cross-repo
  feature (per-repo cases, mirroring the repo specs).
- **IDs are stable and append-only** — renumbering breaks every reference; retire,
  never reuse; new rows join the end of the table. An ID appearing between existing
  rows means the table was rewritten, not extended — the script errors on it.
- **Proportionality** — the matrix scales with the blast radius; a fast-lane change
  gets its cases inside the quick plan, not this artifact.
- **The artifact never invents criteria** — a case exercising behavior no criterion
  names is a finding for the `analysis` mode (a missed criterion), not a silent row.

## Next

The accepted artifact feeds `spec-review` (verdicts per TEST-ID) and
`spec-implementation` (red tests); `stand`-graded rows go to `spec-review` (stand mode);
findings discovered while designing cases go back through the `analysis` mode as
amendments.
