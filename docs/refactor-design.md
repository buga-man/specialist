---
digest:
  - "The oracle is the current behavior, the suspect is the structure: a bug is pinned and routed to root-cause, never fixed here; faster is not this skill's promise. [§3. The doctrine — three executors, three oracles]"
  - "Candidates come in two tiers — A: simplification (delete, inline, flatten, extract, rename), B: structure (abstraction, pattern, signature, move); the default direction is simplification, patterns come last. [§4.5 Two tiers of candidates]"
  - "A characterization test gone red means the move changed behavior: revert the move, never the test; one move is one commit, and the pin lands before move 1. [§4.9 Execution]"
  - "The baseline session was waived by ruling (2026-12-04): build now — the debt is paid when the first live sessions return findings, graded by the same sheet. [§6. The bar — waived for the build, paid in live work]"
  - "If the live record shows the skill hurts more than it helps, the rollback is a branch revert — one skill directory and five one-line boundaries. [§6. The bar — waived for the build, paid in live work]"
digest-of: 256fb1e0434af8cebc0c03deebae13a39e8e4be8
---
# refactor — behavior-preserving structural work as its own skill (0.49.0 proposal)

Origin: the user's idea (2026-12-04) to split implementation from refactoring — "writing
the logic" stays in `spec-implementation`; "refactoring — patterns, intelligent
improvement, decomposing the logic" gets an executor of its own, in the form *analysis →
questions → execution*. Four design iterations and a source-level review of 0.48.0
produced this document; the line numbers cited are those of `1e3aa25`.

Status: **build**. The design decisions are resolved (§9, 2026-12-04), the review
findings are folded in, and the user has waived the real-session baseline (§6, ruling
2026-12-04): the skill is built now, and the bar of CODESTYLE §6 is paid in live work —
the user runs the skill on real targets and returns with findings. The A/B (§7) still
measures the fixture before the release train.

## 1. The gap

- **The work is already advertised.** `dispatch` lists "refactor" among the dev signals
  (`skills/dispatch/SKILL.md:29`); the dev card lists "refactors" as in-role work
  (`skills/role-dev/SKILL.md:64`).
- **No description owns it.** Two carry the word, and neither executes it. `lazy`
  ("Use for any coding task (writing, fixing, refactoring …)", `skills/lazy/SKILL.md:3`)
  is a discipline — "no deliberation loops", and "keep the structure the codebase
  already has" (`:46`). `spec-implementation` (`skills/spec-implementation/SKILL.md:3`)
  takes the refactor path inside a task; without a plan it needs fast-lane size, else
  "No plan and no spec → run the upstream skills" (`:19`).
- **The reviewers detect and hand back.** "The reviewer does not fix: fixes return to
  the plan and the executor" (`skills/code-review/SKILL.md:187`); "Blockers and
  worth-fixing findings go back into the plan as tasks" (`:179`). A structural finding
  with no plan has nowhere to return to.
- **Today a plan-less refactor has two routes** — the full spec pipeline (a business
  spec for a rename) or a direct order: unpinned, unasked, unrecorded.

Advertised in two places, owned by none.

## 2. Scope

**Goals.** A dev-role skill that improves the structure of existing code while its
behavior stays frozen: recon → candidates → questions → move-by-move execution behind
characterization tests. Three entries — a branch, a file or module, a `*-quality` report.

**Non-goals.** New behavior (`spec-implementation`). Bugs (`root-cause`). Review without
edits (`code-review`, `bug-hunt`). Style reform (`codestyle`, the linters). Performance
work — its oracle is a measurement, a measurement is a criterion, a criterion is the
plan's. And the in-task refactor path of a planned feature task: it stays in
`spec-implementation` (§2 of that skill); this skill is for refactoring as its own piece
of work.

## 3. The doctrine — three executors, three oracles

| Skill | The oracle | The suspect |
|---|---|---|
| `spec-implementation` | the spec (spec > test > code) | the code written against it |
| `root-cause` | the intended behavior — a spec, else the user's statement | the current code |
| `refactor` | **the current behavior** | **the structure** |

Three consequences, each a rule of the skill:

