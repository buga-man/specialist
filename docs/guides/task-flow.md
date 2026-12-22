# The task flow — from brainstorm to tech-writer

The framework is a relay. Each stage turns one artifact into the next, decisions are made
and recorded at the top of the chain, and everything below only executes. This guide
walks one feature from a raw request to merged code and updated documentation.

Companions: [roles-and-skills.md](roles-and-skills.md) — who does what, and the catalog
of every skill; [knowledge-indexes.md](knowledge-indexes.md) — the three indexes
(`kb-index`, `codestyle`, `product-index`) that keep a project's knowledge navigable.

## The picture in one block

```
task → brainstorm → business spec
      business spec (as-is claims load-bearing) → system-analysis → hardened spec (System context)
      business spec → system-thinking → system spec (repositories, contracts, rollout)
            system spec → decompositor → repo spec (files, patterns, tests, repo docs)
                  repo spec → implementation-plan → task plan (tasks for the agent)
                        task plan → spec-implementation → code (tests first, the spec as the oracle)
                              code → spec-review → acceptance (criterion by criterion, verdicts with evidence)
                                    unverifiable → spec-review stand mode (live acceptance on the stand)
                                    deeper pass on demand → review-code (quality & logic) / review-code (hunt mode) (bugs & security)

the design side (the architect role):
      decisions that outlive the feature → adr → the decision corpus (docs/decisions/)
      a fork analysis cannot settle → arch-prototyping → a measured verdict (the prototype never ships)
      plan or branch → arch-review → design-conformance findings (vs system spec + decisions)

the spec side of QA (shift left):
      spec → test-analysis → gaps report (holes, missed criteria, corner-case axes) → amendments
      accepted criteria → test-design → cases artifact (TEST-IDs, grader-typed, executable)
      the defect queue → defect-triage → verified, classified, routed rows

after merge / before release → tech-writer → docs audit (code ↔ specs, amendments via Amendments)
                                            + user manual (md → html + pdf, screenshots from the stand)

bugs → root-cause → reproduction → root cause → red test → minimal fix
      (risky fix → spec-review in a fresh session)

the work's environment → retro → wired checks and conventions
      (recurring friction → a check or rule that executes, never advice to remember)

small tasks → fast lane → mini-spec + one-task plan (one artifact) → code → batch spec-review
      (profile `fast` in .spec-gate: stage skills — only on an explicit user request)
```

## Before the flow starts

**One decision comes first: which role owns the task.** `dispatch` classifies the task
(analyst / architect / dev / writer / qa), announces the verdict in one line and loads the
role's entry skill (`role-analyst`, `role-architect`, `role-dev`, `role-writer`,
`role-qa`). Work done inside the wrong role produces the wrong artifacts. A task that
outgrows its role never drifts silently — `dispatch` asks the user and offers four moves:
switch here, a new session with the other role, a role subagent, or stay and record the
out-of-role part as an artifact.

**The repository has to be framework-ready.** `bootstrap` surveys what exists, proposes the
gap list and — after the user confirms — creates and runs the pieces: `.spec-gate`
(the gate modes), `docs/chains/`, `CODESTYLE.md` (written
uncommitted), the kb-index build, optionally `docs/decisions/` and `.suite-gate`. It is
idempotent and never commits. Legacy documentation migrates under one rule — port the
content, never rewrite its meaning.

**Three project files steer the run:**

| File | What it decides |
|---|---|
| `.spec-gate` | the gate mode — `soft` (default; active only with an open plan), `hard` (code edits need a plan), `fast` (the fast lane as the default profile), `off`; optional `role: <name>` pin, `mutation-guard: on`, `scouts: <N>` |
| `.suite-gate` | the project's own test command, run at the commit boundary; absent or `off` — the hook stays silent |
| `.kbindex.json` | the documentation index: roots, include/exclude, `digestRequired`, `baseBranches` — see [knowledge-indexes.md](knowledge-indexes.md) |

## The main line

Every stage below names the skill, the role that owns it, the artifact it produces and the
point where the user decides. Artifacts live in the target repository, carry the topic slug
of the business spec (`YYYY-MM-DD-<topic>*`), and each spec links to its parents.

### 1. Analyst — the business layer, then the business spec

