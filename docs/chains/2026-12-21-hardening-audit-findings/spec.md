---
id: 2026-12-21-hardening-audit-findings
children: [2026-12-21-hardening-audit-findings-system]
related: [2026-12-11-plugin-review]
status: approved
last-updated: 2026-12-21
---

# Hardening audit findings — business specification

- Date: 2026-12-21
- Status: approved
- Source: plugin audit of 2026-12-21 (all findings taken as one feature, user decision)
- Related specs: `2026-12-11-plugin-review` (docs/reviews/) — the previous review of the same plugin; this feature closes holes the earlier review class did not cover and hardens what it left documented
- Slug: hardening-audit-findings — every downstream artifact of this feature lives in the chain folder `docs/chains/2026-12-21-hardening-audit-findings/` (spec.md, system.md, repos/, plans/, reports/, tests/)

## 1. Business summary

The specialist plugin promises agents guardrails: read-only commands are auto-approved
only when provably inside the workspace, outward git mutations are blocked, and a new
project starts with a protective posture. The 2026-12-21 audit confirmed, by running
the guard cores directly, that three of those promises are false in practice: a
`$HOME` path is auto-approved as workspace-bound, `env … git push` slips past the
mutation guard, and `git checkout <path>` discards work without the guard noticing.
Around those holes the same audit found a feature that ships with its guards off by
default, a CHANGELOG that claims 79 skills in a 56-skill corpus, and a majority of
skills whose output quality rests on the model's judgment alone because nothing
machine-checkable validates their reports.

**Value hypothesis:** If every confirmed bypass of the guard cores is closed and the
default posture protects a new project, then an agent using the plugin cannot silently
read outside the workspace, push, or discard work on the user's behalf, because <the
guards decide on observable command shapes, not on intent>.

**Cost of inaction:** each bypass is a silent trust violation — the user believes a
permission prompt or a block stands between the agent and the action, and it does not.
The stale CHANGELOG misleads every reader about what ships, and prose-only skills
drift unchecked because no gate can tell a malformed report from a good one.

**Alternatives:**
- Fix only the three P0 bypasses — the plugin stays unprotected by default and its
  documentation keeps lying about its contents; the next audit finds the same classes.
- Do nothing — the bypasses remain, and the guards' documented guarantees stay false.

## 2. Scope

- In scope: closing the three confirmed guard bypasses; stricter-by-default guard
  posture proposed by bootstrap; the plugin's own repository dogfooding its gate
  files; CHANGELOG honesty enforced mechanically; `skill-gate` fast profile covering
  the whole pipeline; structural validators for every prose skill that produces an
  artifact; static hardening of the TypeScript/`.mjs` surface; tests for
  `copy-skills.sh`; documentation of the breaking behavior changes.
- Out of scope: behavior on live hosts (pi, oh-my-pi, Codex, OpenCode, MiniMax) —
  recorded as TBD with a manual validation procedure, never claimed as verified;
  introducing runtime dependencies or a TypeScript compiler into CI; translating the
  skill corpus (English-only is the corpus norm); changing the fail-open parse
  doctrine of the mutation guard for unrecognized shapes; expanding the history-rewrite
  list beyond what criteria name (see Open questions).
- Assumptions: the fast profile's stage list is brainstorm, system-analysis,
  system-thinking, decompositor, test-analysis, test-design, implementation-plan
  (the fast lane writes its own mini-spec and one-task plan, so it needs none of them);
  role-entry (`role-*`) and shared-model (`sh-*`) skills produce no standalone
  artifact and are the only validator exemptions, recorded in an index the compliance
  gate checks; the release version number is the owner's decision at release time.
- Constraints & dependencies: Node 18+ minimum and zero dependencies, as today;
  existing CI jobs (Linux, Windows CRLF probe, Node 18) must stay green; hook
  timeouts must not grow; `.spec-gate` mode `soft` stays the file-gate default.

