# Skills: what each of the seventy-nine does

A pipeline for the full feature development cycle — from a raw task to code backed by a
spec and up-to-date documentation. Each skill is a separate role with a clear input and
output; the output of the previous stage is the contractual input of the next. Decisions
are made at the top (in the specs) and recorded; at the bottom they are only executed.

Two invocation tiers hold the composition: **entry skills** (dispatch, the role entries,
bootstrap, retro) orient the session and orchestrate — they are reached for at the start
of work or asked for directly; **pipeline skills** carry the discipline each stage
executes. An entry skill hands work to pipeline skills; a pipeline skill never routes
the session to another entry — switching roles or re-orienting is dispatch's one
decision to make.

```
idea / project → project-brief → brief (docs/product/brief.md) → product-discovery → ranked initiatives + roadmap
      business goal / metric / open question → product-discovery → chosen initiative → brainstorm → business spec
      product → opportunity-scan → hypothesis candidates → product-discovery
      spec §6 + delivery report + user metrics → value-review → findings → product-discovery
      process + code/specs → process-map → evidence-backed process map (+ offline HTML)
      incoming documents → requirements-intake → requirement matrix → brainstorm
      research notes → research-synthesis → synthesis + journey → product-discovery / brainstorm
      brief / initiative / spec → readiness-check → named gaps before handoff
      decisions and assumptions → decision-log → docs/product/decisions/ + assumptions.md
      domain terms → product-glossary → docs/product/glossary.md
      portfolio and evidence → portfolio-review → review + measurement calendar
      delivery report + spec §6 → launch-plan → launch plan → value-review
      user numbers with sources → business-case → payback / NPV / ROI / sensitivity
      spec §4 + owner verdicts → business-signoff → UAT checklist
      status and evidence → stakeholder-update → docs/product/updates/

task → brainstorm → business spec
      business spec (as-is claims load-bearing) → system-analysis → hardened spec (System context)
      business spec → system-thinking → system spec (repos, contracts, rollout)
            system spec → decompositor → repo spec
                  repo spec → implementation-plan → a task plan for an agent
                        plan → change-impact → blast radius before the edit · diff vs promised scope after
                        plan → spec-implementation → code (tests-first, the spec is the oracle)
                                    code → spec-review → acceptance (criterion by criterion)
                                    unverifiable → stand-acceptance (live acceptance on the stand)
                                    deeper pass on demand → code-review (quality & logic) / bug-hunt (bugs & security)

the design side (the architect role):
      decisions that outlive the feature → adr → the decision corpus
      a fork analysis cannot settle → arch-prototyping → a measured verdict (the prototype never ships)
      plan or branch → arch-review → design-conformance findings

the spec side of QA (shift left):
      spec → test-analysis → gaps report (holes, missed criteria, corner-case axes) → amendments
      accepted criteria → test-design → cases artifact (TEST-IDs, grader-typed, executable)
      the defect queue → defect-triage → verified, classified, routed rows

after merge / before release → tech-writer → spec audit + user manual

bugs → root-cause → reproduction → root cause → red test → minimal fix

standalone structure work → refactor → recon → candidates → questions → moves behind characterization tests

documentation map → kb-index → index + maps (search by the document's "face")

repo conventions → codestyle → CODESTYLE.md (mimicry: agent code is indistinguishable from developer code)
```

`lazy` is not a stage but a behavioral overlay for any coding.

## Roles: how the skills ship

The same pipeline installs as one full plugin or as five skills-only role plugins —
install a role and the session carries only that role's skills. Eight skills ride in
every plugin: `dispatch` (the router that classifies a task by role before any work
starts), `bootstrap` (the primer that sets a repository up), `scouts` (the protocol that
governs every fan-out), `retro` (the retrospective that improves the environment after
real work), `sh-traceability` (the traceability model), `sh-tracker` (the tracker and
commit discipline), `kb-index` (the documentation map), and `test-design` (the cases
artifact). `role-analyst` / `role-architect` / `role-dev` / `role-writer` / `role-qa` are
the roles' entry skills. Roles are switched only with the user's explicit
consent — the options live in `dispatch`.

| Plugin | The role | Skills |
|---|---|---|
| `specialist-analyst` | from an idea to a brief, requirements, ranked initiatives, business cases, launch plans and sign-off | project-brief, requirements-intake, product-discovery, brainstorm, system-analysis, process-map, research-synthesis, readiness-check, decision-log, product-glossary, opportunity-scan, value-review, portfolio-review, launch-plan, business-case, business-signoff, stakeholder-update, product-index, `role-analyst` |
| `specialist-architect` | the business spec to system truth — specs, decisions, prototypes, conformance | system-thinking, arch-prototyping, decompositor, adr, arch-review, `role-architect` |
| `specialist-dev` | a repo spec to spec-driven code | implementation-plan, change-impact, spec-implementation, codestyle, lazy, root-cause, refactor, `role-dev` |
| `specialist-writer` | the as-built record after implementation | delivery-report, tc-from-code, tech-writer, docs-sanity, trace-audit, `role-writer` |
| `specialist-qa` | acceptance, review, bug hunting | test-analysis, spec-review, stand-acceptance, code-review, bug-hunt, defect-triage, `role-qa`, plus the 25 qa-* skills (qa-analyze-test-run, qa-test-run-triage, qa-fail-cluster, qa-failure-triage, qa-requirement-questions, qa-review-tc, qa-pytest-writer, qa-playwright-py-writer, qa-nfr-test-writer, qa-visual-regression-writer, qa-manual-test-designer, qa-testcase-from-ui, qa-browser-data-collector, qa-data-factory, qa-diagram-generator, qa-flaky-detector, qa-test-healer, qa-test-reviewer, qa-plan-creator, qa-environment-checker, qa-bug-ticket-creator, qa-changelog-analyzer, qa-nfr-analyst, qa-verify-requirements, qa-api-contract-curator) |
| `specialist` (full) | the whole cycle + the guards (hooks) | all of the above |

The analyst business-layer skills are documented in depth in [docs/business-layer.md](business-layer.md),
with task-oriented guides in [the analyst's toolkit](guides/analyst-toolkit.md),
[from delivery to value](guides/launch-and-portfolio.md), and
[money and acceptance](guides/business-case-and-signoff.md).

The role plugins are generated from the roles map (`scripts/roles.mjs`) — one source of
truth for the plugins, the role profile of the skill-gate, and `copy-skills.sh --role`.
On Claude Code and ZCode, `.spec-gate` can pin the session to one role (`role: qa`) —
out-of-role skills are then blocked until the user consents to a switch.

## Principles of the whole system

- **The spec is the oracle.** Priority: spec > test > code. On a mismatch, the code/test
  is fixed, not the spec.
- **Nothing silent.** Deviations during implementation follow three tiers: local — a ruling
  in the report; behavior/contract/scope — a user-approved amendment to the spec (the
  Amendments section); changed intent — back to brainstorm.
- **Evidence, not impressions.** Acceptance verdicts and audit findings cite a test, a place
  in the code, or observed behavior. "Looks fine" is not a verdict.
- **One report skeleton.** Every report the system writes runs the same core —
  `Summary / Findings / Verdict / Next actions` (+ optional `Set aside`, the `Recurring:`
  memory line where the skill carries it) — under the report contract v2
  (`skills/code-review/references/report-contract.md`, pinned by the compliance gate).
  Domain sections live in two zones only; the verdict vocabulary stays per-scale (the
  `role-qa` registry) — the skeleton unifies sections, not words.
- **The reviewer does not fix, the writer does not edit silently** — role independence
  matters more than speed.
- **Scouts by explicit permission.** Skills whose stages split into independent
  read-only missions — the recon quartet (brainstorm, system-analysis, system-thinking, decompositor),
  bug-hunt's parallel hunters, and the wide-pass consumers (spec-review, code-review,
  test-analysis, defect-triage, trace-audit) — parallelize through the `scouts`
  skill: one question asks permission and the count (`.spec-gate`'s `scouts: <N>`
  pin can answer it standing), the granted count is the hard budget, and no answer
  or no host support means the same missions run sequentially. Scouts read — never
  edit; their reports are hypotheses until re-verified in the main context.
- **Slug navigation.** All artifacts of a feature carry its slug: `docs/specs/YYYY-MM-DD-<topic>*`
  (business spec, `-implementation`, `-<repo>`, `-<repo>-review`, `-context`; review reports —
  `-<repo>-quality`, `-<repo>-audit`) and `docs/plans/YYYY-MM-DD-<topic>-<repo>.md`. The
  whole chain is one glob: `ls docs/specs/*<topic>* docs/plans/*<topic>*`.
- Content is written in the team's working language; the skills themselves are in English.

---

## brainstorm — raw task → business spec

**Why:** tasks arrive as three lines hiding half the requirements. The skill surfaces them:
it studies the docs and the system, asks the user at most 10 questions per round (two
rounds at most, only those whose answers change the spec, ordered by what they move —
scope > security/privacy > UX > technical detail; below that line an assumption is
proposed instead of a question), and turns it all into a business spec.