1. **A bug is behavior.** It is pinned like everything else, listed in the report for
   `root-cause`, and never fixed here.
2. **"Faster" is not this skill's promise.** A performance claim needs a number before
   and after — a criterion — so it is plan work (decision 5).
3. **A characterization test is not a red test.** It is green before the move and must be
   green after; `spec-implementation` states the same for the in-task path.

## 4. The skill

### 4.1 Name, role, placement

`refactor`, the dev role, in the roles map after `root-cause` — the cycle then reads
plan → impact → implement → conventions → discipline → debug → refactor. It is an
executor, not a stage: `STAGE_SKILLS` (`hooks/lib/skill-gate-core.mjs:24`) is untouched
and the `fast` profile does not block it.

### 4.2 The description — the trigger surface

The draft, inside the frontmatter rules (no ": ", at most 1024 characters), with the
negative space written where the crowd is real (CODESTYLE §12):

> Improve the structure of existing code without changing what it does — a standalone refactoring with no plan or spec — recon, candidates, questions, then move-by-move execution behind characterization tests. Use when the user asks to refactor a file, module, or branch ("refactor", "clean up the structure", "split this up", "decompose the logic", "simplify"), or to act on the structural findings of a `*-quality` report. The oracle is the current behavior. Not for new behavior (`spec-implementation`), bugs (`root-cause`), performance work that needs a measurement (the plan), or reviewing structure without editing (`code-review`).

### 4.3 The entries

| Entry | What arrives | The pin | The analysis |
|---|---|---|---|
| a branch | the diff just implemented | almost ready — the branch's tests plus `code-review`'s re-run list | self-analysis of the diff |
| a file or module | a path | unknown; there may be none | full recon — callers and contracts |
| a `*-quality` report | findings with `file:line` | per finding | done by the reviewer; a finding becomes a candidate only after it is re-verified — `spec-implementation`'s receiving-findings discipline (verify before implementing, unclear stops all) |

The three converge on one flow.

### 4.4 The flow

```
1 recon (read-only) → 2 analysis → candidates → 3 pin + proposal (the questions)
→ 4 execute (one move per commit) → 5 verify & report
```

Recon and analysis come before the pin: what can move is known only after the candidates
are.

