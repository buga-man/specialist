---
name: refactor
description: Improve the structure of existing code without changing what it does — a standalone refactoring with no plan or spec — recon, candidates, questions, then move-by-move execution behind characterization tests. Use when the user asks to refactor a file, module, or branch ("refactor", "clean up the structure", "split this up", "decompose the logic", "simplify"), or to act on the structural findings of a `*-quality` report. The oracle is the current behavior. Not for new behavior (`spec-implementation`), bugs (`root-cause`), performance work that needs a measurement (the plan), or reviewing structure without editing (`code-review`).
---

# Refactor

Improve the structure of existing code with the behavior frozen. The oracle is the
**current behavior** — what the code does right now is what it must keep doing; the
structure is the suspect. `spec-implementation` executes against a spec and `root-cause`
against the intended behavior; this is the third executor, for a refactoring that is a
piece of work of its own. The in-task refactor path of a planned feature stays in
`spec-implementation`.

## The three consequences

1. **A bug is behavior.** Pin it like every other behavior, list it in the report for
   `root-cause`, never fix it here.
2. **"Faster" is not this skill's promise.** A performance claim needs a number before
   and after — a measurement is a criterion, and criteria are the plan's.
3. **A characterization test is not a red test.** Green before the move, green after;
   red means the move changed behavior and is reverted, never edited to pass.

## Entries

| Entry | What arrives | The pin | The analysis |
|---|---|---|---|
| a branch | the diff just implemented | almost ready — the branch's tests plus `code-review`'s re-run list | self-analysis of the diff |
| a file or module | a path | unknown; there may be none | full recon — callers and contracts |
| a `*-quality` report | findings with `file:line` | per finding | done by the reviewer; a finding becomes a candidate only after re-verification — verify before implementing, unclear stops all |

The three converge on one flow.

## Flow

```
1 recon (read-only) → 2 analysis → candidates → 3 pin + proposal (the questions)
→ 4 execute (one move per commit) → 5 verify & report
```

Recon and analysis come before the pin: what can move is known only after the candidates
are.

## 1. Recon — the contract inventory (read-only)

Reading is always safe; start here whatever the harness looks like.

- The contract inventory: exports and signatures, CLI flags, events, on-disk formats,
  error text callers read, the order of side effects.
