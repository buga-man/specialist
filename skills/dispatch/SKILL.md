---
name: dispatch
description: The specialist framework's entry point — classify the task by role (analyst / architect / developer / writer / QA) before any work starts, route to the role's entry skill, and switch roles only with the user's explicit consent (switch here, a new session, a role subagent, or stay and record). Use when a task starts and the role is unclear, when the task seems to belong to another role, or when the user asks to switch roles.
---

# Dispatch — which role takes this task

One decision comes before any work in this framework: which role owns the task. Work done
inside the wrong role produces the wrong artifacts — specs where code was expected,
verdicts without evidence, plans nobody asked for. Classify first, then load the role.

## 1. Classify

Read the task and name the role:

- **analyst** — understanding and specifying the business side. Raw task → business
  spec; the as-is system picture behind a spec (`system-analysis`); the way into the
  project's documentation corpus (`kb-index`). Signals: "what should we build",
  "write a spec", "analyze the system behind this", "system analysis".
- **architect** — turning business truth into system truth. Business spec → system spec
  (repositories, contracts, blast radius) → per-repository specs; decision records;
  feasibility prototypes for forks analysis cannot settle (`arch-prototyping`);
  design-conformance review. Signals: "how should we build this", "which repositories
  change", "define the contract", "record this decision", "prototype this fork",
  "spike both approaches", "does the plan honor the
  architecture", "decompose across repos".
- **dev** — making it. Repo spec → plan → code, fixes, refactors, conventions. Signals:
  "implement", "fix", "refactor", "add a dependency", "make it work".
- **writer** — recording it truthfully after it is made. The as-built delivery report
  (`delivery-report`); test cases from the implemented logic (`tc-from-code`);
  documentation audits and the user manual (`tech-writer`); corpus hygiene sweeps
  (`docs-sanity`); the pipeline's traceability audit (`trace-audit`). Signals:
  "what did this release add", "write the delivery report", "cases from the
  implemented code", "docs are stale", "sweep the documentation corpus",
  "find what contradicts what", "audit the pipeline's artifacts",
  "update the user manual".
- **qa** — proving it. Probing the specs for holes and missed criteria, test design,
  acceptance against the specs, quality review, bug and security hunting, live-stand
  acceptance, defect triage — and the merged toolkit: run analysis and triage,
  requirement verification, test writers and reviewers, tracker and traceability
  discipline. Signals: "review", "does it match the spec",
  "find bugs", "accept the feature", "find gaps in the spec", "write test cases",
  "triage these defects", "analyze this test run", "verify these requirements",
  "write pytest/playwright tests".
- **outside the framework** — ops, git chores, questions about the repo, plain chat.
  Say so in one line and just do the work; no role skill is needed.

Announce the verdict in one line ("this is a QA task — entering the qa role") and load
the entry skill of the role: `role-analyst` / `role-architect` / `role-dev` /
`role-writer` / `role-qa`.

- The role's entry skill is not visible → that role is not installed. Name the plugin to
  install (`specialist-analyst` / `specialist-architect` / `specialist-dev` /
  `specialist-writer` / `specialist-qa`, or the full `specialist` bundle) or suggest a
  session with that role — do not approximate the role's work with the skills at hand.
- Unclear between two roles → ask the user one short question; do not guess.

## 2. Switching roles — only with explicit consent

Mid-task the work may outgrow the role: analysis surfaces code that must be written, a
review finds a bug to fix, implementation reveals a spec gap. Never silently drift into
another role's work. Stop and ask the user, with these options:

1. **Switch here** — say explicitly that the agent's behavior changes with the new role,
   then load the new `role-*` skill. On Claude Code and ZCode also update `.spec-gate` to
   `role: <name>` (the skill-gate hook then blocks out-of-role skills).
2. **New session with the needed role** — cleanest for heavy stage work (specs,
   acceptance); the current session keeps its context for its own role.
3. **A subagent with the role** — where the host supports subagents, hand the task to a
   fresh agent with a role-entry prompt (this session keeps its role). The handoff
   follows the `scouts` skill's rules — the subagent receives sanitized artifacts,
   never the conversation:
   When the handoff crosses a repository boundary inside a product (`.product/` found
   above), the subagent also receives the product root path and its member name — the
   product layer (`product-index`) resolves the rest by walk-up.

   > Enter the \<role\> role of the specialist framework: load the `role-\<role\>` skill
   > and follow it. The task: \<one paragraph\>. The handoff artifact: \<path\>. Stay
   > inside the role — anything out of role goes back as a recorded artifact, not as
   > silent work.

4. **Stay in the current role** — record the out-of-role part as an artifact for the
   other role (an open question in the spec, a bug report, an amendment) and continue.

No answer or a "no" means option 4 — the user decides, not the agent.

## The relay artifacts

Roles hand work to each other through files, never through chat memory. The artifact is
the handoff: whoever picks it up next — a session, a subagent, a human — starts from it,
even if the producing role's skills are not installed on that side.