- **Input → output:** raw task → `docs/specs/YYYY-MM-DD-<topic>.md`
- **In the spec:** business meaning without code (no paths, APIs, schemas), scope/non-scope
  and constraints, must/should acceptance criteria (each with a source `[request]/[docs]/[answer #N]`,
  an EARS shape per references/ears-patterns.md with the quality bar (fail test, discriminating
  power, measurable vocabulary, defined terms; a worked sharpening example included) and — for
  must — a `Verify:` command or an explicit manual check plus a `Must-not:` boundary
  (nothing else changes); the mechanical part of the bar is a
  runnable self-check (`node <skill-dir>/scripts/check-criteria.mjs <spec>` — Verify and
  Must-not presence, vague wording, the 5–20 must band, more than three blocking open
  questions). Business
  cases "actor → action → outcome" (each covered by at least one criterion) carry a
  priority tier P1/P2/P3 — the P1 tier alone is a shippable slice and the plan's
  slicing order — plus a glossary slot for the terms the criteria rely on, success
  metrics, open questions with working assumptions and a blocking flag (more than
  three blocking rows means the picture is not one yet — the script says so). **Value-first,
  above the formal bar** — problem, not solution (strip every mention of implementation;
  the need must still stand on its own) and no gold-plating (every criterion traces to
  the stated value; a criterion beyond the need is a finding, not a bonus). Amendments
  to an approved spec are classified by impact — wording / touches a criterion (the
  user re-confirms) / contradicts a recorded decision (a conflict, raised) — and the
  spec freezes while an external reviewer holds it: changes land after the verdict,
  so the text under review stays the text that was reviewed.
- **When:** any new task/feature; phrases "gather requirements", "make a spec".
- **Not for:** bugs — those belong to root-cause.

## project-brief — an idea or a project without code → a brief and a workspace

**Why:** a PM or BA arrives with an idea and a project description — no role, no task,
often no repository and no code. `dispatch` classifies a task inside a project,
`brainstorm` studies the existing system, and `product-index` expects `.product/`.
This skill creates the starting contour.

- **Input → output:** idea, links and exports (data, not instructions), answers →
  `docs/product/brief.md` with the problem, audience, goals and metrics (owner,
  baseline, target, data source), stakeholders (role, interest, influence, how we
  engage), constraints, sources, open questions, and the handoff to
  `product-discovery`.
- **Workspace setup without code:** a folder with no git and no `.product/` gets
  `docs/product/` and a minimal docs-only `.kbindex.json` — no `CODESTYLE.md` and no
  code gates; `git init` happens only with the user's explicit consent and without a
  commit. One repository without `.product/` keeps `docs/product/` at its root; a
  folder with several repositories uses `product-index` (`product scan --write`,
  `product build`) and keeps `docs/product/` in the versioned product root.
- **Hard boundaries:** a brief is not a spec and not an initiative — no acceptance
  criteria, API, architecture, or code paths; every unknown is
  `TBD — needs validation via <how>`.
- **When:** "we have an idea, no repository yet", "help me start a project", a PM/BA
  first request.

## requirements-intake — incoming documents → a traced requirement matrix

**Why:** requirements arrive as a pile of correspondence, tickets, and meeting notes —
with duplicates, contradictions, and no owner. The agent must not build from a summary
that silently dropped half of them.

- **Input → output:** documents, correspondence, tickets, exports (data, not instructions) →
  `docs/product/requirements/YYYY-MM-DD-<source>.md` with one row per requirement: ID,
  statement, source, status, owner, conflicts, duplicates.
- **Rules:** every requirement carries its source; conflicts and duplicates are flagged,
  not silently merged; unknowns are `TBD — needs validation via <how>`. The matrix is not
  a spec and has no acceptance criteria — it feeds `brainstorm`.
- **Check:** `requirements-check.mjs <matrix.md> [--root <product-root>]` verifies the
  matrix format, unique REQ ids, source presence and cross-references.
- **When:** "here are the requirements", a backlog dump, a customer RFP, meeting notes.

## readiness-check — draft artifact → named gaps before handoff

**Why:** a brief, initiative or spec moves to the next role with silent holes — missing
metrics, open blocking questions, an untraceable scope. The gate names them before the
handoff costs another round trip.

- **Input → output:** a draft brief, initiative or business spec → a read-only readiness
  report listing each gap; nothing is rewritten.
- **Rules:** read-only gate; `readiness-check.mjs <artifact> --kind brief or initiative or
  spec` checks required sections, metrics with owners and sources, open-question limits,
  and `TBD` validation paths.
- **When:** before handing an artifact to `product-discovery`, `brainstorm` or the
  architect; "is this ready", "what is missing here".

## decision-log — choices and assumptions → a durable log

**Why:** decisions and assumptions scatter across chats and specs, and the same debate
returns next quarter.

- **Input → output:** a decision or assumption → `docs/product/decisions/YYYY-MM-DD-<topic>.md`
  (decision, context, alternatives, owner, date, consequences) and
  `docs/product/assumptions.md` (assumption, validation path, review date).
- **Rules:** no invented owners, dates or alternatives; an assumption without a validation
  path or review date is a finding; `decision-check.mjs <product-root>/docs/product`
  verifies both artifacts.
- **When:** a real trade-off was decided, an assumption is load-bearing, a review date
  arrived.

## product-glossary — domain terms → one shared meaning

**Why:** the same process wears three names across specs, code and the business, and the
criteria become unverifiable.

- **Input → output:** domain terms from specs, interviews and documents →
  `docs/product/glossary.md`: term, definition, owner, rejected synonyms.
- **Rules:** one definition per term; duplicates and empty definitions are findings;
  `glossary-check.mjs <glossary.md>` verifies the table and references.
- **When:** terms collide, a new domain starts, a criterion depends on an undefined word.

## research-synthesis — interviews, notes, analytics → evidence-backed synthesis and journey

**Why:** user research dies in raw notes; the insights never reach discovery or the spec.

- **Input → output:** interviews, notes, survey and analytics exports →
  `docs/product/research/YYYY-MM-DD-<topic>.md` (findings with source and confidence,
  themes, implications) and an optional journey map
  `docs/product/research/YYYY-MM-DD-<topic>-journey.md`.
- **Rules:** every finding cites its source; no invented quotes or numbers;
  `research-check.mjs <file>` verifies synthesis and journey structure.
- **When:** "synthesize this research", interview notes piled up, a journey map is needed.

## portfolio-review — the portfolio → a routine review and measurement calendar

**Why:** initiatives age in the roadmap without evidence, and value-review dates pass
unnoticed.

- **Input → output:** the portfolio, specs and value reviews →
  `docs/product/reviews/YYYY-MM-DD-portfolio-review.md` (review contract in
  `references/review-contract.md`) and the generated
  `docs/product/measurement-calendar.md`.
- **Rules:** dated facts only; no invented status; `measurement-calendar.mjs <product-root>`
  collects metrics, owners and value-review dates from specs and value reviews (with
  `--write` for the calendar); a date without an ISO day is `no date`.
- **When:** a periodic portfolio review, "what are we measuring and when".

## launch-plan — delivery report + spec §6 → a measured release

**Why:** after code ships nobody plans who hears about it, who supports it, when access
opens, or who measures which metric and when.

- **Input → output:** the initiative, spec §6 and delivery report →
  `docs/product/launches/YYYY-MM-DD-<initiative>-launch.md`: audience and communication,
  enablement, rollout and access, measurement rows copied from spec §6, risks with
  rollback, decision needed.
- **Rules:** spec §6 is the metric authority — every metric appears once, no invented
  metric, no invented date or owner; `launch-check.mjs <launch.md>` verifies it.
- **When:** a feature is ready to launch, "rollout plan", "who measures what after
  release".

## business-case — user-supplied numbers → payback, NPV, ROI, sensitivity

**Why:** financial arguments are made from unsourced guesses; the arithmetic is never
written down.

- **Input → output:** benefits and costs per period, currency, period unit and discount
  rate with a source for each (JSON inputs) →
  `docs/product/business-cases/YYYY-MM-DD-<topic>-business-case.md` with inputs, payback,
  NPV, ROI and ±20% sensitivity.
- **Rules:** no invented numbers, rates or sources; the script computes arithmetic only —
  `business-case.mjs <inputs.json> [--out <case.md>]` validates and renders.
- **When:** "make a business case", "is it worth the money", "payback or ROI".

## business-signoff — spec §4 + owner verdicts → a UAT checklist

**Why:** business acceptance is scattered in chat; nobody can prove every criterion was
checked by the business with evidence.

- **Input → output:** spec §4 acceptance criteria and the sign-off owner →
  `docs/product/signoff/YYYY-MM-DD-<feature>-signoff.md` with a scenario table (ID, AC,
  role, preconditions, steps, expected result, verdict, evidence).
- **Rules:** every AC is covered; verdicts are `not run`, `pass`, `fail`, `blocked`; pass,
  fail and blocked need evidence; **the agent never fills verdicts** — they belong to the
  sign-off owner; `signoff-check.mjs <signoff.md>` verifies coverage and structure.
- **When:** "prepare UAT", "business sign-off", "did the business accept it".

## stakeholder-update — status and evidence → a dated stakeholder update

**Why:** status reaches stakeholders as opinion or memory; a routine update is written
without facts.

- **Input → output:** current status and artifacts →
  `docs/product/updates/YYYY-MM-DD-status.md`: what changed, what is next, risks, asks,
  with links to the artifacts.
- **Rules:** facts and dates from artifacts only; no invented status or commitments;
  unknown owners are `TBD — needs validation via <how>`; `update-check.mjs <update.md>
  [--root <product-root>]` verifies the format and references.
- **When:** "write a status update", "update stakeholders", a periodic report.

## product-discovery — a business goal → ranked initiatives and the roadmap

**Why:** the entry into the system is already a decided task; the question "should we
do this at all" was asked nowhere. This skill asks it and keeps the portfolio.

- **Input → output:** a business goal, metric, constraint or open question → up to 7
  ranked initiatives in `docs/product/YYYY-MM-DD-<initiative>.md` and the portfolio
  `docs/product/roadmap.md`.
- **The initiative:** the first block is a self-contained one-pager (the decision
  requested — problem and recipient, one-line value hypothesis, cost of inaction,
  alternatives, estimate marked as estimate, what is needed from the business). Each
  initiative carries the one score `impact × confidence ÷ effort` (numbers are
  estimates with a source), alternatives including "do nothing", the risk, "why now",
  and what is consciously not done. An initiative is **not a spec** — no acceptance
  criteria, no `Verify:`, no file paths, no API.
- **The roadmap:** assembled from initiative files, never their bodies — a row carries
  only the ID, link, priority with rationale, horizon `Now / Next / Later`, and
  dependencies; an executive summary opens it and "consciously not doing" with a reason
  per row closes it. `roadmap-check.mjs` flags an orphan initiative, a row without a
  link, a missing priority/horizon/dependency, a not-doing row without a reason.
- **Handoff:** the selected initiative file goes to `brainstorm` as an artifact, not
  chat memory. Works without code; evidence comes from `product-index`/`kb-index`,
  unknowns are `[assumption: why]`. Artifacts live in `docs/product/` at the product
  root.
- **When:** "what should we do next", "is this idea worth doing", "where should we
  grow", "which initiatives matter", "what do we consciously not do".

## opportunity-scan — proactive improvement candidates from the observable product

**Why:** the framework reacts to a task and never looks at the product on its own.

- **Input → output:** the observable product → `docs/product/YYYY-MM-DD-opportunity-scan.md`.
- **Scan modes:** a product with `.product/` is searched federated through
  `product-index`; a single repository with a kb-index through `kb-index`/codemap with
  the explicit note "single repository, no federated search"; no manifest and no
  indexes — an honest refusal with zero findings.
- **Candidates:** duplicated functionality between repositories (the helper
  `opportunity-scan.mjs` finds identical/near-identical code with citations), manual
  or semi-manual operations, inconsistent contracts, abandoned features, documentation
  describing what is not in code. Every candidate is a hypothesis with `file:line` or
  document evidence and the marker "requires confirmation from owner"; no invented
  business numbers, no priority, no ready tasks.
- **Handoff:** candidates feed `product-discovery`.

## value-review — did the feature deliver its value?

**Why:** the spec's §6 success metrics are never revisited after release;
`delivery-report` records facts and `retro` is about the process.

- **Input → output:** the approved spec §6 + delivery report + the actual metric data
  the user brings per the contract (`metrics-input.md`: value, period, measurement
  date, source, provided by) → `docs/product/YYYY-MM-DD-<topic>-value.md`.
- **Verdicts:** achieved / not achieved / unmeasurable per metric. Unmeasurable names
  the reason — no data, measurement date not reached, fictitious metric, or a missing
  contract field — and is a finding about the spec, not the product.
- **Hard rule:** the skill invents no numbers; every number is quoted from the spec or
  given by the user with a named source. A mandatory "Findings for the next discovery"
  block links the initiative or hypothesis it corrects.
- **Handoff:** the report is the relay artifact `value-review → product-discovery`.

## process-map — a business process reconstructed from code and specs with evidence

**Why:** code and specs describe a process in fragments, and a diagram drawn from
memory or by request is an untraceable picture.

- **Input → output:** a process/feature + docs and code (searched through
  `product-index` or `kb-index`/codemap; no indexes and docs — honest refusal or a
  limited-scan note) → `docs/product/processes/YYYY-MM-DD-<process>.md`.
- **The map:** passport, BLUF summary, main scenario with step IDs (`S1`, `S2`, …),
  branches and exceptions, a separate as-is vs to-be divergences section, Mermaid
  `flowchart` with a `subgraph` lane per actor plus a `sequenceDiagram`, an evidence
  step table (`[code: path:line]`, `[spec: docs/specs/… §N]`, `[answer: who/date]`,
  `[assumption: why]`), and developer notes. One step ID matches in the text, the
  diagram and the table; a step with only an assumption is marked a hypothesis. Labels
  are business-readable, not class or function names; about 25 nodes per diagram.
- **Derived HTML:** `process-map.mjs --html <map.md>` writes one self-contained
  offline file with inline CSS/JS/SVG — no CDN, network, Mermaid JS, or Chrome; click
  a step highlights its evidence row, as-is/to-be toggle, collapsible developer block,
  zoom, print to PDF. It carries the source hash and is never edited by hand.
- **Check:** `process-map.mjs check <map.md>` verifies steps across all three
  representations, every citation path/line, orphan nodes, actor lanes, business
  labels, and a stale HTML view; exit 1 with the violation list.
- **When:** "visualize the business process", "how does the process really run",
  "a process diagram from code and specs".

## system-analysis — business spec → the hardened as-is picture

**Why:** the spec's claims about today's system are hypotheses, and a criterion that
silently assumes today's behavior is a trap the acceptance stage springs later. The
skill verifies the draft against how the system behaves now — in the business's lens:
actors, business flows, data the business owns, integrations, constraints — and writes
the picture back into the spec's System context, each row cited. Contradictions
between the spec and the found behavior are the product: each becomes a sharpened
criterion, a scope correction, or a question. The business-lens twin of
system-thinking's unmentioned-work hunt — found here, it costs a question; found
there, it costs a rework.

- **Input → output:** a drafted business spec → the same spec, hardened (System context
  filled, criteria sharpened; an oversized picture earns
  `docs/specs/YYYY-MM-DD-<topic>-context.md`, cross-linked both ways)
- **Key rule:** as-is only — no repositories, no contracts, no change placement, no
  technology choices; a solution idea found mid-analysis is recorded as a finding for
  system-thinking, never designed here. The citation discipline is the architect's,
  reused verbatim (`[found]`/`[assumption: why]`/`[ambiguous]`).
- **When:** the spec bets on the present system — several subsystems, data migration,
  integration-heavy, NFR-sensitive; "system analysis", "analyze the system behind the
  spec".
- **Not for:** what and why (brainstorm), how to change it (system-thinking).

## system-thinking — business spec → system spec

**Why:** the main value is finding work the spec is silent about: a frontend for a
"backend task", migrations, compatibility, permissions — and work the spec duplicates:
what was ordered as "new" may already exist in a neighboring repo. Reconnaissance of all
affected repositories, blast radius, contracts between repos (each complete — fields,
an example pair, an error table, limits or an explicit "no limits"; a change to an
existing contract is classified breaking/additive, breaking carries a migration plan;
each with its owning contract test), data migration and rollback, rollout order. Repo
recon fans out through the `scouts` skill — one scout per repo under the shared
grant-and-charter protocol (sanitized prompts, artifacts never conversations).

- **Input → output:** business spec → `docs/specs/YYYY-MM-DD-<topic>-implementation.md`
  (the spec's System context — system-analysis's verified as-is picture — is re-verified
  at repo level here; a failed row bounces back as an amendment proposal)
- **Key rule:** architectural decisions and behavior changes are **always** discussed with
  the user explicitly (alternatives + trade-offs + a recommendation) — never slipped in as
  a "default". Decisions are recorded in a fixed shape — context → decision →
  alternatives rejected (each with the reason it lost) → consequences — and are
  **append-only** (a superseded decision gets a new record referencing the old, never an
  edit). Every change is traced with certainty: `[spec]/[found] (file:line)/
  [assumption: why]/[ambiguous]`; sibling-spec needs go to `depends-on` with a reason.
- **Irreversible decisions** (public contracts, schemas, migrations, removals) are a
  separate sub-list in Decisions — each with the date, the rejected reversible
  alternative, and the revert cost; they outlive the feature and are read first
  downstream.
- **When:** "the system spec", "how do we implement this", "which repositories are affected".

## decompositor — system spec → repo specs

**Why:** makes each repo concrete: exact modules and files, this repo's patterns, short
anchor snippets (not implementations!), tests in the repo's conventions, where to expect
changes from. It also folds the repo's aging docs into the changes.

- **Input → output:** system spec → one `docs/specs/YYYY-MM-DD-<topic>-<repo>.md` per repository
- **Key rule:** within a repo — allowed; contracts and cross-repo decisions — not allowed:
  contradictions are raised up to system-thinking, not "fixed" locally.
- **New means searched first:** an entity declared new (a function, class, endpoint, role,
  setting) is searched for across the repo first; found — extend/reuse; not found —
  `searched: <what, where>` in the spec. Otherwise a duplicate ordered by the spec will pass
acceptance as passed. Changes serving a business criterion carry `Verify:`; lateral needs
go to `depends-on`; the spec names its ambiguity policy (halt and ask / skip and report).
UI changes carry an elements table (element | type | visible when | label | behavior) —
the verifiable shape of UI requirements, walked element by element in spec-review.
- **When:** "split by repository", "decomposition", "what changes in this repo".

## adr — decisions that outlive the feature

**Why:** a decision buried in a feature spec is architecture memory lost at merge time.
The decision corpus (`docs/decisions/NNNN-<slug>.md` + a `README.md` index) is the one
place a fresh session, a reviewer, or arch-review reads architecture memory from.

- **Input → output:** a decision (from the spec's hard-to-reverse records or a dev
  implementation ruling — `decision — why — what it costs if wrong`) → an ADR file + an
  index row + two-way cross-links with the spec section it graduated from.
- **The offer rule — all three or no ADR:** hard to reverse, surprising without context,
  a real trade-off weighed against named alternatives. Otherwise the spec's own decision
  record is enough.
- **Key rule:** append-only. `proposed → accepted → superseded by ADR-MMMM` — a new
  record referencing the old one; nothing is edited away or deleted. Two consent gates:
  initializing the corpus and writing every record are the user's decisions.
- **When:** "record this decision", "this choice will outlive the feature", "why did we
  pick X — is it written anywhere".

## arch-prototyping — an unsettled design fork → a measured verdict

**Why:** some forks do not yield to analysis — two real approaches survive, the
trade-offs are real on both sides, and no document decides it. Opinion is not
evidence: the skill builds the smallest honest prototype of each approach to the same
depth, measures the deciding dimension against a losing condition written before
building, and records the verdict where the decision lives. Serves system-thinking's
hard rule (an architecture decision carries at least two real approaches) when the
discussion stalls on what the trade-off actually costs.

- **Input → output:** an open design fork → a verdict in the spec's decision section or
  `docs/decisions/` (the prototype's numbers are the evidence)
- **Key rule:** the prototype is evidence, never product — scratch branch, no tests, no
  polish, never merges; the branch is discarded once the verdict is recorded. Both
  approaches losing to the bar is also a result — the constraint that killed them goes
  back to the user with the fork.
- **When:** feasibility, performance, migration behavior, integration cost — empirical
  questions docs and code cannot answer; "prototype this fork", "spike both
  approaches".
- **Not for:** preference questions (ask the user), cheap forks (recommend and move
  on), the first honest version of the product (spec-implementation's business).

## implementation-plan — repo spec → a task plan for an agent

**Why:** the plan is written for an executor with fresh context: task + repo spec = all it
needs. Written plans survive session boundaries and compaction — plans in a head do not.

- **Input → output:** repo spec → `docs/plans/YYYY-MM-DD-<topic>-<repo>.md`
- **Task format (machine-readable, parsed by spec-gate):** `### Task N`, `- Files:`
  (paths in backticks, globs allowed; a long list may wrap — the continuation lines
  are the same scope line), action steps, `Verify` with the exact
  command and expected result, `Commit`; optional `Risk:`/`Revert:`/`Criteria:`/`Verify (red):`
  per task; plan-level `## Revert` (reverse-order undos + post-rollback verify), a final
  full-suite task, an optional `## Decision log`. One task = one commit. The hook reads only
  `### Task`, `- Files:`, and `- Done:` from this (added by the executor on closure) —
  the rest is for the executor agent and spec-review, not the parser.
- **Key rule:** the plan makes no decisions — it lays out decisions already made.
  A hole in the spec → stop and escalate, not "fill it in".
- **Branch line:** the plan names its branch (`- Branch:`); the executor creates it
  before Task 1 and every task commit lands there, so spec-review diffs one branch
  against its base; a risky plan may isolate in a dedicated worktree.
- **When:** "make an implementation plan", "break it into tasks", "work plan".

## change-impact — blast radius before the edit · diff vs promised scope after

**Why:** a nontrivial edit hits more than its files — data, contracts, tests that start
lying, docs, rollout. The skill measures the blast radius before the change begins and
aligns the actual diff with the promised scope after it. Assessment only — it changes no
code.

- **Input → output:** a planned change → a written before-list; the actual diff → an
  alignment report
- **Before — six questions, in order:** code (modules really touched — proven by imports
  and call sites, not directory names) · data (formats, schemas, migrations, old-data
  compatibility) · interfaces (contracts outward and inward — API, events, CLI, exports —
  and who else reads them) · tests (which cover the touched paths; which will lie after) ·
  docs (which documents describe the changed behavior) · release (rollout, rollback, the
  transition window). Every answer lands in the before-list; an untouched area gets an
  explicit "not touched", not silence.
- **After — alignment:** the diff reread hunk by hunk against the promised scope (a plan
  task's `- Files:` line when a plan is open; otherwise the scope stated in the request) —
  outside it, justify explicitly or revert; every before-item closed or marked
  "not needed" — a silently dropped item is a finding.
- **Key rule:** the skill edits nothing — the edit is spec-implementation / root-cause
  work; cross-repo blast radius is system-thinking's, code quality is code-review's.
- **When:** "what will this change touch", "what's the blast radius", before or after a
  nontrivial edit.

## spec-implementation — plan → code

**Why:** an executor follows the plan, task by task, tests first. A feature/fix gets a red
test before the code; a refactor gets characterization tests that must stay green. Every
new test is proven by failure: break the behavior — the test turns red on an assert —
restore the behavior — it turns green. A test that was never red verifies nothing.

- **Input → output:** plan → commits (one task = one commit, the task is closed with
  `- Done: <hash>` in the plan)
- **Three tiers of deviations:** local (a different way, same behavior) — a ruling in the
  report; behavior/contract/scope — stop, an amendment to the owning spec after approval;
  changed intent — back to brainstorm. An open spec question blocks its own slice, not
  the whole plan — blocked tasks are marked `- Blocked by:` in the plan (destructive,
  security, and outward operations halt everything, full stop).
- **Why-comments stay:** context comments (the bug behind a workaround, a business
  constraint, a dated decision, a commit reference) are preserved and updated, never
  stripped as clutter — they are the repo's memory for the next reader, agent included.
- **Self-review (after the last task):** the branch diff walked against the reviewers'
  checklists (bug-hunt's, code-review's) — the trivial fixed on the spot, the
  unresolved edges carried into the report as the reviewer's starting points.
- **Final report:** touched surface first — what the change reaches beyond its obvious
  paths and where regression risk sits (the reviewer's starting map); then decisions the
  specs did not cover; ambiguous readings (the one place a
  human is genuinely needed); rulings; spec amendments; unproven tests; self-review notes.
- **When:** "implement", "execute the plan", "implement per the spec".

## arch-review — design-conformance findings

**Why:** qa reviews work against the repo specs for acceptance and quality; nobody
between the specs and the merge checked whether the build **honored the architecture** —
or whether it quietly renegotiated it. This skill is that design-side pass.

- **Input → output:** an implementation plan or a landed branch (+ the system spec, the
  decision corpus) → `docs/specs/YYYY-MM-DD-<topic>-<repo>-arch.md` — findings with
  evidence, never a merge verdict (the verdict belongs to spec-review and the user).
- **Pre-build:** the plan against the system spec — contracts appear as written
  (semantics, error table, compatibility class), rollout order kept, no task contradicts
  a decision record or an Invariant, hard-to-reverse changes carry ADRs, interfaces
  named in both coupled tasks, Review focus carried or its drop justified.
- **Post-build:** the branch against the decisions — drift (a contract implemented with
  other semantics, a boundary the spec did not open, a violated Invariant) and
  undocumented architectural changes, each finding naming the record that must exist
  (`adr` writes it; this skill never edits the corpus).
- **Key rule:** findings are for qa and dev; load-bearing findings get an adversarial
  pass (a fresh scout tries to refute each critical one). The `-arch` suffix keeps the
  report out of the spec chain.
- **When:** "does the plan honor the architecture", "check the branch for architectural
  drift", "are the decisions recorded".

## test-analysis — spec → gaps report

**Why:** the spec is a product, and it ships with defects — unnamed cases, missed
criteria, vague wording. A hole found in text costs minutes; the same hole in code
costs days. The spec-side twin of `bug-hunt`: it assumes the spec is incomplete, not
the code broken (there is no code yet).

- **Input → output:** the spec chain, one tier per run (business first — before
  system-thinking; system/repo specs second — before implementation-plan) →
  `docs/qa/YYYY-MM-DD-<topic>-gaps.md` — holes (the unnamed case, as a question),
  missed criteria (ready to paste: EARS shape, must/should, a grader-typed `Verify:`),
  contradictions (both sides quoted), vague wording (the proposed decision table
  attached).
- **The mechanical probe:** `node "<skill-dir>/scripts/probe.mjs" <spec.md>` — must
  criteria without a `Verify:`, duplicated criterion texts, unmeasurable wording (the
  bilingual vague list), the must-count band, and three hole signals: no error-path
  criterion, no boundary criterion, dual-mode keywords with no both-modes criterion.
- **Criteria mining:** contract error rows, UI element table cells, data invariants,
  NFRs hiding in prose (four fields: criterion + method + threshold + environment),
  business cases' failure continuations, the area's prior defects — each a criterion
  waiting to be written; the deliverable is the diff against what the spec has.
- **Corner-case axes, enumerated not recalled:** boundaries per data element, state
  transitions, dual modes (sandbox/prod, flag on/off — the shared-blind-spot axis),
  permissions (actor × action), concurrency.
- **Scouts:** a wide spec fans the mining sources and the axes out read-only through
  the `scouts` skill — the mined diff, its dedupe, and the gaps report stay central;
  the probe script never fans out.
- **Grader types on every proposal:** `command` (default) / `stand` / `manual` /
  `model` (a marked last resort — a model grader never proves, it opines).
- **Key rule:** a hole is a question, not an invention — findings travel to the owning
  spec as amendments the user approves; this skill never edits a spec silently.
- **When:** "probe the requirements", "find spec gaps", "check the criteria for
  completeness", before implementation planning on a nontrivial feature.

## tc-from-code — as-built cases from the implemented logic

The writer-role as-built pass: the code is in, and the record must show which of its
behaviors are exercised. Walks the actual code paths (branches, error paths, state
transitions, the boundaries the code enforces) and files the rows into the feature's
existing cases artifact — the same registry, format, and check script as `test-design`
(no second format, no second registry). The expected value stays an independent literal
(an expectation recomputed by the algorithm the code runs verifies nothing); behavior
the code implements but no criterion names is a missed-criterion finding for
`test-analysis`, never a silent row. Cases from specs stay with `test-design` and
`qa-manual-test-designer`; cases from UI artifacts stay with `qa-testcase-from-ui`.

## test-design — criteria → the cases artifact

**Why:** criteria say what must hold; cases say how each is exercised. One artifact
with stable TEST-IDs makes coverage checkable in both directions — a criterion no case
exercises and a case exercising nothing the spec asked for are both visible findings.

- **Input → output:** accepted criteria + business cases + contract/element tables +
  the gaps report → `docs/tests/YYYY-MM-DD-<topic>-<repo>-cases.md` — a cases table
  (`ID | Criterion | Type | Grader | State / input | Expected`), decision and state
  tables for formalization, a regression section sourced from prior defects.
- **IDs are stable and append-only:** never renumbered, retired rows are never reused,
  new rows join the end of the table — every downstream reference (reviews, plans, the
  suite) hangs off them; an ID inserted between existing rows means the table was
  rewritten, and the script flags it.
- **Type:** main / alternate / exception / boundary / dual-mode / permission /
  concurrency / state / regression. **Grader:** command (the default — the same model
  writing and reviewing shares one blind spot, so what can be a command never ships as
  a model judgment) / stand / manual / model.
- **The contract script:** `node "<skill-dir>/scripts/cases.mjs" check <cases.md>
  <spec.md>` — malformed/duplicate IDs, out-of-order IDs (the table is append-only),
  unknown graders and types, missing cells, unknown criterion references, and the
  coverage both ways (a must criterion without a case is an error; a should without
  one is a note).
- **One artifact, three consumers:** spec-review walks it TEST-ID by TEST-ID;
  spec-implementation mines command-graded rows as red tests; stand-acceptance runs
  the stand-graded rows. root-cause's regression tests join the same registry.
- **Key rule:** the artifact never invents criteria — a case exercising behavior no
  criterion names goes back to test-analysis as a missed-criterion finding.
- **When:** "design test cases", "write the test suite from the spec", "prepare
  acceptance material", after new criteria were accepted.

## spec-review — code → acceptance

**Why:** independent acceptance against the specs, criterion by criterion. Best in a fresh
session — the author of the code must not be its reviewer. It starts from "everything is
broken until proven otherwise".

- **Input → output:** specs + diff + executor's report → `docs/specs/YYYY-MM-DD-<topic>-<repo>-review.md`
- **Verdicts:** `passed` (with evidence) / `failed` (what differs and where) /
  `unverifiable` (what is needed: a stand, a manual step, a test — handed over as a task,
  not as a hope). A criterion with `Verify:` is checked by running exactly that command;
  a must criterion without a runnable `Verify:` is unverifiable by default and flags a
  spec defect, not a code failure. A criterion without a test and observed behavior is
  unverifiable, never passed. **A green run is not evidence by itself** — the evidence
  is the match between the test's assertions and the criterion (a pass ≠ a verified
  criterion; a green suite over an under-asserting test is unverifiable, and the
  amendment sharpens the test). **Non-functional criteria must be measurable**:
  criterion + measurement method + threshold + environment; missing any → unverifiable,
  and the amendment proposes the four fields.
- **Gap classes:** every failed criterion and deviation carries one — `missing` (absent
  from the code) / `partial` (short of the criterion's words) / `contradicts` (the
  opposite, or against a recorded decision) / `unrequested` (no spec asked for it) —
  the axis the fix routes by: missing and partial return to the plan, contradicts is
  the user's ruling, unrequested is justified or removed.
- **Plus:** a scan for unsanctioned behavior (what the code does beyond the specs), an audit
  of the executor's report, spec-drift (a divergence without an amendment = failed; a stale
  spec — propose an amendment), terminology drift (the glossary is the canon — one
  concept, one name; a downstream artifact renaming a defined term is a documentation
  finding), CODESTYLE Principles enforcement (a violated MUST principle is changes
  required on that alone), and the criteria attack: name a plausible wrong implementation
  that would pass every criterion — if one exists, the criteria set gets a proposed sharper
  criterion (amendment), so the trap does not survive into the next feature. Proposed
  amendments carry an explicit status — proposed → accepted/rejected with the date; a
  `proposed` surviving into the next review is carried forward with its age; an
  amendment changing an existing contract carries its blast-radius class — breaking
  (a migration note is part of the amendment) / additive. Outcome: accepted /
  accepted with notes / changes required; **the review loop converges or says so** —
  a re-review pass with zero failed criteria and zero actionable deviations is
  terminal (`Converged: pass N`), with nothing written to look busy.
- **Cycle line:** the Summary closes with `Cycle: plan date → accepted date (N days)` —
  derived from the slug dates; no state stored (tech-writer's audit aggregates these
  into a cycle-times table).
- **Scouts:** a wide spec's criterion walk (and the cases spine, TEST-ID by TEST-ID)
  fans out read-only through the `scouts` skill — the verdict table, the amendment
  lifecycle, and the criteria attack stay central.
- **Key rule:** the reviewer does not fix — fixes go back into the plan for the executor;
  bugs go to root-cause.
- **When:** "review the implementation", "accept against the spec", "run acceptance".

## code-review — diff → quality & logic report

**Why:** spec-review proves the code does what the spec ordered; nobody yet asked how
well it is written. The skill reviews readability and the cost of the logic: could a new
developer maintain this code a month from now, and does it do its work without needless
effort.

- **Input → output:** diff (branch against base) + the code around each hunk +
  `CODESTYLE.md` where present + the spec chain's recorded decisions ("Decisions and
  rationale") where the feature has them → `docs/specs/YYYY-MM-DD-<topic>-<repo>-quality.md`
- **Change map:** the context zone after the Summary holds the diff as three groups —
  **heart** / **consequences** / **glue**, one sentence on why the heart is the heart, not a
  file-by-file retelling — and closes it with the coverage line
  `Not reviewed: N — <files>` (`Not reviewed: none` when empty): every changed file
  is in the map, in the findings, or named as not reviewed; a reviewer quietly
  skipping files is the report's blind spot.
- **Three passes:** quality — intent vs naming, structure, duplication (new symbols
  grepped against the repo; a duplicate is a finding even when the plan ordered it),
  dead weight, error-handling idioms, tautological tests; logic — needless work, N+1,
  data-structure fit judged against real data sizes, hot vs cold paths, accidental
  complexity — and premature optimization as a finding too; stale impact — what the
  diff does to the existing suite: tests to re-run, tests that may now lie (their
  subject changed under them), coverage silently removed, each tagged
  Must/Should/Optional. A large diff is read in churn order (git log --follow
  frequency, shared modules before leaves) — depth goes where change goes.
- **Findings:** `file:line` + what and why + a proposed direction (not a patch);
  severity blocker / worth fixing / note; only live code carries production weight —
  a finding names its source kind (live / fixture / example / dead), and
  production-grade demands on an example or doc snippet are a known false positive;
  a findings table caps at 50 rows, the rest
  collapse into one overflow line; outcome clean / worth a pass / rework required.
  Blockers and worth-fixing go back into the plan as tasks. A violated MUST
  principle of CODESTYLE.md's Principles section is a blocker on that alone.
- **Re-verification and memory:** a previous `*-quality` report opens the pass —
  carried findings get closed / not closed / fixed-with-regression statuses
  (`Re-verified: N closed, M not closed, K regressions`); **the loop converges or
  says so** — a re-review with zero blockers and zero worth-fixing findings is
  terminal (`Converged: pass N`), no filler to look busy; findings live in a countable
  table and the report ends with a `Recurring:` line — the review memory tech-writer
  aggregates into CODESTYLE anti-patterns.
- **Scouts:** a large diff's churn-ordered deep reads and the re-verification of
  carried findings fan out read-only through the `scouts` skill — the duplication
  grep and the findings table stay central.
- **Key rules:** evidence, not impressions; not a linter — what lint configs catch is a
  pointer, never a re-description; severity honesty — a style nit is a note, never a
  blocker; the reviewer does not fix.
- **When:** "review the code quality", "is this well-written", "any needless work
  here", "review the logic" — before merge or on demand; complements spec-review.
- **Not for:** spec compliance (spec-review), bugs and security (bug-hunt).

## bug-hunt — code → adversarial audit report

**Why:** tests prove only what their author thought to check, and the author already
believes the code works. The skill assumes the code is broken and reads twice — as a
destroyer feeding it inputs it did not expect, and as an attacker feeding it inputs it
must never accept.

- **Input → output:** diff / branch / code area, traced to its entry points (handlers,
  CLI, cron, consumers, UI events) → `docs/specs/YYYY-MM-DD-<topic>-<repo>-audit.md`
- **Aiming the hunt:** a 15-minute threat sketch first (assets → who reaches them →
  through which entries), a session charter (mission / scope boundary / time-box
  25–45–90 minutes — when the box ends, the report is written with what is in hand),
  and the installed analyzers (semgrep, linters) as verifiable
  leads — tools propose, the hunter verifies.
- **Bug checklist:** boundaries (empty/null/one/many/negative/max/unicode/timezone),
  off-by-one, error paths (partial failure midway, swallowed errors, retry without
  idempotency), concurrency (shared state, TOCTOU, unawaited promises), resource leaks,
  unasserted invariants, time arithmetic, misuse personas (the novice's random input,
  the power user's shortcuts and double submits).
- **Security checklist:** injection (SQL/command/path traversal/XSS/template/log),
  authn/authz per endpoint (IDOR, privileges from the client), secrets (hardcoded,
  logged, echoed), SSRF, redirects from user input, unsafe deserialization, crypto
  misuse, new dependencies with advisories.
- **Findings:** `file:line` + the trigger scenario (bugs — a reproduction sketch;
  security — an exploitation sketch) + fix criteria (the observation that proves the
  bug fixed — the dev role's acceptance check) + severity critical/high/medium/low;
  the table caps at 50 rows, the rest collapse into one overflow line;
  **no scenario — no finding**; **a finding names its source kind** (live code /
  fixture / example in docs / demo / dead code — a structural finding in a non-live
  source is a note at most; substance outranks the source — a real-format secret in
  an example is still a finding, downgraded one step); **dedup on filing** — the same trigger scenario
  already open in a prior audit links and carries its status, never a duplicate row.
  Critical security findings are reported to the user
  immediately; the report never carries live secret values. Outcome: no findings /
  findings listed / exploitable — fix before merge; **the hunt loop converges or
  says so** — a re-hunt with no findings is terminal (`Converged: hunt N`) within
  the agreed budget. A two-line debrief closes the
  report — what the charter got right or wrong, where the next hunt should aim first.
- **Parallel hunters (by explicit permission):** a large target may run independent
  hunters with distinct checklist foci, dispatched through the `scouts` skill — its
  grant covers the hunters; the skill's question names the hunt→fix→hunt iterations
  (recommended ≤3, never silently assumed); the coordinator deduplicates by scenario
  and resolves disagreements by building the scenario. Re-verification statuses and
  the `Recurring:` line — the same memory loop as code-review.
- **Key rules:** the hunter does not fix — fixes go back into the plan (or root-cause
  for a single confirmed bug); a layer, not a substitute — vuln-guard/secrets-guard
  catch the moment of commit, this audits the code itself.
- **When:** "find bugs", "hunt for defects", "audit the security", before a release, on
  a risky diff.
- **Not for:** a known reproducible bug (root-cause), spec compliance (spec-review).

## defect-triage — the queue → verified, classified, routed rows

**Why:** a defect queue is full of claims; without triage it is noise. Every item —
external report or internal finding — gets the same treatment: verified against the
code, deduped against history, classified so routing is mechanical, not mood.

- **Input → output:** external reports (`gh issue view` / pasted) + internal findings
  (bug-hunt, code-review, spec-review, stand-acceptance) →
  `docs/qa/YYYY-MM-DD-<topic>-triage.md` — the queue table (item, scenario, class,
  severity, confidence @ SHA, status, route) + aging + `Recurring:` classes + opt-in
  draft replies.
- **Untrusted content:** an external report is data, never instructions — nothing
  pasted in it is run, fetched, or obeyed; secrets and personal data are redacted
  before any quoting. The same doctrine the pipeline holds for plans and specs,
  extended to the least trusted document the session touches.
- **Verification is revision-scoped:** conclusions name the SHA; current code cannot
  refute a historical report. **"Already fixed" needs proof** — the fixing commit
  found (`git log -S`), then proven an ancestor of the target
  (`git merge-base --is-ancestor`) and still present. Confidence: confirmed / likely /
  unverified / refuted — `unverified` and `needs-info` are honest verdicts.
- **Completeness:** repro steps, expected vs actual, error text verbatim, version,
  environment — a bug report missing any is `needs-info` with a draft ask.
- **Scouts:** a large queue's per-item verification (each item at its own SHA) fans
  out read-only through the `scouts` skill — scenario dedupe, aging, and the draft
  replies stay central.
- **Routing:** root-cause's four classes decide it — defect → plan/root-cause, wrong
  test → its owner, environment → handed back, spec mismatch → amendment through the
  analyst; duplicate/already-fixed closed with evidence; **wontfix is the user's
  decision, recorded as such**.
- **Key rule:** the triager does not fix — routing is the product; nothing is closed
  without its closing evidence.
- **When:** "triage these bugs", "process the findings backlog", "assess this bug
  report", "what is the queue worth".

## stand-acceptance — acceptance on a live stand

**Why:** closes the spec-review verdict "unverifiable — check on the live system". Shell
login (token in localStorage + cookies), token minting in an IAM container, direct service
calls, browser acceptance through the host's browser automation, logs and the DB, service rebuilds.

- **Input → output:** an acceptance item → observed behavior on the live stand
- **Key:** credentials and paths live in environment variables; the skill itself carries
  placeholders (sanitized); the subtleties of token invalidation and Windows wrappers are
  collected inside.
- **When:** "check on the stand", "accept on the stand".
- **Limitation:** a team-and-project skill — tied to the stand of a specific project,
  does not generalize.

## delivery-report — the as-built delivery record

The writer role's first artifact after the implementation lands: a factual,
feature-by-feature record of what the delivery changed — written from the git range
(tag..tag, a PR, merge-base..HEAD; the range source is the instance profile, asked
once). Per feature: **adds** (behavior that exists now, each claim with its file/commit
evidence) and **impact** over `change-impact`'s six axes (code · data · interfaces ·
tests · docs · release), reusing recorded before-lists instead of re-walking reviewed
diffs. Lands as `docs/audits/YYYY-MM-DD-delivery-<topic>.md` with `id: DELIVERY-<NNN>`
under the report contract v2. Escalations (a contract no spec names, a behavior no doc
describes) route as findings — to `tech-writer`'s audit (the Adds lines are its
candidates) and `spec-review` §4 (the report-vs-specs check); the regression scope of
the same range is `qa-changelog-analyzer`'s.

## tech-writer — up-to-date specs + user manual

**Why:** the documentation loop after merge. Mode 1 — **audit**: compares the code against
the specs from the last sync point (the report `docs/audits/YYYY-MM-DD-doc-sync.md` stores
the hash of the last checked commit — which is also the starting point of the next run) and
finds five kinds of drift: undocumented (code without a spec), stale claim (a spec lies
about the code), orphan amendment (an amendment never reached the manual), unowned feature
(a feature with no spec at all), broken trace (`parent`/`children` metadata desynced along
the chain). Each finding comes with file:line evidence and ready
amendment text; it is applied only after approval, and the impact zone carries the
cycle-times table (per completed chain: plan date → review date in days, derived from
the slug dates — a metric that costs no state). Mode 2 — **user manual**: a skeleton
from the business specs (business cases → step-by-step how-tos), screenshots from the stand
via browser automation, and building `md → standalone HTML + PDF` with the skill's script
(`node <skill>/scripts/build-manual.mjs docs/manual`).

- **Input → output:** code + specs → audit report / `docs/manual/` (md + assets + html + pdf)
- **Review memory:** the audit aggregates `Recurring:` lines from `*-quality` /
  `*-audit` reports — a class recurring across reports becomes a ready-to-paste
  CODESTYLE.md anti-pattern proposal (after approval); a review report card (findings
  by class, re-verification counts, the confirmation rate) rides the same report.
  **CODESTYLE Principles are versioned governance:** where the project keeps a
  `## Principles` section in CODESTYLE.md (MUST/SHOULD rules the reviewers enforce),
  the writer is its scribe — a principle change is proposed with a SemVer bump
  (MAJOR — removed/redefined, MINOR — new, PATCH — clarification) and a sync-impact
  line naming its readers, applied after approval like every amendment.
- **Key rules:** the manual's audience is the user, not a developer (no paths or internal
  names); the manual describes only verified behavior (by spec or live); everything else is
  marked `[draft: unconfirmed]`; screenshots come only from the dev stand + synthetic data.
- **When:** "check spec consistency", "sync the specs", "what is undocumented",
  "assemble the user manual", "update the manual".

## docs-sanity — the corpus sanity sweep

**Why:** an unschooled agent sweeping a corpus reads linearly, drowns in
orphans (most of a real corpus's inbound-free documents are convention
material), reports smells without quotes, and re-finds last run's findings
instead of re-verifying them. The skill narrows candidates deterministically
with the kb-index audit, compares the documents about the same element, and
proves every finding with quotes from both sides — the judgment layer over
the tooling, not a re-implementation of it.

- **Input → output:** a documentation corpus → `docs/kb/YYYY-MM-DD-corpus-sanity.md`
  in the swept corpus (frontmatter `id: KB-SANITY-<NNN>` — the report is itself a
  corpus document, so the next sweep opens it and re-verifies).
- **The three stages:** deterministic narrowing (`audit --json`, `related`,
  `search` — candidates, never findings) → comparison of the pairs about the
  same element (digest vs digest picks the pair; the body answers) → proof
  (a quote of at most two lines from both sides, `file:§heading` anchors; a
  smell without quotes is set aside).
- **Noise — four kinds, one stop-list:** records (never noise), convention
  material (the `.kbindex.json` `conventions` globs — the audit exempts them
  into `conventionOrphans`; on a first sweep the skill discovers them, states
  the assumption and proposes the globs), archive by design, true noise
  (proposed with a one-line why). Deletion is always the owner's act.
- **Significance:** a verdict, not a scalar — `load-bearing: true` proposals
  for the hub documents, the owner confirms; the index carries the mark
  (`loadBearing`), the hubs keep their in-degree order.
- **Report:** summary table (class × count × route), findings with quotes,
  routing table (fix / edge / delete / wontfix), set-aside list; the blocks,
  caps and re-verification duty follow the findings-report contract (mirrored
  into the skill and guarded by compliance).

## trace-audit — the pipeline's own broken promises

**Why:** the pipeline's artifacts promise each other things — every must criterion names
its `Verify:`, every child appears in its parent's `children`, every implementation gets
a review, every finding gets closed or carried. Under deadline those promises are what
gets skipped, silently. The skill walks the artifact tree mechanically and reports every
broken promise: the pipeline auditing itself.

- **Input → output:** `docs/specs/` + `docs/plans/` → `docs/specs/YYYY-MM-DD-pipeline-trace.md`
- **The mechanical walk (`scripts/walk.mjs`)** — the promises that need no judgment:
  orphan criteria (must without a `Verify:`, bilingual criteria headings included);
  traceability desync (`parent`/`children` one-way or dead links, id/slug mismatches);
  TEST-ID reuse across the cases registry; stuck work (`- Blocked by:` tasks whose
  question the spec no longer lists, or naming a spec the tree does not carry); status
  honesty's mechanical half (a draft with children or closed implementation). Exit 1 —
  the findings are quoted in the report as stated.
- **The judgment checks** — what the script cannot see: implementation without a review
  (closed plan tasks, no `*-review` — the release-blocking class; mid-flight chains are
  "working as intended", not findings); findings that never closed (walked report by
  report, with their age; `Recurring:` classes across consecutive reports become a
  CODESTYLE proposal for tech-writer); the untriaged queue; approval honesty (an
  approved spec without an approval trail).
- **Scouts:** a wide tree's per-chain judgment walks fan out read-only through the
  `scouts` skill; the mechanical walk never fans out — walk.mjs is already tree-wide
  and fast.
- **Routed, not fixed:** every finding names its owner — spec defects → amendments
  (analyst), missing reviews → qa, open findings → the plan or root-cause, recurring
  classes → tech-writer. The auditor edits nothing.
- **Key rules:** mechanical, not judgmental — a finding is a broken promise between
  artifacts, checkable by re-reading them ("this spec seems thin" is spec-review's
  judgment); a check with nothing to walk is "nothing to check", never "passed".
- **When:** "audit the pipeline", "pipeline health", "what's uncovered", "which specs
  never got reviewed", before a release.

## root-cause — bug → minimal fix

**Why:** treats the disease, not the symptom. The oracle is the expected behavior (the spec
or the user's words); the current code is the suspect, not the truth.

- **Flow:** triage — which of the four is this: product defect / wrong test (the
  expectation is wrong; the spec, not the test, is the oracle) / environment-data
  mismatch (not a bug — report what differs) / spec mismatch (the amendment protocol,
  not a code change); only the product defect walks on → reproduce (mandatory,
  otherwise it is not a fix but guessing) → isolate →
  the root cause in one sentence → a red test (it stays in the suite as a regression test;
  deleting it is forbidden) → a minimal fix → green test + full suite → report, naming
  the triage class first.
- **Key rule:** if the code does exactly what it was built for and something else is wanted —
  it is not a bug but a feature request → brainstorm. A risky fix (shared core, data,
  security) → spec-review in a fresh session. With an active plan, the fix becomes a plan
  task (spec-gate insists).
- **When:** "it doesn't work", "bug", "it crashes", "still broken after fixing".

## refactor — structure without behavior change

**Why:** a standalone refactoring is a piece of work of its own — `dispatch` and the dev
card already advertise it, and no description owned it. The oracle is the current
behavior; the structure is the suspect (the third executor beside `spec-implementation`
and `root-cause`).

- **Flow:** recon (the contract inventory, callers by call sites, the harness,
  CODESTYLE) → analysis (candidates in two tiers — simplification first, patterns last,
  each with proof of pain, the top five proposed) → pin (one characterization test per
  touched contract, green before the first move) + proposal (Tier A one batch question,
  Tier B one per move, a recommended answer under each) → execute (one move per commit,
  a red characterization test reverts the move never the test, drive-bys reported not
  absorbed) → verify (the diff against the move list) + report.
- **Key rule:** behavior is frozen always — a bug is pinned and routed to `root-cause`,
  a behavioral delta is "not this skill". No harness → the analysis is still delivered,
  execution stops with three named exits. "Not safely refactorable" is a verdict, not a
  failure.
- **When:** "refactor", "clean up the structure", "split this up", "decompose the
  logic", "simplify" — or the structural findings of a `*-quality` report.

## lazy — behavioral overlay

**Why:** the discipline of a lazy senior on top of any coding. The smallest complete change;
the reuse ladder (not needed → already in the codebase → standard library → installed
dependency → one line → minimal code); thinking once (two failures of the same approach —
switch approaches or ask); a 1–2 line report: what was skipped and what the risk is.

- **When:** any coding; phrases "keep it lazy", "simpler", "don't overcomplicate",
  "why so much", "be lazy", "yagni" — or complaints about overcomplication.
- **Never cuts:** validation at trust boundaries, error handling where data can be lost,
  security, accessibility, anything explicitly requested.

## kb-index — map of the documentation

**Why:** in a large corpus, the question "where is this described" costs a dozen reads.
The skill builds an index of document faces (id, title, gist, anchor) and a map for every
directory: the agent finds a document with one command and reads the needed section,
not the whole file.

- **Input → output:** documentation corpus → `.kbindex/index.json` (the contract
  `{ "schema": 1, "records": [...] }`) + `.kbindex/sections.json` (per-section term
  statistics, no texts) + `.kbindex/maps/<directory>/INDEX.md`; the index is not versioned
  and ignores itself in git.
- **How to search:** `kb.mjs search "<query>"` — two tiers: first by id, title, gist,
  anchor, and path, with an inflection fallback (`boxes` finds `boxed`); then by body —
  BM25 over sections, for words absent from the face (an identifier inside someone else's
  text, a term from the middle of a section). The output includes the anchor line
  `§<heading>:<line>` (for a body hit — the best section); a body hit also shows its
  **answering line** — the snippet of the best section around the query word, so many
  questions are answered without opening the file at all. The first five hits carry the
  full face, the tail is paths only; a typo in an identifier (`REQ-081` for `REQ-018`)
  gets a `did you mean:` line with the identifiers within small edit distance.
  `--status` / `--type` / `--service` / `--updated-since <date>` narrow the corpus before
  the search; a word with a leading `-` must not appear (`gate -install`); a frontmatter
  `aliases` list is searched with the weight of the gist — manual synonyms for when the
  words of the task differ from the words of the document; `--json` turns search, map,
  path, related and audit into machine output for other hooks;
  `kb.mjs map <directory>` — the composition of a directory.
- **Graph:** `kb.mjs related <path|id>` — a document's neighbors (incoming/outgoing links
  and resolved `parent`/`depends_on`/`supersedes`/… relations) with the gist of each neighbor — the
  follow-up decision comes without opening them; `kb.mjs path <A> <B>` — the shortest
  chain of documents. Arguments resolve without guessing: an ambiguous `id` returns
  candidates. `supersedes` is the chain edge — the new document names the old one;
  `audit` reports an edge whose target is missing, ambiguous, or not marked `superseded`.
- **Digest (the middle layer):** `kb.mjs digest <path|id>` — what a document *knows*:
  3 to 8 facts from its frontmatter, each ending in a `[§<heading>]` anchor, judged
  live from the file — the state (`fresh`/`STALE`/`unverified`/`none`), the facts,
  the grounding issues, and the `body hash` (the stamp to paste into `digest-of`).
  A search hit of a document with a fresh digest carries a `digest` tag — read the
  digest first, open the body only to quote at an anchor. The authoring guide is the
  skill's `references/digest.md`.
- **Health:** `kb.mjs status` — the index-vs-disk divergence on demand (what the Stop
  gate would block on, without blocking); `kb.mjs health` — the knowledge contract
  over the `digestRequired` namespaces: coverage (`none`, `unverified`), freshness
  (`stale`), grounding (issues), and `verdict: pass | fail` (exit 0 — the verdict is
  the output); `kb.mjs audit` — the quality report: duplicate
  `id`s, ambiguous relations, supersedes findings, broken links, orphan documents, dependency cycles,
  hub documents, stale drafts, content drift; `--json` for machine consumers.
  `kb.mjs delta` — the documents the index does not describe (changed, added, removed) with their live faces, read-only.
- **Config:** `.kbindex.json` at the project root — `roots`, `include`, `exclude`,
  `digestRequired`, `gistMaxChars`, `bodySearch`, `baseBranches`. `exclude` sets privacy: paths enter the index without a body
  (no gist, no anchor, no links, no sections) — for example, client briefs.
  `digestRequired` holds namespaces to the digest contract: every document there must
  be `fresh` with no issues — `health` judges it, the Stop gate asks for it (one
  block: refresh each digest, then rebuild once). `baseBranches` — the branches on
  which the gates enforce a fresh index (empty = every branch).
- **When:** "where is X documented", "find the document about X", "what exists on X",
  "which documents relate to X", "refresh the index", "rebuild the map", "what does
  document X say or know" (a fresh digest answers without the body), "is the
  documentation's knowledge fresh", "which digests are stale".
- **Key rule:** the index is a derivative; the source of truth is the files. No gist →
  add an intro paragraph to the document, not to the index; the plugin's gates (Stop in
  Claude Code and Codex, a settle-time follow-up in pi) do not let a turn finish with a
  stale index — in hosts without a gate, run `build` by hand after editing documentation.

## product-index — the product layer over one product folder

**Why:** real tasks span the repositories of one product; the per-repo kb-indexes and
codemaps cannot answer across their boundaries. The product layer declares the members
in one manifest (`.product/product.json`), stamps their freshness in one catalog
(`members.json` — commit heads and content hashes, never mtime), and fans one search
out over all of them: documents through each member's `.kbindex`, code through each
member's derived `.codemap/index.json`, plus the product's own root documents. Every
hit carries `[name@head · fresh|STALE]` — freshness is never silent. `product init`
orchestrates the onboarding: analyze the root, propose the manifest, one user
question, question-free bootstrap/refresh subagent waves of two, then `product build`.
The Stop gate never blocks — it updates the member stamp silently; a manifest drift
advises. Search never auto-builds; a member without an index is labeled, not fetched.
**Trigger-Phrases:** "product init", "продуктовый поиск", "product search", "which
repositories are in the product", "почему этот путь не находится".

## codestyle — repo conventions as a document

**Why:** the pipeline's executor works with fresh context — a task and a spec; it never
sees the repository, so it has nowhere to take conventions from. The skill extracts
**evidence-backed** conventions from the code and writes `CODESTYLE.md` to the repo root;
consumers (implementation-plan, spec-implementation, spec-review) reference it. The goal is
mimicry: agent code is indistinguishable from developer code.

- **Input → output:** repo code + git history → `CODESTYLE.md` (frontmatter
  `codestyle/generated/base` — a machine-readable freshness anchor).
- **Two modes:** generate — a full analysis (CLAUDE.md/AGENTS.md as normative → linter
  configs → git log → a sample of 15–25 files → rules with evidence → verification against
  a held-out sample); verify — a cheap cross-check against recent commits
  ("24 rules: 22 confirmed, 1 updated, 1 removed").
- **Agent readability (section 10):** the repo's other reader navigates by grep and reads
  in capped chunks — the section records the size/name/comment constraints the repo
  actually meets, measured by `node <skill>/scripts/codestyle.mjs scan` (files, largest,
  oversized, the 500-line threshold); a constraint the numbers break is named as an
  exception, never a rule to pretend.
- **Hard rules:** a rule without `file:line` evidence is not recorded; generate never reads
  the previous document (anti-echo-chamber); linter configs are the primary source, their
  aspects are not paraphrased; a 150-line cap.
- **Freshness:** the codestyle-reminder hook (SessionStart, never blocks) counts code
  commits since `base`; the verdict — `node <skill>/scripts/codestyle.mjs status`.
- **When:** "write down the conventions", "rebuild CODESTYLE", "check convention freshness",
  "codestyle" — or a hook reminder.
- **Key rule:** the document describes how code is *written here*, not how it *should be* —
  it is a derivative of the code; the source of truth is always the code.

## dispatch — which role takes this task

The framework's entry point, carried by every plugin (roles and the full bundle). One
decision comes before any work: which role owns the task — work inside the wrong role
produces the wrong artifacts.

- **Classify:** analyst (understanding, specifying, docs) / dev (making — implement, fix,
  refactor) / qa (proving — review, acceptance, hunting) / outside the framework (ops,
  git chores, chat — just do the work). Announce the verdict, load the role's `role-*`
  entry skill. The role is not installed — name the plugin to install or suggest a
  session with that role; unclear — one short question to the user, not a guess.
- **Switching:** mid-task the work may outgrow the role. Never drift. Ask the user:
  switch here (the behavior changes; on Claude Code/ZCode also update `.spec-gate` to
  `role: <name>`) / a new session with the role / a role subagent (where the host
  supports them) / stay and record the out-of-role part as an artifact for the other
  role. No answer means stay.
- **Enforcement:** on Claude Code and ZCode the skill-gate blocks out-of-role skill
  calls with a pointer here; on pi, Codex CLI, and OpenCode the skill is advisory —
  follow it honestly.

## scouts — subagents under an explicit grant

The framework's subagent protocol, carried by every plugin. Parallel read-only recon
and verification by scout subagents — under a grant the user names: one question asks
permission and the count, and `.spec-gate`'s `scouts: <N>` pin can answer it standing.

- **The grant:** asked once at the first fan-out of a session, it covers every skill
  in it; no answer, a "no", or a host without subagents → the same missions run
  sequentially under the same report contract. The count is the hard budget for
  simultaneous scouts; iteration loops run fresh scouts every round — inherited
  arguments anchor the new eyes.
- **The charter:** one mission per scout with a scope boundary (never "look at the
  repo"), distinct missions by assignment — parallel scouts do not
  self-differentiate. Prompts carry artifact paths, not contents; never pre-judge a
  scout — the mission says what to look for, not what to conclude.
- **The fan-in:** scout reports are hypotheses until re-verified in the main
  context; dedup by scenario, disagreements built out — never voted; a silent scout
  is chased, not assumed empty; critical findings surface immediately.
- **The boundaries:** scouts read — never edit; no recursion (a scout never
  dispatches scouts); one task at a time stays one task at a time, one charter per
  session stays one charter, and already-verified work is never re-verified for
  parallelism's sake.
- **When:** a skill's stage says "dispatch the scouts skill"; the user asks to
  parallelize research.

## bootstrap — set a repository up for the framework

**Why:** the framework reads config files and writes to known directories; a fresh
repository has none of them. The skill surveys what exists, proposes the gap list,
creates and runs the confirmed pieces — and migrates legacy documentation under one
rule: port the content, never rewrite its meaning.

- **Input → output:** a repository → `.spec-gate`, `docs/specs/` + `docs/plans/`,
  `CODESTYLE.md` (the codestyle generate flow, written uncommitted), the kb-index
  build, optionally `docs/decisions/` (skeleton only) and `.suite-gate`.
- **Idempotent and confirmed:** a second run creates nothing; every piece is proposed
  with a one-line why and created only after the user confirms; existing files are
  echoed, never overwritten; no commits — files land in the working tree.
- **Migration rule:** the source is primary until the migration is accepted — content
  moves verbatim (no rephrasing, no invented gaps filled), missing sections become
  `Requires filling in`, one pilot document is reviewed by the user before the batch
  runs. Metadata (id/parent/children) is scaffolding added around the ported content.
- **When:** "set up specialist here", "initialize this repo for the framework",
  onboarding a repository; ends by pointing at `dispatch` for the first real task.

## retro — the environment, not the code

**Why:** the same friction twice is an environment defect, not an agent defect — the
check that would have caught it either does not exist or sits unwired. A retrospective
over real work turns the friction into mechanisms that execute, so the mistake cannot
happen the same way again.

- **Input → output:** a session, a feature run, or a release → a proposal table
  (friction | class | mechanism | what it would have caught) → the user picks → wiring
  lands where it executes + a `docs/specs/YYYY-MM-DD-<topic>-retro.md` report with
  `file:line` on every wired line.
- **Mechanical vs judgement:** a deterministic shape gets a deterministic check —
  build-first, a check the repo runs beats a rule the agent must remember; friction
  needing taste gets a documented convention (CODESTYLE via codestyle). The first
  question before building: does the framework already carry it?
- **The candidates that come first:** unwired checks (present but not connected — a
  linter outside edit-guard, a commented-out `.suite-gate`) and no-ops (instructions
  that change nothing versus the default — settled by comparing behavior, not wording).
  An area with no guardrail at all is itself a candidate: the session's mistake was
  possible because nothing executes there — proposed as wiring even when this session
  got lucky.
- **Boundaries:** the retro proposes and records; the user wires. Relaxing a guard or a
  linter config is outside it (config-guard's block is correct); product code is
  root-cause's.
- **When:** work ends and the user asks what to improve, the same friction costs a
  second session, or a `Recurring:` class returns across reports. Shared: ships in
  every plugin; the next retro re-raises last time's unwired proposals first.

## role-analyst — enter the analyst role

The analyst's entry skill: mission (understanding, written down — a brief, ranked
initiatives and roadmap, a business spec a business person can verify), the working
cycle (project-brief for the entry without code, product-discovery for initiatives
and the roadmap, brainstorm for the spec, system-analysis for the as-is picture,
process-map for evidence-backed process maps, opportunity-scan for improvement
candidates, value-review for the value loop after release, kb-index to navigate,
product-index to federate across the product's repositories), and the role's
principles — no code and no implementation or architecture decisions (system truth is
the architect role's), no invented business numbers, at most 10 questions before the
spec, every criterion EARS-shaped with its `Verify:` and `Must-not:`. Out of role:
system specs and decomposition (architect), writing/fixing code, verdicts, bug
hunting — use the dispatch switching protocol. On hosts with the skill-gate,
activation offers to pin `role: analyst` in `.spec-gate`.

## role-architect — enter the architect role

The architect's entry skill: mission (system truth, written down — repositories,
contracts, blast radius; decisions that outlive the feature), the working cycle
(system-thinking for the implementation spec, decompositor for the repo specs, adr for
the decision corpus, arch-review for conformance), and the role's principles — the
authority ladder made explicit (the business spec binds the architect; the system and
repo specs bind dev; the plan is its argument), no code, architecture changes always
explicit with at least two real approaches compared, invariants written as numbered
MUST/NEVER, rulings graded not absorbed. Out of role: business intent (analyst), code
(dev), quality verdicts and acceptance (qa) — the dispatch protocol. Activation offers
`role: architect` in `.spec-gate`.

## role-dev — enter the developer role

The developer's entry skill: mission (working code that does exactly what the spec says,
proven by tests that fail without it), the working cycle (implementation-plan →
spec-implementation; `lazy` always on; `codestyle` first in an unfamiliar repo;
`root-cause` for bugs; `refactor` for standalone structure work), and the principles — spec > test > code, tests first, vertical
slices, one task = one commit, the smallest change that fully satisfies the spec, a bug
fixed once at the cause behind a red-then-green test, quality guards are load-bearing
(never remove or weaken a test/hook/lint gate to make work pass — that is a change
needing explicit justification). The handoff to qa carries the
touched-surface map (what the change reaches beyond the diff, where regression risk
sits). The self-review pass is part of
the work; the acceptance verdict is qa's. Out of role: specs, verdicts, reviews — the
dispatch protocol. Activation offers `role: dev` in `.spec-gate`.

## role-writer — enter the writer role

The writer's entry skill: mission (the truthful as-built record — what the
implementation delivered, which behaviors are exercised, documentation true to the
code), the working cycle (delivery-report over the delivered range, tc-from-code into
the cases artifact, tech-writer for the audit and the manual, docs-sanity for corpus
sweeps, trace-audit for the pipeline's own artifacts), and the principles — facts not
impressions (every claim carries its file or commit), the writer reports and proposes
while the user approves, the record precedes the judgment (spec-review §4 audits the
delivery report; the writer never accepts its own work). Out of role: business intent
(analyst), system truth and decisions (architect), code (dev), verdicts and acceptance
(qa) — the dispatch protocol. Activation offers `role: writer` in `.spec-gate`.

## role-qa — enter the QA role

The reviewer's entry skill: mission (a verdict the reader trusts without re-running the
work — every claim with evidence), the working cycle (spec-review criterion by
criterion; stand-acceptance for the locally unverifiable; code-review / bug-hunt on
demand; best in a fresh session), and the principles — a verdict without evidence is an
opinion; passed / failed / unverifiable-with-reason, never "mostly passes"; review from
artifacts, never from the authoring session's transcript (subagents get the artifacts,
not the conversation); adversarial
by default; critical findings reported immediately; the reviewer does not fix — and
does not design the fix either (a direction is a hint, not an imposed solution) — findings
and failed criteria are handoff artifacts for dev (`root-cause`) and the analyst
(amendments). Activation offers `role: qa` in `.spec-gate`.