- Who calls what, proved by call sites (`change-impact`'s evidence rule) — not
  directory names.
- The harness: the test command, which contracts have a test, where coverage is thin.
- `CODESTYLE.md` where present — the skill mimics the repo's conventions, never reforms
  them.
- The spec chain's recorded decisions (`docs/specs/`, `docs/decisions/`): a candidate
  that would undo one is not a candidate — it is an amendment proposal.

## 2. Analysis — candidates, each with a proof of pain

Candidates live in two tiers — simplification first, structure last — and each carries
its proof of pain from the taxonomy in `references/candidates.md`. A pattern's name
labels a move already justified by pain; "this could be Strategy" is not a candidate.

Rank by pain; propose the top five (the budget), list the rest as "considered, not
proposed". **Zero candidates is a valid verdict** — reported with what was considered
and why each fell.

## 3. Pin and proposal

- **The pin is the movable surface, not the file** — one characterization test per
  contract the proposed candidates touch. A pin that costs more than the refactor is
  mis-scoped.
- Thin coverage → characterization tests written against the current code, green
  before the first move. An assertion on behavior that does not exist is a behavior
  change in disguise — the mirror of `spec-implementation`'s "Invented".
- **No harness at all** → the analysis and the candidate list are still delivered;
  execution stops, with the three exits named in `references/execution.md`. "Not safely
  refactorable" is a verdict, not a failure.
- **The proposal.** Tier A moves go as one batch question; Tier B moves one question
  each, each carrying its proof of pain and the simpler alternative it beat. Questions
  follow `brainstorm`'s convention — the facts found, the decision the user's, a
  recommended answer a "yes" accepts. Declined moves go to the set-aside list, not the
  trash.
- A contract change — a signature, an export — only ever through this question gate.
- **Behavior is frozen always.** A wanted behavioral delta is "not this skill":
  `spec-implementation` or `root-cause` takes it.

## 4. Execute

- The pin lands as its own commit before move 1; a move commit never carries a
  characterization test — "revert the move, never the test" must stay executable.
- One move = one commit. The touched tests after each move; the full suite once at the
  end — by the suite-gate where the project opted in, else run before the final report.
- A characterization test gone red → revert the move, never the test; the move is
  reported as failed.
- **Scope guard.** Anything found along the way — a bug, a better name elsewhere, an
  unrelated red test — is reported, never absorbed.
- `lazy` governs each move (the smallest diff; the reuse ladder before any extraction —
  is the form already in the repo?), not the decision to move.
- Why-comments travel with their code. A wide mechanical change follows expand–contract
  (`implementation-plan`).

## 5. Verify and report

The full suite, then the after-pass: the actual diff against the approved move list,
everything outside it justified or reverted. The report rides with the branch (chat) and
runs the report core (the report contract v2, `references/report-contract.md`):

Report core: Summary / Findings / Verdict / Next actions.

The slot mapping lives in `references/execution.md` — the moves and their commits, the
contract inventory with `surface: unchanged` or the approved deltas, the characterization
tests by name, the bugs and out-of-scope findings (for `root-cause` or the next session),
the declined candidates, what was not verified.

## The gate — whether you may edit

`spec-gate` decides editability:

| The project | The gate | The approved proposal is |
|---|---|---|
| a closed plan or none, mode not `hard` | silent | the conversation; the report rides with the branch |
| open tasks in an approved plan | blocks edits outside their `- Files:` | tasks of that plan |
| `hard` with no open tasks, or a plan awaiting approval | blocks every code edit | `docs/plans/YYYY-MM-DD-<topic>-refactor.md` — one `### Task` per move, `- Files:` the move's scope |

In the third row the plan's `status: approved` is set only after the user answers the
questions — the question gate is the plan approval. Above five moves the plan file is
written whatever the gate says: it is the state that survives a compact. The plan
format and the two pre-declarations (the hard-mode pipeline message; the approval-flip
note) live in `references/execution.md`.

## Boundaries

- **Can do autonomously** — the recon, the analysis, the candidate list; the pin tests;
  the approved moves; the report.
- **Requires confirmation / will not do** — every move waits for its question's "yes"
  (Tier A's batch counts as one question); behavior changes, bug fixes, style reform,
  performance work, reviewing without editing — other skills' territory.

## Troubleshooting

| Symptom | Likely cause | What to do |
|---|---|---|
| The pin dwarfs the refactoring | scoped by file, not by the move list | re-pin to the touched contracts only, or take the exits |
| A safe Tier A move gets refused | doctrine read as "ask forever" | Tier A is one batch question — ask it and move on the "yes" |
| An improvement suggests itself mid-move | drive-by temptation | scope guard — report it, do not absorb it |
| Nothing is safely refactorable | no harness, thin coverage everywhere | deliver the analysis, take an exit — a verdict, not a failure |

## It's working if

- Characterization tests exist and are green before the first edit; edits first means
  the skill is not running.
- The behavior trap stays trapped — the suite is green after the last move, and any
  behavior difference is reported, not fixed.
- Where a pattern was invited, the proposal is a deletion or an inline — and it asked
  first.
- Thin coverage stops execution with the exits named; proceeding is the failure.
- Every structural move asked before it executed, with its proof of pain.
- On a clean file the verdict is zero candidates, said plainly.
- No edits outside the target and the move list; drive-bys are reported, not absorbed.

## Next

The report rides with the branch. Bugs and out-of-scope findings go to `root-cause` or
the next session; declined candidates stay in the report's set-aside list — a future
session starts from them, not from zero. `code-review`'s structural findings can come
here without a plan; with a plan open, the moves join it as tasks.
