---
name: dispatch
description: The specialist framework entry point — classify a task by role (analyst, architect, developer, writer, QA) before work starts, route to the role's entry skill, and switch roles only with the user's explicit consent (switch here, new session, role subagent, or stay and record). Use when the role is unclear or the user asks to switch roles.
---

# Dispatch — which role takes this task

Which role owns the task comes before any work: the wrong role produces specs where
code was expected, verdicts without evidence, plans nobody asked for. Classify first,
then load the role.

## 1. Classify

Read the task and name the role:

- **analyst** — understanding and specifying the business side. Project idea from
  scratch → `project-brief`; incoming documents → `requirements-intake`; business goal
  → `product-discovery`; raw task → `brainstorm`; as-is picture → `system-analysis`;
  process map → `system-analysis`; research and journeys → `research-synthesis`; readiness
  gate → `readiness-check`; decisions → `decision-log`; glossary → `product-glossary`;
  improvement candidates → `product-discovery`; value after release → `value-review`;
  portfolio review → `value-review`; launch plan → `launch-plan`; business case →
  `business-case`; sign-off checklist → `readiness-check`; stakeholder update →
  `stakeholder-update`; product federation → `product-index`; documentation corpus →
  `kb-index`. Signals: "what should we build", "write a spec", "is it worth doing",
  "where to grow", "which initiatives matter", "what we
  consciously do not do", "scan for improvements", "where is the duplication",
  "did it deliver its value", "visualize the business process", "process diagram
  from code or specs", "an idea, no repository yet", "start from scratch", "here
  are the requirements", "make a glossary", "record this decision", "is it ready",
  "launch plan", "business case", "sign-off", "stakeholder update",
  "portfolio review".
- **architect** — turning business truth into system truth. Business spec → system spec
  (repositories, contracts, blast radius) → per-repository specs; decision records;
  feasibility prototypes (`arch-prototyping`); design-conformance review. Signals:
  "how should we build this", "which repositories change", "define the contract",
  "record this decision", "prototype this fork", "spike both approaches", "does
  the plan honor the architecture", "decompose across repos".
- **dev** — making it. Repo spec → plan → code, fixes, refactors, conventions. Signals:
  "implement", "fix", "refactor", "add a dependency", "make it work".
- **writer** — recording it truthfully after it is made: the as-built delivery report
  (`delivery-report`), cases from the implemented logic (`delivery-report`), documentation
  audits and the user manual (`tech-writer`), corpus hygiene sweeps (`docs-sanity`),
  the traceability audit (`trace-audit`). Signals: "what did this release add",
  "write the delivery report", "cases from the implemented code", "docs are stale",
  "sweep the documentation corpus", "audit the pipeline's artifacts".
- **qa** — proving it: probing specs for holes and missed criteria, test design,
  acceptance, code review, bug and security hunting, live-stand acceptance, defect
  triage, plus the merged toolkit — run triage, requirement verification, test writers
  and reviewers, tracker and traceability discipline. Signals: "review", "does it
  match the spec", "find bugs", "accept the feature", "find gaps in the spec",
  "write test cases", "triage these defects", "analyze this test run", "write
  pytest/playwright tests".
- **outside the framework** — ops, git chores, questions about the repo, plain chat.
  Say so in one line and do the work; no role skill is needed.

Announce the verdict in one line ("this is a QA task — entering the qa role"), then load: `role-analyst` / `role-architect` / `role-dev` / `role-writer` /
`role-qa`.

- The role's entry skill is not visible → that role is not installed. Name the plugin to
  install (`specialist-analyst` / `specialist-architect` / `specialist-dev` /
  `specialist-writer` / `specialist-qa`, or the full `specialist` bundle) or suggest a
  session with that role — do not approximate the role's work with the skills at hand.
- Unclear between two roles → ask the user one short question; do not guess.

## 2. Switching roles — only with explicit consent

Mid-task the work may outgrow the role: analysis surfaces code that must be written, a
review finds a bug, implementation reveals a spec gap. Never silently drift into another
role's work. Stop and ask the user, with these options:

1. **Switch here** — say the agent's behavior changes with the new role, then load the
   new `role-*` skill. On Claude Code and ZCode also update `.spec-gate` to `role: <name>`
   (the skill-gate hook then blocks out-of-role skills).
2. **New session with the needed role** — cleanest for heavy stage work; the current
   session keeps its context for its own role.
3. **A subagent with the role** — where the host supports subagents, hand the task to a
   fresh agent with a role-entry prompt (this session keeps its role). The handoff
   follows the `scouts` skill's rules — sanitized artifacts, never the conversation:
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

Roles hand work through files, never chat memory: whoever picks the artifact up next —
a session, a subagent, a human — starts from it.

| Transition | The artifact |
|---|---|
| analyst → architect | the business spec (`docs/chains/YYYY-MM-DD-<topic>/spec.md`): intent, acceptance criteria, open questions |
| analyst → qa | the approved business spec — `test-analysis` probes it before planning |
| analyst → writer | the approved business spec (plus system/repo specs where they exist) — the as-built record against them |
| project-brief → product-discovery | the brief (`docs/product/brief.md`) — problem, audience, goals and metrics, stakeholders, constraints, open questions |
| product-discovery → brainstorm | the selected initiative (`docs/product/YYYY-MM-DD-<initiative>.md`); the roadmap (`docs/product/roadmap.md`) is the portfolio view |
| product-discovery (opportunity-scan mode) → product-discovery | the scan (`docs/product/YYYY-MM-DD-opportunity-scan.md`) — hypothesis candidates needing owner confirmation |
| value-review → product-discovery | the value review (`docs/product/YYYY-MM-DD-<topic>-value.md`) — verdicts per metric and next-discovery findings |
| requirements-intake / research-synthesis → brainstorm | the requirement matrix (`docs/product/requirements/`) and the research synthesis with journey (`docs/product/research/`) |
| value-review (portfolio-review mode) / launch-plan → value-review | the portfolio review (`docs/product/reviews/`), the measurement calendar (`docs/product/measurement-calendar.md`), the launch plan (`docs/product/launches/`) |
| business-case / readiness-check (business-signoff mode) / stakeholder-update → user | the business case (`docs/product/business-cases/`), the sign-off checklist (`docs/product/signoff/`), the stakeholder update (`docs/product/updates/`) |
| analyst → user | the process map (`docs/product/processes/YYYY-MM-DD-<process>.md`) plus its offline `.html` view — evidence per step, divergences |
| architect → dev | the system and repository specs (`system.md`, `repos/<repo>.md` in the chain folder) plus the decision corpus (`docs/decisions/`) when one exists |
| architect → qa | the Review focus: failure modes the specs imply but no task tests; the system and repo specs — `test-analysis`'s second pass runs before planning |
| architect → analyst | amendment proposals — business-spec claims the present system contradicts (a failed System-context row, a satisfied criterion) |
| dev → architect | ruling candidates — `decision — why — what it costs if wrong` for the forks the specs did not decide |
| dev → writer | the delivered range (merge-base..HEAD or tag) plus the executor's report — the delivery report aggregates them |
| writer → qa | the delivery report (`docs/audits/`, `DELIVERY-<NNN>`) — `spec-review` §4 audits its claims against the specs; divergences come back as findings |
| qa → architect | contract violations and drift findings, inside the same report |
| qa → dev | the findings report (`reports/<repo>-review` / `-quality` / `-audit` / `-arch`, legacy flat `docs/specs/*`): each finding with a trigger scenario; the cases artifact (`docs/chains/<slug>/tests/cases-<repo>.md`) — command-graded cases are red-test candidates |
| qa → analyst | proposed amendments (spec gaps) inside the same report — the user approves them |
| any → user | decisions only a human makes: changed intent, risk, scope |

## Where artifacts live

The relay has a fixed geography — artifacts above land here; every role reads the same
map:

| Path | What lives there | Written by |
|---|---|---|
| `docs/chains/<slug>/` | the feature dossier (`<slug>` = `YYYY-MM-DD-<topic>`): `spec.md` (business), `system.md` (system spec), `context.md`, `repos/<repo>.md`, `plans/<repo>.md` (`plans/quick.md`, `plans/refactor.md`), `reports/` (`<repo>-review.md`, `<repo>-quality.md`, `<repo>-audit.md`, `<repo>-arch.md`, `gaps.md`, `triage.md`, `retro.md`), `tests/cases-<repo>.md` | `brainstorm`, `system-thinking`, `decompositor`, `implementation-plan`, `spec-implementation`, `test-design`, `test-analysis`, `defect-triage`, the review family, `retro` |
| `docs/specs/`, `docs/plans/`, `docs/tests/`, `docs/qa/*-gaps|*-triage` | the legacy flat layout — still read by hooks and scripts, never written for new work | repositories before migration |
| `docs/qa/` | cross-feature QA streams: `runs/` (run analyses — junit beside the report), `clusters/`, `questions/`, `questions/answers/` | the `qa-*` triage family |
| `docs/decisions/` | decision records | `adr`, `arch-prototyping` |
| `docs/audits/` | doc-sync audits, delivery reports (`DELIVERY-<NNN>`) and the pipeline trace | `tech-writer` (audit mode), `delivery-report`, `trace-audit` |
| `docs/kb/` | docs-sanity findings (outside the digest requirement) | `docs-sanity` |
| `docs/not-adopted.md` | the durable-rejection ledger | `retro`, `defect-triage`, `arch-review` |
| `docs/product/` | analyst loop: brief, initiatives, roadmap, value/scan reviews; subfolders `requirements/`, `research/`, `decisions/`, `reviews/`, `updates/`, `launches/`, `business-cases/`, `signoff/`; flat `glossary.md`, `assumptions.md`, `measurement-calendar.md` | `project-brief`, `product-discovery`, `value-review`, `product-discovery`, `requirements-intake`, `research-synthesis`, `decision-log`, `product-glossary`, `value-review`, `stakeholder-update`, `launch-plan`, `business-case`, `readiness-check` |
| `docs/product/processes/` | canonical process maps (`YYYY-MM-DD-<process>.md`) and derived offline HTML views | `system-analysis` |
| `.specialist/` | the task-graph store (untracked) | dispatch/tasks tooling |

Split rule from `role-qa`: chain-scoped QA reports (gaps, triage) live in
`docs/chains/<slug>/reports/`; cross-feature QA streams stay under `docs/qa/` — runs
in `runs/`, cards in `clusters/`, questions in `questions/`. The artifact registry
(`skills/dispatch/scripts/artifacts.mjs`) is the single source for these templates;
the legacy flat layout stays readable until a repository migrates chain by chain.
Layout overrides are asked once and recorded in the session report (CODESTYLE §13).

## Context boundaries — decide in order, at the boundary

The pipeline spans sessions; when a phase ends or the context fills, choose the move
**in this order**, at the boundary, never mid-phase:

1. **Continue** — the next phase needs this phase's thinking as its **primary source**.
2. **Clear / new session** — the next phase starts fresh; specs and plans carry the state.
3. **A role subagent** — heavy stage work delegated with artifacts (§2's option 3).
4. **Compact, with an instruction** — the last reach: state what the next phase needs
   (`compact: we are entering QA on this area`).

Every move but Continue makes this phase's thinking **secondary** — a fresh session
confidently wrong about a flattened decision is the failure to avoid. Adjacent phases
(spec → plan) stay in one context; across architect → dev the handoff artifacts are
the primary source.

## Nuances

- On Claude Code and ZCode the skill-gate hook blocks out-of-role skill calls with a
  message pointing here — follow it, don't route around it.
- On hosts without the hook (pi, Codex CLI, OpenCode) this skill is the only enforcement.
  Follow it honestly.
- The fast lane for small tasks is decided inside the dev role (`lazy`,
  spec-implementation's fast profile) — not here.