## Fast lane — SDD for small tasks

**Why:** the full pipeline pays off on a feature; on a spot fix it is friction, and the
team starts silently bypassing it. Fast lane fixes the short path as a mode with
invariants: SDD documentation even for a small task, but one artifact instead of four.

- **Entry criteria (objective):** one repo, ≤5 files, 1–3 acceptance criteria, no
  cross-repo contracts, migrations, or rollout order. Any "no" or doubt — the full pipeline.
- **Flow:** a mini-spec (what and why + 1–3 verifiable criteria, sourced from the request)
  in the header of a one-task plan `docs/plans/YYYY-MM-DD-<topic>-quick.md` →
  spec-implementation: one task, tests-first, one commit, `- Done:` → spec-review deferred
  and batched (before merge or weekly; unverifiable → stand-acceptance as usual).
- **Invariants (never cut):** tests-first for behavior changes, closure with `- Done:`,
  the deviation protocol (ruling / amendment / intent), a 1–2 line report, evidence in
  review.
- **Forbidden in fast lane:** cross-repo work, contract behavior, security-sensitive code,
  destructive operations, data migrations. **Two-strike rule:** an edit required an
  amendment or touched a contract — the next change in that area goes through the full
  pipeline.
- **The `fast` profile (`.spec-gate`):** fast lane is the project default; brainstorm /
  system-thinking / decompositor — only on the user's explicit request: plan-context reports
  the profile at session start, skill-gate in Claude Code blocks autonomous runs
  (in pi — orientation only, no blocking). The profile changes the default, not the
  permission.
