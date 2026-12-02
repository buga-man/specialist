---
name: arch-review
description: Design-conformance review — check an implementation plan or a landed branch against the system specification and the decision corpus. Use when a plan is ready and the user asks whether it honors the architecture, when a branch lands and architectural drift is suspected, or when contracts, invariants, or decision records need checking. Verdicts are findings for qa and dev — never a merge verdict; spec acceptance belongs to spec-review, code quality to code-review.
---

# Arch review — the design side of the gate

qa reviews work against the repo specs for acceptance and quality. This skill reviews
work against the **system spec and the decision corpus** — did the build honor the
architecture, or did it quietly renegotiate it. The output is findings; the merge
verdict belongs to qa and the user.

## Pre-build — the plan against the system spec

1. Read the system spec and the plan. Read the decision corpus when the project keeps
   one (`docs/decisions/`) — and the spec's own hard-to-reverse decision records count
   as decisions for this walk even with no corpus on disk.
2. Walk the spec contract by contract: each appears in the plan **as written** —
   semantics, error handling, compatibility class, as far as the spec states them. A
   contract element the plan restates more weakly than the spec (a dropped header, a
   missing error row) is a finding. Where the spec's contract is itself silent, nothing
   is checked there — the incompleteness is an unmade decision, raised, not glossed.
3. Walk the decisions: no task contradicts a decision record or an Invariant; every
   hard-to-reverse change the plan makes has its ADR (or names the one being superseded).
4. Ordering: tasks follow the spec's rollout; every interface named in one task is
   named in its pair (`- Interfaces:` lines); the spec's Review focus section survives
   into the plan (a `## Review focus` section or its items carried by tasks) or its
   drop is justified in writing in the plan.
5. Coverage in reverse: a system-spec change no task serves — the plan invented scope
   or silently dropped the spec's.

## Post-build — the branch against the decisions

1. Diff the branch against its base; read the diff next to the system spec and the
   corpus — never from memory.
2. Architectural drift: a contract implemented with different semantics than declared;
   a boundary crossed that the spec did not open; an Invariant the code violates as
   written.
3. Undocumented decisions: behavior changes that are architectural and carry no ADR —
   each becomes a finding naming the record that must exist (the `adr` skill writes it;
   this skill never edits the corpus).
4. The spec's `Verified by:` promises: each contract has the test it named, in the repo
   that owns it.
5. The promotion walk: each hard-to-reverse decision the system spec records carries
   its ADR link — a record with none is named for promotion (`adr` graduates it; this
   skill never writes the corpus).

## Findings, not verdicts

- Every finding carries: what diverges, from which spec section or ADR, the trigger
  scenario, and the cheapest way back into conformance.
- Load-bearing findings get an adversarial pass: a fresh scout tries to refute each
  critical one before it ships (see the `scouts` skill; with no grant, re-derive the finding's case
  from its cited evidence once and mark it `unrefuted` — honest labeling beats a quiet
  skip).
- Asked for a yes/no ("may we build?"), the report answers with its findings and the
  conformance risks that remain — the go/no-go itself is named as qa's and the user's,
  never claimed here.
- An earlier `-arch` report for the same plan is an input to supersede, never to trust:
  its findings re-verify like any claim, and the new report opens with its verdict
  deltas against it.
- The report lands as `docs/specs/YYYY-MM-DD-<topic>-<repo>-arch.md` — `<topic>` is the
  business spec's topic slug, the same slug every artifact of the feature carries, so
  the chain's one glob (`ls docs/specs/*<topic>*`) finds this report too. The `-arch`
  suffix keeps plan-context from reading it as a repo spec — the location inside
  `docs/specs/` is deliberate. qa consumes it with the diff; dev consumes the fixes.

## Boundaries

- **Can do autonomously** — read specs, plans, diffs, and the corpus; write the findings
  report.
- **Requires confirmation / will not do** — no merge verdict (spec-review and the user
  decide acceptance); no code fixes (dev executes them); no ADR writes (adr owns the
  corpus — this skill only names the records needed); no repo-spec amendments (the
  system spec is updated upstream, by its own skills).

## Next

Findings go to dev for fixes or fold into qa's acceptance run; the records the findings
name go to `adr`; a plan-level finding list returns to `implementation-plan` for
restatement before any task executes.
