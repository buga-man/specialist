---
id: 2026-12-21-hardening-audit-findings-specialist-plan
parent: 2026-12-21-hardening-audit-findings-specialist
children: []
status: draft
last-updated: 2026-12-22
---

# Hardening audit findings — implementation plan (specialist)

- Date: 2026-12-22
- Status: draft
- Specs: business [../spec.md](../spec.md) · system [../system.md](../system.md) · repo [../repos/specialist.md](../repos/specialist.md)
- Repository: `specialist`
- Branch: `feat/hardening-audit-findings` — risky work (shared parser core,
  security guards), so a dedicated worktree: from the base, run
  `git worktree add ../specialist-hardening -b feat/hardening-audit-findings`,
  then work only inside `../specialist-hardening`. One branch for the whole
  plan; spec-review diffs it against its base.
- Execution: one task = one commit, in order; each task is executable by a
  fresh agent holding the repo spec and this task alone. Tests first where
  the task carries `Verify (red)`.
- Ambiguity: halt and ask — silence is not an option.

## Constraints

- Node 18+ minimum, zero runtime dependencies, no TypeScript compiler
  [repo spec §1, business spec §2]. `npm test` = `scripts/test.mjs` +
  `check-extensions.mjs` + `skill-size.mjs` + `compliance.mjs` (Task 15
  inserts `check-syntax.mjs` second).
- Guard cores are pure, no I/O [found: `hooks/lib/*-core.mjs` headers];
  bash-policy fails closed, mutation-guard keeps its documented fail-open
  parse for unrecognized shapes.
- `roles/` and reference mirrors are derived artifacts — regenerate with
  `node scripts/compliance.mjs --fix`, never hand-edit.
- Checker CLIs exit 0 clean / 1 findings / 2 usage-IO, like
  `skills/brainstorm/scripts/check-value.mjs`.
- Code conventions: `CODESTYLE.md` in the repo root.

## Review focus

Carried from the system spec §7 (the `lazy` item is resolved — D3 in the
repo spec: `lazy` gets a validator like the others):

- `git checkout` dot-only operand (`checkout v2` — a tag) blocked by the dot
  rule; confirm acceptable or narrow to `name.ext`. Owner: Task 3.
- `env -u` with a quoted name, and `git -C` globals after `env` unwrapping.
  Owner: Task 2.
- `$` inside single quotes blocked by the bare-`$` rule — pinned in a test
  so the fail-closed cost stays visible. Owner: Task 1.
- `check-openapi.mjs` column-0 scan: an `info:` block followed by a nested
  `title:` under `components:` must not satisfy the `info:` check.
  Owner: Task 12.
- Validator heading detection: duplicates and headings inside code fences
  must not satisfy the order check. Owner: Task 6.
- `copy-skills.sh` prompt on non-tty stdin (EOF → no overwrite).
  Owner: Task 16.
- `qa-manual-test-designer` case files authored without the template's
  `Traceability` section — validator must name it, not pass silently.
  Owner: Task 13.

## Tasks

### Task 1: bash-policy never auto-approves a `$` expansion
- Source: [repo spec §2.1]
- Files: `hooks/lib/bash-policy-core.mjs`, `hooks/lib/bash-policy-core.test.mjs`
- Do:
  1. Add the failing cases to `bash-policy-core.test.mjs`: `cat $HOME/.ssh/id_rsa`, `ls $HOME`, `test -e $HOME/x`, `cat '$x'` → `none`; `cat src/a.ts`, `git status` → `allow`.
  2. Add `\$` to `PLUMBING_RE` (the existing `\$[\(\{]` becomes redundant — remove it) and nothing else.
- Criteria: AC1
- Verify (red): `node --test hooks/lib/bash-policy-core.test.mjs` → the four `$` cases fail before step 2.
- Verify: `node --test hooks/lib/bash-policy-core.test.mjs` → all green.
- Commit: fix(bash-policy): bare `$` expansions are never auto-approved
- Done: ea2b045