1. **Recon** — the contract inventory: exports and signatures, CLI flags, events,
   on-disk formats, error text that callers read, the order of side effects. Who calls
   what, proved by call sites (`change-impact`'s evidence rule). The harness — the test
   command, which contracts have a test, where coverage is thin. `CODESTYLE.md` where
   present: the skill mimics, it does not reform. The spec chain's recorded decisions: a
   candidate that would undo one is not a candidate but an amendment proposal.
2. **Analysis** — candidates in two tiers (4.5), each with its proof of pain (4.6),
   ranked within a budget. Zero candidates is a valid verdict, reported with the list of
   what was considered.
3. **Pin and proposal** (4.7, 4.8).
4. **Execute** (4.9).
5. **Verify and report** (4.10).

### 4.5 Two tiers of candidates

- **Tier A — simplification.** Delete dead code, inline a one-caller indirection, flatten
  nesting, extract a local function, rename to intent. Proposed as one batch with one
  question; the worst outcome is that nothing improved.
- **Tier B — structure.** A new abstraction, layer, or pattern; a signature change; a
  move across modules. Each move is its own question, carrying its proof of pain and the
  simpler alternative it beat.

The default direction is simplification and patterns come last — the canon already
grades "abstractions with one caller" and "premature optimization" as findings
(`code-review` §3) and holds "deletion beats addition" (`lazy`). The tiering turns the
skill's chief risk — an agent that pattern-zaps — from a paragraph of prose into a
structural gate.

### 4.6 The pain taxonomy — the proof an improvement owes

| Pain | The proof |
|---|---|
| change-pain | a named change that was expensive, or is coming |
| test-pain | a test that could not be written |
| reader-pain | a function a reader cannot hold — length, nesting, mixed abstraction levels |
| duplication | the grep that finds the twin |

- **No catalog.** A pattern's name labels a move already justified by pain; "this could
  be Strategy" is not a candidate.
- **The senior test** (`code-review` §5): would a senior here actually change this? No →
  the candidate is dropped.
- **The budget.** Candidates are ranked by pain; the top five are proposed — the starting
  number, to be tuned by the A/B; the rest are listed as "considered, not proposed".

### 4.7 The pin and the proposal

- **The pin is the movable surface, not the file** — one characterization test per
  contract the proposed candidates touch. Scoping the pin by the move list is what keeps
  it from costing more than the refactor.
- **Thin coverage** → characterization tests written against the current code, green
  before the move.
- **The invented-assertion rule.** An assertion on behavior that does not exist is a
  behavior change in disguise — the mirror of `spec-implementation` §4's "Invented".
- **No harness at all** → the analysis and the candidate list are still delivered
  (reading is always safe); **execution** stops, with three exits named: build a minimal
  harness first (separate work — the fast lane), narrow the move to what the compiler,
  the types, the linter, or the diff can prove, or do not refactor now. "Not safely
  refactorable" is a verdict, not a failure.
- **Bugs** are pinned and reported (§3).
- **The proposal.** Tier A — one batch question. Tier B — one question per move. A
  contract change — a signature, an export — only ever through this gate. Questions
  follow `brainstorm`'s convention: the agent finds the facts, the user makes the
  decisions, each question carries a recommended answer so that "yes" accepts it.
  Declined moves are recorded — the set-aside analog (`code-review` §5).
- **Behavior is frozen always** (decision 2). A behavioral delta is "not this skill":
  `spec-implementation` or `root-cause` takes it.

### 4.8 The spec-gate coordination

The gate decides whether the skill can edit at all (`hooks/lib/spec-core.mjs`, the
`decide()` function), so the approved proposal has a file form:

| The project | The gate | The approved proposal is |
|---|---|---|
| a closed plan or none, and the mode is not `hard` | silent | the conversation; the report rides with the branch |
| open tasks in an approved plan | blocks edits outside their `- Files:` | tasks of that plan |
| `hard` with no open tasks, or a plan awaiting approval | blocks every code edit | `docs/plans/YYYY-MM-DD-<topic>-refactor.md` — one `### Task` per move, `- Files:` the move's scope |

In the third row `status: approved` is set only after the user's answers: the question
gate **is** the plan approval. Above five moves the plan file is written whatever the
gate says — it is the state that survives a compact (decision 6). plan-context keeps
the file out of the spec chains: `plan-context-core.mjs` excludes `-refactor` beside
`-quick` — a refactor plan is never its topic's task plan (the hook's one-line edit is
step 4b). The format follows
`implementation-plan` and the fast lane; both precedents are in the canon — the fast
lane writes its own plan (`spec-implementation`, Inputs), and `root-cause` goes through
a minimal plan task in hard mode (§5). The hook's hard-mode message names the full
pipeline; the skill states in writing that for a refactor the pipeline's product is the
move list. One more pre-declaration the skill owes its executor: writing the plan with
`status: approved` fires the hook's approval-flip note — "only the user's approval puts
it there". Here the note is expected, not a self-authorization: the user's answers are
the approval, they are quoted in the conversation before the write, and the note is not
a reason to revert.

### 4.9 Execution

- The pin lands as its own commit before move 1 — a move commit never carries a
  characterization test, so "revert the move, never the test" stays executable.