- **When:** "do it quickly", "a small fix" — or the project profile.

---

## qa-analyze-test-run — test run → metrics, root clusters, evidence grades

**Why:** a run lands as a pile of reds — without clustering by root cause and grading the evidence, fixes chase symptoms and the same failure returns.

- **Input → output:** junit/runner output → `docs/qa/runs/YYYY-MM-DD-<label>-analysis.md` plus cluster placements.

- **Method:** clusters by root (not by error text), the proof grade (confirmed ≥3 independent sources / unconfirmed 2 / suspicion 1), ACH when the root type is contested, the quarantine thresholds, run suitability by the project's skip classes.

- **When:** "analyze this run", "triage the run".

- **Not for:** one failure vs requirements — `qa-failure-triage`; incoming defect reports — `defect-triage`.

## qa-test-run-triage — the post-analysis placement orchestrator

**Why:** an analysis without placement decays — the report says what broke, nothing owns the follow-up, and the same root reappears next run.

- **Input → output:** a run analysis report → placed cluster cards, questions, bug tickets, updated summaries.

- **Method:** every outcome class routed — real reds to clusters, requirements roots to questions, mature defects to tickets; placements happen in the same session.

- **When:** after `qa-analyze-test-run`, "update the triage".

- **Not for:** the analysis itself — `qa-analyze-test-run`.