### Task 2: `env`-wrapped git invocations are seen by every guard
- Source: [repo spec §2.2]
- Files: `hooks/lib/git-command-core.mjs`, `hooks/lib/git-command-core.test.mjs`, `hooks/lib/mutation-guard-core.test.mjs`, `hooks/lib/secrets-core.test.mjs`
- Do:
  1. Add the failing unwrap cases to `git-command-core.test.mjs` from the repo spec's example table (including `env -u git push` → no invocation).
  2. Add `consumeEnvHead` to `stripHead` per the repo spec anchor: `env`, then repeatedly `-i`/`-p`/`-v`, `-u NAME` (dangling `-u` consumes the remainder), `VAR=value` assignments and `--`; loop back to `HEAD_WORD`. Update the module header's wrapper list.
  3. Add the mutation-guard cases (`env FOO=1 git push`, `env A=1 git commit --no-verify -m x` blocked; `git status`, `env FOO=1 ls` allowed) and the `secrets-core` case (`env X=1 git add .env` flagged).
- Criteria: AC2
- Verify (red): `node --test hooks/lib/git-command-core.test.mjs` → the new unwrap cases fail before step 2.
- Verify: `node --test hooks/lib/git-command-core.test.mjs hooks/lib/mutation-guard-core.test.mjs hooks/lib/secrets-core.test.mjs hooks/lib/git-watch-core.test.mjs` → all green.
- Commit: fix(git-command-core): unwrap `env` wrappers for every guard
- Done: c1c6d98

### Task 3: `git checkout` of a path or with `-f` is blocked
- Source: [repo spec §2.3]
- Files: `hooks/lib/mutation-guard-core.mjs`, `hooks/lib/mutation-guard-core.test.mjs`
- Do:
  1. Add the failing cases from the repo spec's example table (including the quoted `git checkout "src/index.ts"`).
  2. Add `checkoutDiscards(seg)` per the repo spec anchor — unquote tokens first, reuse `shortClusterHas(tokens, "f")`, path-like operand test — and OR it into `mutationWhat` beside `restoreDiscards`. Update the module header comment.
- Criteria: AC3
- Verify (red): `node --test hooks/lib/mutation-guard-core.test.mjs` → the new checkout cases fail before step 2.
- Verify: `node --test hooks/lib/mutation-guard-core.test.mjs` → all green.
- Commit: fix(mutation-guard): block `git checkout` of paths and `-f`
- Done: 89fb406

### Task 4: history-rewrite shapes are blocked
- Source: [repo spec §2.4]
- Blocked by: Task 3
- Files: `hooks/lib/mutation-guard-core.mjs`, `hooks/lib/mutation-guard-core.test.mjs`
- Do:
  1. Add the four `MUTATION_PATTERNS` entries from the repo spec (`filter-branch`, `update-ref -d`, `reflog expire --expire=now`, `gc --prune=now`) with blocking tests and must-not tests (`git gc`, `reflog expire --expire=30d`, `gc --prune=7.days.ago`).
- Criteria: AC14
- Verify: `node --test hooks/lib/mutation-guard-core.test.mjs` → all green.
- Commit: fix(mutation-guard): block history-rewrite shapes
- Done: 662c822

### Task 5: fast profile blocks all seven pipeline stage skills
- Source: [repo spec §2.5]
- Files: `hooks/lib/skill-gate-core.mjs`, `hooks/lib/skill-gate-core.test.mjs`, `hooks/lib/skill-gate.test.mjs`
- Do:
  1. Replace `STAGE_SKILLS` with the seven names from the repo spec.
  2. Replace the "exactly the three" test with "exactly the seven", assert each of the seven is allowed under `mode: "soft"`, and add allow cases for `dispatch` and `sh-tracker` under `mode: "fast"`.