NFR coverage (checklist walk): roles — the plugin has one author role (the maintainer)
and end users are agents; no multi-user permissions exist in this feature. Error
paths — bash-policy stays fail-closed (unrecognized shape is not auto-approved),
mutation-guard keeps its documented fail-open parse for unrecognized shapes; both
are named in the criteria, not silently changed. Data lifecycle — no new data;
`.spec-gate`/`.suite-gate` are existing project config files. Audit — every change
lands in git history and a CHANGELOG entry. Performance — no hook timeout grows;
validators run on demand, not on the hot path. Availability — a broken guard must
never block legitimate work on hosts that fail open today (MiniMax 10 s cap);
unchanged. Security and privacy — the core of this feature. Localization — English
only, per the corpus norm (user decision). Accessibility — no user interface.
Integrations — the seven hosts, live behavior TBD. Compliance — no regulatory rule
applies. Observability — §6 metrics.

## 3. System context (as-is)

- The plugin ships 56 skills (`skills/`), generated role plugins (`roles/`, byte-identical
  mirrors), 14 hook guards with shared cores in `hooks/lib/` plus host adapters
  (Claude Code/ZCode, Codex, MiniMax, pi/oh-my-pi extensions, OpenCode plugin)
  [found: repo inventory and `docs/hooks.md`].
- `bash-policy` auto-approves only `git status/log/diff/show/blame`, `git branch`/`remote`
  list forms, `ls`, `cat`, `pwd`, `test -e|-f|-d`, with relative, `..`-free paths and no
  plumbing [found: `hooks/lib/bash-policy-core.mjs`]; its plumbing regex blocks `$(` and
  `${` but not bare `$VAR`, so `cat $HOME/.ssh/id_rsa` is auto-approved
  [found: direct probe of `decideApproval`].
- `mutation-guard` (opt-in via `.spec-gate`) unwraps env assignments, `command`, and one
  `bash -c`/`sh -c` level, then blocks push, hard reset, rebase, clean, stash drop/clear,
  `checkout --`, `restore`, forced branch deletes, and hook bypasses
  [found: `hooks/lib/mutation-guard-core.mjs`]; `env FOO=1 git push` and
  `git checkout <path>` return no block [found: direct probe of `decideMutation`].
- Bootstrap proposes `.spec-gate` with `mode: soft` and guards off until asked
  [found: `skills/bootstrap/SKILL.md`]; the plugin's own `.spec-gate` is untracked and
  set to `mode: off` [found: `git status`].
- `skill-gate` fast profile blocks only `brainstorm`, `system-thinking`, `decompositor`
  [found: `hooks/lib/skill-gate-core.mjs:24`].
- 33 of 56 skills are prose-only (no `scripts/`); some ship a `references/report-contract.md`,
  others ship templates [found: inventory of `skills/*/scripts`].
- CHANGELOG 0.65.0 claims 79 skills and names skills merged away in the 56-skill
  refactor [found: `CHANGELOG.md:7-8` vs `skills/` inventory]; compliance checks
  README and `docs/skills.md` parity but not CHANGELOG [found: `scripts/compliance.mjs`].
- The TypeScript surface is checked by `check-extensions.mjs` for import contracts and
  bracket balance only — no parser, no type check [found: `scripts/check-extensions.mjs`].

## 4. Acceptance criteria

1. When a command contains a `$` expansion (for example `$HOME`, `$VAR`, or
   `$PWD/../…`), bash-policy shall not auto-approve it. (must) — [request, audit probe]
   Verify: unit tests for `decideApproval` assert `cat $HOME/.ssh/id_rsa`,
   `ls $HOME`, `test -e $HOME/x` return `none`, and `npm test` passes.
   Must-not: relative read-only commands (`cat src/a.ts`, `git status`) stay auto-approved.
