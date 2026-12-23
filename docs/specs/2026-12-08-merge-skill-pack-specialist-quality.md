# PR #40 `feat/merge-skill-pack` — quality review (2026-12-08)

Verdict: **rework required**. Mechanical layer is genuinely clean (full suite
1067/1067 + all three gates green in the PR worktree); the failures are at the
doctrine and integration layer: customer context published in a distributed
plugin, an orchestrator citing six skills that do not exist, and 34 new
permanent maintenance surfaces with zero clean-room/A-B evidence (CODESTYLE §6).

Re-verified: — (first pass). Recurring: none (no prior `merge-skill-pack`-quality report).

## Change map

- **Heart** — the 34 new `skills/*/SKILL.md` (+ their `references/`, `templates/`):
  the pack's intent lives here — a QA triage family (run → clusters → BA questions →
  answers), shared models (`sh-traceability`, `sh-tracker`), and generic QA utilities.
- **Consequences** — `scripts/roles.mjs` (32 skills → role qa, 2 → shared), 121 mirror
  files under `roles/` (sh-* mirrored into all four roles), the routing surfaces the
  pack makes stale and did not touch: `skills/dispatch` boundary tree, `skills/role-qa`
  card. Catalogs updated: `docs/skill-index.md`, `docs/skills.md`, README section.
- **Glue** — role READMEs, README §«Merged skill-pack skills» (the merge statement).

Not reviewed: ~120 — `references/` and `templates/` bodies (size, link resolution and
docs parity are gate-covered; content spot-checked through five deep-read skills).

## Findings

| # | Location | Class | Severity | Direction |
|---|----------|-------|----------|-----------|
| 1 | `skills/qa-nfr-analyst/SKILL.md:8`, `skills/qa-api-contract-curator/SKILL.md:8` — literal «## X5 workspace» sections; `skills/sh-tracker/SKILL.md:3,11` — Kaiten/XTracker, `x5-xtracker` profile examples; `README.md:436` — «X5 generalization waves» | decisions (de-identification norm, held since 0.32.0: 0 Cyrillic/brands in plugin artifacts — verified: main had zero) | **blocker** | Strip all customer context before any merge; make the norm a gate (§12: regex-enforceable → automate — it isn't, and this PR is exactly the failure that predicts) |
| 2 | `skills/qa-test-run-triage/SKILL.md:14,21,23,24,32,69` — cites `qa-work-package`, `qa-triage-index`, `qa-file-bug`, `qa-triage-batch`, `qa-find-qa-history`, `sh-commit-rule` — none exist anywhere; `qa-work-package` also cited by `qa-fail-cluster`, `qa-failure-triage`, `qa-record-ba-answer`, `qa-update-ba-open-questions` | structure (dead citations) | **blocker** | The flows die on first execution; either bring the missing nodes or cut the subgraph down to standalone skills |
| 3 | `skills/qa-analyze-test-run/SKILL.md:10`, `skills/sh-tracker/SKILL.md:11`, `skills/qa-test-run-triage/SKILL.md:10` — the «профиль проекта» concept (`<проект>-run-triage`, `<проект>-<трекер>`, `ba/workflows/create-spec-api`) does not exist in this plugin | structure (foreign substrate) | **blocker** | Skills presume a project-profile layer the plugin has; as merged they instruct the agent to load from a layer that isn't there |
| 4 | All 34 `SKILL.md` descriptions carry `: ` (repo convention: none at all — both quoted and plain; the 0.45.1 trap) | naming/conventions | worth fixing | Em-dash rewrite, then a gate so it stays fixed |
| 5 | Descriptions carry no negative space (§12): co-triggers — `qa-analyze-test-run`/`qa-failure-triage` («триаж») vs `defect-triage`; `qa-test-reviewer` + `qa-review-autotest-code` vs `code-review` (and each other); `sh-traceability` vs `trace-audit`; `qa-plan-creator` vs `test-design`/`implementation-plan`; `qa-nfr-analyst` vs `arch-review`; `playwright-cli` vs harness built-ins (browser-use / chrome-devtools MCP) | structure (negative space) | worth fixing | Per-skill keep/drop/merge decision, boundary sentences naming the neighbor where the crowding is real |
| 6 | `qa-verify-requirements` + `qa-requirements-verification` + `qa-review-br-spec` — one job (verify requirements) in three skills, two of them co-trigger on «verify-requirements» | duplication | worth fixing | Collapse to one (or one + orchestrator), or record why three |
| 7 | `skills/dispatch/SKILL.md` boundary tree and `skills/role-qa/SKILL.md` card enumerate the old QA surface (test-analysis / test-design / defect-triage…); 34 new skills invisible to the documented routing chain while `roles/qa/README.md` lists them — card and README diverge | stale impact | worth fixing | Update dispatch/role-qa in the same change that adds the skills, or the pack waits |
| 8 | CODESTYLE §6 clean room absent for all 34: no baseline-first observation, no A/B, no discriminating asserts, no skill-hurts measurement; README §«Merged» lists the conventions applied and §6 is not among them. The dangling references in #2 are themselves the proof no execution run happened — a live run of `qa-test-run-triage` dies at step 1 | decisions (§6, §12 baseline-first; §6: «a candidate composable from existing skills does not get a new skill») | **blocker** | Run the donor through the repo's mining process (0.32.0/0.37/0.40 precedents): selected subset, rewritten, A/B'd per skill; or record an explicit maintainer exception before merging |
| 9 | 16/34 skills written in Russian, README admits «Skills keep their original working language»; repo artifacts are uniformly English. Deliberate, but unrecorded | conventions | worth fixing | Either a recorded decision (README/CODESTYLE) or translate on rewrite |
| 10 | `playwright-cli` documents a `playwright-cli` binary with no install story in the plugin, and overlaps harness built-in browser tooling; body/references shape matches the anthropics/skills playwright skill — provenance/license unchecked | structure | worth fixing | Drop, or add install story + license attribution and a boundary vs built-ins |
| 11 | 14 skills carry `type: prompt`/`type: flow` — repo frontmatter is `name`+`description` only | conventions | note | Drop the field on rewrite |
| 12 | CI has not run on the branch yet; the ruleset blocks merge until ci-gate | process | note | Push triggers it; expect green (suite verified locally) |

