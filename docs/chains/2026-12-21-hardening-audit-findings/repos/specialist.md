---
id: 2026-12-21-hardening-audit-findings-specialist
parent: 2026-12-21-hardening-audit-findings-system
children: [2026-12-21-hardening-audit-findings-specialist-plan]
depends-on: []
related: [2026-12-11-plugin-review]
decisions: []
status: draft
last-updated: 2026-12-22
---

# Hardening audit findings — specialist implementation spec

- Date: 2026-12-22
- Status: draft
- Business spec: [../spec.md](../spec.md) · System spec: [../system.md](../system.md)
- Related specs: `2026-12-11-plugin-review` (docs/reviews/) — the previous review of the same plugin
- Repository: `specialist` (this repository; the only repository in the system spec's rollout)
- Ambiguity policy: halt and ask — the guard cores and the compliance gates fail
  closed by design, so an ambiguity resolved by guesswork would ship a wrong
  block or a wrong pass; stop and ask, never silently default.

## 1. Role in the feature

The whole feature lands here. Existing modules this builds on, all verified in
code during recon:

- **Guard cores** (`hooks/lib/*-core.mjs`, pure, no I/O) behind thin host
  adapters; `git-command-core.mjs` is the single git-invocation parser consumed
  by `mutation-guard-core`, `secrets-core` and (via `secrets-core`) `git-watch`.
- **Compliance gate** (`scripts/compliance.mjs`): exported pure `*Findings(...)`
  functions fed from `main()`; `--fix` regenerates the derived `roles/` mirrors
  and reference mirrors. `scripts/test.mjs` discovers every `*.test.mjs`
  outside `roles/` and hands the explicit file list to `node --test`.
- **Skill checkers** (`skills/<name>/scripts/check-*.mjs`): pure exported
  check function + `main(argv)` CLI, exit codes 0 clean / 1 findings / 2
  usage-IO — the pattern of `skills/brainstorm/scripts/check-value.mjs`.
- **Shell-script tests** (`scripts/install-omp-agents.test.mjs`): copy the
  script into a temp repo layout, run it with `bash` against a temp target,
  assert on the filesystem — no mocks, no source-text assertions.

Business criteria covered: AC1–AC16 of the business spec, all of them
(AC13 is a documentation/record change, §2.10). No criterion is served by
another repository; there are no other repositories.

## 2. Changes

### 2.1 `hooks/lib/bash-policy-core.mjs` — bare `$` is plumbing (AC1)

Extend [system spec §2.1]. [found: `PLUMBING_RE` at line 48]

- **Change**: add `\$` to `PLUMBING_RE` (`/[<>]|\||`|\$|&/` — the existing
  `\$[\(\{]` becomes redundant and is removed). No other change: `policyTokens`,
  `pathTokenIsSafe` and `segmentAllowed` are untouched.
- **Tests** (`hooks/lib/bash-policy-core.test.mjs`, existing `none()`/`allow()`
  helpers): `cat $HOME/.ssh/id_rsa`, `ls $HOME`, `test -e $HOME/x` → `none`;
  `cat '$x'` → `none` (fail-closed, pinned so the cost stays visible);
  must-not: `cat src/a.ts`, `git status` stay `allow`.
- **Verify**: `node --test hooks/lib/bash-policy-core.test.mjs` — all green.

### 2.2 `hooks/lib/git-command-core.mjs` — unwrap `env` (AC2)

Extend [system spec §2.1]. [found: `stripHead` (line 136) loops over
`HEAD_WORD` (assignments or `command`) only; `env` is not matched, so
`env FOO=1 git push` reaches `parseGitSegment` as head `env` and yields no
invocation.]

- **Change** (extend): in `stripHead`, before the `HEAD_WORD` test, consume a
  leading `env` word via a new helper `consumeEnvHead(s)`, then loop back to
  the `HEAD_WORD` test. Anchor (signature only):

  ```js
  // consumeEnvHead(s): s starts with the `env` word. Consume `env`, then
  // repeatedly: -i/-p/-v flags, -u NAME pairs, VAR=value assignments
  // (quoted values allowed, as HEAD_WORD already handles), and one `--`
  // terminator. Stop at the first other token and return the remainder.
  // A dangling `-u` (no name follows) consumes the remainder — no
  // invocation results, the fail-safe direction.
  ```

  The helper is string-based, like `stripHead` itself — never token-wise
  (a quoted `VAR="v y"` must not split). The module header's wrapper list
  (lines 8–13) gains `env` alongside assignments and `command`.
- **Example table** (input → `unwrapSegment` result / guard outcome):

  | Input | After unwrap | `decideMutation` |
  |---|---|---|
  | `env FOO=1 git push` | `git push` | block |
  | `env -i git push` | `git push` | block |
  | `env -u HOME A=1 git push` | `git push` | block |
  | `env -- FOO=1 git push` | `git push` | block |
  | `env FOO=1 command git push` | `git push` | block |
  | `VAR=x env A=1 git push` | `git push` | block |
  | `env -p git push` | `git push` | block |
  | `env -u git push` | `` (no invocation) | allow |
  | `env FOO=1 ls` | `ls` (no git) | allow |
  | `env` | `` (no invocation) | allow |

- **Tests**: `git-command-core.test.mjs` — every row above through
  `unwrapSegment`/`parseGitSegment`; `mutation-guard-core.test.mjs` —
  `env FOO=1 git push` and `env A=1 git commit --no-verify -m x` blocked,
  plain `git status` and `env FOO=1 ls` allowed; `secrets-core.test.mjs` —
  one case `env X=1 git add .env` flagged (proves the shared-parser blast
  radius in the good direction).
- **Verify**: `node --test hooks/lib/git-command-core.test.mjs hooks/lib/mutation-guard-core.test.mjs hooks/lib/secrets-core.test.mjs hooks/lib/git-watch-core.test.mjs` — all green.

### 2.3 `hooks/lib/mutation-guard-core.mjs` — `git checkout <path>` / `-f` (AC3)

Extend [system spec §2.1]. [found: only `checkout … --` is in
`MUTATION_PATTERNS` (line 46); `decideMutation` already delegates
subcommand-specific checks as `branchForceDeletes(seg) ?? restoreDiscards(seg)`
(line ~155).]

- **Change** (extend): add a `checkoutDiscards(seg)` helper in the same style
  as `restoreDiscards` and OR it into `mutationWhat`. Over the canonical form,
  using `shellTokens` (quoted operands stay one token):

  ```js
  // checkoutDiscards(seg): null, or "discards working-tree changes"
  //   unquote every token first (the canonical form preserves quoting:
  //   git checkout "src/index.ts" is a discard too), then:
  //   - shortClusterHas(tokens, "f") or a --force token → block
  //   - else any non-flag operand that is path-like → block
  //   - -b / -B (without -f) and bare non-path-like operands → null
  // path-like: contains / or \, or matches /^[^\s/\\][^/\\]*\.[^/\\]+$/ (dot, not first)
  ```

  The header comment (lines 13–18) names the new shapes. `git checkout -` and
  `git checkout HEAD` stay allowed (no slash, no dot).
- **Example table** (input → outcome):

  | Input | Outcome | Why |
  |---|---|---|
  | `git checkout src/index.ts` | block | slash operand |
  | `git checkout index.ts` | block | file shape |
  | `git checkout -f` | block | `-f` |
  | `git checkout --force main` | block | `--force` |
  | `git checkout main` | allow | bare branch operand |
  | `git checkout -b feature/x` | allow | branch creation |
  | `git checkout -` | allow | previous-branch switch |
  | `git checkout feature/x` | block | false positive (slash) — documented |
  | `git checkout Makefile` | allow | limitation (no slash/dot) — documented |
  | `git checkout "src/index.ts"` | block | quoted operand, unquoted first |

- **Tests** (`mutation-guard-core.test.mjs`, existing `blocked()`/`allowed()`
  helpers): every table row.
- **Verify**: `node --test hooks/lib/mutation-guard-core.test.mjs` — all green.

### 2.4 `hooks/lib/mutation-guard-core.mjs` — history-rewrite shapes (AC14)

Extend [system spec §2.1]. [found: `MUTATION_PATTERNS` is a flat regex list;
no history-rewrite entries exist.]

- **Change**: four pattern entries on the canonical form:
  `^git\s+filter-branch\b`, `^git\s+update-ref\s+-d\b`,
  `^git\s+reflog\s+expire\b.*--expire=now\b`, `^git\s+gc\b.*--prune=now\b`
  (each with a `what:` reason naming the history loss).
- **Tests**: one blocked case per shape; must-not: `git gc`,
  `git reflog expire --expire=30d`, `git gc --prune=7.days.ago` allowed.
- **Verify**: `node --test hooks/lib/mutation-guard-core.test.mjs` — all green.

### 2.5 `hooks/lib/skill-gate-core.mjs` — seven stage skills (AC7)

Extend [system spec §2.2]. [found: `STAGE_SKILLS` at line 24;
`skill-gate-core.test.mjs:63` pins "exactly the three".]

- **Change**: `STAGE_SKILLS` becomes
  `["brainstorm", "system-analysis", "system-thinking", "decompositor", "test-analysis", "test-design", "implementation-plan"]`.
  The header comment and the block message are unchanged (they already say
  "full-pipeline stage skills"). `decide()` needs no edit — the fast check
  precedes the role check, so `role-*`/`sh-*`/`dispatch` keep their
  fall-through.
- **Tests**: replace the "exactly the three" test with "exactly the seven";
  extend the existing `for (const skill of STAGE_SKILLS)` loop's coverage to
  assert each is allowed under `mode: "soft"`; add explicit allow cases for
  `dispatch` and `sh-tracker` under `mode: "fast"`.
- **Verify**: `node --test hooks/lib/skill-gate-core.test.mjs hooks/lib/skill-gate.test.mjs` — all green.

### 2.6 Bootstrap default + dogfooding (AC4, AC5)

Extend [system spec §2.3].

- **Change 1** (`skills/bootstrap/SKILL.md`, proposal table row for
  `.spec-gate`, line 54): propose `mode: soft` plus `mutation-guard: on` for
  a new project; `mode: soft` stays the file-gate default; the `.suite-gate`
  row stays as is and is cross-referenced from the `.spec-gate` row. Step 2's
  confirmation rule is untouched. Then `node scripts/compliance.mjs --fix`
  to regenerate `roles/`.
- **Change 2** (new compliance gate, `scripts/compliance.mjs`): exported pure
  `bootstrapProposalFindings(text)` — finding when the bootstrap `SKILL.md`
  proposal does not name `mutation-guard: on` in the `.spec-gate` row;
  pushed from `main()` next to the other per-skill checks. This is the test
  surface for AC4: bootstrap has no `scripts/` and gets none.
- **Change 3** (this repo): commit `.spec-gate` with
  `mode: soft` + `mutation-guard: on` (never `hard`); at delivery,
  `git status --porcelain` shows no untracked `.spec-gate` or chain artifact.
- **Verify**: `node scripts/compliance.mjs` exits 0; manual — run the
  bootstrap flow against a scratch directory, confirm both files are
  proposed before anything is written and carry the stated values after
  confirmation (record in the feature report).

### 2.7 `scripts/compliance.mjs` — CHANGELOG gate (AC6)

Extend [system spec §2.4]. [found: `backtickedNames` (line 1147) and
`countOfSkills` (line 1182, `N skills` shape only) exist; no CHANGELOG check.]

- **Change** (new, pure): `changelogFindings(changelogText, skillNames)` —
  takes only the first `## [` section; scans counts with its own patterns
  `(\d+)\s+skills?\b`, `(\d+)\s+total\b`, and number-word forms via
  `parseEnglishCount`; flags every stated count ≠ `skillNames.length`;
  flags every backticked hyphenated token not in `skillNames` and not in
  the new `NON_SKILL_TOKENS` set (hook/gate names: `mutation-guard`,
  `bash-policy`, `skill-gate`, `spec-gate`, `suite-gate`, `kb-gate`,
  `product-gate`, `config-guard`, `edit-guard`, `secrets-guard`,
  `vuln-guard`, `git-watch`, `codestyle-reminder`, `plan-context`,
  `hook-kit`, `minimax-kit`). Single-word tokens are not checked.
  Pushed from `main()` after `documentedTablesFindings`.
- **Change** (edit, reviewed): the 0.65.0 CHANGELOG section in place —
  `(79 total)` → `(56 total)`, "registers the 79 skills" → "registers the
  56 skills", and the four merged-away names (`process-map`,
  `opportunity-scan`, `portfolio-review`, `business-signoff`) replaced by
  surviving successors or dropped; the new release entry carries the
  migration note (see §2.11).
- **Tests** (`compliance.test.mjs`, injected fixtures): correct first entry;
  wrong count; dead skill name; allowlisted hook name passes; wrong count in
  a lower section passes; number-word count.
- **Verify**: `node scripts/compliance.mjs` exits 0 on the corrected tree;
  `node --test scripts/compliance.test.mjs` — all green.

### 2.8 Validators for prose skills (AC8)

Extend [system spec §2.5]. [found: no shared heading validator exists —
`searched:` `validateDocument` / `requiredHeadings` in `skills/`, `scripts/`,
`hooks/` — no hits; `skills/code-review/` has no `scripts/` yet.]

- **New** `skills/code-review/scripts/report-core.mjs`: pure
  `validateDocument(text, requiredHeadings)` — returns findings for each
  required heading missing or out of order (heading = `^#{1,6}\s+` line,
  fence-aware like `skill-size.mjs`'s `stripFences`, so a heading inside a
  code block never satisfies the check); heading matching normalizes by
  stripping a leading `NN.` numbering and comparing the remaining text
  case-insensitively, order by first occurrence; never judges content. Plus a small
  CLI helper (`parseArgs`/`reportFindings`) the wrappers reuse, following
  `check-value.mjs`'s `main(argv)` shape and 0/1/2 exit codes.
- **New** per-skill wrappers `skills/<name>/scripts/check-<artifact>.mjs`,
  each importing `../../code-review/scripts/report-core.mjs` (uniform depth)
  and declaring its required headings from its own `references/*.md` /
  `templates/*.md`. Naming: report-contract skills → `check-report.mjs`;
  `decompositor` → `check-repo-spec.mjs`; `implementation-plan` →
  `check-plan.mjs`; `project-brief` → `check-brief.mjs`; `qa-api-contract-curator`
  → `check-openapi.mjs` **and** `check-report.mjs` (breaking-change report);
  `qa-manual-test-designer` → `check-case.mjs` (dispatch on H1, see below).
  `lazy` gets `check-report.mjs` like the others [answer: validator as for
  the rest, 2026-12-22].
- **Two non-heading validators** (still over the shared core's findings
  shape, not `validateDocument`):
  - `check-openapi.mjs`: first non-space char `{` → `JSON.parse`, require
    `openapi` (`3.` prefix), `info.title`, `info.version`, `paths`; else
    column-0 YAML key scan for `openapi:`, `info:`, `paths:`, `title:` and
    `version:` inside the `info:` block, and an `openapi:` value matching
    `3\.\d+\.\d+`. Tests: valid YAML, valid JSON, missing `paths`, Swagger
    2.0, malformed JSON, YAML with `info:` but no `version:`.
  - `check-case.mjs`: H1 `Test Case` → required headings `[TC-{ID}]` (any
    `## [TC-…]` heading), `Preconditions`, `Test Steps` (plus the
    `# | Action | Expected Result` table header), `Postconditions`,
    `Test Data`, `Traceability`, `Automation Status`; charter H1 →
    `**Charter:**`, `**Date:**`, `**Tester:**`, `**Time-box:**` fields plus
    `Mission`, `Areas to Explore`, `Setup`, `Session Notes`, `Debrief`.
    Tests: one valid and one malformed artifact of each kind.
- **All 23 wrappers** (from the system spec §2.5 table): `arch-review`,
  `bootstrap`, `bug-hunt`, `code-review`, `decompositor`, `defect-triage`,
  `delivery-report`, `docs-sanity`, `implementation-plan`, `lazy`,
  `project-brief`, `qa-analyze-test-run`, `qa-api-contract-curator`,
  `qa-failure-triage`, `qa-manual-test-designer`, `qa-test-healer`,
  `refactor`, `retro`, `root-cause`, `scouts`, `spec-implementation`,
  `spec-review`, `stand-acceptance`. Each wrapper's `SKILL.md` gains one
  line: run the validator before handoff. Each wrapper gets a
  `check-<artifact>.test.mjs` with a valid and a malformed case; the tests
  are picked up automatically by `scripts/test.mjs` discovery.
- **New** `scripts/validator-exemptions.mjs` exporting
  `VALIDATOR_EXEMPTIONS = [{ skill, reason }]` — exactly the skills without
  a checker: `role-analyst`, `role-architect`, `role-dev`, `role-qa`,
  `role-writer`, `sh-traceability`, `sh-tracker`, `arch-prototyping`,
  `qa-test-writer`, `qa-nfr-analyst` (no standalone document artifact), and
  the pre-existing script skills whose tools are not checkers
  (`business-case`, `change-impact`, `codestyle`, `decision-log`,
  `dispatch`, `kb-index`, `launch-plan`, `product-discovery`,
  `product-glossary`, `product-index`, `readiness-check`,
  `requirements-intake`, `research-synthesis`, `stakeholder-update`,
  `system-analysis`, `test-analysis`, `test-design`, `tech-writer`,
  `trace-audit`, `value-review`). **New** compliance gate
  `validatorPresenceFindings(skillNames, exemptions, hasChecker, hasTest)`:
  a checker is `scripts/*check*.mjs` plus a matching `*.test.mjs`; every
  skill must have either a checker or an index entry, and every index
  entry must really lack a checker (no stale exemptions, no duplicates).
  Pushed from `main()`. This rule needs no notion of "before": it is true
  of the tree at every moment. (Count the entries against the disk at plan
  time — the list above is the recon snapshot.)
- **Verify**: `npm test` green; `node scripts/compliance.mjs` green;
  `node skills/<name>/scripts/check-<artifact>.mjs <valid-fixture>` exits 0
  and on a malformed fixture exits 1 naming the missing heading.

### 2.9 `scripts/check-syntax.mjs` (AC9)

New [system spec §2.6]. [found: `node --check` is not used anywhere today;
`scripts/test.mjs`'s `testFiles` pure-function-over-file-list pattern is
the shape to imitate.]

- **Change**: pure exported `syntaxTargets(fileList)` — tracked `.mjs`
  paths from `git ls-files '*.mjs'`, excluding top-level `roles/` (187 files
  at recon); `main()` runs `spawnSync(process.execPath, ["--check", file])`
  per target and reports failures, exit 1 on any parse error.
- **Wiring**: `package.json` `test` becomes
  `node scripts/test.mjs && node scripts/check-syntax.mjs && node scripts/check-extensions.mjs && node scripts/skill-size.mjs && node scripts/compliance.mjs`.
- **Tests** (`scripts/check-syntax.test.mjs`): `syntaxTargets` keeps
  `hooks/lib/x.mjs`, drops `roles/qa/skills/x.mjs` and non-`.mjs`; a fake
  checker returning a parse error makes the run exit non-zero (fixture).
- **Verify**: `npm test` green; `node scripts/check-syntax.mjs` exits 1 on
  a deliberately broken untracked-then-added `.mjs` fixture (then reverted).

### 2.10 `scripts/copy-skills.test.mjs` (AC10)

New [system spec §2.7]. [found: `scripts/copy-skills.sh:65-69` already
exits **1** (not 2) on an unknown role; the no-overwrite prompt at line 92
reads stdin and defaults to skip on non-`y`.]

- **Change**: tests in the `install-omp-agents.test.mjs` pattern — copy the
  script into a temp layout with a fake `skills/` tree plus a stub
  `scripts/roles.mjs` (or use the real one against the real `skills/` with a
  temp `DEST`), run with `bash`, `HOME` pointed at the temp dir:
  (i) `--role analyst` copies only analyst skills; (ii) `--role nope`
  exits 1 with `unknown role`; (iii) pre-existing skill in `DEST` with
  stdin from `/dev/null` is skipped, not overwritten.
- **Must-not**: `copy-skills.sh` itself and its seven target mappings are
  unchanged.
- **Verify**: `node --test scripts/copy-skills.test.mjs` — all green.

### 2.11 Documentation of newly blocked shapes (AC11)

- `docs/hooks.md`: bash-policy section gains the `$`-expansion block;
  mutation-guard list gains `env`-wrapped mutations, `git checkout <path>`
  / `-f` (with the `feature/x` / `v1.2` false-positive and `Makefile`
  limitation notes), and the four history-rewrite shapes.
- `CHANGELOG.md`: new release entry with a migration note naming the same
  shapes and stating the 0.65.0 correction. Version bump via
  `node scripts/version.mjs set 0.66.0` at ship time [system spec D6],
  followed by `node scripts/compliance.mjs --fix`.
- **Verify**: both documents list the three (plus history-rewrite) shape
  families; `node scripts/compliance.mjs` green (docs parity).

### 2.12 Description cap 512 (AC15)

Extend [system spec §2.9]. [found: `MAX_DESCRIPTION = 1024` at
`scripts/compliance.mjs:133`, enforced in `validateSkill` (line 166) and
`descriptionHygieneFindings` (line 426).]

- **Change**: `MAX_DESCRIPTION` → 512; trim the 13 descriptions above 512:
  `stand-acceptance` (641), `product-discovery` (627), `system-analysis`
  (625), `test-design` (611), `readiness-check` (607), `value-review`
  (603), `qa-test-writer` (603), `delivery-report` (563),
  `qa-nfr-analyst` (553), `qa-manual-test-designer` (548),
  `qa-analyze-test-run` (546), `qa-test-healer` (544), `qa-failure-triage`
  (522). Keep the trigger phrase and the negative-space routing in every
  one; `roles/` regenerated with `--fix`.
- **Verify**: `node scripts/compliance.mjs` green; a scripted count shows
  no description above 512.

### 2.13 Thin checker tests (AC16)

Extend [system spec §2.10]. [found at recon, ≤ 3 top-level `test(` calls:]

- `skills/brainstorm/scripts/check-ambiguity.test.mjs` (3),
  `skills/change-impact/scripts/lib/codemap-fixture.test.mjs` (2),
  `skills/codestyle/scripts/lib/codestyle-fs.test.mjs` (2),
  `skills/decision-log/scripts/decision-check.test.mjs` (3),
  `skills/kb-index/scripts/lib/kb-fixture.test.mjs` (1),
  `skills/launch-plan/scripts/launch-check.test.mjs` (3),
  `skills/product-glossary/scripts/glossary-check.test.mjs` (3),
  `skills/product-index/scripts/lib/product-fixture.test.mjs` (2),
  `skills/requirements-intake/scripts/requirements-check.test.mjs` (3),
  `skills/stakeholder-update/scripts/update-check.test.mjs` (3),
  `hooks/lib/git-watch-host.test.mjs` (3).
- **Change**: each gains a clean-input case, a finding case, and a boundary
  case (fixture edge for the `*-fixture` libraries). Re-count at plan time;
  a file already above 3 tests is dropped, not padded.
- **Verify**: `npm test` green.

### 2.14 Live-host validation record (AC13)

No code [system spec §2.11]. The feature report
(`docs/chains/2026-12-21-hardening-audit-findings/reports/`) records the
manual seven-host procedure (Claude Code, ZCode, Codex, pi, oh-my-pi,
OpenCode, MiniMax Code): enable `mutation-guard: on`, run the three probe
commands (`cat $HOME/.ssh/id_rsa`, `env FOO=1 git push`, `git checkout
src/index.ts`), record block/allow and the host's own version string.
CHANGELOG and release notes make no live-host verification claim.

## 3. Repo-side contracts

- **C1 — Guard-core decision contracts** [system spec §3 C1]: this repo owns
  both sides. `bash-policy-core.decideApproval`, `mutation-guard-core.decideMutation`
  and `git-command-core.unwrapSegment/parseGitSegment` keep their signatures;
  only the classifications in §2.1–2.4 change. The `env` unwrap is in the
  shared parser, so `secrets-core` and `git-watch` consume it too — their
  test files are part of this repo spec's evidence, not optional.
- **C2 — `.spec-gate` schema** [system spec §3 C2]: read by `spec-core.mjs`
  (`readGateConfig` → `mutationGuard`); this repo adds the committed
  `.spec-gate` and the bootstrap proposal, no schema change.
- **C3 — Skill validator CLI contract** [system spec §3 C3]: implemented by
  `skills/code-review/scripts/report-core.mjs` + 23 wrappers (§2.8):
  `node scripts/check-<artifact>.mjs <artifact-path>`, exit 0/1/2.
- **C4 — Compliance CHANGELOG gate** [system spec §3 C4]: implemented by
  `changelogFindings` (§2.7), first-entry scope only.

## 4. Invariants this repo upholds

1. Any `$` is never auto-approved. [system spec §4.1] — checked by
   `hooks/lib/bash-policy-core.test.mjs`.
2. `env`-wrapping never hides a git invocation. [system spec §4.2] —
   checked by `git-command-core`, `mutation-guard-core` and `secrets-core`
   tests.
3. Path-like / `-f` checkout blocked; branch creation and plain switches
   allowed. [system spec §4.3] — checked by
   `mutation-guard-core.test.mjs`.
4. Fast profile blocks all seven stage skills; `dispatch`/`role-*`/`sh-*`
   allowed. [system spec §4.4] — checked by `skill-gate-core.test.mjs`.
5. No validator judges content. [system spec §4.5] — checked by
   `report-core` tests (nonsense content with correct headings passes).
6. `roles/` is never hand-edited. [system spec §4.6] — checked by the
   compliance byte-parity gate (`node scripts/compliance.mjs`).
7. No live-host verification claim. [system spec §4.7] — checked by
   arch-review of the feature report and release notes.

## 5. Tests

Conventions, all verified in recon: plain `node --test`, no dependencies;
test files sit beside their module (`hooks/lib/*.test.mjs`,
`scripts/*.test.mjs`, `skills/<name>/scripts/*.test.mjs`) and are discovered
automatically by `scripts/test.mjs` (outside `roles/`). Checker tests inject
fixtures (pure `*Findings` functions); shell-script tests build temp layouts
and spawn `bash`. Every invariant in §4 names its test file. The full run is
`npm test` (Node 18 and 22, CI jobs `ci-gate`, `ci-gate-windows`,
`ci-gate-node-18` [found: `.github/workflows/ci.yml`]); AC12 requires the
baseline to stay green with no test removed except the two pinning buggy
behaviour (the `STAGE_SKILLS` "exactly the three" test and any
`env`-blind parser test), each justified in its change.

## 6. Order and dependencies

Single repository — no cross-repo waits. In-repo order, because later steps
consume earlier ones:

1. Guard cores (§2.1–2.4) — independent of each other; `env` unwrap first
   (mutation-guard tests depend on it).
2. `skill-gate` (§2.5), description cap (§2.12) — independent.
3. `report-core` + wrappers + exemption index (§2.8) — wrappers depend on
   the core; the compliance presence gate depends on the index.
4. `check-syntax` (§2.9) and `copy-skills` tests (§2.10) — independent.
5. Compliance gates (§2.6, §2.7) last — they must pass over the finished
   tree (bootstrap assertion, CHANGELOG gate, validator presence).
6. Docs + CHANGELOG + version bump (§2.11), `roles/` regeneration, and the
   committed `.spec-gate` (§2.6) at the end — delivery state.
7. Live-host record (§2.14) is post-release, never blocking 1–6.

Nothing outside this repo waits for this one; the feature is complete when
`npm test` is green on Node 18 and 22 and the delivery checks in §2.6/§2.11
pass.

## 7. Review focus

Carried from the system spec §7, all owned by plan tasks / test-design:

- `git checkout` dot-only operand (`checkout v2` — a tag) blocked by the
  dot rule; confirm acceptable or narrow to `name.ext`. Owner: plan task §2.3.
- `env -u` with a quoted name, and `git -C` globals after `env` unwrapping.
  Owner: `git-command-core` tests (§2.2).
- `$` inside single quotes blocked by the bare-`$` rule — pinned in a test
  so the fail-closed cost stays visible (§2.1).
- `check-openapi.mjs` column-0 scan: an `info:` block followed by a nested
  `title:` under `components:` must not satisfy the `info:` check.
  Owner: `check-openapi.test.mjs`.
- Validator heading detection: duplicates and headings inside code fences
  must not satisfy the order check. Owner: `report-core` tests (§2.8).
- `copy-skills.sh` prompt on non-tty stdin (EOF → no overwrite).
  Owner: `copy-skills.test.mjs` case (iii).
- `qa-manual-test-designer` case files authored without the template's
  `Traceability` section — validator must name it, not pass silently.
  Owner: `check-case.test.mjs`.

## 8. Open questions

| # | Question | Working assumption | Risk if wrong | Blocking |
|---|---|---|---|---|
| 1 | Release version number? | 0.66.0, owner confirms at release [system spec D6]. | Only `version.mjs` arguments and the CHANGELOG heading change. | no |
| 2 | `lazy` validator? | **Answered 2026-12-22: validator as for the other report skills** [answer]. | None remaining — `check-report.mjs` for `lazy` is in §2.8. | no |

## 9. Decisions and rationale

### D1 — `env` consumption in `stripHead`, not a separate unwrap pass

- **Context**: `stripHead` already loops over `HEAD_WORD` prefixes; `env`
  needs flag consumption (`-i`/`-p`/`-v`, `-u NAME`) that a single regex
  cannot express.
- **Decision**: a `consumeEnvHead` helper inside the same loop, consuming
  flags/assignments/`--` repeatedly in any order until a non-matching token.
- **Alternatives rejected**: a second pass after `stripHead` (an `env` behind
  an assignment, `VAR=x env A=1 git push`, would be missed); extending
  `HEAD_WORD` with an `env` alternative (the helper's flag logic does not
  fit a regex, and a greedy one would eat `git` itself).
- **Consequences**: one place decides what counts as a wrapper; every
  consumer inherits it.

### D2 — Checkout discrimination as a `restoreDiscards`-style helper

- **Context**: `decideMutation` already special-cases subcommands
  (`branchForceDeletes`, `restoreDiscards`) instead of regexing them.
- **Decision**: `checkoutDiscards(seg)` joins that family and is OR-ed into
  `mutationWhat`.
- **Alternatives rejected**: another `MUTATION_PATTERNS` regex (operand
  tokenization, flag clusters and the `-b` exemption do not fit a pattern);
  blocking every operand (contradicts AC3's `git checkout main` must-not).
- **Consequences**: the heuristic lives in one named, table-tested function.

### D3 — `lazy` keeps a validator

- **Context**: `lazy`'s report is 1–2 inline chat lines; a file-path
  validator cannot run on chat output.
- **Decision**: `lazy` gets `check-report.mjs` like the other report skills
  [answer, 2026-12-22] — the report is written to a file and validated,
  same as every other report skill.
- **Alternatives rejected**: exemption for `lazy` (a standing exception for
  the one skill whose report is most likely to drop the Summary/Next
  actions lines).
- **Consequences**: 23 wrappers, not 22; the exemption index does not list
  `lazy`.

## 10. Amendments

- 2026-12-22: initial draft from the system spec (draft, 2026-12-22); `lazy`
  validator decision settled with the user in this session — see §9 D3.
- 2026-12-22: test-analysis gaps pass (reports/gaps.md) — F1–F4, F6 applied:
  checkout unquoting + `shortClusterHas` reuse (§2.3), dangling `env -u`
  (§2.2), validator-presence gate redefined over `*check*.mjs` + exemption
  index (§2.8), report-core heading normalization (§2.8). F5 (secrets-core
  AC) left as a proposal pending owner approval of the business spec.