| Transition | The artifact |
|---|---|
| analyst → architect | the business spec (`docs/specs/YYYY-MM-DD-<topic>.md`): intent, acceptance criteria, open questions |
| analyst → qa | the approved business spec of a nontrivial feature — `test-analysis` probes it for holes before planning |
| analyst → writer | the approved business spec (and, where one exists, the system/repo specs) — the as-built record documents the delivered feature against them |
| architect → dev | the system and repository specs (`...-implementation.md`, `...-<repo>.md`) plus the decision corpus (`docs/decisions/`) when one exists |
| architect → qa | the Review focus: the failure modes the specs imply but no task tests; the system and repo specs of a nontrivial feature — `test-analysis`'s second pass runs before planning |
| architect → analyst | amendment proposals — claims of the business spec the present system contradicts (a System-context row that failed re-verification, a criterion today's system already satisfies) |
| dev → architect | ruling candidates — `decision — why — what it costs if wrong` for the forks the specs did not decide |
| dev → writer | the delivered range (merge-base..HEAD or the release tag) plus the executor's report — the delivery report aggregates them |
| writer → qa | the delivery report (`docs/audits/`, `DELIVERY-<NNN>`) — `spec-review` §4 audits its claims against the specs; divergences come back as findings |
| qa → architect | contract violations and drift findings, inside the same report |
| qa → dev | the findings report (`*-review` / `-quality` / `-audit` / `*-arch`): every finding with a trigger scenario; the cases artifact (`docs/tests/*-cases.md`) — every command-graded case is a red-test candidate for the implementing task |
| qa → analyst | proposed amendments (spec gaps) inside the same report — the user approves them |
| any → user | decisions only a human makes: changed intent, risk, scope |

## Where artifacts live

The relay has a fixed geography — the artifacts above land in these places, and every
role reads from the same map:

| Path | What lives there | Written by |
|---|---|---|
| `docs/specs/` | business / system / repo specs, dated (`YYYY-MM-DD-<topic>.md`; repo specs carry the `-implementation.md` suffix) plus the findings reports (`-quality`, `-audit`, `-arch`, `-review`, `-retro`, `-trace`) | `brainstorm`, `system-analysis`, `system-thinking`, `spec-implementation`, the review family |
| `docs/plans/` | implementation plans under the spec-gate (id/status frontmatter, `- Files:` task scopes) | `implementation-plan`, `refactor` (hard mode), the spec-gate hook |
| `docs/qa/` | dated QA reports flat (`*-gaps.md`, `*-triage.md`) | `test-analysis`, `defect-triage` |
| `docs/qa/runs/` | run analyses — the junit beside the report; cluster cards in `clusters/`, questions + registry in `questions/`, answer protocols in `questions/answers/` | the `qa-*` triage family |
| `docs/tests/` | the cases artifacts (TEST-ID'd) | `test-design`, `tc-from-code` (as-built rows) |
| `docs/decisions/` | decision records | `adr`, `arch-prototyping` |
| `docs/audits/` | the doc-sync audits and the delivery reports (`DELIVERY-<NNN>`) | `tech-writer` (audit mode), `delivery-report` |
| `docs/kb/` | docs-sanity findings (outside the digest requirement) | `docs-sanity` |
| `docs/not-adopted.md` | the durable-rejection ledger | `retro`, `defect-triage`, `arch-review` |
| `.specialist/` | the task-graph store (untracked) | dispatch/tasks tooling |

The split rule from `role-qa` holds: run analyses live in `runs/`, the other dated QA
reports flat under `docs/qa/`. Per-project layout overrides are asked once and recorded
in the session report — the instance-profile pattern (CODESTYLE §13).

## Context boundaries — decide in order, at the boundary

The pipeline spans sessions; when a phase ends or the context fills, choose the move
**in this order** — and decide at the boundary, never mid-phase:

1. **Continue** — the next phase needs this phase's thinking as its **primary source**.
2. **Clear / new session** — the cheapest move when the next phase starts fresh anyway:
   the specs and plans carry the state, so nothing not written down is lost.
3. **A role subagent** — heavy stage work delegated with artifacts (§2's option 3).
4. **Compact, with an instruction** — the last reach, not the first: state what the next
   phase needs so the summary keeps it (`compact: we are entering QA on this area`).

Every move but Continue turns this phase's thinking from a primary source into a
**secondary** one — a fresh session confidently wrong about a decision the summary
flattened is the failure to avoid. Adjacent planning phases (spec → plan) run in one
context when one session holds both roles; across the architect → dev relay the
handoff artifacts are the primary source — the plan must not have to re-derive what
the specs already decided.

## Nuances

- On Claude Code and ZCode the skill-gate hook enforces this protocol: an out-of-role
  skill call is blocked with a message pointing here. That block is the protocol working,
  not an error — follow it, don't route around it.
- On hosts without the hook (pi, Codex CLI, OpenCode) this skill is the only enforcement.
  Follow it honestly.
- The fast lane for small tasks is decided inside the dev role (`lazy`,
  spec-implementation's fast profile) — not here.
