# The report contract — one skeleton for every document the corpus writes

The findings reports run in a loop: a `*-quality` report (review-code), an
`*-audit` report (review-code (hunt mode)), and an `*-arch` report (arch-review) open by
re-verifying their predecessors; triage's queue rows carry the same
statuses. This file is the one doctrine for the skeleton those reports share
and for the blocks they carry verbatim; the skills keep their unique parts
(review-code: the change map, the pre-report gate, the known false positives;
review-code (hunt mode): the threat sketch, the session charter, the severity scale, fix
criteria; arch-review: the contract-by-contract walk and the promotion walk).

sh-contracts holds the canonical copy — the owner is shared, so every skill
that emits a report-class artifact cites it in the owner form
(`sh-contracts`'s `references/report-contract.md`) and pins the core in its
SKILL.md with the marker line; compliance.mjs guards the marker and the
owner form in every report-class skill.

## The universal skeleton — five slots

Every document the corpus writes maps onto the same five slots, in this order:

1. **Identity** — frontmatter or header bullets first: what the document is,
   its id, its date, its status; family-specific fields follow the common ones.
2. **Summary** — the first body section: the BLUF (what was examined, decided,
   or planned and how it came out) plus the coverage line in the class's own
   vocabulary.
3. **Body** — the domain sections, numbered where the class numbers them.
4. **Status** — the terminal slot: the verdict for reports, the lifecycle
   status for work products.
5. **Memory** — the tail that outlives the document: `Recurring:` for reports,
   `## Amendments` for specs, the decision log for plans, the ledger routing
   for records.

The classes: **R — Report** (any findings-or-verdict artifact, in a file or in
chat) carries the report core below. **S — Spec**, **P — Plan**, and **D —
Record** (ADRs, tickets, cluster cards, question files, test-case artifacts)
keep their canonical formats — the skeleton is their existing shape, mapped:
S maps Summary to its section 1, Status to the frontmatter lifecycle, Memory
to `## Amendments`; P maps Summary to the goal, Status to the `- Done:`
markers; D maps Status to the Result/status field. **G — Generated** output
(CODESTYLE, the manual, JSON, diagrams, seed code, digests) stands outside the
skeleton; its chat announcement still opens with a one-line BLUF and closes
with what to do next. Renaming a class's canonical sections to match another
class's headers is forbidden — the slots unify the skeleton, not the words.

## The report core — the four sections

A report-class artifact carries these sections, with these exact headers, in
this order:

```
## Summary
## Findings
## Verdict
## Next actions
## Set aside          (optional — only when something was declined)
```

- **Summary** — the BLUF: what was examined or done, the outcome in one or two
  lines, then the coverage line in the class's vocabulary (`Not reviewed: N —
  <files>` / `Not reviewed: none` for review-code; the session charter's scope
  for review-code (hunt mode); the run totals for a run analysis).
- **Findings** — the class's table, `location` first, under the blocks below
  (the 50-row cap, source kind, no scenario no finding). Where re-verification
  applies, the `Re-verified:` line opens this section.
- **Verdict** — names its scale (the scales registry lives in sh-contracts/references/verdict-scales.md; the
  scales deliberately stay separate) and states the outcome in that scale's
  words. Where the loop applies, the terminal marker (`Converged: pass N`,
  `Converged: hunt N`, `Converged: walk N`) lands here. A report with no
  severity scale states the terminal fact instead: implemented, fixed,
  decided — an empty claim is still a claim.
- **Next actions** — the routes, owners, and owed decisions; empty is written
  as `Next actions: none`, never omitted.
- **Set aside** — the declined items, one line each with the reason.

The final line, where the class carries it, is `Recurring: <class>[, <class>…]`
(`Recurring: none` when empty).

Domain sections live in two zones only: the **context zone** between Summary
and Findings (the change map, the threat sketch, the session charter), and the
**impact zone** between Verdict and Next actions (stale-impact lists, aging,
setup instructions). Domain sections never interleave the core.

Every report-class SKILL.md carries the marker line
`Report core: Summary / Findings / Verdict / Next actions.` — the
machine-checkable pin (compliance.mjs `reportCoreFindings`). Chat reports run
the same core in chat; a chat report never grows a file destination the skill
does not declare. A micro-report — an exit of a few lines (the lazy skip
report, a G-class announcement) — collapses the core to two lines: the Summary
line (what was done or skipped, what was not checked) and the Next actions
line (the risk or the decision the user owes); the marker still names the
full core, the collapse is a rendering, not a different contract.

## The findings table caps at 50 rows

A findings table caps at **50 rows**; the rest collapse into one overflow line —
`+N more (…)` in the report's own severity vocabulary (review-code:
`(X blocker, Y worth fixing, Z note)`; review-code (hunt mode): `(critical/high/medium/low)`) —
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

A previous report for the topic (the chain dossier `docs/chains/<slug>/reports/`, or
legacy `ls docs/specs/*<topic>*`) opens the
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
the pipeline's review memory: docs-audit aggregates recurring classes into
CODESTYLE.md anti-pattern proposals; the trace mode names a class surviving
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

## The value review report — format

Path: `<product-root>/docs/product/YYYY-MM-DD-<topic>-value.md`. Written in the
team's working language; the section order is fixed.

```markdown
---
id: YYYY-MM-DD-<topic>-value
status: draft
last-updated: YYYY-MM-DD
---

# <Topic> — value review

- Spec: docs/chains/YYYY-MM-DD-<topic>/spec.md
- Delivered range: <merge-base..HEAD or release tag>
- Delivery report: <path>
- Reviewed: YYYY-MM-DD

## Summary
<One short paragraph: what shipped, which metrics were reviewed, how many
achieved / not achieved / unmeasurable.>

## Metric verdicts
| Metric | Baseline | Target | Actual | Verdict | Reason / source |
|---|---|---|---|---|---|
| <metric> | <from spec> | <from spec> | <user value or —> | achieved / not achieved / unmeasurable | <source, period, date, who; or the missing field / reason> |

Verdict vocabulary: **achieved**, **not achieved**, **unmeasurable**. The only
allowed reasons for unmeasurable: no data provided, the measurement date has
not arrived, the metric was fictitious, or a named missing contract field.

## Findings for the next discovery
- <What the hypothesis got wrong or what the spec must define better; link the
  initiative or hypothesis: docs/product/YYYY-MM-DD-<initiative>.md>
- <If a metric is unmeasurable: what to define in the spec instead — owner,
  data source, measurement window, a measurable metric>

## Sources
- <Metric> — value, period, measurement date, source, provided by <who>
```

Contract rules:

- Every metric from spec §6 has exactly one row in the verdict table.
- Every number in the report is either quoted from the approved spec or comes
  from the user's record with a named source. No derived or invented numbers.
- The **Findings for the next discovery** block is mandatory and never empty;
  each finding names what to change and links the initiative or hypothesis it
  corrects.
- The report is the relay artifact `value-review → discovery` (initiatives mode).
