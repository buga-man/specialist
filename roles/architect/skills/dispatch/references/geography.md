# The artifact geography

The relay has a fixed geography — artifacts land here; every role reads the same map.
The single source for these path templates is `skills/dispatch/scripts/artifacts.mjs`;
the legacy flat layout stays readable until a repository migrates chain by chain.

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

Split rule from `spec-review`: chain-scoped QA reports (gaps, triage) live in
`docs/chains/<slug>/reports/`; cross-feature QA streams stay under `docs/qa/` — runs
in `runs/`, cards in `clusters/`, questions in `questions/`.
Layout overrides are asked once and recorded in the session report (CODESTYLE §13).