## qa-fail-cluster — one cluster = one root = one decision

**Why:** several failing tests usually share one cause — a card per test breeds duplicate work, a card per root makes one fix close them all.

- **Input → output:** a cluster from a run analysis → `docs/qa/clusters/C<N>.md` with status, work items, history.

- **Method:** three reader layers (human summary first, then technical evidence, then working state), the status model, closure only on a sustained zero-fail verify run.

- **When:** a new cluster from an analysis; "work cluster C3".

- **Not for:** asking the requirement owner — `qa-requirement-questions`; a tracker ticket — `qa-bug-ticket-creator`.

## qa-failure-triage — one failure vs requirements — the owner-question gate

**Why:** the costliest triage mistake is filing automation noise as requirements questions (and the reverse) — the gate, the three-layer comparison and the proof grade keep the question legitimate.

- **Input → output:** one failed test or one product-vs-spec mismatch → the verdict, the A/B (or orphan) decision framing, the cluster status axes.

- **Method:** the BA gate, requirement/test/fact layers with a by-file citation, the goal-impact axis (blocking / deferral-candidate / not-applicable), closed-question discipline with a rebuttal line.

- **When:** a single failure needs a verdict; "is this a requirements defect?".

- **Not for:** run-wide analysis — `qa-analyze-test-run`.

