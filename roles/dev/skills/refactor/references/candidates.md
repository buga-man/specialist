# Candidates — the tiers and the pain taxonomy

## The two tiers

**Tier A — simplification.** Delete dead code; inline a one-caller indirection; flatten
nesting; extract a local function; rename to intent. Proposed as one batch with one
question; the worst outcome is that nothing improved. This is the default direction —
the canon already grades "abstractions with one caller" and "premature optimization" as
findings (`code-review` §3) and holds "deletion beats addition" (the lazy discipline in `spec-implementation`).

**Tier B — structure.** A new abstraction, layer, or pattern; a signature change; a move
across modules. Each move is its own question. Patterns come last: the tiering turns the
skill's chief risk — an agent that pattern-zaps — from a paragraph of prose into a
structural gate.

## The pain taxonomy — the proof an improvement owes

| Pain | The proof |
|---|---|
| change-pain | a named change that was expensive, or is coming |
| test-pain | a test that could not be written |
| reader-pain | a function a reader cannot hold — length, nesting, mixed abstraction levels |
| duplication | the grep that finds the twin |

No proof, no candidate. The senior test (`code-review` §5): would a senior here
actually change this? No → drop it. A pattern's name labels a move already justified by
pain; "this could be Strategy" is a label, not a proof.

## The budget

Candidates are ranked by pain; the top five are proposed; the rest are listed as
"considered, not proposed" with the reason each fell. Five is the starting number, to be
retuned on the live record.

## The question shapes

Tier A — one batch question:

> Tier A (simplification) on `<target>` — 1) delete `<dead code>` — no caller found by
> grep; 2) inline `<wrapper>` — one caller at `<file:line>`; 3) rename `<x>` to `<y>` —
> the name hides the intent. Each move is reversible by revert; behavior is frozen.
> `➡️ recommended: yes` — or name the moves to drop.

Tier B — one question per move:

> Move — `<what moves, concretely>`. Proof of pain — `<the pain class, with evidence>`.
> Simpler alternative rejected — `<what was tried first, why it loses>`.
> `➡️ recommended: X, because …`.

Questions follow `brainstorm`'s convention — the agent finds the facts, the user makes
the decisions, each question carries a recommended answer a "yes" accepts. A contract
change (a signature, an export) only ever goes through this gate.

## The set-aside list

Everything considered but not proposed — and every move the user declined — lands in
the report's set-aside list: the candidate, the reason, the date. A future session
starts from it instead of re-deriving the analysis (the `code-review` §5 analog).
