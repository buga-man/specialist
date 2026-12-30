---
name: review-code
description: Review a diff or branch from both chairs — code quality and logic (readability, structure, needless work, regression scope) and adversarial hunt (boundaries, error paths, races, leaks, broken invariants, security holes). Every finding carries file-line evidence, a trigger scenario, and severity.
---

# Review code

Two adversarial chairs over one diff, branch, or area — pick by the question:

| Mode | Trigger | Artifact |
|---|---|---|
| `quality` | how well the change is written — maintainability, needless work, stale impact | quality report (`*-quality.md`): findings with file-line evidence and severity |
| `hunt` | what will break or be exploited — bugs and security holes | audit report (`*-audit.md`): trigger scenario, fix criteria, severity, deduplicated |
| `test-code` (a `quality` sub-mode) | the object is test code — structure, assertion quality, TC/AC correspondence, stability | the same quality report, with `references/test-code-review.md` as the pass |
| `regression-scope` (a `quality` sub-mode) | which existing tests a change puts at risk | the must-run / should-run / optional recommendation from `references/changelog-analysis.md` |

Run in a fresh session when possible; the reviewer does not fix what it reviews.

## Quality mode

Apply `references/quality.md` — scope and context, the quality pass, the logic pass,
the stale-impact pass, findings and report. Test code is reviewed with the
anti-pattern catalog (`references/test-code-review.md`); regression scope comes from
git history (`references/git-analysis-patterns.md` and `references/changelog-analysis.md`); the change map from
`references/impact-mapping.md`; checklist and lenses — `references/review-checklist.md`,
`references/structure-lenses.md`, `references/anti-patterns.md`; report sections —
`references/report-sections.md`.

## Hunt mode

Apply `references/hunt.md` — scope and entry points, the bug checklist (boundaries,
error paths, races, leaks, broken invariants), the security checklist (injection,
auth, IDOR, secrets, crypto misuse), findings and report. Every finding carries a
trigger scenario, fix criteria, and severity; known bugs go to `root-cause`.

## The report

Both modes run the report core (report contract v2 — `sh-contracts`'s
`references/report-contract.md`):

Report core: Summary / Findings / Verdict / Next actions.

Run `node "<skill-dir>/scripts/check-report.mjs" <report-path>` before handoff
(exit 0 clean, 1 findings naming the heading). `<skill-dir>` is the directory of
this SKILL.md — the host reports it when the skill loads.
