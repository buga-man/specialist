# The readiness checklist

What the mechanical gate verifies, by artifact kind, and what remains a human
judgment. One gate covers the three artifacts a PM or BA takes to stakeholders.

## Common checks

- Every `TBD` is written as `TBD — needs validation via <how>`; a bare
  placeholder is a finding.
- The Open questions section exists; every question row names the question and
  its working assumption — an open question with no working assumption is not
  ready.
- No invented numbers: where a number is stated as an estimate, its source
  marker (`[answer #N]` or `[assumption: why]`) is present.

## Brief (`docs/product/brief.md`)

- Sections present and non-empty: Problem or opportunity, For whom, Goals and
  metrics, Stakeholders, Constraints, Sources, Open questions, Handoff to the
  initiatives mode.
- Goals and metrics table names a metric owner and a data source column and
  every metric row fills both (a validated `TBD` is allowed).

## Initiative (`docs/product/YYYY-MM-DD-<initiative>.md`)

- One-pager blocks present and non-empty: Problem and whose it is, Value
  hypothesis, Cost of inaction, Alternatives (at least two, including do
  nothing), Estimate marked as an estimate with its source, What we ask from
  the business.
- Sections present and non-empty: Problem, Value hypothesis, Affected actors,
  Estimate, Alternatives, Risk that the value does not materialize, Why now,
  Consciously not doing, Open questions.
- An initiative carries no acceptance criteria, no `(must)`, no `Verify:` —
  those belong to the spec.
- The prioritization model is `impact × confidence ÷ effort`; the score is
  present in the estimate block.

## Business spec (`docs/chains/YYYY-MM-DD-<topic>/spec.md`)

- §1 Business summary carries **Value hypothesis**, **Cost of inaction**, and
  **Alternatives** (at least two, including do nothing).
- Scope names in-scope and out-of-scope.
- Acceptance criteria section contains at least one numbered criterion.
- §6 Success metrics table names a metric owner and a data source column;
  every metric row fills both (a validated `TBD` is allowed).
- §8 Open questions exists and every row has a working assumption.

## What the script cannot judge — the human part

- **Brief:** whether the problem is worth a discovery pass, whether the
  stakeholders listed are the real decision makers, whether constraints are
  complete.
- **Initiative:** whether the value hypothesis is causal, whether the estimate
  numbers are honest, whether the alternatives are genuinely viable, whether
  the risk is named honestly.
- **Spec:** whether the acceptance criteria are verifiable by the business,
  whether every business case is covered, whether the metrics actually measure
  the value. `brainstorm`'s own gates check criteria shape and value blocks;
  this gate checks that the artifact is ready to be discussed at all.

## Handoff

- Clean readiness check → the initiative may be defended or the spec handed
  to the architect role.
- Findings → fix with the owning skill (`discovery` (brief mode),
  `discovery` (initiatives mode), `brainstorm`), register assumptions via
  `decision-record` (product mode), then re-run.
