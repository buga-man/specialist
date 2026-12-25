# Changelog

Release history of the specialist corpus, newest first. Versions and dates come from the git tags (`v0.X.Y`). The recent releases are detailed; every older release is condensed to one line.

## [0.67.0] — 2026-12-25

- **The knowledge graph.** `kb-weave` joins the corpus as a new skill: a wave is a unit — the ledger carries it, `plan` batches documents by directory affinity, `apply` writes typed edges with one-line reasons and evidence references into each document's marked `## Related` block, `verify` reports the wave's own network, precision and cost. `kb-index` carries those typed edges in its graph (shape 10) and adds the entity map, the lint rules, the suggester and the exported knowledge map; `plan-context` puts the graph rule on the session's read path, and the `AGENTS.md` managed block carries it into a repository that consents.
- **The second review's fixes.** The branch review of 2026-12-25 is closed in this release: the planner's thresholds reach the planner, the index keeps no file reference, the managed block refuses a symlink and writes a pointer for `CLAUDE.md`, the wave's own accounting counts reciprocal edges, and the derived artifacts are regenerated with the code.
- **The performance layer.** The optimizer core, the monitor and the init/config CLIs land beside it, committed as they stood in the working tree; their own gate gaps are closed in the same branch.

## [0.66.1] — 2026-12-23

- **OMP tracker agent profiles.** Add abstract tracker-scout and tracker-op profiles that preload `sh-contracts` (tracker mode), suppress inherited skills, MCP and memory, and bind to a project tracker MCP through `task.agentMcp`; the tracker contract gains the delegation and project-profile sections, and `docs/installation.md` documents the binding.

## [0.66.0] — 2026-12-22

- **Skills consolidation.** Add `sh-contracts` as the shared traceability and tracker contract owner; the corpus now has 35 skills after the five role-entry skills and their OMP commands were retired, the sh-tracker / sh-traceability skills were folded into `sh-contracts`, `lazy` was folded into `spec-implementation`, and test-analysis / qa-manual-test-designer were folded into `test-design`, and qa-test-writer / qa-test-healer were folded into `test-code`, and defect-triage / qa-analyze-test-run / qa-failure-triage were folded into `triage`, and the code-review / bug-hunt skills were folded into `review-code`, and tech-writer / docs-sanity / trace-audit were folded into `docs-audit`, requirements-intake / research-synthesis were folded into `intake`, project-brief / product-discovery were folded into `discovery`, and adr / decision-log were folded into `decision-record`, and stand-acceptance was folded into `spec-review`; `business-reports` was added as the combined launch / business-case / stakeholder-update skill, and those three sources were retired; qa-api-contract-curator moved into the architect pack as `api-contracts`. Descriptions are capped at 300 characters (the gate tightened from 512).

- **Hardening audit findings.** Guard cores tighten across the board: `bash-policy` no longer auto-approves any command containing a `$` expansion (`$HOME`, `$VAR`, a literal quoted `$` — all read as no decision); the shared git parser unwraps `env` wrappers so `env FOO=1 git push` is blocked by `mutation-guard` and seen by `secrets-guard`/`git-watch`; `mutation-guard` blocks `git checkout` of a path-like operand or with `-f`/`--force`, plus the history-rewrite shapes `git filter-branch`, `git update-ref -d`, `git reflog expire --expire=now` and `git gc --prune=now`. Known false positives: branch names such as `feature/x` and tags such as `v1.2` are blocked by the checkout heuristic; extensionless root files such as `Makefile` stay allowed (documented limitation).
- **Process gates.** `skill-gate`'s `fast` profile blocks all six pipeline stage skills; `bootstrap` proposes `mutation-guard: on` for a new project; this repository commits its own `.spec-gate` (`mode: soft`, `mutation-guard: on`); compliance gains the first-entry CHANGELOG gate (with the `0.65.0` entry corrected in place; its historical count remains in that release entry), the validator-presence gate with `scripts/validator-exemptions.mjs`, and a description cap (13 descriptions trimmed at the time; the cap was tightened from 512 to 300 characters in the consolidation above). `npm test` gains a `scripts/check-syntax.mjs` pass over every tracked `.mjs` outside `roles/`.
- **Structural validators.** Every skill that produces a fixed-structure artifact now ships a checker (24 wrapper files across the 23 in-scope skills over the shared report core in review-code, with tests and a handoff line in each skill); `check-openapi.mjs` validates OpenAPI 3.x in JSON and YAML, and `check-case.mjs` validates test cases and exploratory charters by H1. `copy-skills.sh` gains automated tests (role selection, unknown role, no-overwrite on EOF).
- **Migration note.** Commands containing `$` expansions are no longer auto-approved; `env`-wrapped git mutations (`env FOO=1 git push`), `git checkout <path>` / `-f`, and the four history-rewrite shapes are now blocked by `mutation-guard`. The `0.65.0` CHANGELOG entry was corrected in place (four merged-away skill names replaced; the historical count is recorded in the `0.65.0` entry). Live-host behavior was not exercised in this release; the manual seven-host validation procedure is recorded in `docs/chains/2026-12-21-hardening-audit-findings/reports/live-host-validation.md`.