- Criteria: AC7
- Verify: `node --test hooks/lib/skill-gate-core.test.mjs hooks/lib/skill-gate.test.mjs` → all green.
- Commit: feat(skill-gate): fast profile blocks the whole pipeline
- Done: 4969b0d
### Task 6: shared report validator core and the code-review wrapper
- Source: [repo spec §2.8]
- Files: `skills/code-review/scripts/report-core.mjs`, `skills/code-review/scripts/check-report.mjs`, `skills/code-review/scripts/check-report.test.mjs`, `skills/code-review/SKILL.md`
- Do:
  1. Write `report-core.mjs`: pure `validateDocument(text, requiredHeadings)` — fence-aware heading scan, `NN.` numbering stripped, case-insensitive match, order by first occurrence — plus the `main(argv)` CLI helper (exit 0/1/2).
  2. Write `check-report.mjs` importing the core, declaring `Summary / Findings / Verdict / Next actions`, and its test (valid artifact; malformed: missing heading, out-of-order heading, heading inside a code fence; nonsense content with correct headings passes).
  3. Add the "run the validator before handoff" line to `skills/code-review/SKILL.md` and regenerate `roles/` with `node scripts/compliance.mjs --fix`.
- Criteria: AC8
- Verify: `node --test skills/code-review/scripts/check-report.test.mjs && node scripts/skill-size.mjs` → green.
- Commit: feat(code-review): shared structural validator core
- Done: 5b4ea90
### Task 7: report validators — arch-review, bug-hunt, defect-triage, docs-sanity
- Source: [repo spec §2.8]
- Blocked by: Task 6
- Files: `skills/arch-review/scripts/check-report.mjs`, `skills/arch-review/scripts/check-report.test.mjs`, `skills/arch-review/SKILL.md`, `skills/bug-hunt/scripts/check-report.mjs`, `skills/bug-hunt/scripts/check-report.test.mjs`, `skills/bug-hunt/SKILL.md`, `skills/defect-triage/scripts/check-report.mjs`, `skills/defect-triage/scripts/check-report.test.mjs`, `skills/defect-triage/SKILL.md`, `skills/docs-sanity/scripts/check-report.mjs`, `skills/docs-sanity/scripts/check-report.test.mjs`, `skills/docs-sanity/SKILL.md`
- Do:
  1. For each of the four skills: write `check-report.mjs` importing `../../code-review/scripts/report-core.mjs` with that skill's required headings taken from its own `references/report-contract.md`, a valid + malformed test, and the handoff line in its `SKILL.md`.
  2. Regenerate `roles/` with `node scripts/compliance.mjs --fix`.
- Criteria: AC8
- Verify: `node --test skills/arch-review/scripts/check-report.test.mjs skills/bug-hunt/scripts/check-report.test.mjs skills/defect-triage/scripts/check-report.test.mjs skills/docs-sanity/scripts/check-report.test.mjs && node scripts/skill-size.mjs` → green.
- Commit: feat(skills): structural validators for four report skills
- Done: b435ea3

