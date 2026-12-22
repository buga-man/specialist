---
name: delivery-report
description: Write the as-built record of a delivery from the git range after implementation lands — what each feature added, the impact it carries, and the completed work — and derive as-built test cases from the implemented code paths into the test-design cases artifact. Use when a release range, merged PR set, or finished feature run needs its factual report before the spec audit and release notes, or when delivered behavior needs cases after implementation. Blast radius is change-impact; docs audit tech-writer; regression scope is code-review's regression-scope mode.
---

# Delivery report

The writer's first artifact after the implementation lands: a factual, feature-by-feature
record of what the delivery changed and what it touches. Facts only — every claim carries
file or commit evidence; the value judgment belongs to the readers (the spec audit, the
acceptance review), the narrative belongs here.

Report core: Summary / Findings / Verdict / Next actions.

Run `node scripts/check-report.mjs <report-path>` before handoff (exit 0 clean, 1 findings naming the heading).

## Flow

```
fix the range → list the features → per feature — adds + impact → assemble the report → write and route it
```

## 1. Fix the range (the instance profile)

- What counts as "this delivery" is project-specific — tag..tag, a PR or its
  merge-base..HEAD, a set of merged branches. Ask once on the first run for a project,
  record the answer in the session report; never write it into this skill
  (the instance-profile pattern, CODESTYLE §13).
- Confirm the range in one line before walking it ("range v0.7.0..HEAD — 14 commits,
  3 merges") — the report's coverage line cites exactly this.

## 2. List the features

- From the range's merge commits, the commit subjects, or the plan docs
  (`docs/chains/<slug>/plans/*.md` or legacy `docs/plans/*` with their `id`/`status` frontmatter) — whichever the project's
  history carries. A feature is a coherent user-visible unit; the commits of one
  feature group under it.
- Removals and behavior changes are features too — a removed capability gets its own
  block, never a footnote inside another feature's.

## 3. Per feature — adds and impact

- **Adds** — what behavior now exists, in the user's or the system's terms. One claim
  per line, each with its evidence: the file path or the commit that introduces it.
  "Improves performance" without a number and a place is not a claim — ground it or
  drop it.
- **Impact** — the six axes of `change-impact` (code · data · interfaces · tests ·
  docs · release) for the feature as a whole: which modules carry it, whether old data
  and old behavior survive it, which contracts moved, which tests now cover it, which
  docs describe it, how it rolls out.
  - A recorded before-list exists (the plan task's scope, a `change-impact`
    after-report) → reuse its rows. This skill aggregates deliveries; it does not
    re-walk diffs a review already walked.
  - An axis with nothing to say gets an explicit "not touched" — silence is a gap.
- Escalations the walk exposes (a contract no spec names, a behavior no doc describes,
  a removal no amendment explains) are findings: they land in the report's Next
  actions with their evidence, routed to their owners — never smoothed over.

## 4. Assemble the report

`docs/audits/YYYY-MM-DD-delivery-<topic>.md`, frontmatter `id: DELIVERY-<NNN>` — the
next number after the last report already in `docs/audits/`. The skeleton is the report
contract v2 (`references/report-contract.md`):

```markdown
# Delivery report — <topic or version>

(id frontmatter; the range and the date in the header)

## Summary
The BLUF: N features delivered over <range>, one line per feature — then the
coverage line (which commits, PRs, or plan docs the walk read).

## Findings
| Feature | Adds | Impact | Evidence |
|---|---|---|---|
| <name> | the behavior that exists now | the touched axes (and the explicit "not touched") | file / commit |

Escalations after the table, each with its evidence and its owner.

## Verdict
The terminal fact, no scale: what was delivered and what was not —
"3 of 4 planned features delivered; the migration axis of <feature> still
unverified" is a verdict, "mostly done" is not.

## Next actions
- **Escalations** → their owners (the docs drift — `tech-writer`'s audit;
  the report-vs-specs check — `spec-review` §4)
- **Deferred** → planned but not landed, with the reason
Empty is written `Next actions: none`, never omitted.
```

The impact zone between Verdict and Next actions may carry delivery metrics (cycle
times, commit counts) when the project wants them.

## 5. Route the report

- `tech-writer` (audit mode) reads the Adds lines as its drift candidates — each is
  checked against the specs (undocumented / stale claim / unowned feature).
- `spec-review` §4 treats this report as the writer's executor report: its claims
  against the specs, divergence in the standard gap classes.
- `code-review` (regression-scope mode) works the same range's diff for the regression
  scope — the impact rows here name the surface, that mode names the tests.

## As-built cases (a mode of this skill)

After the implementation lands, the same delivered range answers a second question:
which behaviors of the code are exercised, and how. Walk the real paths — happy path,
branches, error paths, enforced boundaries, state transitions — derive one case row per
path with an independent expected literal, and append it to the feature's existing
`docs/chains/<slug>/tests/cases-<repo>.md` (or legacy `docs/tests/*-cases.md`) under `test-design`'s registry rules (no second format, no
renumbering). Behavior no criterion names is a finding for `test-analysis`. The full
protocol lives in `references/as-built-cases.md`; validate with `test-design`'s
`scripts/cases.mjs`.

## Boundaries

- **Can do autonomously** — read the range, read the repo, write the report file.
- **Requires confirmation / will not do** — the report proposes nothing silently:
  escalations route, edits belong to the spec-owning skills. The blast-radius audit of
  one edit is `change-impact` (this skill aggregates, never re-audits); verdicts
  against the specs are `tech-writer`; code quality is `code-review`; the user-facing
  release notes themselves are the project's call, not this skill's.

## It's working if

- The file exists in `docs/audits/` with its `DELIVERY-<NNN>` id and the core sections
  in the contract's order.
- Every "adds" claim names its evidence; every impact axis is grounded or explicitly
  "not touched".
- The next `tech-writer` audit opens this report first — and every candidate it takes
  from it traces back to the diff.