## [0.65.0] — 2026-12-15

- **The business layer — new analyst skills (56 total).** The analyst role now covers the product path around the spec. Before the spec: `project-brief` (an idea to `docs/product/brief.md` and a docs-only workspace without a repository), `requirements-intake` (external documents to a traceable requirements matrix), `product-discovery` (business goal to up to seven ranked initiatives, the roadmap, and the opportunity scan), `system-analysis` (the as-is picture and evidence-backed business-process map from code and specs), `research-synthesis` (research evidence and journey maps), `value-review` (the post-release value loop, the portfolio review, and the measurement calendar), `decision-log`, `product-glossary`, `readiness-check` (UAT and business sign-off), `launch-plan`, `business-case`, and `stakeholder-update`. Each ships its checker under `skills/<name>/scripts/` (Node 18+, no dependencies, uniform 0/1/2 exit codes) and writes under `docs/product/` at the product root. `brainstorm` gains two quality checks — `check-ambiguity.mjs` for vague acceptance-criteria wording and `check-value.mjs` for the value hypothesis, cost of inaction, alternatives and metric owner/source — plus the NFR coverage checklist. `dispatch`, `role-analyst`, the roles mirrors, the catalog and the docs parity were updated; new guides: `docs/business-layer.md`, `docs/guides/pm-ba-start.md`, `docs/guides/analyst-toolkit.md`, `docs/guides/launch-and-portfolio.md`, `docs/guides/business-case-and-signoff.md`, and examples.
- **MiniMax Code joins as the seventh host.** A native manifest `.minimax-plugin/plugin.json` (with `icon.png` / `icon-dark.png`) registers the 56 skills and a MiniMax hook manifest `hooks/hooks-minimax.json`; thirteen thin `*-minimax.mjs` adapters normalize native tool payloads and reuse the existing Claude hook cores through `hooks/lib/minimax-kit.mjs` (the host caps handlers at 10 s, so `suite-gate` is the one documented absence and long guards fail open). `scripts/install-minimax.mjs` assembles a clean package — MiniMax manifest, hooks, skills without tests, and no root `plugin.json` — into `<dataDir>/plugins/specialist` (data dir from `MINIMAX_DATA_DIR`, `MAVIS_DATA_DIR`, or `~/.minimax`), builds skills-only role packages, supports `--uninstall`, and `scripts/copy-skills.sh` gains a `minimax` target. Documentation, hook/manifest tests, installer tests, `scripts/version.mjs` (six manifests), and compliance parity include the new host; 1070 tests.

## [0.64.0] — 2026-12-13