2. When a git mutation is wrapped in the `env` command, mutation-guard shall block
   it exactly as the unwrapped form. (must) — [request, audit probe]
   Verify: unit tests assert `env FOO=1 git push` and `env A=1 git commit --no-verify -m x`
   are blocked, and `npm test` passes.
   Must-not: non-git `env` uses and plain `git status` stay unblocked.
3. When `git checkout` names working-tree paths or forces a discard (`-f`/`--force`),
   mutation-guard shall block it. (must) — [request, audit probe]
   Verify: unit tests assert `git checkout src/index.ts` and `git checkout -f` are
   blocked while `git checkout main` and `git checkout -b feature/x` are allowed.
   Must-not: branch switching and branch creation stay unblocked.
4. When a user confirms bootstrap on a new project, the proposed `.spec-gate` shall
   carry `mutation-guard: on`, and a detected test command shall be proposed as
   `.suite-gate`. (must) — [answer #2]
   Verify: bootstrap skill text and its tests state the proposal, and a manual run
   of the confirmed flow produces both files with those values.
   Must-not: nothing is written without the user's confirmation; `mode: soft` stays
   the file-gate default.
5. While this feature is delivered, the plugin's own repository shall carry a
   committed `.spec-gate` with `mutation-guard: on`, and no gate or plan artifact of
   the feature shall remain untracked. (must) — [answer #3, request]
   Verify: `git status --porcelain` shows no untracked `.spec-gate` or feature plan
   at delivery, and the committed file contains `mutation-guard: on`.
   Must-not: the gate mode is not switched to `hard` for the repository itself.
6. When the CHANGELOG names a skill count or a skill that is not in the corpus, the
   compliance gate shall fail. (must) — [request, audit finding]
   Verify: `node scripts/compliance.mjs` exits 0 on the corrected tree and exits 1
   on a fixture with a wrong count or a dead skill name; the 0.65.0 entry no longer
   claims 79 skills.
   Must-not: the gate does not rewrite history silently — the correction is an
   explicit, reviewed edit.
7. While a project's `.spec-gate` selects the small-task profile, skill-gate shall
   block every pipeline stage skill (brainstorm, system-analysis, system-thinking,
   decompositor, test-analysis, test-design, implementation-plan). (must) — [answer #4]
   Verify: unit tests assert each of the seven is blocked under the small-task
   profile and allowed under `soft` mode, and `npm test` passes.
   Must-not: `dispatch`, `role-*` entry skills, and shared skills stay allowed.
8. When a prose skill produces an artifact, the skill shall ship an executable
   structural validator for that artifact, with tests covering a valid artifact and
   a malformed one. (must) — [answer #1]
   Verify: every prose skill with an artifact has a validator under `scripts/` and
   a passing test file; `npm test` passes; the exemption index lists only `role-*`
   and `sh-*` skills.
   Must-not: validators judge structure and required fields only — never the
   correctness of findings, verdicts, or content.
9. When the test suite runs, every tracked `.mjs` file outside the derived `roles/`
   trees shall pass a syntax check, and every TypeScript extension shall keep its
   import contract. (must) — [request, answer #4]
   Verify: `npm test` includes the syntax pass and exits non-zero on a fixture with
   a parse error in an `.mjs` file.
   Must-not: no new runtime dependency and no TypeScript compiler is introduced.
10. When `copy-skills.sh` is run with `--role`, an unknown role, or onto an existing
    skill, its behavior shall be covered by automated tests. (must) — [request]
    Verify: the new test file passes under `npm test` and covers role selection,
    unknown-role error, and no-overwrite-without-confirmation.
    Must-not: the script's target mapping for the seven known targets does not change.
11. When the feature ships, the newly blocked command shapes shall be named in
    `docs/hooks.md` and in a CHANGELOG migration note. (must) — [answer #3]
    Verify: both documents list `$`-expansions, `env`-wrapped mutations, and
    `git checkout <path>`/`-f` as blocked, and compliance docs parity passes.
    Must-not: no behavior change ships without its documentation in the same release.
12. When the full suite runs after the change, `npm test` shall pass on Node 18 and
    Node 22, with no previously passing test removed except tests that pinned the
    buggy behavior, each removal justified in the change. (must) — [request]
    Verify: CI jobs `ci-gate`, `ci-gate-windows`, `ci-gate-node-18` are green.
    Must-not: no test is weakened (fewer assertions, broader fixtures) to reach green.
13. While live-host behavior cannot be exercised, no release artifact shall claim it
    was verified, and a manual validation procedure for the seven hosts shall be on
    record. (must) — [answer #4]
    Verify: the procedure is written into the feature's reports, and CHANGELOG and
    release notes contain no live-host verification claim for this feature.
    Must-not: static or unit evidence is not presented as live-host evidence.
14. Where a history-rewrite shape outside the current list is used (`git filter-branch`,
    `git update-ref -d`, `git reflog expire --expire=now`, `git gc --prune=now`),
    mutation-guard should block it. (should) — [request]
    Verify: unit tests assert each named shape is blocked; if deferred, the deferral
    is recorded in Open questions.
15. Where a skill description exceeds 512 characters, it should be trimmed without
    losing its trigger or its negative-space routing. (should) — [request]
    Verify: a scripted count shows no description above 512 characters, and
    compliance still passes.
16. Where checker test files have three or fewer top-level tests, they should gain
    clean, finding, and boundary cases. (should) — [request]
    Verify: the named thin files each cover a clean input, a finding, and a boundary
    or negative case, and `npm test` passes.

## 5. Business cases

### Case: a bypass attempt is stopped at the tool level (P1)
1. An agent runs `cat $HOME/.ssh/id_rsa` or `env FOO=1 git push` or
   `git checkout src/index.ts`.
2. The guard does not auto-approve or does not let the command through.
3. The host's normal permission flow decides, and the agent is told why.

### Case: a new project starts protected (P1)
1. A user asks to set up a repository with the framework.
2. Bootstrap proposes `.spec-gate` with `mutation-guard: on` and a `.suite-gate`
   from the detected test command.
3. After confirmation, the files exist with those values; nothing was applied silently.

### Case: the plugin's own repository is clean (P1)
1. The feature is delivered.
2. `.spec-gate` is committed with `mutation-guard: on`; no feature artifact is untracked.
3. A fresh clone behaves as the documentation says.

### Case: a malformed report is caught mechanically (P2)
1. An agent produces a review report missing a required severity or evidence field.
2. The skill's validator exits non-zero and names the missing field.
3. The agent fixes the structure before the report is handed on.

### Case: the fast lane cannot be routed around (P2)
1. A project runs `fast` and the agent invokes `test-design` directly.
2. Skill-gate blocks it and points to the fast lane.
3. The small task proceeds as a mini-spec and a one-task plan.

### Case: the release notes tell the truth (P3)
1. A reader opens the CHANGELOG for this release.
2. Skill counts and names match the corpus, and newly blocked shapes are listed.
3. The reader can trust the next entry the same way.

## 6. Success metrics

| Metric | Baseline | Target | When measured | Metric owner | Data source |
|---|---|---|---|---|---|
| Confirmed guard bypasses from the 2026-12-21 probe set | 3 | 0 | At delivery, from the probe tests | Plugin maintainer | Hook core test files (`npm test`) |
| Prose skills with an artifact that ship a structural validator | 0 | 100% of artifact-producing prose skills | At delivery | Plugin maintainer | Skill inventory + `npm test` |
| Full suite green | 1095/1095 | 100%, no weakened tests | Each CI run | Plugin maintainer | GitHub Actions `ci-gate`, `ci-gate-windows`, `ci-gate-node-18` |
| Live-host behavior verified on pi, Codex, OpenCode, MiniMax | Not verified | TBD — needs validation via the manual host procedure recorded in §8 | TBD — needs validation via the manual host procedure recorded in §8 | TBD — needs validation via maintainer assignment at release | TBD — needs validation via manual host checks recorded in the feature reports |

## 7. Glossary

- **Guard core** — the pure decision logic of a hook (`hooks/lib/*-core.mjs`) that
  maps a command or edit to allow/block without I/O; adapters only transport it.
  Avoid: hook (the whole wiring, core plus adapter).
- **Prose skill** — a skill whose `SKILL.md` and `references/` carry the method and
  which ships no executable checker under `scripts/`. Avoid: documentation-only skill.
- **Fast lane** — the small-task profile (`mode: fast` in `.spec-gate`): a mini-spec
  with 1–3 criteria and a one-task plan, bypassing the full pipeline stages.
  Avoid: quick mode.
- **Dogfooding** — the plugin's own repository running under the plugin's own
  guards and gate files.

## 8. Open questions

| # | Question | Working assumption | Risk if the assumption is wrong | Blocking |
|---|---|---|---|---|
| 1 | What is the release version number for this feature (minor, major, patch)? | The owner decides at release; the spec only requires truthful documentation. | A wrong bump misleads installers, but no downstream artifact depends on the number. | no |
| 2 | Fate of the untracked draft plan `docs/plans/2026-12-15-codemap-changes-trace-coverage.md`: commit it or delete it? | Decided 2026-12-21: committed as `status: deferred` (commit `f14f239`); criterion 5 is satisfied for this artifact. | None remaining for this artifact; other untracked artifacts still break criterion 5. | no |
| 3 | Should bash-policy resolve symlinks so a workspace symlink pointing outside is not auto-approved? | Static lexical checks only in this feature; the gap is recorded as a known limitation if resolution proves host-dependent. | An agent could still read outside through a planted symlink. | no |
| 4 | Who owns the manual live-host validation procedure, and on which host versions? | The maintainer records the procedure in the feature reports; execution is post-release. | Host-specific wiring regressions ship unnoticed until a user reports them. | no |
| 5 | Are the four history-rewrite shapes in criterion 14 worth blocking now, or deferred? | Block if the change stays local to the mutation patterns; defer with a record otherwise. | Deferred shapes remain unguarded history rewrites. | no |

## 9. Decisions and rationale

- **All findings in one feature** (user decision, round 1) — one release closes the
  bypass class and the default-posture and documentation classes together; splitting
  would leave the plugin knowingly unprotected for an extra cycle. The 5–15 must
  band is respected (13 must criteria).
- **Stricter defaults, confirmed not silent** (round 1) — `mutation-guard: on` and a
  detected `.suite-gate` are proposed by bootstrap; `mode: soft` stays, so the file
  gate does not become a straitjacket.
- **Breaking changes ship immediately** (round 1) — the blocked shapes were never
  legitimate behavior; a warning period would keep the holes open.
- **Static + unit validation, honest TBD for live hosts** (round 1) — host SDKs are
  unavailable in this repository; claiming live verification would repeat the
  CHANGELOG's original sin.
- **Validators for all prose skills with artifacts** (round 2) — the review family
  alone would leave the same class of drift in the other 29 prose skills; validators
  check structure only, so they do not freeze content judgment.
- **English only** (round 2) — the corpus norm is enforced by compliance; a Russian
  router would be a second, ungoverned surface.
- **Dogfooding included, version left to the owner** (round 2) — a hardening feature
  that leaves its own repository ungated proves nothing.
- **Fast profile covers the whole pipeline** (round 2) — blocking three stages while
  their neighbours stay open is a routing suggestion, not a gate.

## 10. Amendments

- 2026-12-21: initial draft from the 2026-12-21 audit (approved by user: all findings
  as one feature; source: audit report).
- 2026-12-21: Open question 2 resolved — the codemap v3 draft plan is committed as
  deferred (`f14f239`), not deleted; its blocking flag is removed (approved by user,
  source: chat decision 2026-12-21).