### Task 8: report validators — delivery-report, qa-analyze-test-run, qa-test-healer, retro
- Source: [repo spec §2.8]
- Blocked by: Task 6
- Files: `skills/delivery-report/scripts/check-report.mjs`, `skills/delivery-report/scripts/check-report.test.mjs`, `skills/delivery-report/SKILL.md`, `skills/qa-analyze-test-run/scripts/check-report.mjs`, `skills/qa-analyze-test-run/scripts/check-report.test.mjs`, `skills/qa-analyze-test-run/SKILL.md`, `skills/qa-test-healer/scripts/check-report.mjs`, `skills/qa-test-healer/scripts/check-report.test.mjs`, `skills/qa-test-healer/SKILL.md`, `skills/retro/scripts/check-report.mjs`, `skills/retro/scripts/check-report.test.mjs`, `skills/retro/SKILL.md`
- Do:
  1. Same pattern as Task 7 for the four skills (required headings from each skill's own `references/report-contract.md`).
  2. Regenerate `roles/` with `node scripts/compliance.mjs --fix`.
- Criteria: AC8
- Verify: `node --test skills/delivery-report/scripts/check-report.test.mjs skills/qa-analyze-test-run/scripts/check-report.test.mjs skills/qa-test-healer/scripts/check-report.test.mjs skills/retro/scripts/check-report.test.mjs && node scripts/skill-size.mjs` → green.
- Commit: feat(skills): structural validators for four report skills
- Done: 9078acc

### Task 9: report validators — root-cause, scouts, spec-implementation, spec-review
- Source: [repo spec §2.8]
- Blocked by: Task 6
- Files: `skills/root-cause/scripts/check-report.mjs`, `skills/root-cause/scripts/check-report.test.mjs`, `skills/root-cause/SKILL.md`, `skills/scouts/scripts/check-report.mjs`, `skills/scouts/scripts/check-report.test.mjs`, `skills/scouts/SKILL.md`, `skills/spec-implementation/scripts/check-report.mjs`, `skills/spec-implementation/scripts/check-report.test.mjs`, `skills/spec-implementation/SKILL.md`, `skills/spec-review/scripts/check-report.mjs`, `skills/spec-review/scripts/check-report.test.mjs`, `skills/spec-review/SKILL.md`
- Do:
  1. Same pattern as Task 7 for the four skills.
  2. Regenerate `roles/` with `node scripts/compliance.mjs --fix`.
- Criteria: AC8
- Verify: `node --test skills/root-cause/scripts/check-report.test.mjs skills/scouts/scripts/check-report.test.mjs skills/spec-implementation/scripts/check-report.test.mjs skills/spec-review/scripts/check-report.test.mjs && node scripts/skill-size.mjs` → green.
- Commit: feat(skills): structural validators for four report skills
- Done: 229039e

### Task 10: report validators — stand-acceptance, bootstrap, qa-failure-triage, lazy
- Source: [repo spec §2.8]
- Blocked by: Task 6
- Files: `skills/stand-acceptance/scripts/check-report.mjs`, `skills/stand-acceptance/scripts/check-report.test.mjs`, `skills/stand-acceptance/SKILL.md`, `skills/bootstrap/scripts/check-report.mjs`, `skills/bootstrap/scripts/check-report.test.mjs`, `skills/bootstrap/SKILL.md`, `skills/qa-failure-triage/scripts/check-report.mjs`, `skills/qa-failure-triage/scripts/check-report.test.mjs`, `skills/qa-failure-triage/SKILL.md`, `skills/lazy/scripts/check-report.mjs`, `skills/lazy/scripts/check-report.test.mjs`, `skills/lazy/SKILL.md`
- Do:
  1. Same pattern as Task 7 for the four skills; `lazy` uses its collapsed core (`Summary` / `Next actions`).
  2. Regenerate `roles/` with `node scripts/compliance.mjs --fix`.
- Criteria: AC8
- Verify: `node --test skills/stand-acceptance/scripts/check-report.test.mjs skills/bootstrap/scripts/check-report.test.mjs skills/qa-failure-triage/scripts/check-report.test.mjs skills/lazy/scripts/check-report.test.mjs && node scripts/skill-size.mjs` → green.
- Commit: feat(skills): structural validators for four report skills
- Done: 03fe8d6

### Task 11: format validators — decompositor, implementation-plan, project-brief
- Source: [repo spec §2.8]
- Blocked by: Task 6
- Files: `skills/decompositor/scripts/check-repo-spec.mjs`, `skills/decompositor/scripts/check-repo-spec.test.mjs`, `skills/decompositor/SKILL.md`, `skills/implementation-plan/scripts/check-plan.mjs`, `skills/implementation-plan/scripts/check-plan.test.mjs`, `skills/implementation-plan/SKILL.md`, `skills/project-brief/scripts/check-brief.mjs`, `skills/project-brief/scripts/check-brief.test.mjs`, `skills/project-brief/SKILL.md`
- Do:
  1. For each skill: write the wrapper over the shared core with the required headings taken from its own format reference (`references/spec-format.md`, `references/plan-format.md`, `references/brief-format.md` respectively), a valid + malformed test, and the handoff line in its `SKILL.md`.
  2. Regenerate `roles/` with `node scripts/compliance.mjs --fix`.
- Criteria: AC8
- Verify: `node --test skills/decompositor/scripts/check-repo-spec.test.mjs skills/implementation-plan/scripts/check-plan.test.mjs skills/project-brief/scripts/check-brief.test.mjs && node scripts/skill-size.mjs` → green.
- Commit: feat(skills): structural validators for spec, plan and brief formats
- Done: 7dff2b1

### Task 12: qa-api-contract-curator — OpenAPI and breaking-change validators
- Source: [repo spec §2.8]
- Blocked by: Task 6
- Files: `skills/qa-api-contract-curator/scripts/check-openapi.mjs`, `skills/qa-api-contract-curator/scripts/check-openapi.test.mjs`, `skills/qa-api-contract-curator/scripts/check-report.mjs`, `skills/qa-api-contract-curator/scripts/check-report.test.mjs`, `skills/qa-api-contract-curator/SKILL.md`
- Do:
  1. Write `check-openapi.mjs` per the repo spec: JSON via `JSON.parse`, YAML via column-0 key scan with the `info:` block bounded by the next column-0 key; `openapi:` must be `3.x`; tests cover valid YAML, valid JSON, missing `paths`, Swagger 2.0, malformed JSON, `info:` without `version:`, and a nested `title:` under `components:` not satisfying the `info:` check.
  2. Write `check-report.mjs` over the shared core for the breaking-change report (Summary / Findings / Verdict / Next actions) with valid + malformed tests.
  3. Add the handoff line to its `SKILL.md` and regenerate `roles/`.
- Criteria: AC8
- Verify: `node --test skills/qa-api-contract-curator/scripts/check-openapi.test.mjs skills/qa-api-contract-curator/scripts/check-report.test.mjs && node scripts/skill-size.mjs` → green.
- Commit: feat(qa-api-contract-curator): OpenAPI and report validators
- Done: 6fec5ab

### Task 13: qa-manual-test-designer — case and charter validator
- Source: [repo spec §2.8]
- Blocked by: Task 6
- Files: `skills/qa-manual-test-designer/scripts/check-case.mjs`, `skills/qa-manual-test-designer/scripts/check-case.test.mjs`, `skills/qa-manual-test-designer/SKILL.md`
- Do:
  1. Write `check-case.mjs` dispatched on the H1 per the repo spec (test-case structure from `templates/test-case-template.md`, charter structure from `templates/exploratory-charter-template.md`), with valid + malformed tests for each kind, including a case file missing `Traceability`.
  2. Add the handoff line to its `SKILL.md` and regenerate `roles/`.
- Criteria: AC8
- Verify: `node --test skills/qa-manual-test-designer/scripts/check-case.test.mjs && node scripts/skill-size.mjs` → green.
- Commit: feat(qa-manual-test-designer): case and charter validator
- Done: 64906ff

### Task 14: validator exemption index and compliance presence gate
- Source: [repo spec §2.8]
- Blocked by: Task 7, Task 8, Task 9, Task 10, Task 11, Task 12, Task 13
- Files: `scripts/validator-exemptions.mjs`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`
- Do:
  1. Write `validator-exemptions.mjs` enumerating exactly the skills without a `scripts/*check*.mjs` checker (verify the list against the disk; expected 30 entries per the repo spec).
  2. Add `validatorPresenceFindings(skillNames, exemptions, hasChecker, hasTest)` and push it from `main()` — checker-or-index-entry for every skill, no stale exemptions, no duplicates — with fixture tests.
- Criteria: AC8
- Verify: `node --test scripts/compliance.test.mjs && node scripts/compliance.mjs` → all green.
- Commit: feat(compliance): every skill has a checker or a recorded exemption
- Done: 33e5664

### Task 15: syntax pass for every tracked `.mjs`
- Source: [repo spec §2.9]
- Files: `scripts/check-syntax.mjs`, `scripts/check-syntax.test.mjs`, `package.json`
- Do:
  1. Write `check-syntax.mjs`: pure `syntaxTargets(fileList)` over `git ls-files '*.mjs'` excluding top-level `roles/`, then `node --check` per target; exit 1 on any parse error. Tests cover target selection and a fake-checker parse-error run.
  2. Insert `node scripts/check-syntax.mjs` into the `package.json` `test` chain after `scripts/test.mjs`.
- Criteria: AC9
- Verify: `node --test scripts/check-syntax.test.mjs && node scripts/check-syntax.mjs` → green.
- Commit: feat(ci): syntax-check every tracked .mjs file
- Done: 7901030

### Task 16: automated tests for `copy-skills.sh`
- Source: [repo spec §2.10]
- Files: `scripts/copy-skills.test.mjs`
- Do:
  1. Write the tests in the `install-omp-agents.test.mjs` pattern: temp layout, `bash` runs against a temp `DEST` — `--role` copies only that role's skills; unknown role exits 1 with `unknown role`; pre-existing skill with stdin from `/dev/null` is skipped, not overwritten.
- Criteria: AC10
- Verify: `node --test scripts/copy-skills.test.mjs` → all green.
- Commit: test(copy-skills): role selection, unknown role, no overwrite
- Done: 2e994a4

### Task 17: thin checker tests gain clean, finding and boundary cases
- Source: [repo spec §2.13]
- Files: `skills/brainstorm/scripts/check-ambiguity.test.mjs`, `skills/change-impact/scripts/lib/codemap-fixture.test.mjs`, `skills/codestyle/scripts/lib/codestyle-fs.test.mjs`, `skills/decision-log/scripts/decision-check.test.mjs`, `skills/kb-index/scripts/lib/kb-fixture.test.mjs`, `skills/launch-plan/scripts/launch-check.test.mjs`, `skills/product-glossary/scripts/glossary-check.test.mjs`, `skills/product-index/scripts/lib/product-fixture.test.mjs`, `skills/requirements-intake/scripts/requirements-check.test.mjs`, `skills/stakeholder-update/scripts/update-check.test.mjs`, `hooks/lib/git-watch-host.test.mjs`
- Do:
  1. Re-count top-level tests in each file; drop any already above 3.
  2. Add a clean-input, a finding, and a boundary case (fixture edge for the `*-fixture` libraries) to each remaining file.
- Criteria: AC16
- Verify: `node --test skills/brainstorm/scripts/check-ambiguity.test.mjs skills/change-impact/scripts/lib/codemap-fixture.test.mjs skills/codestyle/scripts/lib/codestyle-fs.test.mjs skills/decision-log/scripts/decision-check.test.mjs skills/kb-index/scripts/lib/kb-fixture.test.mjs skills/launch-plan/scripts/launch-check.test.mjs skills/product-glossary/scripts/glossary-check.test.mjs skills/product-index/scripts/lib/product-fixture.test.mjs skills/requirements-intake/scripts/requirements-check.test.mjs skills/stakeholder-update/scripts/update-check.test.mjs hooks/lib/git-watch-host.test.mjs` → all green.
- Commit: test(checkers): clean, finding and boundary cases for thin suites
- Done: 5c8ea93

### Task 18: bootstrap proposes `mutation-guard: on` for new projects
- Source: [repo spec §2.6]
- Blocked by: Task 10, Task 14
- Files: `skills/bootstrap/SKILL.md`, `scripts/compliance.mjs`, `scripts/compliance.test.mjs`
- Do:
  1. Edit the `.spec-gate` proposal row: propose `mode: soft` plus `mutation-guard: on` for a new project, cross-reference the `.suite-gate` row; leave the confirmation rule untouched.
  2. Add `bootstrapProposalFindings(text)` to `compliance.mjs`, pushed from `main()` — finding when the bootstrap proposal does not name `mutation-guard: on` — with fixture tests.
  3. Regenerate `roles/` with `node scripts/compliance.mjs --fix`.
- Criteria: AC4
- Verify: `node --test scripts/compliance.test.mjs && node scripts/compliance.mjs` → all green.
- Commit: feat(bootstrap): propose mutation-guard on for new projects
- Done: 49971a5

### Task 19: compliance gate for the CHANGELOG's first entry and the 0.65.0 correction
- Source: [repo spec §2.7]
- Blocked by: Task 18
- Files: `scripts/compliance.mjs`, `scripts/compliance.test.mjs`, `CHANGELOG.md`
- Do:
  1. Add `changelogFindings(changelogText, skillNames)` and `NON_SKILL_TOKENS` per the repo spec; push from `main()` after `documentedTablesFindings`; fixture tests for correct, wrong count, dead name, allowlisted hook name, lower-section wrong count, number-word count.
  2. Correct the 0.65.0 entry in place per the repo spec (79 → 56, merged-away names replaced or dropped).
- Criteria: AC6
- Verify: `node --test scripts/compliance.test.mjs && node scripts/compliance.mjs` → all green.
- Commit: feat(compliance): the CHANGELOG's first entry must tell the truth
- Done: d869687

### Task 20: skill descriptions capped at 512 characters
- Source: [repo spec §2.12]
- Blocked by: Task 19
- Files: `scripts/compliance.mjs`, `skills/stand-acceptance/SKILL.md`, `skills/product-discovery/SKILL.md`, `skills/system-analysis/SKILL.md`, `skills/test-design/SKILL.md`, `skills/readiness-check/SKILL.md`, `skills/value-review/SKILL.md`, `skills/qa-test-writer/SKILL.md`, `skills/delivery-report/SKILL.md`, `skills/qa-nfr-analyst/SKILL.md`, `skills/qa-manual-test-designer/SKILL.md`, `skills/qa-analyze-test-run/SKILL.md`, `skills/qa-test-healer/SKILL.md`, `skills/qa-failure-triage/SKILL.md`
- Do:
  1. Lower `MAX_DESCRIPTION` from 1024 to 512.
  2. Trim the 13 descriptions listed in the repo spec, keeping every trigger phrase and negative-space routing.
  3. Regenerate `roles/` with `node scripts/compliance.mjs --fix`.
- Criteria: AC15
- Verify: `node scripts/compliance.mjs` → exit 0; a scripted length count shows no description above 512.
- Commit: feat(compliance): skill descriptions capped at 512 characters
- Done: 1ad999e

### Task 21: document the newly blocked shapes and cut the 0.66.0 entry
- Source: [repo spec §2.11]
- Blocked by: Task 19
- Files: `docs/hooks.md`, `CHANGELOG.md`, `package.json`, `plugin.json`, `.claude-plugin/plugin.json`, `.zcode-plugin/plugin.json`, `.minimax-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `docs/chains/2026-12-21-hardening-audit-findings/reports/live-host-validation.md`
- Do:
  1. Update `docs/hooks.md`: bash-policy `$`-expansion block; mutation-guard `env`-wrapped mutations, `checkout <path>`/`-f`, history-rewrite shapes, with the `feature/x` / `v1.2` false-positive and `Makefile` limitation notes.
  2. Add the new CHANGELOG entry with a migration note naming the same shapes and stating the 0.65.0 correction.
  3. Run `node scripts/version.mjs set 0.66.0` and `node scripts/compliance.mjs --fix` (manifests above are rewritten by the script — no hand edits).
  4. Record the manual seven-host validation procedure in `reports/live-host-validation.md` (execution is post-release; no live-host verification claim anywhere in the release artifacts).
- Criteria: AC11, AC13
- Verify: `node scripts/compliance.mjs && node --test hooks/lib/hooks-manifest.test.mjs` → all green.
- Commit: docs: newly blocked shapes and the 0.66.0 release entry
- Done: 822fcb5

### Task 22: dogfood — commit this repository's `.spec-gate`
- Source: [repo spec §2.6]
- Blocked by: Task 1, Task 2, Task 3, Task 4
- Files: `.spec-gate`
- Do:
  1. Commit `.spec-gate` with `mode: soft` and `mutation-guard: on` (guards land before the guard is switched on for this repository).
- Criteria: AC5
- Verify: `git ls-files .spec-gate` lists the file and its content carries `mutation-guard: on`; `git status --porcelain` shows no untracked `.spec-gate`.
- Commit: chore: gate this repository with mutation-guard on
- Done: 0a6d234

### Task 23: full suite green
- Source: [repo spec §5]
- Blocked by: Task 1, Task 2, Task 3, Task 4, Task 5, Task 6, Task 7, Task 8, Task 9, Task 10, Task 11, Task 12, Task 13, Task 14, Task 15, Task 16, Task 17, Task 18, Task 19, Task 20, Task 21, Task 22
- Files: `docs/chains/2026-12-21-hardening-audit-findings/plans/specialist.md`
- Do:
  1. Run the full suite and fix any regression the per-task verifies missed (fixing in this task only means a spec violation — a regression is fixed by reopening the owning task, not by patching here).
- Criteria: AC12
- Verify: `npm test` → exit 0, no previously-passing test regressed, no test weakened.
- Commit: chore: full suite green after hardening-audit-findings
- Done: a9b0c70

## Decision log (executor)
- 2026-12-22: refactor validator added (commit a0494af) — the plan tasks 7–10 omitted `refactor`, but the repo spec §2.8 lists it among the 23 wrappers and the 30-entry exemption index depends on it; `check-report.mjs` + test + handoff line added beside the other report validators.
- 2026-12-22: `qa-failure-triage` has no own report-contract headings; its `check-report.mjs` validates the report core four (Summary / Findings / Verdict / Next actions), matching the plan's check-report.mjs pattern.
- 2026-12-22: checker wrapper named `check-repo-spec.mjs` collides with node's `-spec.mjs` test-file convention; `scripts/test.mjs` now excludes non-`.test.mjs` `check-*.mjs` wrappers from discovery (commit a9b0c70).
- 2026-12-22: `check-syntax.mjs` switched from shell `execSync("git ls-files '*.mjs'")` (zero targets on Windows cmd) to `spawnSync` with an argument array, with a CLI test asserting non-zero targets (commit a9b0c70).

## Revert

Undos in reverse execution order, then one post-rollback verify:

- Task 23: `git revert` the commit (plan-only closure — no code to undo)
- Task 22: `git revert` the `.spec-gate` commit (guards switch off for this repo)
- Task 21: `git revert` (docs, CHANGELOG entry, version bump)
- Task 20: `git revert` (cap and descriptions restore)
- Task 19: `git revert` (gate and 0.65.0 correction restore)
- Task 18: `git revert` (bootstrap proposal and assertion restore)
- Task 17: `git revert` (test additions only)
- Task 16: `git revert` (test file only)
- Task 15: `git revert` (syntax pass and `package.json` chain restore)
- Task 14: `git revert` (presence gate and exemption index restore)
- Task 13: `git revert` · Task 12: `git revert` · Task 11: `git revert` · Task 10: `git revert` · Task 9: `git revert` · Task 8: `git revert` · Task 7: `git revert` · Task 6: `git revert` (validator core and wrappers restore)
- Task 5: `git revert` · Task 4: `git revert` · Task 3: `git revert` · Task 2: `git revert` · Task 1: `git revert`
- After rollback: `npm test` → exit 0 on the restored tree.
