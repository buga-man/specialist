# Execution — the pin, the gate, the moves, the report

## The pin

- One characterization test per contract the proposed candidates touch — the movable
  surface, never the whole file. A pin that costs more than the refactor is mis-scoped.
- Written against the current code, green before the first move; it is not a red test.
- **The invented-assertion rule.** An assertion on behavior that does not exist is a
  behavior change in disguise — pin what IS, not what should be (the mirror of
  `spec-implementation`'s "Invented").
- Bugs are pinned too — they are behavior — and reported for `root-cause`, never fixed.
- The pin lands as its own commit before move 1; a move commit never carries a
  characterization test, so "revert the move, never the test" stays executable.

## No harness — the three exits

Thin coverage everywhere and no harness to pin against → the analysis and the candidate
list are still delivered (reading is always safe); execution stops, with one of three
exits named in the report:

1. build a minimal harness first — separate work, the fast lane;
2. narrow the moves to what the compiler, the types, the linter, or the diff can prove;
3. do not refactor now.

"Not safely refactorable" is a verdict, not a failure — the cheapest safe output, the
candidate list, is never thrown away.

## The gate coordination

`spec-gate` (the `decide()` in `hooks/lib/spec-core.mjs`) decides whether the skill may
edit at all:

| The project | The gate | The approved proposal is |
|---|---|---|
| a closed plan or none, mode not `hard` | silent | the conversation; the report rides with the branch |
| open tasks in an approved plan | blocks edits outside their `- Files:` | tasks of that plan |
| `hard` with no open tasks, or a plan awaiting approval | blocks every code edit | a plan file |

Third row: the plan is `docs/chains/YYYY-MM-DD-<topic>/plans/refactor.md` — one `### Task` per
move, `- Files:` the move's scope, in the `implementation-plan` format (precedents in
the canon — the fast lane writes its own plan; `root-cause` goes through a minimal plan
task in hard mode). `status: approved` is set only after the user's answers — the
question gate is the plan approval. Above five moves the plan file is written whatever
the gate says: it is the state that survives a compact. A refactor plan never joins the
spec chains — `plan-context` excludes the `-refactor` suffix, like `-quick`.

Two pre-declarations the executor must expect:

- The hard-mode block message names the full pipeline (brainstorm → system-thinking →
  decompositor → implementation-plan). For a refactor, that pipeline's product is the
  move list — write the plan file from the proposal, do not walk the pipeline.
- Writing the plan with `status: approved` fires the hook's approval-flip note ("only
  the user's approval puts it there"). Here the note is expected, not a
  self-authorization: the user's answers are the approval, they are quoted in the
  conversation before the write, and the note is not a reason to revert.

## Move discipline

- One move = one commit. The touched tests after each move; the full suite once at the
  end — by the suite-gate where the project opted in, else by the executor before the
  final report.
- A characterization test gone red → revert the move, never the test; report the move
  as failed, with the diff that caused it.
- **Scope guard.** Anything found along the way — a bug, a better name elsewhere, an
  unrelated red test — is reported, never absorbed.
- The lazy discipline in `spec-implementation` governs each move: the smallest diff that achieves the approved change; the
  reuse ladder before any extraction — is the form already in the repo? It does not
  govern the decision to move — the approved proposal does.
- Why-comments travel with their code (CODESTYLE §10); a refactor is not a license to
  strip comments.
- A wide mechanical change (rename, signature change, type move across call sites)
  follows expand–contract (`implementation-plan` §3): add the new form beside the old,
  migrate the call sites in green batches, delete the old form last.

## The report

The report runs the report core (the report contract v2) — the slots hold:

- **Summary** — the moves and their commits, one line per move, and the coverage line:
  what was not verified.
- **Findings** — the bugs and out-of-scope findings — for `root-cause` or the next
  session.
- **Verdict** — no scale: the terminal fact is the contract inventory with
  `surface: unchanged`, or the approved deltas listed, plus the characterization tests
  added, by name.
- **Next actions** — what the branch still owes before merge.
- **Set aside** — the declined candidates — the set-aside list (`candidates.md`).