- The kb-index gates learn the branch they live on. A project may name its base branches (`baseBranches` in `.kbindex.json`); on any other branch the Stop gate and the git-watch index signal stay silent — the index is the base corpus's map, and rebuilding it after every edit of a branch that may never land is noise. On a base branch, and in every project that does not configure `baseBranches`, everything behaves exactly as before, byte for byte. The fail-safe is unchanged: no configuration, no git or a detached HEAD keeps the enforcement — silence is never the answer to a question we could not ask.
- Two things replace the gate on a non-base branch. Every `kb.mjs search` prints a stamp when the index lags the files (`index: 1 changed, 0 added, 0 removed since the last build — these hits may lag the files; kb.mjs delta lists them`), and `search --json` carries the counts in one additive `stale` field. The new `kb.mjs delta` command lists exactly the documents the index does not describe — changed, added, removed — each with its live face read from the file, not from the index; it is deterministic, writes nothing and decides nothing about relevance.
- The divergence probe exists once. `indexStaleness` moved out of the hook core into `skills/kb-index/scripts/lib/kb-staleness.mjs` (`indexDivergence`); the Stop gates, git-watch, `kb.mjs status`, `kb.mjs delta` and the search stamp now share one implementation instead of four copies of the same comparison. The re-export keeps every adapter's import working, and an identity test guards it.
- The stamp costs about 50 ms per search: `kb.mjs search "kb-index"` on this repository's 447 documents measures a 317 ms median against the 267 ms baseline without it. The full probe runs every time — a cheaper one (stat only) would print a false "fresh" exactly in the common case, an uncommitted document.

## [0.63.1] — 2026-12-11

- Two product-CLI bugs, both reported from a live session and reproduced before the fix. `product search/status/build` without `--project` stayed at the cwd, so a member directory died with "no product.json above <member> — run product scan first" although the manifest sat above: the root is now found by walking up (`walkUp`, already exported and used by the hooks, finally wired into `main()`); an explicit `--project` is still taken as-is. And the text-mode search printed the anchor object raw — every docs hit ended in `[object Object]` — it now renders `§heading:line`, the shape `kb.mjs` uses; `--json` was never affected. Two regression tests, mirrors synced.

## [0.63.0] — 2026-12-11