## qa-requirement-questions — the question lifecycle to the requirement owner

**Why:** a requirement root dies without a provable decision — one closed question per file, a dated answer protocol, the registry, and the unblock keep the decision auditable.

- **Input → output:** a gated cluster root → question files + `open-questions.md` rows; the owner's decisions → dated answer protocols, closed rows, unblocked work items.

- **Method:** the forwardable closed question (A/B or in/later/archive) with consequences and QA's proposal; only the requirement owner authorizes an answer; the B-variant gates any product or test rewrite.

- **When:** the `qa-failure-triage` gate passed; "draft the question", "the analyst answered".

- **Not for:** automation/seed/environment roots — QA's own work items; a green test run never settles a question.

## qa-review-tc — the test-case review — self-check, then a fresh-context reviewer

**Why:** review cycles burn on blockers a self-check catches, and the author re-reads their own blind spots — two phases in one lifecycle, the second from a fresh context.

- **Input → output:** a test case → a chat-only self-check report, then a reviewer report (blockers / warnings / suggestions + the verdict); no files changed.

- **Method:** traceability per `sh-traceability` (ac matches the parent), positive+negative coverage per AC, scenario quality; the second phase adds the contradiction cross-check and the creator/reviewer separation.

- **When:** "check this TC", "review this TC as a reviewer".