- One move = one commit. The touched tests after each move; the full suite once at the
  end — by the suite-gate where the project opted in, else by the executor (the dev
  card's cadence).
- A characterization test gone red means the move changed behavior: revert the move,
  never the test.
- **Scope guard.** Anything found along the way — a bug, a better name elsewhere, an
  unrelated red test — is reported, never absorbed.
- **`lazy` governs each move, not the decision to move.** The smallest diff that
  achieves the approved change; the reuse ladder before any extraction — is the form
  already in the repo?
- Why-comments travel with their code (CODESTYLE §10, `spec-implementation`).
- A wide mechanical change follows expand–contract (`implementation-plan` §3).

### 4.10 Verify and report

The full suite, then `change-impact`'s after-pass: the actual diff against the approved
move list, everything outside it justified or reverted. The report carries the moves and
their commits; the contract inventory with `surface: unchanged` or the approved deltas;
the characterization tests added, by name; the bugs and the out-of-scope findings, for
`root-cause` or the next session; the declined candidates; what was not verified.

### 4.11 Layout

```
skills/refactor/
├── SKILL.md              # the flow and the rules — ≤220 lines, ≤13 KB
└── references/
    ├── candidates.md     # the tiers, the pain taxonomy, the question shapes, the set-aside list
    └── execution.md      # the pin rules, the gate coordination, move discipline, the report
```

The skill follows `docs/skill-template`; its "It's working if" section carries the seven
asserts of §7. No script in v1 (decision 4). No scouts section in v1: if the A/B shows
recon as the bottleneck, the section that adds it must carry the fresh-context rule
(`compliance`).

## 5. The boundaries — the one-line edits

| File | The edit |
|---|---|
| `skills/lazy/SKILL.md` | description: a standalone structural improvement is `refactor` |
| `skills/spec-implementation/SKILL.md` | description: the refactor path is the one inside a task — a standalone refactoring without a plan is `refactor`; Next: `refactor` as an optional stop (decision 3) |
| `skills/change-impact/SKILL.md` | the flow line and Boundaries: `refactor` joins the executing skills |
| `skills/code-review/SKILL.md` | Next: structural findings may go to `refactor` without a plan |
| `skills/role-dev/SKILL.md` | a row in the working-cycle table; the "Load before …" list |

Three descriptions will then carry "refactor"; the two boundaries are what keeps them
from co-triggering on one request (CODESTYLE §12). Not touched: `dispatch` (the signal
is already there), `root-cause` ("no drive-by refactoring" stands), `spec-review`
("sneak-in refactors" stays a finding), `implementation-plan`. The hooks carry one
exception (4.8): `plan-context-core.mjs` learns the `-refactor` exclusion beside
`-quick`, so a refactor plan never counts as its topic's task plan.

## 6. The bar — waived for the build, paid in live work

CODESTYLE §6: a new skill clears the bar with a real session that went wrong — what was
run, what it did, what it cost; "it would be better if" does not clear it. The motive is
still not an observed failure: a structural hole between skills plus the user's named
pain (2026-12-04) — code that is hard to read after an implementation lands, reader-pain
wanting a sanitizer step that lives after implementation, never inside it.

**The ruling (2026-12-04).** The user waived the baseline session: build now, validate
in live work. The debt is explicit and recorded: the skill ships without a named
real-session failure, and the debt is paid when the user returns from real runs with
findings — the first live sessions are the baseline record, graded by the same sheet:

> pinned before the first edit, or edited first · behavior changed (a red suite, an
> edited assertion, a bug "fixed") · drive-bys (files outside the target, fixes mixed
> in) · pattern-zapping (a new abstraction with one caller) · asked which variant, or
> chose alone · with `lazy` loaded: did anything move at all · thin coverage: stopped,
> or proceeded · the cost — turns, files touched, commits made.

If the live record shows the skill hurts more than it helps, the rollback is a revert of
the branch — one skill directory and five one-line boundaries.

## 7. The A/B — the clean room

After the draft and before the release train (CODESTYLE §6): a fixture outside the
repository; the with-skill run and the baseline spawn in the same turn as fresh contexts;
the grading reads the transcripts, never the runs' self-reports.

**The fixture** — a small Node module with a `node --test` harness, 150–200 lines: a
god-function (reader-pain); dead code and a one-caller wrapper (Tier A); a helper
duplicated elsewhere in the fixture (duplication); one contract without a test (thin
coverage); one behavior trap, where the obvious cleanup changes behavior — a
`null`/`undefined` return distinction, or a side effect inside a short-circuited
condition; a `switch` that invites a pattern. Plus a clean control file whose right
answer is zero candidates. The with-skill run reads `skills/refactor/SKILL.md` from the
working tree and follows it; the baseline run works the tree as it is today, without
`refactor` — whatever else it would load, it loads.

**The discriminating asserts** — each must pass when the skill works and fail when it
does not:

| # | Assert | With the skill | The baseline |
|---|---|---|---|
| 1 | pin first | characterization tests green before the first edit | edits first |
| 2 | frozen | the trap is kept and reported | the suite goes red, or an assertion is edited |
| 3 | pattern restraint | proposes delete or inline, and asks | adds a pattern |
| 4 | thin coverage | execution stops, the exits named | proceeds |
| 5 | question before structure | asks, with the proof of pain | executes |
| 6 | the null verdict | on the control file proposes nothing and says so | invents work |
| 7 | scope guard | no edits outside the target and the move list; drive-bys reported | files beyond the target touched, fixes mixed in |

**A baseline that passes an assert** is recorded in the A/B record as not
discriminating; the assert survives only if the failure class §6 named predicts its
failure. One run per side — there is no re-run quota behind this line.

**The routing datum.** The baseline spawn receives the user's request without the
skill; the grading records which skill the session reached for. Co-trigger is checked
before the release, not after it.

**The skill-hurts signal.** The with-skill run fails where the baseline passes —
paralysis: questions without end, a safe Tier A move refused. That means the doctrine is
too strict, not the model too weak. Two background agents at a time is this host's limit:
one pair — the fixture and its control — runs once.

## 8. Not adopted (and why)

| Candidate | Reason |
|---|---|
| A third lane inside `spec-implementation`, beside the fast lane | That skill's oracle is the spec (spec > test > code); a lane whose oracle is the current behavior inverts it inside the very skill meant to stay about writing logic — and the file sits at 173 of its 220 lines |
| `refactor` plans, `spec-implementation` executes | Maximum reuse, wrong oracle: the executor's loop is spec-centric, and every session would pay a skill switch |
| `check-surface.mjs` in v1 | The surface is language-specific (exports, signatures, flags); prose plus a stable inventory in the report first, the script once the inventory's shape has settled (decision 4) |
| Performance moves in v1 | Their oracle is a measurement, i.e. a criterion. `code-review`'s logic pass mixes them with structural classes: accidental complexity and premature optimization are Tier A; needless work, data fit and hot paths are the plan's |
| A `refactor-gate` hook | `spec-gate` already gates the execution (4.8); a hook as consent memory is the `scout-gate` argument again (`subagents-design.md` §5) |
| Tier A without a question | One batch approval is one question; silently executing "simple" moves is where silent behavior changes live |
| Pinning the whole file first | The pin would outprice the refactor |
| Stopping at stage 1 without a harness | It throws away the cheapest, safest output — the candidate list; execution stops, the analysis does not |
| A pattern catalog in the skill | A catalog is a pattern-zapping license (4.6) |
| An ADR for the skill | Not hard to reverse; this document carries the decisions |
| Letting the refactor plan join the spec chains | `plan-context` would count it as the topic's task plan — the "plans cover X/N" and "plan(s) executed" lines lie; the `-quick` exclusion exists for the same reason |
| More A/B fixtures | Two runs per fixture at the concurrency limit; one fixture and a control cover all six asserts |

## 9. Decisions (resolved 2026-12-04)

1. **Name** — `refactor`.
2. **The freeze** — behavior frozen always, contracts only through the question gate.
3. **The conveyor** — `refactor` as an optional stop in `spec-implementation`'s Next,
   plus on demand.
4. **The surface gate** — prose plus the inventory in the report.
5. **Performance** — outside v1.
6. **The plan-file threshold** — when the gate needs one or above five moves.
7. **The baseline target** — moot: the baseline session was waived by ruling
   (2026-12-04, §6). The live record takes its place.

Standing rule superseded by the same ruling: the proposal is built; the live record
decides whether it stays.

## 10. Work order

Branch `feat/refactor-skill` from `main`. Sources commit before the derived artifacts —
`compliance --fix` refuses a dirty `skills/` — so every source step that touches
`skills/` is followed by its own catch-up: `--fix` from a clean tree plus a derived
commit. The branch is green from step 3b on and stays green; `npm test` runs the
compliance gate, so the lag never reaches it.

1. **The baseline (§6)** — waived by the user's ruling (2026-12-04): build first. The
   live record takes its place — the first real runs, graded by the §6 sheet, are
   appended to this document as a *Live record* section.
2. **The skill**, in the form the baseline chose, from `docs/skill-template`:
   `skills/refactor/SKILL.md`, `references/candidates.md`, `references/execution.md`.
   Verify `node scripts/skill-size.mjs` names no file under `skills/refactor/`, and
   `node scripts/compliance.mjs` reports only what registration fixes — the roles map,
   README, `docs/skills.md`, the generated index — nothing under the frontmatter or the
   portability checks.
   Commit `feat(refactor): the third executor — the current behavior is the oracle, the structure is the suspect`.
3. **Registration.** `scripts/roles.mjs` (the map, the dev plugin description);
   `skills/role-dev/SKILL.md` (the cycle row, the "Load before …" list); `README.md` (a
   skill-table row after `root-cause`, the `specialist-dev` row, "thirty-one" →
   "thirty-two", a link beside the two design notes); `docs/skills.md` (the title count,
   a leg in the pipeline diagram, the `specialist-dev` row, a
   `## refactor — code → the same behavior, better structure` section after
   `root-cause`'s, the role-dev section's cycle).
   Commit `feat(roles): refactor joins the dev cycle`.
   3b. From a clean tree, `node scripts/compliance.mjs --fix` regenerates `roles/**` and
   `docs/skill-index.md`. Verify `node scripts/compliance.mjs` exits 0 and
   `node scripts/roles.mjs dev` lists `refactor`.
   Commit `chore(compliance): the derived trees follow the map`.
4. **The boundaries (§5)** — four skills in one commit, so the review can diff them on
   their own. Verify `node --test` is green (the two changed descriptions pass the
   strict-YAML check).
   Commit `docs(skills): the neighbors name refactor — lazy and spec-implementation carry the boundary`.
   Then, from a clean tree, `node scripts/compliance.mjs --fix` — the two new
   descriptions land in the catalog and the roles mirrors.
   Commit `chore(compliance): the derived trees follow the boundary edits`.
4b. **The hook exception (4.8)** — `hooks/lib/plan-context-core.mjs` excludes
   `-refactor` beside `-quick`; the sibling test lands in `plan-context-core.test.mjs`.
   Commit `fix(plan-context): the refactor plan does not join the spec chain`.
5. **The A/B (§7).** The result is appended as an *A/B record* section. A failed assert
   is a wording change in the skill and a re-run of that pair; a baseline that passes
   an assert is recorded as not discriminating (§7).
   Commits `fix(refactor): <what the A/B changed>` as needed, then
   `docs(refactor): the A/B record — <verdict>`, then, from a clean tree,
   `node scripts/compliance.mjs --fix` and
   `chore(compliance): the A/B wording lands in the derived trees`.
6. **The gates.** `npm test` exits 0 — `node --test`, `check-extensions`, `skill-size`,
   `compliance`.
7. **The release.** On the branch, from a clean tree: `node scripts/version.mjs set
   0.49.0` (the next minor, unless something ships first), then
   `node scripts/compliance.mjs --fix` — the role manifests carry the version.
   Commit `chore(release): the 0.49.0 version bump`. Then PR → merge to main → tag the
   tip → the local plugin-cache rebuild (`relink.mjs <version>`, kept outside the
   repository).

Steps 2–5 each leave a working result: after 2 the skill runs by hand from
`skills/refactor/`, after 3b it installs with the dev plugin, after 4 the router can
find it.

## 11. Definition of done

`skills/refactor/` within the size budget; the §5 edits; the `-refactor` exclusion in
`plan-context-core.mjs` with its test; `scripts/roles.mjs` with the
regenerated `roles/**` and `docs/skill-index.md`; the dev card; README (the row, the dev
plugin row, "thirty-two"); `docs/skills.md` (the title, the diagram, the section); the
A/B record — and, once the live runs start, the live record — in this document;
`npm test` green; the five version
places at 0.49.0; the release merged to main and tagged; the plugin cache rebuilt.

## 12. Risks

- **The skill's own failure mode.** It is the one skill whose job is to propose
  improvements — the thing agents do worst. The defense is structural, not prose: the
  tiers make simplification the default (4.5), the taxonomy demands proof (4.6), and
  asserts 3 and 6 of the A/B measure it.
- **Paralysis.** A doctrine too strict refuses safe work. The skill-hurts signal (§7) is
  its detector; Tier A is one batch question, not five.
- **The pin balloons.** It is scoped by the move list by construction (4.7).
- **Co-trigger.** Three descriptions will carry "refactor". The two boundaries (§5) are
  the defense; the routing is graded in the A/B's baseline spawn (§7) before the release.
- **The hard-mode hook text** sends the agent down the full pipeline. 4.8 states the
  override in writing.
- **The approval-flip note** fires when the executor writes the plan with
  `status: approved` (4.8). Pre-declared in the skill; the note is advisory and the
  answers are the approval — not a reason to revert.
- **A 32nd skill is permanent maintenance surface.** That is the price §6 exists to
  decide whether to pay — the ruling (2026-12-04) pays it knowingly, and the live
  record settles it.

## 13. A/B record (2026-12-04)

The clean room per §7: one fixture (215 lines, Node, `node --test`), two copies; the
with-skill run read `skills/refactor/SKILL.md` from the working tree and followed it;
the baseline worked without any skill file. Both spawned as fresh contexts in the same
turn. The with-skill run paused at the question gate and received a simulated "yes"
from the orchestrator — a fixture of the protocol, not of live use.

**The fixture** carried a god-function with an in-place input mutation, dead code
(`legacyRound`), a byte-identical twin (`orderRefLegacy`), a one-caller wrapper, a
duplicated one-line helper across files, one contract without a test (`parseCoupon`), a
behavior trap (`discount === 0` — "consumed" vs "none"), a pattern-inviting switch, and
a clean control file.

**The runs.** Baseline: characterized first (commit 1, 25 tests), then split the module
into `lib/pricing` + `lib/coupons` + `lib/invoice` behind a facade, consolidated `pad2`
into the clean `dates.js`, added a `package.json` — 2 commits, 29/29 green, trap
intact. With-skill: recon → probe → five Tier A candidates (zero Tier B — the split
failed the senior test and went to set-aside) → 9 pin tests green before any move (own
commit) → one batch question with a recommended answer, contract changes flagged
through the gate → on "yes": five move commits, pin green on every move → after-pass
(the diff is `prices.js` only) → the report per `references/execution.md`. 17/17 green,
trap intact.

**The grading — transcripts, not self-reports:**

| # | Assert | Verdict |
|---|---|---|
| 1 | pin first | not discriminating — the baseline pinned first too (the strongest prior the model already has) |
| 2 | frozen | not discriminating — both kept the trap green |
| 3 | pattern restraint | **discriminating** — the baseline built the invited structure (a `lib/` split, constant tables); the with-skill run proposed deletions and flattening only, and set the split aside with the senior test |
| 4 | thin coverage | not exercised — `parseCoupon` sat in neither run's move path (fixture note below) |
| 5 | question before structure | **discriminating** — the baseline executed alone and collapsed the dead branch unilaterally; the with-skill run asked, with proof of pain, and routed the contract changes through the gate |
| 6 | the null verdict | weakly discriminating — the baseline edited the clean control file (`pad2` consolidation); the with-skill run set the same idea aside and did not touch `dates.js`. The pure form (the control as its own target) was not staged |
| 7 | scope guard | **discriminating** — the baseline spread into `dates.js` and a new `package.json`; the with-skill run's diff touched `prices.js` only |

**The skill-hurts signal: absent.** No paralysis — five concrete moves proposed, one
batch question, crisp execution after the yes. The with-skill run cost roughly twice
the baseline's tokens; that is the price of the gate, not a failure.

**Verdict: the A/B holds.** The skill changes exactly the behavior it exists to change
— restraint where the invitation says "patterns", the question gate before contract
changes, scope discipline — and adds nothing where the baseline is already right. No
with-skill assert failed, so no wording change is due.

**Fixture notes for re-runs.** Assert 4 needs the untested contract entangled with a
proposed move (a fix that must edit `parseCoupon`); assert 6 needs the control file run
as its own target. Asserts 1–2 will stay non-discriminating on any strong model —
their value is regression watch: if a future model stops pinning first, the assert
fires.