- The plugin review of 2026-12-11 (`docs/reviews/2026-12-11-plugin-review.md`) is worked through in full: 25 findings — 4 blockers, 16 worth fixing, 5 notes — with the plan's T1–T11 tasks. 949 tests; the role mirrors are tested at their source (the argumentless `node --test` used to run every mirrored test twice).
- **The secret boundary closes on both holes.** The legacy OpenAI key pattern was a dead literal (`sk-None-`) — the real format is `sk-` + 48 characters, and the test pinned the dead one; a short `sk-abc` is no longer a definite finding. And `git push <ref>` scanned `@{upstream}..HEAD` instead of the published ref: the pushed range now comes from the push arguments (`git log -p <ref> --not --remotes=<remote>`; a deletion publishes nothing and asks git nothing), while a bare `git push` keeps the old path.
- **spec-gate no longer opens silently on a decorated marker.** `- **Files:**` (and `*Files:*`, `__Files:__`, `- **Files**:`) is recognized, so the scope is read instead of the gate allowing every file; a line that still does not parse blocks with an explanation of the format. Edit-guard's change notes count the changed lines only — the context lines of a patch no longer read as changes — and a relative path with `..` inside is resolved against the project directory, so `src/../../etc/x.ts` is outside the project like its absolute spelling.
- **The repository stopped ignoring itself on Windows.** A CRLF `.gitignore` — what `core.autocrlf=true` writes — turns the blank line into an empty pattern, and an empty pattern matches every directory: `git check-ignore -- skills/new-skill/` answered "ignored". `.gitattributes` now pins `.gitignore` to LF, the working copy is LF, and a new probe (`node scripts/release-check.mjs ignore`) asks git about a fresh directory — the CI Windows job reproduces the CRLF checkout and fails on the defect.
- **The build tooling answers to its name and its map.** The roles CLI no longer goes silent when the path's case differs; `copy-skills.sh` copies the role's skills (an empty list is an error, not a silent success); the version bump is atomic — nothing is written unless every manifest carries the old version — and a downgrade is refused; the WIP guard watches `skills`, `scripts/roles.mjs` and `package.json`, not only the skills; the marketplace is inside the gates (one entry per role, every source exists, every description equals the map).
- **The role plugins are self-contained.** The 28 dangling pointers to `references/report-contract.md` resolve (the owner form, or the skill's own copy), the two cross-role CLI calls name their owner, and the gates watch for both classes — a plugin that points at a file it does not ship is a finding.
- **The TS layer is tested.** Host detection, the settle fuses and the git-watch signal collection moved into pure cores under `hooks/lib/` — one probe set for the omp detection, so the two extensions cannot disagree again — and the pi git-watch collects every signal instead of the first. `check-extensions` bans the duplication from returning.
- **The corpus hygiene passes.** The six skill CLIs print through `Buffer.from` (not `console.log`), the build-manual exit-code map is 0/2/1, three scripts without tests get them, the three skills at the budget edge get ≥15% headroom (their detail moves into `references/`), and the four colliding trigger pairs name each other in the negative space of their descriptions — the cluster placement has one owner, and the other gets the handover contract.
- **The mirrors stop doubling the run.** The role trees are derived artifacts: the suite tests them at their source, and the compliance gate checks them byte for byte. The listener leak in the codemap test is gone. The CI grows a Windows job, a Node 18 job (the minimum `docs/installation.md` promises) and a tag-versus-manifest check on the release. The runner never runs itself — node's convention makes a file named `test.mjs` a test file, so the runner ran the runner: Node 22 skipped the nested run with a warning, Node 18 forked a run per level and never ended. The Windows job's path assert compares the native realpath — the CI temp dir lives under an 8.3 short name, and only the native form expands it back.

## [0.62.0] — 2026-12-10

- The product layer (0.62 skeleton): a product = one folder, the store is `.product/` at its root — one person-owned manifest declares the member repositories, one derived catalog stamps each member's commit (heads and content hashes, never mtime), and one federated `product search` fans out over every member's kb-index and derived codemap (a file contract — no change-impact import; bundles stay pure) plus the root-documents index, every hit stamped `[name@head · fresh|STALE]`. Three exclude layers (built-in defaults, manifest globs, the member's `.kbindex.json`) union into a fingerprint that joins the comparable state; worktrees (.git as a file) and junctions are structural skips; the absorbed report prints what was hidden — nothing absorbs silently. `product scan` proposes (junk name-patterns are candidates, never auto-exclusions), `product status --why` answers which rule hides a path, `product build` builds missing member indexes in-process (the report shows gist coverage) and the catalog atomically. Search never auto-builds.
- The new analyst skill `product-index`: the `product init` orchestration – analyze, propose, one user question, question-free bootstrap/refresh subagent waves of two (the host concurrency limit), then build and the report. The plan-context block tells every member session the product exists and orders product search first (silenced only by the global mode: off — bare .spec-gate presence never silences it); a non-member under a found product gets the init advisory.
- `product-gate` — the never-blocking Stop gate on five hosts (before the kb-gate entry): the member stamp updates silently (atomic temp+rename — the self-healing answer to interleaved Stops), a manifest drift and a missing index advise once; a corrupt catalog rebuilds in silence; the verdict is timed under 25 ms in-process. INDEX_SHAPE_VERSION untouched; change-impact untouched; ADR-0001 accepted with the one-folder amendment.

## [0.61.2] — 2026-12-10

- The kb-index Stop gate stops policing the files the configuration keeps out of the index: `build` writes a stub record for every excluded file, but the staleness comparison built its corpus through `selectPaths` (roots+include only) and the adapters handed it a ready list from the same call — so any edit in an excluded directory (active worktrees, source-brief dumps) read as `changed`/`added` and blocked the Stop of every session over documents that are not the index's business. The new `comparableState` drops the excluded paths from both comparison sides in one place; `indexStaleness` and `kb.mjs status` compare through it, a stub never reads as `missing`. Build semantics untouched (stubs keep serving `resolveRefs` link targets and the digest contradiction report), no index shape bump — existing indexes stay valid.

## [0.61.1] — 2026-12-10

- The full-plugin audit wave (two review agents over hooks/extensions and scripts/mirrors, a manual pass over the codemap stack and the writer role, plus a user-reported trace-audit bug) — every P1/P2/P3 finding fixed. The plan doc `2026-12-10-review-fixes-0611.md` carries all six tasks with their Done markers; 1199 tests, up from 1147.
- The always-on boundaries stop failing open on size: `hook-kit` `run`/`runShell`, `spec-core` `committedText`, and the OpenCode twins cap at 64 MiB — oversized git/semgrep output no longer converts "blocked" into "allowed" (the spawnSync ENOBUFS trap the skill libraries had already fixed, the hook kit had not). The OpenCode plugin was a third independent copy of the same spawn shape.
- One git-command parser (`git-command-core.mjs`) replaces three divergent grammars: valueless short globals (`git -p push`), short clusters (`-np`), env prefixes, `command`, `--no-pager`, and one `bash -c`/`sh -c` unwrap level are now seen by secrets-guard, mutation-guard, and git-watch alike (each previously evaded at least one guard); `branchForceDeletes` catches `-df`/`-fd` clusters; the push dry-run skip reads parsed flags. Tier-2 credential detection takes the Cyrillic keywords (`пароль = "…"` stops bypassing), and DEFINITE-tier findings stop being reported as "likely". `resolveProjectDir` prefers the session's own git root over the pinned `CLAUDE_PROJECT_DIR` — worktree and nested-repo sessions read their own markers.
- The spec-core plan contract parses the bilingual markers the repo's rules promise (`### Задача`, `- Сделано:`/`- Готово:`, `- Файлы:`) — a Russian-language plan no longer reads as "zero open tasks" and silently disables soft-mode gating; English behavior byte-identical. config-guard covers `package.json`/`pyproject.toml` (linter configs live there as keys/tables); edit-guard-codex is deadline-aware (one loud skip line instead of a mid-loop kill inside the 240 s budget); the edit-guard failure messages hoist to one shared core; the kb-gate twins share `isStopPayload`; an unexpected semgrep exit speaks instead of staying silent; the manifest test derives roles from `roleNames()`, pins the two manifests' guard-set parity, and pins the NotebookEdit asymmetry as intent.
- The code map resolution gaps close: absolute Python imports resolve on src-layout trees (a documented suffix-match fallback under the root-relative-first rule, depth-then-lexicographic ties); `from . import x as t` with a locally defined name binds through the file's own exports (the edge stays null — no synthetic self-loops); the preceding-char classes in the rust/python scanners go unicode per the D8 doctrine. In `trace-audit`, `parseFrontmatter` resets its accumulator on every recognized key — a `depends-on` item no longer becomes a phantom child feeding the dead-link and status-honesty checks (the scalar decompositor form survives as a string).
- Corpus hygiene: the omp `/dispatch` prompt names all five roles (writer had been missing since 0.60.0) and the analyst/dev command prose matches the roles map; an out-of-order inserted TEST-ID is an error in `cases.mjs` (the append-only doctrine gets an exit code); `kb-fs` validates the on-disk schema, warns on a discarded corrupt/foreign index, and caps reads (64 MiB index / 16 MiB document); tech-writer (220→205 lines), kb-index (218→213), and spec-review (−285 B) get size headroom with the machine-checked markers intact.

## [0.61.0] — 2026-12-10

- The code map of `change-impact` learns Python and Rust — the first recorded v1 boundary to be reversed (the supersede pointer sits next to the old "language packs not adopted" entry in the codemap plan doc). One parser per language behind the unchanged record contract: `.py` (top-level `def`/`class`/assignments as symbols, `import`/`from … import` edges with relative dot-levels and package-`__init__` anchors, every top-level symbol an export) and `.rs` (a `mod`-tree pre-pass rooted at the shallowest `lib.rs`, `use` paths flattened across nested braces resolving `crate`/`self`/`super`, `pub` items and `pub use` re-export chains). The extension set grows to `.mjs/.ts/.js/.py/.rs`; existing indexes rebuild whole on the first touch (the config fingerprint changes, no shape bump).
- The core splits by language — `codemap-js` (a verbatim move), `codemap-python`, `codemap-rust`, a shared `codemap-text` kernel, and a dispatching core — every file back under the 500-line advisory cap of CODESTYLE §10 (the core had grown to 731).
- A real defect fixed on the way: a declaration opening its own line reported the previous line's number in every language (the regex preceder — often the newline — is part of the match); the line now computes from the statement body.
- The fixture corpus grows a Python package (package-anchor `__init__`, absolute and relative imports, a from-package import landing on a submodule, a Cyrillic def called cross-file) and a two-file Rust crate (the `mod` tree, a `pub use` chain, the idiomatic lib↔module cycle); the answer key extends by hand; SKILL.md names the three mapped languages and teaches the Rust reading of `cycles`.

## [0.60.0] — 2026-12-10

- The fifth role: `writer` — the as-built record after the implementation lands. The analyst role becomes pure (brainstorm, system-analysis, kb-index); tech-writer, docs-sanity, and trace-audit relocate unchanged; a new `role-writer` entry card. `dispatch` classifies the writer role; the relay gains analyst→writer / dev→writer / writer→qa rows; the marketplace ships `specialist-writer` and omp gains `/role-writer`.
- `delivery-report` — the as-built delivery report (`docs/audits/`, `id: DELIVERY-<NNN>`): per feature, adds with file/commit evidence plus the six change-impact axes (recorded before-lists reused, "not touched" explicit, a removal its own block); escalations route to the spec audit and the review. Report-class — registered in the report-core gates with its contract mirror.
- `tc-from-code` — as-built test cases from the implemented logic, filed under test-design's registry, format, and check script; behavior no criterion names routes to `test-analysis` instead of a silent row.
- `spec-review` §4 audits the writer's delivery report as an executor-class report — unsupported claims take a standard §2 gap class, no new scale; role-qa names the comparison. The clean-room A/B record lives in `docs/writer-role-design.md`: delivery-report 6/6 vs baseline 1/6; tc-from-code on the missed-criterion axis; the §4 delta on class naming and claim verification — no skill-hurts in any pair.

## [0.59.0] — 2026-12-10

- The bootstrap advisory orders a question, not an action: before real work starts in a repository with no `.spec-gate`, the session asks the user once whether to run the bootstrap skill, and on a decline offers the one-line `mode: off` escape hatch that silences the line for good; a read-only visit never asks. Tests pin both halves of the contract; docs/hooks.md mirrors the wording.

## [0.58.0] — 2026-12-09

- `bootstrap` runs the full init in one confirmed pass: the gap list now offers the codestyle generate flow (the document lands uncommitted — committing stays the user's command), the kb-index build (from then on the Stop gate polices index freshness), and an opt-in `docs/decisions/` skeleton (directory + README index; the first ADR belongs to the adr skill). The survey checks `docs/decisions/` too.
- The plan-context hook gains the bootstrap advisory — the inverse of the onboarding reminder: a git repository with no `.spec-gate` gets one line naming the bootstrap skill; any `.spec-gate` (any mode, `off` included) silences it; non-git directories stay silent. One core, all five hosts; the marker is the config itself, no state file.

## [0.57.0] — 2026-12-09

- The report contract v2 (`skills/code-review/references/report-contract.md`): one skeleton for every document the corpus writes — five slots (identity → summary → body → status → memory), the document classes R/S/P/D/G, and the Report core (`Summary / Findings / Verdict / Next actions`) with the two domain zones; eleven skills mirror the contract, guarded by compliance.
- The corpus gates `reportCoreFindings` + `reportCoreStructureFindings`: every Report-class skill pins the core marker in its SKILL.md, and its surface (SKILL.md + references) must prescribe the four core sections in the contract's order; 25 reporters re-slotted — the review family's ten file reporters, eight qa reporters, seven chat reporters.
- The verdict vocabulary stays per-scale: role-qa's registry keeps its "scales stay separate" rule, and a `## Verdict` names its scale (🔴🟡🔵, Critical/High/Medium/Low, READY/NOT READY, Breaking/Non-breaking — unchanged).
- Record-, plan- and spec-class qa skills name their skeleton slots; dispatch's artifact map gains `docs/audits/` and `docs/not-adopted.md`; CODESTYLE §13 gains the one-skeleton doctrine.
- The A/B record: root-cause and qa-test-reviewer clean-room pairs — the new text produces the core in order where the old text produced free-form sections; the domain specifics survive.

## [0.56.0] — 2026-12-09

- A/B wave 2 across the families: sh-tracker proves a strong discriminator (a duplicate → "never a second ticket", staged create), the FP sheet records that detection does not discriminate while procedural-boundary asserts do; the codemap-integration premise was corrected (PR #41 was already merged).

## [0.55.0] — 2026-12-09

- `skills/dispatch/SKILL.md`: the "Where artifacts live" map — specs, plans, QA reports, triage runs, test cases, decisions, kb findings, task graph, each with its owning skill.
- `skills/role-qa/SKILL.md`: the verdict scales map (each scale with its owner and axis) and the mini-glossary (canon, cluster card, run report, cases artifact, TEST-ID, quarantine).
- `CODESTYLE.md` §13: corpus conventions — the two legal skill formats, family name prefixes (qa-*/sh-*/role-*), the instance-profile pattern.

## [0.54.1] — 2026-12-09

- Three corpus gates in compliance: backticked family-name tokens (qa-*/sh-*/role-*) must resolve to known skills; `references/<file>.md` targets must exist in the corpus; skill descriptions capped at 1024 characters.
- The cursor-ide-browser donor name leaves the skill surfaces — "the Playwright MCP" wording and a neutral server-comparison column in the browser-data-collector reference.

## [0.54.0] — 2026-12-09

- Three approved pair merges, 63 → 60 skills: qa-review-tc (author self-check + independent fresh-context review), qa-requirement-questions (the question lifecycle for triage answers), qa-nfr-test-writer (the NFR-writers pair).
- The pack dedup: triage rules single-sourced, writers' boilerplate trimmed surgically (Trigger Phrases sections out, Scope triad compressed), WCAG/pytest/plan-template references deduplicated, a Trigger Phrases gate in compliance.
- role-qa family card, docs/skills.md 27 sections, README lists follow the merged names; the pack lands at 60 skills, 4 roles.

## [0.53.1] — 2026-12-09

- The corpus goes ascetic: donor and author credits leave the distributed skill text.
- Fixture domains become example.* — no real companies or products in skill content.

## [0.53.0] — 2026-12-09

- The merge-skill-pack abstraction wave 34 → 30 skills — reviewers collapsed, writers' boundaries named, shared models de-profiled, the catalogs land; de-identification and frontmatter gates; the clean-room A/B record proves the discipline layer.

## [0.51.0] — 2026-12-08

- docs-sanity joins the analyst cycle (kb findings, the superseded-without-an-edge sweep); kb-index change-dates and audit hardening; the A/B record for the sweep shipped.

## [0.49.0] — 2026-12-07

- refactor joins the dev cycle as the third executor — the plan-context boundary, neighbors name refactor, the clean-room A/B record.

## [0.48.0] — 2026-12-02

- The architect role wired in: the third report family (-arch), the mechanical contract bar (check-contracts.mjs, check-corpus.mjs), executor reporting moved behind references/.

## [0.47.2] — 2026-12-02

- Audit fixes: the architect doctrine contradictions, the system-analysis name collision, the spec-owning role routes, stale counts rot-proofed.

## [0.47.1] — 2026-12-02

- Release tooling: version.mjs bumps the five manifests from one command; compliance --fix refuses uncommitted skills; the prototype doctrines cross-linked.

## [0.47.0] — 2026-12-02

- The analyst's system-analysis and the architect's arch-prototyping skills.

## [0.46.0] — 2026-11-30

- The harness-mining adoption: the clean-room A/B protocol and the grader doctrine in codestyle.

## [0.45.1] — 2026-11-30

- The two longest skill descriptions shrink to triggers and boundaries; the adr ruling shape matches its definition.

## [0.45.0] — 2026-11-30

- The architect role — system truth as a fourth plugin seat; the skill dedup; adr and arch-review wording fixes.

## [0.43.0] — 2026-11-24

- The omp-only layer: role commands, the plan-discipline rule, prompts, the settle budget.

## [0.42.0] — 2026-11-23

- oh-my-pi as the sixth host: kb-gate via session_stop, the omp manifest key, the omp skills target.

## [0.41.0] — 2026-11-23

- The frontier: the README shop window current, FP qualifiers restored, Must-not wired.

## [0.40.1] — 2026-11-20

- Source-kind: every finding names where it lives (live code, fixture, example, demo, dead code); the clean room audits its false positives.

## [0.40.0] — 2026-11-20

- The change map: review reports open with the diff they read; the skill-size gate (220 lines, 13 KB) and link resolution; the clean-room doctrine.

## [0.39.0] — 2026-11-20

- The convergence doctrine: gap classes, terminal convergence, the append-only cases table, the 50-row findings cap, question ordering, the versioned CODESTYLE Principles.

## [0.38.1] — 2026-11-20

- Bilingual markers: (must)/(обязательно) and Verify/Проверка across the four criteria gates.

## [0.38.0] — 2026-11-20

- Scouts: subagents as a plugin feature — the explicit grant, one-mission charters, fan-in dedup; wave 1 and wave 2 consumers.

## [0.37.3] — 2026-11-20

- spec-gate reads wrapped Files lists — continuation lines no longer lost; the plan contract re-documented.

## [0.37.2] — 2026-11-20

- All four criteria gates read wrapped numbered criteria as one item; one regression test per gate.

## [0.37.1] — 2026-11-20

- Audit fixes: bilingual criteria headings, the trace-audit mechanical walk (walk.mjs), the canonical corner-case axis list.

## [0.37.0] — 2026-11-20

- The QA field: test-analysis, test-design, defect-triage; stand-acceptance exploratory charters; the trace-audit criterion-case walk; the qa role 5 → 8 skills.

## [0.36.0] — 2026-11-20

- The full-plugin audit fixes: kb search filters, BOM handling, guard paths, CI naming, README/compliance syncs.

## [0.35.0] — 2026-11-20

- kb-index query language and weighted graph: exclusions, frontmatter aliases, keyboard-layout retyping, Dijkstra paths, --updated-since.

## [0.34.1] — 2026-11-20

- kb-index trust audit: dependency cycles and hub documents, body hits marked, default limit 10.

## [0.34.0] — 2026-11-20

- kb-index search answers instead of pointing: the answering line, did-you-mean, --status/--type/--service, --json.

## [0.33.1] — 2026-11-19

- The Next tails: every stage skill names its successor explicitly.

## [0.33.0] — 2026-11-19

- Precision guards: the dev-to-qa bridges, the mock-shape doctrine, the invisible-unicode check.

## [0.32.0] — 2026-11-19

- Review discipline: the survey adoption — the decisions pass, contract gate, charters, edit classification.

## [0.31.1] — 2026-11-18

- Role follow-ups: the plan-context pin line, the EARS mirror check, relay artifacts.

## [0.31.0] — 2026-11-18

- The role split: analyst / dev / qa plugins, dispatch, role entry skills.

## [0.30.1] — 2026-11-17

- The review loop: re-verification, self-review, aimed hunting, review memory.

## [0.30.0] — 2026-11-17

- The review deep pass: the code-review and bug-hunt skills.

## [0.29.0] — 2026-11-17

- The agent-readable pass: suite-gate, CODESTYLE §10, why-comments preserved on refactor.

## [0.28.0] — 2026-11-16

- First tagged release: the compliance gates and the handoff.