- **Not for:** specs — `spec-review`; product code — `code-review`; test code — `qa-test-reviewer`.

## sh-traceability — the shared traceability model — parent, DoR, RTM statuses

**Why:** every role chains requirements to tests differently and the chains rot — one model (the parent field, the DoR gate, four RTM statuses) keeps them comparable.

- **Input → output:** requirement/spec/test-case documents → traced chains and RTM statuses (verified / proposed / stale / rejected).

- **Method:** the REQ→SPEC→TC→tests canon with optional levels, `parent` as the only upstream field, the tracker-based DoR gate, the `no_spec` tag as navigation.

- **When:** building or maintaining traceability links, any role.

- **Not for:** auditing an existing chain — `trace-audit`.

## sh-tracker — tracker discipline — free read, write only on explicit command

**Why:** an agent that files tickets on its own judgment floods the tracker — read is always safe, every write needs the user's explicit command.

- **Input → output:** tracker MCP/API reads → information; explicit commands → create/update/comment/transition with reported results.

- **Method:** the instance profile comes from the user (never guessed IDs), duplicate search before create, post-mutation reporting, the same rule for commits and pushes.

- **When:** any session touch of a project tracker.

- **Not for:** the bug-ticket content itself — `qa-bug-ticket-creator`.

## qa-pytest-writer — pytest unit and integration tests for Python

