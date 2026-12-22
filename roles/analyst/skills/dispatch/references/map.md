# Dispatch pipeline map

Classify the task, then choose the pack and stage skill. Roles are visibility packs,
not runtime entry skills. The detailed artifact geography is in
[geography.md](geography.md).

## Stage pipeline

| Pack | Stage skills and handoff |
|---|---|
| analyst | `project-brief` → brief; `requirements-intake` → requirement matrix; `product-discovery` → ranked initiatives; `brainstorm` → business spec; `system-analysis` → as-is picture/process map; `research-synthesis` → research synthesis; `readiness-check` → readiness/sign-off; `decision-log` → decisions; `product-glossary` → glossary; `value-review` → value/portfolio review; `launch-plan` → launch; `business-case` → business case; `stakeholder-update` → status; `kb-index` → documentation map; `product-index` → product federation |
| architect | `system-thinking` → system spec; `arch-prototyping` → measured prototype verdict; `decompositor` → repository specs; `adr` → decision corpus; `arch-review` → design-conformance findings |
| dev | `implementation-plan` → task plan; `change-impact` → blast radius; `spec-implementation` → code; `codestyle` → conventions; `lazy` → minimal-change overlay; `root-cause` → bug fix; `refactor` → behavior-preserving structure |
| writer | `delivery-report` → as-built report and cases; `tech-writer` → spec audit/user manual; `docs-sanity` → corpus sanity; `trace-audit` → traceability audit |
| qa | `test-analysis` → spec gaps; `test-design` → cases/QA plans/diagrams; `spec-review` → acceptance; `stand-acceptance` → live stand; `code-review` / `bug-hunt` → quality/security findings; `defect-triage` and the QA toolkit → triage and test assets |
| shared | `dispatch` → routing; `bootstrap` → repository setup; `scouts` → read-only fan-out; `retro` → environment improvement; `sh-contracts` → traceability/tracker/verdict contracts; `sh-traceability` and `sh-tracker` → source models until their retirement; `kb-index` → documentation index; `test-design` → cases artifact |

## Relay artifacts

| Transition | Artifact |
|---|---|
| analyst → architect | business spec and, for small tasks, the mini-spec |
| analyst → qa | approved business spec for static probing |
| analyst → writer | approved spec plus system/repository specs when they exist |
| project-brief → product-discovery | `docs/product/brief.md` with problem, audience, goals, metrics and constraints |
| product-discovery → brainstorm | selected initiative and roadmap entry |
| value-review → product-discovery | metric verdicts and next-discovery findings |
| requirements-intake / research-synthesis → brainstorm | requirement matrix and research synthesis |
| architect → dev | system spec, repository specs and decision corpus when present |
| architect → qa | Review focus: failure modes the specs imply but no task tests |
| dev → architect | ruling candidates for forks the plan did not decide |
| dev → writer | delivered range and executor report |
| writer → qa | delivery report for the spec audit |
| qa → dev | findings with trigger scenarios and affected cases |
| any → user | decisions only a human makes: changed intent, risk and scope |

## Context boundaries

At a phase boundary choose, in order: continue with the phase's primary source; clear
or start a new session with specs and plans carrying state; delegate a fresh role/pack
subagent with artifacts; or compact with an explicit instruction. Adjacent phases stay
in one context where their handoff artifacts are the primary source.

## Switching and fan-out

Switch packs only with the user's explicit consent; otherwise stay and record the
hand-off artifact. Independent read-only recon uses `scouts` under its explicit-grant
protocol, and every scout starts with a fresh context.