## Set-aside (considered, not judged)

- `qa-analyze-test-run`'s non-skip steps (step 3 runs even under «только отчёт») —
  deliberate pack design; graded in an A/B, not here.
- `sh-tracker`'s write-discipline content itself (explicit-command writes) aligns with
  the repo's own mutation discipline — good content, no finding.
- Relationship between the contributor and the X5 context not ruled on — finding #1
  stands regardless of who contributed.
- The single deleted line is the `shared:` array replacement — no coverage removed.

## Stale-impact

- **Re-run** — `roles.test`, `compliance.test`, `skill-size.test`, `check-extensions.test`,
  `version.test` re-run in the PR worktree: all pass (the roleNames()-driven fixtures
  absorbed 34 new names — the «next role is free» design held). Full `npm test`: 1067/1067.
- **May now lie** — `skills/role-qa/SKILL.md` (pins the QA surface to five skills; suite
  green, card wrong about tomorrow); `skills/dispatch/SKILL.md` boundary tree (same class,
  not test-pinned). Both Should.
- **No longer covered** — none.

## What is genuinely good

The mechanical port is disciplined: size caps respected (max 182/220 lines), mirrors
faithful and four-role complete for sh-*, roles map, catalogs and docs parity all green,
suite green. The pack's triage content (evidence grading, closed questions, one cluster =
one root, explicit-command tracker writes) is professional and resonates with the repo's
own doctrines. The failure is the merge method, not the material.

<!-- kb-weave:related -->
## Related

- related: [merge-skill-pack-rework](../plans/2026-12-09-merge-skill-pack-rework.md) — the rework plan that answers this review
<!-- /kb-weave:related -->
