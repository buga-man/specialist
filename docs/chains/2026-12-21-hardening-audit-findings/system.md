---
id: 2026-12-21-hardening-audit-findings-system
parent: 2026-12-21-hardening-audit-findings
children: [2026-12-21-hardening-audit-findings-specialist]
depends-on: []
related: [2026-12-11-plugin-review]
decisions: []
status: draft
last-updated: 2026-12-22
---

# Hardening audit findings — implementation specification

- Date: 2026-12-22
- Status: draft
- Business spec: [spec.md](spec.md)
- Related specs: `2026-12-11-plugin-review` (docs/reviews/) — the previous review of the same plugin; this spec closes holes the earlier review class did not cover
- Repositories affected: `specialist` (this repository only — no cross-repo contracts)

## 1. System view

One repository. The change lands in three planes that share one test run
(`npm test` = `scripts/test.mjs` + `check-extensions.mjs` + `skill-size.mjs` +
`compliance.mjs` [found: `package.json` scripts]):

```text
hosts (Claude/ZCode, Codex, MiniMax, pi/omp, OpenCode)
  └─ thin adapters (hooks/lib/*-<host>.mjs)
       └─ pure cores: bash-policy-core, git-command-core (shared parser),
            mutation-guard-core, skill-gate-core, secrets-core, git-watch-*
skills/ (56 SKILL.md, 33 prose-only) ── compliance.mjs / skill-size.mjs gates
  └─ roles/  (DERIVED byte-identical mirrors — regenerated, never hand-edited)
```

```text
before → after
  git-command-core.stripHead:  VAR=x | command          →  + env (assignments, -i, -u, --)
  bash-policy PLUMBING_RE:     $( ${ ` < > | &         →  + any bare $
  mutation-guard checkout:     only `checkout … --`    →  + path-like operand, -f/--force
  skill-gate STAGE_SKILLS:     3 stage skills          →  7 stage skills
  prose skills:                0 validators             →  23 validators over one shared core
  compliance:                  README/docs parity only  →  + CHANGELOG first-entry gate,
                                                          + prose-validator presence gate
