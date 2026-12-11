---
name: tc-from-code
description: As-built test cases from the implemented logic — walk the actual code paths (branches, error paths, state transitions, the boundaries the code enforces) and file the rows into the existing cases artifact under test-design's rules. Use after implementation when the delivered behavior needs its cases, or when the as-built record must show what is exercised. Cases designed from specs stay with test-design and qa-manual-test-designer; cases from UI artifacts stay with qa-testcase-from-ui.
---

# Test cases from the implemented logic

The writer's as-built pass: the code is in, and the record must show which of its
behaviors are exercised and how. This skill derives cases from what the implementation
actually does — reading paths, not intentions — and files them into the same registry
`test-design` owns. It never creates a second format, a second registry, or a second
owner.

## Flow

```
locate the delivered unit → walk the real paths → derive the cases (independent expected)
→ file the rows into the cases artifact → run the check script
```

## 1. Locate and read

- The delivery's diff (the range of the delivery report, when one exists) names the
  units. For each: read the code paths as they exist now — the happy path, every
  branch, every error path, the boundaries the code actually enforces, the state
  transitions, the permission and concurrency seams.
- Behavior the code implements that no acceptance criterion names is a finding for
  `test-analysis` (a missed criterion) — record it there; it never becomes a silent
  row in the artifact.

## 2. Derive the cases

- One row per path — the same table, columns, and rules as the cases artifact
  (ID, Criterion, Type, Grader, State/input, Expected).
- **The expected value is an independent literal** — a known truth from the spec, a
  document, a worked example, or an observed run of the real dependency. An
  expectation recomputed by the same algorithm the code runs verifies nothing: it
  passes by construction. When the only way to state the expected is to rerun the
  logic, the case ships as `manual` or `stand` with the observation named — or it
  does not ship.
- Graders: `command` wherever a deterministic command exists; `stand` for behavior
  only the live environment shows; `manual` for a named human check; `model` last
  resort, marked. The model that wrote the code does not grade its own output.
- The mutation check from `test-design` applies unchanged — before writing a case,
  name the production change that would make it fail.

## 3. File the rows

- Into the feature's existing artifact `docs/tests/*-cases.md`. Creating a cases
  artifact from scratch is `test-design`'s move — a feature with none at all is a gap
  to report, not a license for a parallel format.
- IDs continue the registry's sequence — append-only, no renumbering, no reuse of
  retired IDs; the `parent` linkage follows the `sh-traceability` model.
- Validate the artifact the way `test-design` documents:

```bash
node "<test-design-skill-dir>/scripts/cases.mjs" check docs/tests/<cases>.md docs/specs/<spec>.md
```

`<test-design-skill-dir>` is the test-design skill's directory in the installed
plugin; the script is that skill's own file and ships with it — run the
documented command, never re-implement its checks.

## Boundaries

- **Can do autonomously** — read the implementation, derive cases, append rows, run
  the check.
- **Requires confirmation / will not do** — the cases artifact's format and registry
  rules belong to `test-design`; specification-based case design belongs to
  `test-design` and `qa-manual-test-designer`; UI-derived cases to
  `qa-testcase-from-ui`; running the suite and placing the failures belongs to the QA
  role's run-triage family. This skill files rows — it does not own the contract they
  live under.

## It's working if

- Every delivered branch and error path either has a case row or is recorded as a
  missed-criterion finding to `test-analysis`.
- The check script exits 0, and the new IDs continue the registry without gaps or
  renumbering.