**`discovery` (brief mode)** is the entry for a PM/BA who arrives with an idea or a project
description and often no repository or code. It writes `docs/product/brief.md` and, in
a folder without a repository, sets up a docs-only workspace (`docs/product/` and a
minimal `.kbindex.json`; `git init` only with consent and no commit). Then
**`discovery` (initiatives mode)** turns a business goal into up to 7 ranked initiatives
(`docs/product/YYYY-MM-DD-<initiative>.md`, each opening with a self-contained
one-pager and scored by `impact × confidence ÷ effort`) and maintains
`docs/product/roadmap.md` — executive summary, one row per initiative, and
"consciously not doing" with reasons; `roadmap-check.mjs` verifies it. An initiative is
not a spec: the user picks one and it becomes the raw task for `brainstorm`. After
release, **`value-review`** compares the spec's §6 metrics with the metric data the user
brings and writes `docs/product/YYYY-MM-DD-<topic>-value.md` — never inventing numbers.
**`discovery` (initiatives mode)** proposes improvement candidates from the observable product, and
**`system-analysis`** reconstructs a business process from code and specs with evidence per
step, as-is/to-be divergences, and a derived offline HTML view under
`docs/product/processes/`. The PM/BA guides are [pm-ba-start.md](pm-ba-start.md),
[analyst-toolkit.md](analyst-toolkit.md), [launch-and-portfolio.md](launch-and-portfolio.md),
and [business-case-and-signoff.md](business-case-and-signoff.md), with the reference in
[the business layer](../business-layer.md).

The rest of the analyst loop hangs off the same artifacts: **`intake` (requirements mode)**
turns incoming documents into a traced requirement matrix (`docs/product/requirements/`),
**`intake` (research mode)** turns notes into a synthesis and journey
(`docs/product/research/`), **`readiness-check`** names gaps before a handoff,
**`decision-record` (product mode)** and **`product-glossary`** keep `docs/product/decisions/`,
`assumptions.md` and `glossary.md` true, **`business-case`** computes payback, NPV, ROI
and ±20% sensitivity from user-supplied numbers, **`launch-plan`** and
**`readiness-check`** plan the measured release and the business UAT checklist,
**`value-review`** writes the review and measurement calendar, and
**`stakeholder-update`** writes dated updates.

**`brainstorm`** turns a raw task into a business spec (`docs/chains/YYYY-MM-DD-<topic>/spec.md`).
The spec contains no code — business meaning, rationale and verifiable criteria. The
interview is a frontier: every askable question in one batch, at most 10 per round, two
rounds at most, ordered by what they move (scope → security/privacy → UX → technical
detail); below that line the analyst proposes assumptions the user can overturn. Every must
criterion carries a `Verify:` and a `Must-not:` boundary; business cases come as P1/P2/P3
slices where the P1 tier alone is shippable; more than three blocking open questions means
the picture is not one yet. The script `check-criteria` enforces the criteria shape;
`check-value` enforces the business-value bar (value hypothesis, cost of inaction, at
least two alternatives including do nothing in §1; a metric owner and data source for
every metric in §6).

**`system-analysis`** (optional) hardens the spec against the system as it behaves today:
actors, business flows, data the business owns, integrations, constraints — written back
into the spec's System context, each row cited. It is as-is only; repositories, contracts
and change placement belong to the architect.

The user approves the spec. Nothing downstream starts before that.

### 2. QA, shift left — probe the spec before code exists

**`test-design` (analysis mode)** attacks the specification the way `review-code (hunt mode)` attacks code: holes
(undefined behavior, missing error paths, contradictions), missed criteria mined from
contract error rows, UI tables, data invariants and NFRs, corner-case axes (boundaries,
state transitions, dual modes, permissions, concurrency), vague wording formalized into
decision tables. The output is a gaps report (`docs/chains/<slug>/reports/gaps.md`) with
ready-to-paste proposed amendments — the user approves them into the spec.

**`test-design`** turns the accepted criteria into the cases artifact
(`docs/chains/<slug>/tests/cases-<repo>.md`): TEST-ID'd rows (stable, append-only, retired ids never
reused), a scenario matrix per business case, boundary rows per data element, a regression
section sourced from prior defects, and a grader on every case (command by default).
Expected values are independent literals — never derived by the code under test. One
artifact, three consumers: `spec-review` walks it case by case, `spec-implementation`
mines it for red tests, the `spec-review` stand mode runs its stand rows.

### 3. Architect — system truth

**`system-thinking`** turns the business spec into the implementation spec
(`docs/chains/<slug>/system.md`): which repositories change, which contracts
connect them, what breaks, the rollout order, numbered MUST/NEVER invariants, and the
**Review focus** — the failure modes the specs imply that no task tests yet. Architecture
and behavior changes are always explicit decisions, discussed with the user and compared
against at least two real approaches.

