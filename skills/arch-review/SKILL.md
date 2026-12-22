---
name: arch-review
description: Check an implementation plan or landed branch against the system spec and decision corpus for design conformance. Use when a plan is ready, a branch lands, or contracts, invariants, or decisions need checking. Verdicts are findings for qa and dev, never a merge verdict; spec acceptance is spec-review, code quality is review-code.
---

# Arch review — the design side of the gate

qa reviews work against the repo specs for acceptance and quality. This skill reviews
work against the **system spec and the decision corpus** — did the build honor the
architecture, or did it quietly renegotiate it. The output is findings; the merge
verdict belongs to qa and the user.

## Pre-build — the plan against the system spec

The pass scales with the system spec's blast-radius class (system-thinking's):
**standard** and **large/cross-repo** specs run it in full, the plan is checked
before Task 1; a **small** spec runs the contract-and-decisions rows only; a
**trivial** spec's plan skips the walk — the fast lane owns such work.
`implementation-plan` hands the plan over when the class calls for it.

1. Read the system spec and the plan. Read the decision corpus when the project keeps
   one (`docs/decisions/`) — and the spec's own hard-to-reverse decision records count
   as decisions for this walk even with no corpus on disk. Run system-thinking's
   `check-contracts.mjs` over the spec first — its findings are the incompleteness
   list made mechanical; quote them.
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
   each becomes a finding naming the record that must exist (the `decision-record` (technical mode) skill writes it;
   this skill never edits the corpus).
4. The spec's `Verified by:` promises: each contract has the test it named, in the repo
   that owns it.
5. The promotion walk: each hard-to-reverse decision the system spec records carries
   its ADR link — a record with none is named for promotion (`decision-record` (technical mode) graduates it; this
   skill never writes the corpus).

## Findings, not verdicts

The report lands as `docs/chains/YYYY-MM-DD-<topic>/reports/<repo>-arch.md` — the chain
folder carries the business spec's topic slug and every artifact of the feature lives
in it (legacy flat name: `docs/specs/YYYY-MM-DD-<topic>-<repo>-arch.md`). The report
kind is not a chain link — plan-context reads the chain folder's `spec.md`,
`system.md`, `repos/` and `plans/` only. qa consumes it with the diff; dev consumes
the fixes.

Report core: Summary / Findings / Verdict / Next actions.

Run `node scripts/check-report.mjs <report-path>` before handoff (exit 0 clean, 1 findings naming the heading).

- The sections, in the report contract's fixed order (`sh-contracts`'s `references/report-contract.md`):
  - `## Summary` — the BLUF: what was walked (the plan or the branch, against which
    spec and corpus) and how it came out, named in the severity scale below. When an
    earlier `-arch` report for the same plan exists, the **verdict deltas** against
    it open the Summary — the deltas are prominent; the old report is an input to
    supersede, never to trust.
  - **Context zone — the walks**: the contract-by-contract walk and the promotion
    walk (the passes above), each contract and decision with its check result, so
    every finding is traceable to the walk that produced it.
  - `## Findings` — the table, `location | class | severity | source` — severity on
    the review scale (blocker / worth fixing / note): a violated Invariant or a
    renegotiated contract is a blocker, the rest by their hurt. Every finding
    carries: what diverges, from which spec section or ADR, the trigger scenario,
    and the cheapest way back into conformance — the route rides in the row. When
    the earlier `-arch` report's findings are carried, the
    `Re-verified: N closed, M not closed, K regressions` line opens the section —
    its findings re-verify like any claim. The table follows the **report
    contract**: the 50-row cap with its overflow line, dedup on filing (the key is
    the divergence), the re-verification trio, the `Recurring:` memory line — the
    same blocks the `-quality` and `-audit` reports carry while they re-verify each
    other.
  - `## Verdict` — names the scale (blocker / worth fixing / note) and states the
    outcome in its words. The walk's terminal marker lands here: a re-walk of a
    fixed plan or branch that adds no findings is terminal — `Converged: walk N`;
    filler findings to look busy have stopped the review. Until then every report
    names what is open. **No merge verdict**: asked for a yes/no ("may we build?"),
    the report answers with its findings and the conformance risks that remain —
    the go/no-go itself is named as qa's and the user's, never claimed here.
  - `## Next actions` — findings go to dev for fixes or fold into qa's acceptance
    run; the records the findings name go to `decision-record` (technical mode); a plan-level finding list
    returns to `implementation-plan` for restatement before any task executes.
    Empty is written `Next actions: none`, never omitted.
  - `## Set aside` (when something was declined) — the divergences considered and
    not raised, one line each with the reason.
  - The report ends with the `Recurring:` review-memory line (`Recurring: none`
    when empty) — the contract owns it.
- Load-bearing findings get an adversarial pass: a fresh scout tries to refute each
  critical one before it ships (see the `scouts` skill; with no grant, re-derive the finding's case
  from its cited evidence once and mark it `unrefuted` — honest labeling beats a quiet
  skip).

## Boundaries

- **Can do autonomously** — read specs, plans, diffs, and the corpus; write the findings
  report.
- **Requires confirmation / will not do** — no merge verdict (spec-review and the user
  decide acceptance); no code fixes (dev executes them); no ADR writes (adr owns the
  corpus — this skill only names the records needed); no repo-spec amendments (the
  system spec is updated upstream, by its own skills).

## Next

Findings go to dev for fixes or fold into qa's acceptance run; the records the findings
name go to `decision-record` (technical mode); a plan-level finding list returns to `implementation-plan` for
restatement before any task executes.
