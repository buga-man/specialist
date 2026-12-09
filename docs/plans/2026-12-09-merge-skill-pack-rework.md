---
id: merge-skill-pack-rework
children: []
status: approved
last-updated: 2026-12-09
---

# Rework: the merged skill-pack (PR #40) — full abstraction

- Date: 2026-12-09
- Status: approved — the user approved the plan-mode proposal of 2026-12-09 and set the
  ruling before it: **every pack skill becomes fully abstract** — rewrite, not patch; the
  method stays, every donor-project value goes; concrete values come from the framework's
  own conventions or an explicit user ask at runtime. Collapses approved; `playwright-cli`
  dropped; English throughout; minor release 0.53.0.
- Before-list: `docs/specs/2026-12-08-merge-skill-pack-specialist-quality.md` (PR #40
  quality review, rework required; the pack merged as 01968ea).
- Repository: buga-man/specialist
- Branch: feat/merge-skill-pack-rework (from main @ 01968ea)
- Execution: serial, single session
- Ambiguity: none blocking — the four forks were decided by the user (collapse /
  de-profile onto docs/qa / translate / drop playwright-cli), then raised to full
  abstraction by the same user.
- Green: `npm test` green from Task 9 on (mirrors lag their sources before the --fix);
  each rewrite keeps its own gates green (size cap, link resolution).
- Accounting: 34 merged → −4 deleted → **30 new skills**; +33 existing = 63 total.

## Source of record

The PR #40 quality review (rework required) and the user's rulings of 2026-12-09. The
pack's value is its method (evidence grading, root clustering, closed questions, tracker
write discipline, ISO 25010, OWASP/WSTG, flaky patterns); its donor-project mechanics
(ID schemes C{N}/WP/Q, ACK/ba_answer, junit `blocked:` labels, fails/ status folders,
ТТ/ТЗ/БФТ/УС classes, streams, X5/Delecto blocks, `<проект>-…` profiles, 25 dangling
skill names) does not survive the rewrite.

## Constraints

1. SKILL.md budget ≤220 lines / 13 KB (CODESTYLE §10); frontmatter `name`+`description`
   only, description ≤1024 chars without `: ` (the 0.45.1 trap).
2. The skill corpus is English (user ruling); the de-ident gate of Task 7 enforces it
   mechanically — the norm stops being discipline-only (CODESTYLE §12:
   regex-enforceable → automate).
3. Artifacts default to the framework's conventions (`docs/qa/`, `docs/tests/`); any
   project-specific location comes from an explicit user ask, never baked into the skill.
4. No new npm dependencies; gates are pure functions in `scripts/compliance.mjs`
   (pattern A, as `freshContextFindings`).
5. Router sync (`validateRouter`): every backticked skill name in dispatch must exist.
6. The existing «Cyrillic passes validateSkill» test stays green — the new checks are
   separate functions, not amendments.

### Task 1: the deletions — four skills out
- Done: committed on feat/merge-skill-pack-rework (dirs + mirrors removed, ROLE_MAP
  entries dropped)
- Files: `scripts/roles.mjs`, `skills/playwright-cli/**`, `skills/qa-requirements-verification/**`,
  `skills/qa-review-br-spec/**`, `skills/qa-review-autotest-code/**`, `roles/qa/skills/playwright-cli/**`,
  `roles/qa/skills/qa-requirements-verification/**`, `roles/qa/skills/qa-review-br-spec/**`,
  `roles/qa/skills/qa-review-autotest-code/**`
- Do: rm the four skill dirs and their mirrors; drop the four ROLE_MAP entries.
- Verify: `node scripts/compliance.mjs` reports no missing-from-disk mappings (docs parity
  lags until Task 8 — expected mid-branch).

### Task 2: the run-triage core — eight skills, fully abstract
- Done: committed on feat/merge-skill-pack-rework (12 files — 8 SKILL.md + 4 references;
  ban-grep over the family returns 0)
- Files: `skills/qa-analyze-test-run/SKILL.md`, `skills/qa-analyze-test-run/references/run-report.md`,
  `skills/qa-analyze-test-run/references/triage-placement.md`, `skills/qa-analyze-test-run/references/followup.md`,
  `skills/qa-test-run-triage/SKILL.md`, `skills/qa-fail-cluster/SKILL.md`,
  `skills/qa-fail-cluster/references/card-content.md`, `skills/qa-failure-triage/SKILL.md`,
  `skills/qa-update-ba-open-questions/SKILL.md`, `skills/qa-record-ba-answer/SKILL.md`,
  `skills/qa-check-tc/SKILL.md`, `skills/qa-review-artifact/SKILL.md`
