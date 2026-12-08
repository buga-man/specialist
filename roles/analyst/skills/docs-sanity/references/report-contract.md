# The report contract — docs-sanity mirror

Mirror of code-review's `references/report-contract.md` (the analyst role ships
docs-sanity without code-review) — kept beside the sweep so the findings-report
contract travels with the corpus sanity report even when code-review is not
installed. Recopy: this note, a `---` line, then the original verbatim.

---

# The report contract — findings reports that re-verify each other

The findings reports run in a loop: a `*-quality` report (code-review), an
`*-audit` report (bug-hunt), and an `*-arch` report (arch-review) open by
re-verifying their predecessors; defect-triage's queue rows carry the same
statuses. This file is the one doctrine for the blocks those reports carry
verbatim; the skills keep their unique parts (code-review: the change map, the
pre-report gate, the known false positives; bug-hunt: the threat sketch, the
session charter, the severity scale, fix criteria; arch-review: the
contract-by-contract walk and the promotion walk).

code-review holds the canonical copy; bug-hunt and arch-review mirror it beside
their reports so the contract travels with the audit and design-conformance
reports even when code-review is not installed. compliance.mjs guards the
mirrors: each must contain the original verbatim (newline-insensitively) — the
same contract as the EARS mirror.

## The findings table caps at 50 rows

A findings table caps at **50 rows**; the rest collapse into one overflow line —
`+N more (…)` in the report's own severity vocabulary (code-review:
`(X blocker, Y worth fixing, Z note)`; bug-hunt: `(critical/high/medium/low)`) —
a table nobody finishes protects nothing. Overflow findings still route into the
plan; they just do not scroll.

## Dedup on filing — search, compare, create

Before a finding enters the table, sweep the prior `*-audit` / `*-quality` reports
(this topic's, and the neighboring areas when they overlap): the same trigger
scenario already open there → link that finding and carry its status forward,
never a duplicate row. The key is the scenario, not the location or the wording:
two reports, one scenario, one finding — with both locations named.
Re-verification (below) re-proves what this report inherited; the dedup sweep is
what stops the same bug being "found" twice.

## The old report is input, never truth

A previous report for the topic (one glob: `ls docs/specs/*<topic>*`) opens the
review: re-verify its findings first, then review fresh ground. The old report is
input, never truth: a finding marked fixed is re-proven, not believed.

## Re-verification — the trio

When a previous report exists, its carried findings get a status — **closed**
(re-proven gone), **not closed**, or **fixed with regression** (the old problem is
gone, a new one opened — a fresh finding, severity one step up). Header line:
`Re-verified: N closed, M not closed, K regressions`.

## `Recurring:` — the pipeline's review memory

The report ends with `Recurring: <class>[, <class>…]` — the finding classes this
report shares with its predecessor (`Recurring: none` when empty). That line is
the pipeline's review memory: tech-writer aggregates recurring classes into
CODESTYLE.md anti-pattern proposals; trace-audit names a class surviving
consecutive reports as the process-level finding — the fix belongs in
CODESTYLE.md, not another pass.

## Source kind — live code carries production weight

A finding names its source kind — live code, or a fixture / an example in docs or
README / a demo / dead code. A structural finding in a non-live source is a note
at most, never a table row — the table is the product's real exposure. Substance
outranks the source: a real-format secret in an example is still a finding,
downgraded one step; a fake on its face (`example`/`sk-ant-…` placeholder) is not
a finding at all.

arch-review's findings live on the artifact side — the plan and the spec it walks
are always live; the rule is a code-side one and does not apply to them.