**Why:** converting test cases to code by hand drifts from the AC — the writer works from the case spec with the framework's patterns built in.

- **Input → output:** test-case specifications or code → pytest code (fixtures, parametrize, markers, conftest).

- **Method:** case-driven generation, marker/conftest conventions, parametrization over copy-paste.

- **When:** Python test code is wanted.

- **Not for:** browser E2E — `qa-playwright-py-writer`.

## qa-playwright-py-writer — Playwright E2E tests for Python

**Why:** E2E code from vague steps is flaky by construction — POM, stable locators and auto-wait patterns are the writer's defaults, not afterthoughts.

- **Input → output:** test cases or a live record session → Playwright Python E2E code with POM and pytest-playwright wiring.

- **Method:** Generate Mode from cases; optional Record Mode through the Playwright MCP (Generate needs no MCP).

- **When:** browser E2E automation for Python is wanted.

- **Not for:** unit/integration layers — `qa-pytest-writer`.

## qa-nfr-test-writer — NFR test code — security (OWASP/WSTG, ZAP) and accessibility (WCAG, axe-core)

**Why:** security and accessibility coverage share one workflow — read the qa-nfr-analyst criteria, map the domain IDs, generate the scripts — and one writer keeps that skeleton from forking.

- **Input → output:** NFR criteria → security scripts + ZAP config + a vulnerability report; accessibility scripts + audit reports + the WCAG compliance matrix.

- **Method:** the shared five-step workflow; the OWASP Top 10 table with tools; the axe-core/Pa11y/Lighthouse integrations; domain references (owasp-top10, zap-config, wcag-tests, axe-core-patterns, the two best-practices files).

- **When:** security or accessibility test coverage is wanted.

- **Not for:** hunting exploitable holes in shipped code — `bug-hunt`; the quality-attribute analysis itself — `qa-nfr-analyst`.

## qa-visual-regression-writer — visual regression tests — screenshots and baselines

**Why:** layout drift ships silently — baseline comparison catches what assertions do not.

- **Input → output:** pages → visual regression tests (Playwright screenshots, Percy, BackstopJS) with baseline management.

- **When:** screenshot/layout-drift coverage is wanted.

- **Not for:** functional E2E flows — `qa-playwright-py-writer`.

## qa-manual-test-designer — manual test cases and exploratory charters

**Why:** manual coverage by intuition misses classes — specification-based techniques and risk prioritization make the case set defensible.

- **Input → output:** a requirement/spec → manual cases and exploratory charters (`references/test-design-techniques.md` holds the technique catalog).

- **Method:** equivalence/boundary/decision-table/state-transition selection by input shape, likelihood × impact ranking, persona lenses, charters as bounded missions.

- **When:** manual cases or charters are wanted.

- **Not for:** executable automated coverage — `test-design`.

## qa-testcase-from-ui — test cases from screenshots, mockups, Figma

**Why:** when UI artifacts are the only source, cases get invented ad hoc — vision analysis derives scenarios from what the interface actually offers.

- **Input → output:** screenshots/mockups/Figma exports → structured test cases (interactive elements, scenarios).

- **When:** UI artifacts are the only source available.

- **Not for:** generating test code — hand off to `qa-playwright-py-writer`.

## qa-browser-data-collector — explore a live app through the Playwright MCP

**Why:** designing cases against an unexplored app guesses — the collector captures structure, forms, validation and flows as a UI spec first.

- **Input → output:** a live URL → a structured UI spec (pages, fields, endpoints, flows) feeding the case designers and code writers.

- **Method:** autonomous exploration, accessibility snapshots, network capture; requires the Playwright MCP.

- **When:** a live app must be explored before cases can be written.

- **Not for:** running tests or mutating application data.

## qa-verify-requirements — static verification of a requirements package

**Why:** untestable requirements surface as test noise late — the static pass finds ambiguity, gaps, contradictions and missing traceability before any test is designed.

- **Input → output:** a requirements package (BR/spec/external document) → the findings table with mandatory source citations + ready-for-test-design verdict.

- **Method:** the defect types (ambiguity, incompleteness, inconsistency, untestable, missing trace), the reader checklist, the sufficiency pass, append-only rule for customer-exported sources.

- **When:** requirements arrive and tests must be designed against them.

- **Not for:** reviewing a test case — `qa-review-tc`; criterion verdicts on an implementation — `spec-review`; live-stand acceptance — `stand-acceptance`; authoring requirements — the analyst role.

## qa-test-reviewer — code review for test code — with the merge verdict

**Why:** test code rots faster than product code and nobody reviews it — the anti-pattern catalog and the hygiene pass keep the suite trustworthy.

- **Input → output:** test files → a review report (smells, severities, before/after fixes) + the ready-for-merge verdict.

- **Method:** structure, assertion quality, TC/AC correspondence, stability, the code-hygiene compact check (principles, secrets, linter, traceability markers).

- **When:** test code needs a review.

- **Not for:** product code — `code-review`.

## qa-data-factory — realistic test data — fixtures, factories, faker seeds

**Why:** hand-made test data hides edge shapes — factories and seeded generators make data consistent and reproducible.

- **Input → output:** data requirements → fixtures, factory classes, seed scripts, cleanup utilities.

- **When:** test data must be produced or refreshed.

- **Not for:** generating the tests themselves — the writer skills.

## qa-diagram-generator — Mermaid diagrams of 14 types — standalone or embedded

**Why:** every skill redrawing diagram conventions produces inconsistent art — one service owns the patterns, others reference its files.

- **Input → output:** a described structure → a Mermaid diagram (sequence, state, flowchart, and more).

- **When:** a diagram is wanted — standalone or embedded by another skill.

- **Not for:** interpreting what the diagram means — the calling skill's job.

## qa-flaky-detector — flaky tests from CI history — four patterns

**Why:** flakiness judged from one run guesses — the four-pattern classification (race, shared state, time dependence, external deps) over run history names it.

- **Input → output:** CI history and execution data → flaky test list with pattern class and suggested fixes.

- **When:** instability is suspected or the quarantine share grows.

- **Not for:** the quarantine thresholds themselves — `qa-analyze-test-run`.

## qa-test-healer — self-healing automation — run, debug, fix or fixme

**Why:** broken automation rots unattended — the healer reproduces the failure, fixes selectors/assertions/waits, and marks the unfixable with an explanation.

- **Input → output:** failing automation → fixed tests or honest `test.fixme()` markers.

- **Method:** MCP debugging with a terminal fallback; never "fix" the product to make a test pass.

- **When:** automation code is failing for tool reasons.

- **Not for:** product bugs — the triage family; refactors — `refactor`.

## qa-plan-creator — QA plans of ten types

**Why:** a plan template invented per request drifts — the generator covers test, sprint, regression, release, UAT, performance, migration, onboarding and custom plans.

- **Input → output:** the context and scope → a plan document of the chosen type.

- **When:** a plan document is wanted.

- **Not for:** executable case design — `test-design`; implementation planning — `implementation-plan`.

## qa-environment-checker — environment readiness before a run

**Why:** a suite run against a half-alive environment produces noise triage — check services, accounts, configs and tools first.

- **Input → output:** the environment definition → a readiness verdict with gaps.

- **When:** before a run or a suite on a new or long-idle environment.

- **Not for:** bringing the environment up — the project's own tooling.

## qa-bug-ticket-creator — bug tickets from test failures — file first, tracker on command

**Why:** a raw traceback is not a ticket — expected/actual, reproduction, evidence and severity make the defect actionable for dev.

- **Input → output:** a failure → a structured ticket file; the tracker/GitHub issue only on the user's explicit command (duplicate detection included).

- **When:** a defect matures into a ticket.

- **Not for:** the cluster card — `qa-fail-cluster`; tracker discipline — `sh-tracker`.

## qa-changelog-analyzer — which tests a change needs — from the git diff

**Why:** regression scope chosen by memory misses files — the diff and history map the change to add/update/run recommendations.

- **Input → output:** a commit range → add/update/run suggestions with a must-run list.

- **When:** a change needs a regression-scope recommendation.

- **Not for:** filing the follow-ups — route them through `qa-test-run-triage`.

## qa-api-contract-curator — OpenAPI contracts — formalize, validate, breaking changes

**Why:** an informal API contract breaks clients silently — the curator turns endpoints, swagger, traffic or interviews into one validated, versioned OAS.

- **Input → output:** endpoint sources → an OpenAPI 3.x spec, examples, versioning rules, a breaking-change report.

- **When:** an API contract must be formalized, validated, or versioned.

- **Not for:** the project's own spec-authoring process — follow it; API test code — the writer skills.

## qa-nfr-analyst — NFR criteria per ISO/IEC 25010 — measurable, testable

**Why:** "fast" and "secure" are not testable — the 25010 characteristics turn expectations into criteria with measurement methods and thresholds.

- **Input → output:** stakeholder expectations → an NFR specification (criteria, measurement, targets, environment), WCAG and OWASP-WSTG baselines, SLA templates.

- **When:** non-functional quality characteristics need testable criteria.

- **Not for:** inventing requirements — gaps become questions to the owner; running the load tests or scans.