- Do: rewrite each in English without donor mechanics. `qa-work-package` folds into the
  cluster card's work section (`qa-fail-cluster`); the run index/journal/summary folds into
  `qa-analyze-test-run` references; bug tickets route to `qa-bug-ticket-creator`;
  `qa-triage-batch`, `qa-find-qa-history`, `qa-run-regression`, `sh-naming`, `qa-quality-gates`,
  `sh-commit-rule` mentions disappear (commit/push discipline moves into `sh-tracker`,
  Task 3). The method survives: evidence grading, ACH, one cluster = one root, the
  «is this a requirements defect?» gate, closed questions.

### Task 3: shared models — traceability and tracker
- Done: committed on feat/merge-skill-pack-rework (both in English, de-profiled;
  the commit/push rule absorbed into sh-tracker)
- Files: `skills/sh-traceability/SKILL.md`, `skills/sh-tracker/SKILL.md`
- Do: translate to English, de-profile (`<проект>-traceability`, `<проект>-<трекер>` →
  ask-the-user idiom), absorb the commit/push-only-on-explicit-command rule; boundary
  vs `trace-audit` in the description.

### Task 4: writers — eight skills
- Done: committed on feat/merge-skill-pack-rework (light edits + the own
  test-design-techniques reference authored; ban-grep 0)
- Files: `skills/qa-pytest-writer/SKILL.md`, `skills/qa-playwright-py-writer/SKILL.md`,
  `skills/qa-accessibility-test-writer/SKILL.md`, `skills/qa-security-test-writer/SKILL.md`,
  `skills/qa-visual-regression-writer/SKILL.md`, `skills/qa-manual-test-designer/SKILL.md`,
  `skills/qa-manual-test-designer/references/test-design-techniques.md`,
  `skills/qa-testcase-from-ui/SKILL.md`, `skills/qa-browser-data-collector/SKILL.md`
