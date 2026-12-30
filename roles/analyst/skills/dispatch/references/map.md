# Dispatch pipeline map

Classify the task, then choose the pack and stage skill. Roles are visibility packs,
not runtime entry skills. The detailed artifact geography is in
[geography.md](geography.md).

## Stage pipeline

| Pack | Stage skills and handoff |
|---|---|
| analyst | `discovery` (brief mode) → brief; `intake` → requirement matrix and research synthesis; `discovery` (initiatives mode) → ranked initiatives; `brainstorm` → business spec; `system-analysis` → as-is picture/process map; `readiness-check` → readiness/sign-off; `decision-record` (product mode) → decisions; `product-glossary` → glossary; `value-review` → value/portfolio review; `business-reports` → launch, business case, status; `kb-index` → documentation map; `product-index` → product federation |
| architect | `system-thinking` → system spec; `arch-prototyping` → measured prototype verdict; `decompositor` → repository specs; `decision-record` (technical mode) → decision corpus; `arch-review` → design-conformance findings |
| dev | `implementation-plan` → task plan; `change-impact` → blast radius; `spec-implementation` → code; `codestyle` → conventions; `root-cause` → bug fix; `refactor` → behavior-preserving structure |
| writer | `delivery-report` → as-built report and cases; `docs-audit` → spec audit/user manual, corpus sanity, traceability audit |
| qa | `test-design` → analysis/cases/manual, QA plans/diagrams; `spec-review` → acceptance and live-stand acceptance; `review-code` / `review-code (hunt mode)` → quality/security findings; `triage` → defects, runs, failures; the QA toolkit → test assets |
| shared | `dispatch` → routing; `bootstrap` → repository setup; `scouts` → read-only fan-out; `retro` → environment improvement; `sh-contracts` → traceability/tracker/verdict contracts; `kb-index` → documentation index; `test-design` → cases artifact |

## Relay artifacts

| Transition | Artifact |
|---|---|
| analyst → architect | business spec and, for small tasks, the mini-spec |
| analyst → qa | approved business spec for static probing |
| analyst → writer | approved spec plus system/repository specs when they exist |
| `discovery` (brief mode) → `discovery` (initiatives mode) | `docs/product/brief.md` with problem, audience, goals, metrics and constraints |
| `discovery` (initiatives mode) → `brainstorm` | selected initiative and roadmap entry |
| `value-review` → `discovery` (initiatives mode) | metric verdicts and next-discovery findings |
| `intake` → `brainstorm` | requirement matrix and research synthesis |
| architect → dev | system spec, repository specs and decision corpus when present |
| architect → qa | Review focus: failure modes the specs imply but no task tests |
| dev → architect | ruling candidates for forks the plan did not decide |
| dev → writer | delivered range and executor report |
| writer → qa | delivery report for the spec audit |
| qa → writer | the accepted range and its verdict — the trigger for the delivery report |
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