```

Blast radius is concentrated in `hooks/lib/git-command-core.mjs`: its consumers are
`mutation-guard-core`, `secrets-core` (via `gitInvocations`) and `git-watch`
(via `secrets-core`) [found: imports in `hooks/lib/mutation-guard-core.mjs:31`,
`hooks/lib/secrets-core.mjs:28`]. Every guard-core change below is therefore
verified through the other consumers' existing tests, not only its own.

## 2. Changes by repository

### specialist

#### 2.1 Guard cores (AC1, AC2, AC3, AC14)

- **`hooks/lib/bash-policy-core.mjs` — bare `$` is plumbing** [spec AC1] [found:
  `PLUMBING_RE` at `hooks/lib/bash-policy-core.mjs:48` covers `$(\{` only, so
  `cat $HOME/.ssh/id_rsa` passes `pathTokenIsSafe`]. Add `\$` to `PLUMBING_RE`.
  Consequence, accepted fail-closed: a literal `$` inside single quotes
  (`cat '$x'`) also reads as "none" — the host's permission flow decides, nothing
  is auto-approved on a guess. Tests in `bash-policy-core.test.mjs`:
  `cat $HOME/.ssh/id_rsa`, `ls $HOME`, `test -e $HOME/x` → `none`;
  `cat src/a.ts`, `git status` stay `allow` (must-not).
- **`hooks/lib/git-command-core.mjs` — unwrap `env`** [spec AC2] [answer #2: in
  the shared parser]. Extend `stripHead` so a leading `env` word is consumed
  together with its `-i`/`-p`/`-v` flags, its `-u NAME` pairs, its
  `VAR=value` assignments and a `--` terminator — consumed repeatedly in any
  order until a non-option, non-assignment token — after which `command`
  stripping applies again (`env FOO=1 command git push`, `VAR=x env A=1 git push`,
  `env -p git push`). `env` with no git
  behind it yields no invocation, as today. Consumers inherit the unwrap:
  `mutation-guard` blocks `env FOO=1 git push` and
  `env A=1 git commit --no-verify -m x`; `secrets-core` and `git-watch` see
  through the same wrapper. Tests in `git-command-core.test.mjs` (unwrap shapes:
  `env`, `env -i`, `env -u X`, `env --`, `env` + assignments, `env` alone) and
  `mutation-guard-core.test.mjs` (blocked env-wrapped push/commit, allowed plain
  `git status` and non-git `env` use).
- **`hooks/lib/mutation-guard-core.mjs` — `git checkout <path>` and `-f`**
  [spec AC3] [answer #1: path-like heuristic]. Add a checkout check alongside
  the existing `checkout … --` pattern, over the canonical form:
  block when (a) any `-f`/`--force` token or short-flag cluster containing `f`
  is present, or (b) any operand is path-like — contains `/` or `\`, or matches
  a file shape (`<name>.<ext>`, dot not first). `git checkout -b`/`-B` without
  `-f` is branch creation and stays allowed; a bare non-path-like operand
  (`main`, `-`, `HEAD`) is a branch/ref switch and stays allowed.
  Known false positive, accepted and documented in `docs/hooks.md`: a branch
  named `feature/x` (slash) or `v1.2` (dot) is blocked; the user runs it
  themselves, per the guard's existing escape hatch. Known limitation, also
  documented there: an extensionless root file (`git checkout Makefile`,
  `git checkout Dockerfile`) has neither slash nor dot and is indistinguishable
  from a branch name without filesystem access — it stays allowed; closing it
  would require the I/O the pure core forbids (see §9 D6). Tests:
  `git checkout src/index.ts`, `git checkout index.ts`, `git checkout -f`,
  `git checkout --force main` blocked; `git checkout main`,
  `git checkout -b feature/x`, `git checkout -` allowed. The module header
  comment (lines 13–18) is updated to name the new shapes.
- **`hooks/lib/mutation-guard-core.mjs` — history-rewrite shapes** [spec AC14;
  §8 Q5 working assumption: block if local]. Four `MUTATION_PATTERNS` additions,
  all local regexes on the canonical form: `git filter-branch`, `git update-ref -d`,
  `git reflog expire --expire=now`, `git gc --prune=now` (the `--prune` value
  matched as written, `--prune=now` only — a plain `git gc` and a non-`now`
  prune stay allowed). One test per shape, plus must-not tests for `git gc`
  and `git reflog expire --expire=30d`.

#### 2.2 Skill-gate fast profile (AC7)

- **`hooks/lib/skill-gate-core.mjs`** [spec AC7] [found: `STAGE_SKILLS` =
  three skills at `hooks/lib/skill-gate-core.mjs:24`]: extend to the seven
  pipeline stages — `brainstorm`, `system-analysis`, `system-thinking`,
  `decompositor`, `test-analysis`, `test-design`, `implementation-plan`.
  The block message is unchanged (it already points at the fast lane).
  Tests in `skill-gate-core.test.mjs`: each of the seven blocked under
  `mode: fast`, allowed under `soft`; the existing test pinning "exactly the
  three" is replaced by the seven (justified removal — it pinned the buggy
  behaviour, AC12). `dispatch`, `role-*`, `sh-*` and unknown skills stay
  allowed by the existing fall-through; add explicit allow-tests for
  `dispatch` and a `sh-*` skill under `fast` if not already covered.

#### 2.3 Bootstrap default and dogfooding (AC4, AC5)

- **`skills/bootstrap/SKILL.md`** [spec AC4] [found: proposal table row at
  `skills/bootstrap/SKILL.md:54` — "guards stay off until asked"]: the
  `.spec-gate` proposal for a **new** project carries `mutation-guard: on`
  (proposed, never written before confirmation — the confirmation rule in
  step 2 is unchanged); `mode: soft` stays the default; the `.suite-gate` row
  (detected test command, proposed) is kept and cross-referenced in the
  `.spec-gate` row. Existing projects: bootstrap never re-creates an existing
  `.spec-gate`, so no guard is silently switched on for them. Verification:
  a compliance assertion that the bootstrap `SKILL.md` proposal names
  `mutation-guard: on` (bootstrap has no `scripts/` today; do not invent a
  second test surface — the gate is the test), plus a manual confirmed-flow
  run recorded in the feature report. `roles/` mirrors regenerated with
  `node scripts/compliance.mjs --fix`.
- **This repository's `.spec-gate`** [spec AC5]: commit it with
  `mode: soft` and `mutation-guard: on` (not `hard`). Delivery check:
  `git status --porcelain` shows no untracked `.spec-gate` or feature
  artifact; the chain folder holds only committed files.

#### 2.4 CHANGELOG honesty gate (AC6)

- **`scripts/compliance.mjs`** [spec AC6] [answer #4: first entry only]
  [found: compliance checks README/docs parity but not CHANGELOG]. New check:
  parse only the first `## [` release section of `CHANGELOG.md`. (i) Every
  stated skill count — `(\d+) skills`, `(\d+) total`, and number-word forms —
  must equal the number of `skills/*` directories. The existing
  `countOfSkills` [found: `scripts/compliance.mjs:1182`] only matches the
  `N skills` shape, so `(79 total)` escapes it — the gate needs its own
  count scan, not a reuse. (ii) Every backticked hyphenated token in that
  section must be a current skill or a member of an explicit
  `NON_SKILL_TOKENS` allowlist (hook/gate names: `mutation-guard`,
  `bash-policy`, `skill-gate`, …) — a bare `^[a-z][a-z0-9-]*$` rule would
  false-positive on every hook name the entry legitimately mentions.
  Single-word tokens are not checked. Older sections are frozen history and
  are not checked. Fixture tests in `compliance.test.mjs`: correct first
  entry exits 0, wrong count exits 1, dead skill name exits 1, allowlisted
  hook name passes, a wrong count in a *lower* section does not fail.
- **Correction of the 0.65.0 entry** [spec AC6 must-not: explicit, reviewed
  edit, not silent history rewrite]: in the same release, edit the 0.65.0
  section in place — `(79 total)` → `(56 total)`, "registers the 79 skills" →
  "registers the 56 skills", and replace the four merged-away names
  (`process-map`, `opportunity-scan`, `portfolio-review`, `business-signoff`)
  with their surviving successors or drop them; the new release's entry
  carries a migration note stating the 0.65.0 entry was corrected. The new
  release's entry is itself the first section, so it passes the new gate.

#### 2.5 Structural validators for prose skills (AC8)

- **Shared core** [answer #3: shared core, document-artifact scope]. New pure
  module `skills/code-review/scripts/report-core.mjs` (code-review owns the
  report contract [found: `skills/code-review/references/report-contract.md`,
  generated mirrors beside every report skill]) exporting
  `validateDocument(text, requiredHeadings)` — presence of the required
  headings in order, nothing more: no content, verdict or finding judgment
  (AC8 must-not). Precedent for cross-skill imports:
  `skills/product-index/scripts/product.mjs:43` imports `kb-index`'s lib.
  CLI contract in §3 (C3).
- **23 skills, 24 wrapper files.** Each in-scope skill gains
  `skills/<name>/scripts/check-<artifact>.mjs` (thin: imports the shared core,
  declares the required headings taken from that skill's own
  `references/report-contract.md` / `*-format.md` / case templates) and a
  `check-<artifact>.test.mjs` with a valid-artifact and a malformed-artifact
  case. Its `SKILL.md` gains one line: run the validator before handoff.
  In scope (document artifact with fixed structure prescribed by the skill):
  `arch-review`, `bootstrap`, `bug-hunt`, `code-review`, `decompositor`,
  `defect-triage`, `delivery-report`, `docs-sanity`, `implementation-plan`,
  `lazy` (report core, collapsed), `project-brief`, `qa-analyze-test-run`,
  `qa-api-contract-curator` (breaking-change report via the report core;
  OpenAPI itself: `check-openapi.mjs`, both formats — JSON via `JSON.parse`,
  YAML via a column-0 key scan, no parser: required top-level `openapi:`,
  `info:`, `paths:`; `info:` block must carry `title:` and `version:`;
  `openapi:` value must be `3.x` — Swagger 2.0 fails, per the skill's
  normalize-to-OpenAPI-3.x rule; see `references/openapi-structure.md`),
  `qa-failure-triage`, `qa-manual-test-designer` (`check-case.mjs`, dispatched
  on the H1 from `templates/`: `Test Case` → `[TC-{ID}]` heading, Preconditions,
  Test Steps table, Postconditions, Test Data, Traceability, Automation Status;
  charter H1 → Charter/Date/Tester/Time-box, Mission, Areas to Explore, Setup,
  Session Notes, Debrief), `qa-test-healer`, `refactor`, `retro`, `root-cause`, `scouts`,
  `spec-implementation`, `spec-review`, `stand-acceptance`.
- **Exemption index** [answer #3]. New `scripts/validator-exemptions.mjs`
  exporting `VALIDATOR_EXEMPTIONS = [{ skill, reason }]` — prose skills
  exempt from the presence gate: every `role-*` and `sh-*` (no standalone
  artifact [spec §2 assumption]), plus `arch-prototyping` (verdict lands
  inside the host spec/decision corpus; the prototype is code),
  `qa-test-writer` (primary artifact is test code/fixtures), `qa-nfr-analyst`
  (primary artifact is generated code/config; its finding reports reuse the
  code-review report core), plus the pre-existing script skills whose
  tools are not checkers (the index enumerates exactly the skills without
  a `scripts/*check*.mjs` checker — 30 entries, verified against the disk).
  Compliance asserts: every skill has either a `*check*.mjs` plus a
  matching `*.test.mjs` or an index entry, and every index entry really
  lacks a checker (no stale exemptions, no duplicates). `roles/` mirrors
  regenerated.

#### 2.6 `.mjs` syntax pass (AC9)

- **New `scripts/check-syntax.mjs`**, wired into `package.json` `test`
  between `test.mjs` and `check-extensions.mjs`. Pure
  `syntaxTargets(fileList)` selects tracked `.mjs` files outside `roles/`
  (input from `git ls-files '*.mjs'`); the checker runs `node --check` per
  file (syntax only, zero dependencies, Node 18/22). A fixture test injects a
  file list and a fake checker to prove a parse error exits non-zero.
  Must-not honoured: no new dependency, no TypeScript compiler.

#### 2.7 `copy-skills.sh` tests (AC10)

- **New `scripts/copy-skills.test.mjs`** following the
  `install-omp-agents.test.mjs` spawn pattern: run the script in temp
  directories and assert (i) `--role <known>` copies only that role's skills,
  (ii) an unknown role exits non-zero with the unknown-role error, (iii) an
  existing skill is not overwritten when the confirmation prompt gets no
  `y` (non-tty stdin). The seven known target mappings and the script itself
  are unchanged [found: `scripts/copy-skills.sh:35-92` already implements
  the unknown-role error and the prompt; only coverage was missing].

#### 2.8 Documentation of newly blocked shapes (AC11)

- **`docs/hooks.md`**: bash-policy section gains the `$`-expansion block;
  mutation-guard list gains `env`-wrapped mutations, `git checkout <path>` /
  `-f`, and the four history-rewrite shapes, with the `feature/x` / `v1.2`
  false-positive note. **CHANGELOG** new release entry: migration note naming
  the same shapes. Both land in the same release as the guard changes.

#### 2.9 Description cap 512 (AC15)

- **`scripts/compliance.mjs`** [found: `MAX_DESCRIPTION = 1024` at
  `scripts/compliance.mjs:133`]: lower to 512. Trim the 13 descriptions
  above 512 characters (recon: `stand-acceptance` 641 down to
  `delivery-report` 563) without losing trigger or negative-space routing;
  compliance stays green. `roles/` mirrors regenerated.

#### 2.10 Thin checker tests (AC16)

- Add clean / finding / boundary cases to every checker test file with
  ≤ 3 top-level tests at implementation start: `skills/brainstorm/scripts/check-ambiguity.test.mjs`,
  `skills/change-impact/scripts/lib/codemap-fixture.test.mjs`,
  `skills/codestyle/scripts/lib/codestyle-fs.test.mjs`,
  `skills/decision-log/scripts/decision-check.test.mjs`,
  `skills/kb-index/scripts/lib/kb-fixture.test.mjs`,
  `skills/launch-plan/scripts/launch-check.test.mjs`,
  `skills/product-glossary/scripts/glossary-check.test.mjs`,
  `skills/product-index/scripts/lib/product-fixture.test.mjs`,
  `skills/requirements-intake/scripts/requirements-check.test.mjs`,
  `skills/stakeholder-update/scripts/update-check.test.mjs`,
  `hooks/lib/git-watch-host.test.mjs`. For fixture-library tests the
  "boundary" case is a fixture edge (empty/malformed fixture), not a
  finding. Re-count at plan time; a file already above 3 tests is dropped
  from the list, not padded.

#### 2.11 Live-host validation record (AC13)

- No code. The feature report (`docs/chains/2026-12-21-hardening-audit-findings/reports/`)
  records the manual seven-host validation procedure (pi, oh-my-pi, Codex,
  OpenCode, MiniMax, Claude Code/ZCode) and states that live behaviour is
  TBD; CHANGELOG and release notes make no live-host verification claim
  for this feature.

## 3. Contracts

- **C1 — Guard-core decision contracts** (bash-policy, mutation-guard, git-command-core parser).
  - Parties: host adapters (`hooks/lib/*-<host>.mjs`) call the pure cores; the cores never touch I/O.
  - Purpose: one decision per command shape, shared by every host, so a shape seen through by one guard cannot evade another.
  - Fields/parameters: `decideApproval(command) → { decision: "allow" | "none", reason? }`; `decideMutation(command, opts) → { action: "allow" | "block", reason? }`; `unwrapSegment(segment) → string` (wrapper-free segment); `parseGitSegment(segment) → { gitArgs, subcommands, dir, rest, segment, globals } | null`.
  - Example pair: input `env FOO=1 git push` → `decideMutation` returns `{ action: "block", reason: "…pushes to a remote" }`; input `cat $HOME/.ssh/id_rsa` → `decideApproval` returns `{ decision: "none" }`.
  - Error table: unrecognized shape → `none` (bash-policy, fail-closed) / `allow` (mutation-guard, documented fail-open parse); unbalanced quote → naive split, segments unrecognized; `env` with no git behind → no invocation.
  - Limits: no limits on command length or segment count; unwrap is one `bash -c`/`sh -c` level deep (unchanged).
  - Compatibility: **breaking** for the three newly blocked shape families (`$`-expansions, `env`-wrapped mutations, path/`-f` checkout, history-rewrite shapes) — commands that were previously auto-approved or unblocked are now decided by the host flow or blocked. Migration plan: no migration — the shapes were never legitimate; the blocked shapes are named in `docs/hooks.md` and the CHANGELOG migration note in the same release (AC11). All other decisions are byte-identical to today.
  - Verified by: `hooks/lib/bash-policy-core.test.mjs`, `hooks/lib/mutation-guard-core.test.mjs`, `hooks/lib/git-command-core.test.mjs`, plus `secrets-core.test.mjs` and `git-watch-*.test.mjs` for the shared-parser blast radius.
- **C2 — `.spec-gate` file schema** (bootstrap proposal, dogfooding, all gate hooks).
  - Parties: `skills/bootstrap` proposes, `hooks/lib/*` read; the user confirms before any write.
  - Purpose: per-project opt-in for behaviour-changing gates.
  - Fields/parameters: `mode: off | soft | hard | fast` (default proposal `soft`); `mutation-guard: on | off`; `role: <name>` (optional pin); `.suite-gate` is a separate file holding one test command line.
  - Example pair: proposed new-project `.spec-gate` content is `mode: soft` + `mutation-guard: on`; a project without the line keeps the hook silent.
  - Error table: missing file → all gates off (fail-safe); unknown key → ignored by readers; `mode: hard` never proposed by default.
  - Limits: no limits; one key per line, `key: value` shape as today.
  - Compatibility: **additive** for existing projects (no existing file is rewritten); **breaking** only for new projects, whose default posture tightens by design (AC4). Migration plan: none — new projects only; existing projects opt in by editing the file.
  - Verified by: compliance assertion on the bootstrap proposal text; manual confirmed-flow run recorded in the feature report; `hooks/lib/spec-gate.test.mjs` and `mutation-guard.mjs` opt-in tests.
- **C3 — Skill validator CLI contract** (all 23 `check-*.mjs` wrappers over `report-core.mjs`).
  - Parties: the skill (authoring agent) runs the validator before handoff; CI runs the wrappers' tests, not the artifacts.
  - Purpose: structural checking of a document artifact — required headings, in order.
  - Fields/parameters: argv `node scripts/check-<artifact>.mjs <artifact-path>`; `validateDocument(text, requiredHeadings) → string[]` (findings, empty = valid).
  - Example pair: input a review report with `## Summary` … `## Verdict` … `## Next actions` → exit 0; input missing `## Verdict` → exit 1 with a finding naming `## Verdict`.
  - Error table: exit 0 valid; exit 1 findings (stdout lists each missing/out-of-order heading); exit 2 usage or unreadable file (stderr).
  - Limits: headings only — no content, severity, or verdict judgment; duplicate headings are findings only when they break required order.
  - Compatibility: **additive** — new files and one instruction line per `SKILL.md`; no existing checker changes behaviour.
  - Verified by: one `check-<artifact>.test.mjs` per validator (valid + malformed cases) and the compliance presence gate.
- **C4 — Compliance CHANGELOG gate** (first-entry check in `scripts/compliance.mjs`).
  - Parties: `compliance.mjs` (gate) reads `CHANGELOG.md` and `skills/`; authors write the release entry.
  - Purpose: the topmost release entry must tell the truth about the corpus.
  - Fields/parameters: checked — skill counts in all notations, backticked bare skill-id tokens; unchecked — every section below the first.
  - Example pair: first entry stating `(56 total)` with only current skill names → pass; first entry stating `(79 total)` → finding `CHANGELOG.md: … says 79 skills — the tree has 56`.
  - Error table: wrong count or dead skill name in the first entry → compliance exits 1 with a finding; malformed/missing first section → finding (gate cannot verify).
  - Limits: first section only; historical sections are frozen and never re-checked.
  - Compatibility: **additive** for future releases; the one-time 0.65.0 in-place correction is an explicit reviewed edit in this release (see §2.4), not a gate side effect.
  - Verified by: `scripts/compliance.test.mjs` fixtures (correct, wrong count, dead name, wrong count below the first section).

## 4. Invariants

1. A command containing any `$` is never auto-approved by `bash-policy`. Source: [spec] AC1. Checked by: `bash-policy-core.test.mjs` `$`-expansion cases.
2. `env`-wrapping never hides a git invocation from any consumer of `git-command-core`. Source: [spec] AC2; decision record D2. Checked by: `git-command-core.test.mjs` + `mutation-guard-core.test.mjs` + `secrets-core.test.mjs`.
3. `git checkout` of a path-like operand or with `-f`/`--force` is blocked; branch creation (`-b`/`-B` without `-f`) and plain branch switches are not. Source: [spec] AC3; decision record D1. Checked by: `mutation-guard-core.test.mjs`.
4. Under `mode: fast`, every one of the seven pipeline stage skills is blocked and `dispatch`/`role-*`/`sh-*` are not. Source: [spec] AC7. Checked by: `skill-gate-core.test.mjs`.
5. No validator judges content — only required headings and their order. Source: [spec] AC8 must-not. Checked by: `report-core` tests (a report with nonsense content but correct headings passes) + arch-review.
6. `roles/` is never hand-edited; every `skills/` change is mirrored by `compliance.mjs --fix`. Source: [found] `scripts/test.mjs` header — roles are derived artifacts. Checked by: `scripts/compliance.mjs` byte-parity gate (a test gate).
7. No live-host behaviour is claimed verified in any release artifact of this feature. Source: [spec] AC13. Checked by: feature report and arch-review of the release notes.

## 5. Data migration and rollback

No stored data changes: no database, no schema, no persisted state. The only
stateful artefacts are text files — `.spec-gate` (this repository, committed),
`CHANGELOG.md`, `docs/hooks.md`, `skills/*`, and the derived `roles/` mirrors.

- **Migration**: none. New behaviour applies on the next checkout; the
  `0.65.0` CHANGELOG correction is an in-place reviewed edit, not a rewrite.
- **Rollback**: `git revert` of the feature commits restores the previous
  guard behaviour, the previous `STAGE_SKILLS`, and the previous
  `MAX_DESCRIPTION` in one step. The committed `.spec-gate` reverts with the
  same commit; a project that wants the old posture edits its own
  `.spec-gate` (`mutation-guard: off`). Nothing is irreversible — the only
  permanent record is the CHANGELOG correction, which is itself a reviewed
  commit that can be reverted like any other.

## 6. Impact and risks

- **Behaviour changes (all approved, all documented in the same release):**
  (a) `$`-expansions stop being auto-approved — permission prompt instead
  [spec AC1]; (b) `env`-wrapped git mutations are blocked, including the
  `secrets-core`/`git-watch` visibility gain [answer #2]; (c) `git checkout`
  of paths and `-f` is blocked — branch names containing `/` or a dot are
  false positives [answer #1]; (d) four history-rewrite shapes blocked
  [AC14]; (e) fast profile blocks four additional stage skills [AC7];
  (f) bootstrap proposes `mutation-guard: on` for new projects [AC4];
  (g) skill descriptions over 512 characters are trimmed [AC15].
- **Blast radius**: `git-command-core` (three guard families), `roles/`
  mirrors (every `skills/` edit doubles until regenerated — compliance
  `--fix` is part of every commit), `compliance.mjs` (two new gates can fail
  unrelated docs work until first-entry/validator state is green).
- **Observability**: no metrics or logging infrastructure exists for hooks;
  the observable signal is the block/allow reason text in the host's
  permission flow and the guard-core test suite. No new telemetry is added
  (AC12, Node 18/22 CI jobs are the delivery evidence).
- **Security**: strictly tightening — reads outside the workspace, outward
  pushes, and discards become harder; nothing is granted or exposed.

## 7. Review focus

- `git checkout` operand with a dot but no extension (`checkout v2`) — blocked
  by the dot rule though it is a tag; confirm this is acceptable or narrow to
  `name.ext` with a known extension shape. Owner: implementation plan task for
  §2.1 (extra check, no AC covers it).
- `env` unwrap order: `git -C <dir>` globals *after* `env` unwrapping, and
  `env -u` with a quoted name. Owner: `git-command-core` tests.
- `$` inside single quotes in `bash-policy` — currently blocked by the bare-`$`
  rule; confirm the fail-closed cost is accepted (it is, per §2.1, but qa
  should exercise one case to keep it visible).
- `lazy`'s report is inline chat, not a file. **Resolved 2026-12-22
  (decompositor stage 5): `lazy` gets a validator like the other report
  skills** — write-to-file-then-validate; see the repo spec §9 D3.
- Validator heading detection: duplicate headings and headings inside code
  fences must not satisfy the order check. Owner: `report-core` boundary tests.
- `copy-skills.sh` prompt on non-tty stdin (EOF → no overwrite). Owner:
  `copy-skills.test.mjs` case (iii).

## 8. Open questions

| # | Question | Working assumption | Risk if wrong | Blocking |
|---|---|---|---|---|
| 1 | Release version number for this feature? | **Answered 2026-12-22: 0.66.0** (proposed; owner confirms at release). Pre-1.0 minor bump: 13 musts and breaking behaviour changes match the project's established minor-bump pattern (0.65.0 itself was a feature release); a patch understates it, a major would claim a stable API the plugin does not have. See D6. | If the owner picks differently, only `version.mjs` arguments and the CHANGELOG heading change. | no |
| 2 | Should `bash-policy` resolve symlinks so a workspace symlink pointing outside is not auto-approved? | **Answered 2026-12-22: no, in this feature.** Lexical checks only; the gap is documented as a known limitation. Resolution needs filesystem I/O, which breaks the pure-core rule every guard here obeys, and is host-dependent (Windows junctions, permission errors). See D7. | An agent could still read outside through a planted symlink. | no |
| 3 | Who owns the manual live-host validation, and on which host versions? | **Answered 2026-12-22: the plugin maintainer** (the plugin's only author role, [spec §2 NFR]); versions are recorded per host at validation time from the host itself, not pre-pinned (host SDKs are absent from this repo by design, so any pinned version would be fiction). Procedure goes into the feature report; execution is post-release. See D8. | Host-specific wiring regressions ship unnoticed until a user reports them. | no |

Resolved in this spec (not open): history-rewrite shapes are blocked now
(§2.1, §9); validator scope and shared core (§2.5, §9); CHANGELOG gate scope
(first entry only, §2.4, §9); checkout heuristic (§2.1, §9).

## 9. Decisions and rationale

### D1 — Checkout path-vs-branch by path-like heuristic

- **Context**: `git checkout <path>` discards work and `git checkout <branch>`
  is legitimate; the guard core is pure (no I/O), so "does this operand name
  a file?" cannot be answered from the disk.
- **Decision**: block operands containing `/` or `\` or matching a file
  shape, and any `-f`/`--force`; `-b`/`-B` without `-f` and bare non-path-like
  operands stay allowed [answer #1].
- **Alternatives rejected**: only-slash rule (leaves root files like
  `checkout index.ts` open — the exact AC3 example class); block every
  operand (contradicts AC3's `git checkout main` must-not); filesystem probe
  (breaks the pure-core rule every guard here obeys).
- **Consequences**: branches named `feature/x` or `v1.2` are false positives
  and must be run by the user; documented in `docs/hooks.md`.

### D2 — `env` unwrapping in the shared parser

- **Context**: `env FOO=1 git push` bypasses `mutation-guard`; `stripHead`
  understands only assignments and `command`.
- **Decision**: extend `stripHead` in `git-command-core.mjs` to consume
  `env` with `-i`, `-u NAME`, assignments and `--` [answer #2].
- **Alternatives rejected**: local unwrap in `mutation-guard-core.mjs`
  (leaves `secrets-core` and `git-watch` blind to the same wrapper and
  duplicates the parser); narrow `env` + assignments only (`env -i git push`
  stays an open bypass).
- **Consequences**: three guard families gain visibility at once; their
  existing tests are part of this change's evidence.

### D3 — Validators: document-artifact scope over one shared core

- **Context**: 33 prose skills; not all emit a structured document
  (`qa-test-writer` emits code, `lazy` a collapsed report, `role-*`/`sh-*`
  no artifact at all).
- **Decision**: validators for the 23 skills prescribing a fixed-structure
  document, all over one pure `validateDocument` core owned by `code-review`
  (the report-contract owner), presence enforced by compliance against an
  explicit exemption index [answer #3].
- **Alternatives rejected**: only `report-contract` skills (leaves
  plan/spec/brief/case formats unvalidated — the same drift class);
  validator for every prose skill except `role-*`/`sh-*` (forces fake
  validators onto code generators).
- **Consequences**: the exemption index is a standing decision — adding a
  prose skill requires an explicit index entry or a validator.

### D4 — CHANGELOG gate checks the first entry only

- **Context**: older entries honestly stated counts that were true at their
  release; only the top entry describes the current tree.
- **Decision**: compliance validates counts and skill names in the first
  `## [` section only; the 0.65.0 entry is corrected by an explicit reviewed
  edit in this release [answer #4].
- **Alternatives rejected**: check the whole CHANGELOG (historical entries
  with merged-away names fail forever — needs a permanent allowlist);
  counts-only (dead names in the top entry never caught).
- **Consequences**: the top entry is a gated artefact from now on; the
  correction is visible in git history, not silent.

### D5 — History-rewrite shapes blocked now

- **Context**: `filter-branch`, `update-ref -d`, `reflog expire --expire=now`,
  `gc --prune=now` are the same outward class as the guarded shapes and the
  fix is four local patterns.
- **Decision**: block all four now [spec AC14 + §8 Q5 working assumption].
- **Alternatives rejected**: defer with a record (leaves known history
  rewrites unguarded for another cycle; the cost of blocking is four regexes).
- **Consequences**: plain `git gc` / non-`now` prune stay allowed by design.

### D6 — Release as 0.66.0

- **Context**: the feature ships 13 musts and breaking guard behaviour from
  a 0.65.0 base; the owner had left the number open.
- **Decision**: minor bump to 0.66.0, confirmed by the owner at release.
- **Alternatives rejected**: patch (0.65.1) — understates 13 musts and new
  gates; major (1.0.0) — pre-1.0 minor bumps are the project's established
  pattern for breaking-but-pre-stable releases, and 1.0 would claim an API
  stability this plugin does not promise.
- **Consequences**: `node scripts/version.mjs set 0.66.0` plus compliance
  regeneration at ship time; no design depends on the number.

### D7 — No symlink resolution in `bash-policy`

- **Context**: a workspace symlink pointing outside the workspace would pass
  the lexical path checks and be auto-approved.
- **Decision**: keep static lexical checks in this feature; document the gap
  as a known limitation in `docs/hooks.md`.
- **Alternatives rejected**: resolve with `fs.realpathSync` inside the core
  (breaks the pure-core, no-I/O rule that makes the decision testable and
  host-independent; Windows junction handling and permission errors make
  the failure modes host-specific); adapter-side pre-resolution (changes
  contract C1 and every adapter's payload handling for one threat class the
  audit did not demonstrate).
- **Consequences**: a planted-symlink read remains possible; the limitation
  is visible where the guarantee is stated, not buried.

### D8 — Live-host validation owned by the maintainer, versions recorded at run time

- **Context**: seven host surfaces (Claude Code, ZCode, Codex, pi, oh-my-pi,
  OpenCode, MiniMax Code); host SDKs are absent from this repository by
  design, so live behaviour cannot be exercised here.
- **Decision**: the plugin maintainer (the only author role) runs the manual
  procedure recorded in the feature report after release, recording each
  host's version string as the host itself reports it.
- **Alternatives rejected**: pre-pinning host versions (fiction — no host
  is installed here to pin against); assigning to a second owner (none
  exists in the project).
- **Consequences**: AC13 stays honest TBD until the procedure runs; the
  report, not the spec, becomes the evidence record.

### Hard-to-reverse decisions

- **2026-12-22 — Checkout path heuristic (D1).** Reversible alternative:
  slash-only rule. Revert cost: one pattern in `mutation-guard-core.mjs`
  plus its tests; but the narrow rule leaves root-file discards open.
- **2026-12-22 — Shared-parser `env` unwrap (D2).** Reversible alternative:
  mutation-guard-local unwrap. Revert cost: move the `env` handling back
  out of `stripHead`; the other consumers lose visibility again.
- **2026-12-22 — Description cap 1024 → 512.** Reversible alternative:
  keep 1024 and trim only the worst offenders. Revert cost: one constant
  plus re-expanding 13 descriptions; the cap is the only thing that keeps
  the corpus from regrowing past 512.
- **2026-12-22 — CHANGELOG first-entry gate (D4).** Reversible alternative:
  no gate, fix 0.65.0 by hand. Revert cost: remove one compliance check;
  the count drift returns with the next release.

## 10. Amendments

- 2026-12-22: initial draft from the business spec (approved 2026-12-21);
  four behavior-changing decisions settled with the user in this session
  (checkout heuristic, shared-parser `env` unwrap, validator scope/shared
  core, CHANGELOG first-entry gate) — see §9 D1–D4.
- 2026-12-22: analysis pass — three open questions answered (version
  0.66.0, no symlink resolution, maintainer-owned live-host validation;
  §9 D6–D8) and three defects in the draft fixed: CHANGELOG gate count scan
  and `NON_SKILL_TOKENS` allowlist (§2.4), extensionless-root-file checkout
  limitation (§2.1), `env` flag consumption order (§2.1).
- 2026-12-22: two §7 items resolved from the skills' own templates and
  references instead of deferred to the plan — `qa-api-contract-curator`
  validates YAML and JSON OpenAPI by key scan (§2.5), and
  `qa-manual-test-designer`'s validator takes its required structure from
  `templates/test-case-template.md` and `templates/exploratory-charter-template.md`
  (§2.5).