- Do: mostly light edits (English already clean): frontmatter conventions, dangling
  informational names out, MCP-dependency lines (Playwright MCP, Context7), boundary vs
  `test-design`; author `qa-manual-test-designer`'s own test-design-techniques reference
  (the pack pointed it at a missing skill's file).

### Task 5: reviewers — the collapses land
- Done: committed on feat/merge-skill-pack-rework (the triplet absorbed into
  qa-verify-requirements, the autotest review into qa-test-reviewer)
- Files: `skills/qa-verify-requirements/SKILL.md`, `skills/qa-test-reviewer/SKILL.md`
- Do: `qa-verify-requirements` absorbs the reader checklist (ex-requirements-verification)
  and the template/report-to-owner pass (ex-review-br-spec); `qa-test-reviewer` absorbs the
  TC/AC traceability focus and inlines the SOLID/secrets/lint checklist (ex-autotest-code
  check #6); boundaries vs `code-review`, `spec-review`, `stand-acceptance`.

### Task 6: utilities — ten skills
- Done: committed on feat/merge-skill-pack-rework (the two X5 blocks generalized,
  integrations re-routed, references cleaned; ban-grep 0 across skills/)
- Files: `skills/qa-data-factory/SKILL.md`, `skills/qa-diagram-generator/SKILL.md`,
  `skills/qa-flaky-detector/SKILL.md`, `skills/qa-test-healer/SKILL.md`,
  `skills/qa-plan-creator/SKILL.md`, `skills/qa-environment-checker/SKILL.md`,
  `skills/qa-bug-ticket-creator/SKILL.md`, `skills/qa-changelog-analyzer/SKILL.md`,
  `skills/qa-api-contract-curator/SKILL.md`, `skills/qa-nfr-analyst/SKILL.md`
- Do: light edits for the clean ones; `qa-api-contract-curator` and `qa-nfr-analyst` lose
  their «X5 workspace» blocks (generic project-policy wording); X5 in `qa-nfr-analyst`
  description out; Jira stays (generic tool); dangling informational names out; boundaries
  vs `arch-review`, `implementation-plan`, `defect-triage`.

### Task 7: the gates — de-ident and frontmatter hygiene
- Done: committed on feat/merge-skill-pack-rework (corpusLanguageFindings + descriptionHygieneFindings, 8 tests, 34/34 green; scope ruling — Cyrillic bans SKILL.md only, references keep the bilingual marker vocabulary and are token-scanned)
- Files: `scripts/compliance.mjs`, `scripts/compliance.test.mjs`
- Do: two new pure checks, Pattern A. (a) `corpusLanguageFindings`: every `.md` under
  `skills/**` free of Cyrillic and of the banned-token list (x5, kaiten, xtracker,
  delecto, ba/workflows, `<проект>-`) — data array, extendable. (b) `descriptionHygieneFindings`:
  description carries no `: `; frontmatter carries no keys beyond `name`/`description`.
  The «Cyrillic passes validateSkill» test stays untouched.
- Verify: `node --test scripts/compliance.test.mjs`; new fixtures cover clean text,
  Cyrillic, each banned token, colon-space, unknown key.

### Task 8: routing and catalogs
- Done: committed on feat/merge-skill-pack-rework (30 catalog sections in the repo format, role-qa toolkit section, dispatch signals, README without the donor wording)
- Files: `skills/role-qa/SKILL.md`, `skills/dispatch/SKILL.md`, `docs/skills.md`, `README.md`
- Do: role-qa gains «The merged QA toolkit» (30 skills grouped by family, one line each,
  description ≤1024 chars); dispatch Classify triggers updated without name dumps;
  docs/skills.md — 30 sections in the repo format (Why / Input→output / When / Not for)
  and the 4 deleted sections removed; README pack section rewritten (no «X5 generalization
  waves», no «original working language»).

### Task 9: the derived trees follow
- Done: compliance --fix from a clean tree; npm test green (fail 0; 63 skills, 144 SKILL.md in budget)
- Files: `docs/skill-index.md`, `roles/**`
- Do: `node scripts/compliance.mjs --fix` from a clean committed tree (WIP guard); full
  `npm test` green.
- Verify: compliance reports 63 skills, 4 roles; all gates green.

### Task 10: the release bump
- Files: `package.json`, `plugin.json`, `.claude-plugin/plugin.json`, `.zcode-plugin/plugin.json`,
  `.claude-plugin/marketplace.json`, `docs/skill-index.md`, `roles/**`
- Do: `node scripts/version.mjs set 0.53.0` → `compliance --fix` → final commit.
- Verify: five manifests at 0.53.0; suite green. (Tag, cache relink and the live A/B
  report follow the merge — outside this branch.)

### Task 11: the clean room — same-turn A/B on the rewritten core (§6)
- Done: committed on feat/merge-skill-pack-rework (this section is the record).
- Files: none (scratch corpora outside the repo; this section records the verdict).
- Do: two fresh-context agents, one task («analyze this test run and triage it»), two
  identical scratch corpora (14-test junit engineered with discriminating content: two
  failures sharing one checkout-timeout root, a requirements mismatch, an environment
  failure, labeled skips, an inconsistent previous junit). The with-skill agent read
  qa-analyze-test-run + qa-fail-cluster + qa-test-run-triage only; the baseline read
  no skills.
- **Incident, recorded honestly:** the first baseline was contaminated — the session's
  junction advertises the specialist skills to every subagent, and the baseline agent
  consulted them (its own report cites the «skill default»). The delta was void; a
  second baseline was spawned with hard isolation (no reads outside its corpus, no
  Skill tool) while the with-skill run was still in flight — not strictly same-turn,
  the deviation is noted here.
- **Grading (from artifacts, not self-reports):**
  - Discriminating, skill moves it: the dated `docs/qa/runs/` report with pass rate
    (8/12 = 66.7%) AND suitability (4/12 = 33.3%) — baseline produced a self-invented
    `triage/` folder and «67% of executed» with no suitability notion; the evidence
    grade with independent-source counting (confirmed 3 / unconfirmed 2 / suspicion 1)
    — baseline has no grade vocabulary; the status model and the deferral table with
    reasoned exclusions — baseline has priorities only; the requirements gate — the
    discount mismatch correctly landed `tc-review` with no owner question, baseline
    filed a tracker ticket for it.
  - Does NOT discriminate (honest): clustering by root — both runs merged the two
    checkout timeouts (general competence covers this); the junit header/body
    inconsistency — both caught it.
  - Skill-hurts: none found — the with-skill run produced strictly more (the registry,
    the completion gate §3.4 self-check) and never blocked on the ask-idiom; defaults
    were chosen and recorded in report §0.
- **Verdict: the A/B holds** — the skills add the discipline layer (conventions,
  grades, statuses, gates) without harming raw insight. Full per-skill A/B stays in
  wave 2 per the plan.