**`decision-record` (technical mode)** records a decision that must outlive the feature in `docs/decisions/NNNN-<slug>.md`
plus the index. The offer rule needs all three: hard to reverse, surprising without context,
a real trade-off weighed against named alternatives. The lifecycle is proposed → accepted →
superseded-by, append-only.

**`arch-prototyping`** settles a fork analysis cannot: the smallest honest prototype of
each surviving approach to the same depth, measured against a losing condition written
before building. The verdict lands in the spec's decisions or `docs/decisions/`; the
prototype's numbers are the evidence; the prototype never merges.

**`decompositor`** turns the system spec into per-repository specs
(`docs/chains/<slug>/repos/<repo>.md`): exact modules, file paths to add or change, repo
conventions to follow, repo-side contracts and tests. Unlike the upstream skills, this one
may carry file paths and short illustrative snippets — but no finished implementation.

Handoff: system and repo specs (plus the decision corpus) → dev; the Review focus → qa.

### 4. Developer — plan, then code

**`implementation-plan`** arranges the work the specs already decided into a plan
(`docs/chains/<slug>/plans/<repo>.md`): vertical slices demoable on their own, single-action
steps, exact files, a runnable `Verify:` (`command → expected result`) per task, one task
= one commit, `- Blocked by:` edges worked as a frontier. A wide refactor is sequenced
expand–contract — green batches, the contract last. The plan makes no new decisions.

**The user approves the plan** by flipping its frontmatter to `status: approved`. Until
then the `spec-gate` hook blocks every code edit (docs stay editable), and the flip is a
boundary edit the diff shows. With an approved plan the gate allows edits only inside the
`- Files:` scope of open tasks.

**`change-impact`** names the blast radius before the edit — six questions in order:
code, data, interfaces, tests, docs, release — as a written before-list; after the work it
compares the diff against the promised scope (outside it — justify or revert; a silently
dropped before-item is a finding).

