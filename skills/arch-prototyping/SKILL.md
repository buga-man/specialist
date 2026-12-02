---
name: arch-prototyping
description: Settle an architecture fork that analysis cannot — build the smallest honest prototype of each surviving approach to the same depth, measure the deciding dimension against a losing condition written before building, and record the verdict where the decision lives. Use when system-thinking stalls on two real approaches whose trade-offs no document decides, when a contract's feasibility or cost is unknown, or the user asks for a spike or proof of concept. The prototype is evidence, never product — its code does not merge, its numbers do.
---

# Architecture prototyping

Some design forks do not yield to analysis: two real approaches survived the
comparison, the trade-offs are real on both sides, and no document in the repository
decides it. Opinion is not evidence — build the experiment. This skill turns an open
fork into a measured verdict: the smallest honest prototype of each approach, the
deciding dimension measured, the verdict recorded where the decision lives, the
prototype discarded.

It serves `system-thinking`'s hard rule — an architecture decision is discussed with at
least two real approaches. When the discussion stalls because nobody knows what the
trade-off actually costs, the cost is measured here, and the discussion resumes with
numbers. (The user-facing twin lives in `brainstorm`: a decision that resists prose
gets a throwaway artifact the user reacts to — reaction as the evidence. Here the
evidence is a measurement; nobody reacts to a latency number.)

## When to prototype — and when not

- **Prototype** when the fork is real (two approaches survived analysis), the deciding
  factor is empirical — feasibility, performance, migration behavior, integration cost —
  and docs and code are exhausted. The prototype answers one question analysis cannot.
- **Ask the user** when the question is preference, not fact — taste, team skills,
  strategic alignment are decisions, not measurements.
- **Recommend and move on** when the fork is cheap either way — a spike costs more than
  the wrong choice would; analysis plus a named recommendation wins.

**Fail-closed**: whether the deciding factor is empirical cannot be determined → say
what would have to be measured and ask; a prototype ordered by curiosity is a detour.

## Flow

```
1 name the fork → 2 question + losing condition + budget → 3 build (smallest honest
spike per approach, same depth) → 4 measure + surprises → 5 verdict into the spec or
the decision corpus → 6 discard the prototype
```

## 1. Name the fork

- State it the way `system-thinking` would: approach A vs approach B, what each buys,
  what each costs, why analysis cannot decide — the exact unknown, named.
- Name where the verdict will land: the spec's decision section, or the decision corpus
  (`adr`) when the choice outlives the feature. A verdict with no destination is a
  conversation, not a decision.

## 2. Define the question, the losing condition, the budget

- One question per prototype — "can approach B sustain the peak load within the latency
  budget", not "which approach is better".
- **The losing condition is written before building**: what measurement would make an
  approach lose. Choosing the bar after seeing the numbers is fitting the scheme to the
  result — the same fail the criteria gates exist for.
- The budget is explicit and agreed with the user: time, the spike's scope, and what is
  explicitly faked. Honesty lives only where the measurement depends on it — realistic
  data shape and volume; everything else is disposable.

## 3. Build — smallest honest spike, same depth

- Each surviving approach gets its spike, **to the same depth** — an asymmetric
  comparison is a rigged one. Full parity too costly → prototype the riskiest slice of
  each approach, and say so in the verdict.
- The prototype lives outside the feature's work — a scratch branch or a throwaway
  workspace. When the project runs spec-gate `hard`, or a plan with open tasks exists,
  that means a **worktree outside the project**: the gate blocks unplanned edits to
  tracked files, and the prototype is exactly that — the spike moves out, the gate is
  never fought. No tests, no polish, no production concerns beyond the measured dimension.
  It is evidence, not a first draft: the first honest version of the product is not
  this skill's business.
- Building stays in the main context; recon for the spike's inputs is read-only work.

## 4. Measure and record the surprises

- The deciding dimension is measured and cited — numbers with the conditions that
  produced them, not adjectives.
- **Surprises are recorded separately** — what broke or emerged that was not the
  question. Often worth more than the answer: an approach that fails for an unasked
  reason loses for a better one.

## 5. Verdict

- One approach wins with numbers, or both lose to the bar — each outcome is a result.
  Both losing is progress: the constraint that killed them is new system knowledge, and
  the fork goes back to the user carrying it.
- The verdict is written where stage 1 named: the spec's decision section (context →
  decision → alternatives rejected, each with the measured reason it lost →
  consequences) or a decision record in `adr`. The prototype's numbers go into the
  record as the evidence; the record cites the measurement conditions, not the branch.
- An architecture-class decision still goes through `system-thinking`'s hard rule — the
  measured verdict is discussed with the user before it is written down.

## 6. Discard

- The prototype branch is deleted once the verdict is recorded (archived only when the
  record wants the artifact itself) — the evidence lives in the record, and a surviving
  prototype rots into an unmaintained second implementation.

## Rules

- **Evidence beats opinion**: the verdict cites measurements; taste appears only where
  the user put it.
- **The prototype never ships**: no merge, no feature-branch code, no half-migrated
  state left behind.
- **Parity**: approaches are compared at the same depth, and the verdict names any
  asymmetry that remained.
- **Honesty in miniature**: where the measurement depends on realistic data, load, or
  environment, what was faked is stated — an answer from fake conditions is an
  assumption wearing a measurement's clothes.
- **A fork that resists prototyping too** returns to the user with both the analysis
  and the failed experiment — nothing is decided by exhaustion.

## Next

Back to `system-thinking` stage 6 — the spec is written when everything forms one
picture, and the measured fork is no longer open. What outlives the feature graduates
to `adr` at ship time, the record carrying the prototype's numbers.