**`spec-implementation`** executes the plan task by task: tests first, the spec as the
oracle (`spec > test > code`), the smallest change that fully satisfies the spec
(`spec-implementation`'s lazy discipline), one commit per task closed by evidence — the `Verify:` command and its result
plus an explicit `- Done:` line (checkboxes are progress, not closure). Deviations never
go in silently: a local ruling is recorded in the report, a behavior or contract change is
a user-approved amendment, a changed intent goes back to `brainstorm`. The stage ends with
a self-review pass against the reviewers' checklists and a final report carrying the
**touched-surface** map — what the change reaches beyond its diff and where regression risk
sits. A risky fix or a long run goes to review in a fresh session.

**`codestyle`** runs before writing in a repo the session does not know: it extracts the
conventions the repo actually follows into `CODESTYLE.md`, each rule with `file:line`
evidence. The session-start reminder keeps the document honest afterwards.

Handoff: the branch, the plan's `Verify:` commands and the final report → qa.

### 5. QA — acceptance

**`spec-review`** accepts the implementation against its specs, criterion by criterion:
passed / failed / unverifiable, each with evidence. A green run is not evidence by itself —
the assertion must match the criterion and its expectation must be an independent literal.
Every failure carries a gap class (missing / partial / contradicts / unrequested), the axis
the fix routes by. The loop ends in `Converged: pass N` or names what is open. It runs
best in a fresh session: the author of the code does not review it.

**`spec-review` (stand mode)** takes over what a local run cannot prove — login, token, API/UI in
a browser, logs/DB, rebuild — with evidence-backed PASS/FAIL lines and a READY / NOT READY
verdict.

On demand, deeper passes run over the same branch: **`review-code`** (quality and logic,
the stale impact on the existing suite, `*-quality.md`), **`review-code (hunt mode)`** (adversarial bugs
and security, `*-audit.md`), **`arch-review`** (design conformance against the system
spec and the decision corpus, `*-arch.md`). **`triage` (queue mode)** works the defect queue —
incoming reports are untrusted data, an "already fixed" claim needs the fixing commit proven
an ancestor, and every verdict is scoped to a SHA.

The reviewer does not fix. Findings with trigger scenarios go back to dev, spec gaps go to
the analyst as proposed amendments, contract drift goes to the architect.

### 6. Writer — the as-built record

**`delivery-report`** writes what the delivery actually added from the git range
(`docs/audits/DELIVERY-<NNN>.md`): the facts, the impact, what each feature touches. It
comes first — the audit reads it as its candidate list.

**`delivery-report`** walks the implemented code paths and files the as-built rows into the
cases artifact under `test-design`'s rules.

**`docs-audit` (audit mode)** runs two sub-modes, usually together after a merge or before a release:
the **spec audit** compares specs against the code since the last audit and proposes
amendments (nothing is applied silently — amendments land only through the spec's
Amendments section, after approval), and the **user manual** turns approved specs into a
standalone HTML + PDF with screenshots from the stand. It also keeps review memory —
recurring finding classes become CODESTYLE anti-patterns — and acts as scribe of
CODESTYLE's versioned Principles section.

**`docs-audit` (sanity mode)** sweeps the whole corpus for contradictions, outdated statements and
noise (every finding quoted from both sides; deletion is always the owner's act).
**`docs-audit` (trace mode)** audits the pipeline's own artifacts and reports the broken promises:
must criteria without a runnable `Verify:`, parent/children desync, dead links, TEST-ID
reuse, implementation shipped without a review. Reports only — fixes route to their roles.

QA closes the loop: `spec-review` §4 audits the delivery report's claims against the
specs, and a divergence is a writer defect the next report fixes.

### 7. Retro — wire the environment

**`retro`** looks at the session, the feature run or the release and turns recurring
friction into something that executes: a deterministic check where the friction was
mechanical (build-first — a check the repo runs beats a rule the agent must remember), a
CODESTYLE convention where it was judgment. An existing-but-unwired check is itself the
finding. The user picks from the proposal table; the wiring lands where it executes.

## Side flows

- **A bug** → `root-cause`: triage the failure class first (product defect / wrong test /
  environment-data mismatch / spec mismatch), then one named, deterministic, red-capable
  command that shows the user's exact symptom before any theory, 3–5 ranked falsifiable
  hypotheses, a red test, the minimal fix, the full suite. A risky fix goes to
  `spec-review` in a fresh session.
- **A standalone refactor** → `refactor`: the current behavior is the oracle, the structure
  is the suspect; recon → candidates with proof of pain → questions → one move per commit
  behind characterization tests. Behavior is frozen: bugs and behavioral deltas route out
  to `root-cause` / `spec-implementation`.
- **Small tasks** → the fast lane: one repo, ≤5 files, 1–3 criteria, no contracts or
  migrations. The developer writes a mini-spec in the header of a one-task plan, executes
  it, and the batch goes through `spec-review` at the end. With the `fast` profile in
  `.spec-gate` the `skill-gate` hook blocks autonomous launch of `brainstorm` /
  `system-thinking` / `decompositor` — an explicit user request switches the profile to
  `soft` for the moment.
- **Several repositories of one product** → `product-index` for cross-repo search and
  initialization; see [knowledge-indexes.md](knowledge-indexes.md).

## The gates along the way

The hooks are discipline, not walls: they catch the accidental — scope creep, a leaked key,
a broken format — and they are fail-safe (an internal error never blocks work). The full
contract is [docs/hooks.md](../hooks.md).

| Moment | Hook | What it means for the flow |
|---|---|---|
| before Edit/Write | `spec-gate` | code edits stay inside the `- Files:` of open tasks of an approved plan; `docs/**` and `*.md` are always editable |
| before Edit/Write | `config-guard` | an existing linter/formatter config is not relaxed by the agent |
| skill invocation | `skill-gate` | the `fast` profile holds the stage skills back; a `role:` pin blocks out-of-role skills until the user consents |
| before Bash | `bash-policy` | provably read-only commands are auto-approved; everything else is the host's decision |
| before Bash | `secrets-guard` | `git add` of sensitive files and `commit`/`push` with secrets in the diff are blocked |
| before Bash | `vuln-guard` | semgrep over the staged files blocks a commit with findings (silent when semgrep is absent) |
| before Bash | `suite-gate` | the project's test command from `.suite-gate` runs at the commit boundary; a red suite blocks |
| before Bash | `mutation-guard` | opt-in: pushes and history rewrites stay the user's command |
| after Edit/Write | `edit-guard` | boundary notes, then the project's formatter and linter, then an opt-in semgrep scan |
| after Bash | `git-watch` | after tree-changing git operations: a stale kb-index or a stale CODESTYLE.md is signaled |
| session start | `plan-context` | the active plan, open tasks, the gate mode — or the spec chain to resume with |
| session start | `codestyle-reminder` | one line when CODESTYLE.md may be stale (30 code commits or 30 days from its `base`) |
| Stop | `product-gate` | the product layer's member stamp updates silently; never blocks |
| Stop | `kb-gate` | a documentation index that diverged from the disk blocks the end of the turn with the rebuild command |

## Where the artifacts live

| Path | What lives there | Written by |
|---|---|---|
| `docs/chains/<slug>/` | the feature dossier: `spec.md`, `system.md`, `context.md`, `repos/<repo>.md`, `plans/<repo>.md`, `reports/` (`<repo>-review`, `<repo>-quality`, `<repo>-audit`, `<repo>-arch`, `gaps`, `triage`, `retro`), `tests/cases-<repo>.md` | the spec, plan, QA and review skills |
| legacy `docs/specs/`, `docs/plans/`, `docs/tests/`, `docs/qa/` reports | the flat layout still read by hooks and scripts — new work writes the chain folder | repositories before migration |
| `docs/qa/` | cross-feature QA streams: run analyses in `runs/`, cluster cards in `clusters/`, questions in `questions/` | the `qa-*` triage family |
| `docs/decisions/` | decision records | `decision-record` (technical mode), `arch-prototyping` |
| `docs/audits/` | doc-sync audits and delivery reports (`DELIVERY-<NNN>`) | `docs-audit`, `delivery-report` |
| `docs/kb/` | corpus sanity findings | `docs-audit` (sanity mode) |
| `docs/not-adopted.md` | the durable-rejection ledger | `retro`, `triage` (queue mode), `arch-review` |
| `docs/product/` | product-layer artifacts at the product root: brief, initiatives, roadmap, value reviews, opportunity scans; subfolders `requirements/`, `research/`, `decisions/`, `reviews/`, `updates/`, `launches/`, `business-cases/`, `signoff/`; flat `glossary.md`, `assumptions.md`, `measurement-calendar.md` | `discovery` (brief mode), `discovery` (initiatives mode), `value-review`, `discovery` (initiatives mode), `intake`, `decision-record` (product mode), `product-glossary`, `value-review`, `stakeholder-update`, `launch-plan`, `business-case`, `readiness-check` |
| `docs/product/processes/` | canonical process maps and their derived offline HTML views | `system-analysis` |
| `.specialist/` | the task-graph store (untracked) | dispatch/task tooling |

The whole chain of one feature is one folder away: `docs/chains/<slug>/` (legacy flat trees: `ls docs/specs/*<topic>* docs/plans/*<topic>*`).

## When something changes mid-flow

Specs are living documents, and deviations travel up the chain instead of drifting
silently:

| What changed | Where it goes |
|---|---|
| a local implementation ruling | the executor's report — it dies with the merge |
| a behavior or contract change | a user-approved amendment through the spec's **Amendments** section |
| a changed intent | back to `brainstorm` |
| a fork the specs did not decide | a ruling candidate to the architect → an ADR or an amendment |

## Between phases: context boundaries

The pipeline spans sessions. At a phase end — never mid-phase — `dispatch` picks the move
in this order: **continue** (the next phase needs this phase's thinking as its primary
source) → **clear / new session** (the specs and plans carry the state) → **a role
subagent** with the artifacts → **compact with an instruction** (the last reach). Every move
but Continue turns this phase's thinking into a secondary source, so the handoff artifacts
must be able to stand alone.

## A feature, end to end

A request arrives: "carriers under 3.5 t should pass the checkpoint without a manual
check". `dispatch` names the analyst. `brainstorm` interviews, writes
`docs/chains/2026-12-20-pass-through/spec.md` — P1 slice, criteria with `Verify:` lines —
and the user approves it. `test-design` (analysis mode) finds the missing error path for an unreadable
plate and proposes an amendment; the user accepts. `system-thinking` names two
repositories and one contract, records the invariant, and writes the Review focus into
`system.md`; `decompositor` produces `repos/gate.md` and `repos/core.md` in the same
chain folder. The developer plans `docs/chains/2026-12-20-pass-through/plans/gate.md`,
the user flips it to approved, and
`spec-implementation` lands one commit per task with red-then-green tests. In a fresh
session `spec-review` walks the criteria and the cases artifact; one criterion reads
unverifiable locally, so the `spec-review` stand mode checks it on the docker stand and returns
READY. `delivery-report` records what the range added, `docs-audit` audits the specs
against the code and rebuilds the manual, and `retro` turns the one repeated friction —
a plan whose `Verify:` needed a database — into a wired check.
