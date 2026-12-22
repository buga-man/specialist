# From delivery to value — launch plans, portfolio reviews, and stakeholder updates

After a feature ships, three questions decide whether the value loop keeps moving:
how does the release actually happen and get measured, what across the portfolio
needs attention now, and what can we truthfully tell stakeholders today?

This guide covers the analyst tools for those questions: `business-reports`
`value-review` with its generated measurement calendar, and
modes (launch, case, update). They sit around `value-review`, where you bring the actual
metric data after release. Full formats and rules:
[the business layer reference](../business-layer.md). Related guides:
[the analyst's toolkit](analyst-toolkit.md) and
[money and acceptance](business-case-and-signoff.md).

## Where these fit

```
delivery report (docs/audits/) + spec §6 → business-reports (launch mode) → launch → value-review (your actual metrics)
                                                                        ↓
portfolio artifacts → value-review (portfolio-review mode) → review agenda + measurement-calendar.md → discovery (initiatives mode) decisions

roadmap, delivery reports, value reviews, decisions → business-reports (update mode) → dated status update
```

- **`business-reports` (launch mode)** runs after delivery is visible and before release is due; it
  names who hears about the change, who is trained, when access opens, which spec
  metrics are measured and by whom, the value-review date, and the rollback plan.
- **`value-review`** runs on a cadence; it regenerates the measurement calendar
  from specs and value reviews, collects what is waiting on people, and writes a
  dated agenda for the next `discovery` (initiatives mode) pass.
- **`business-reports` (update mode)** runs whenever stakeholders ask "where are we?"; it
  assembles a factual update from existing artifacts with a source on every claim.

## 1. Launch plan: `business-reports` (launch mode)

### When to reach for it

- A feature or initiative is ready to roll out: "help me plan the launch of
  shorten-checkout", "prepare go-live communications", "what is our rollout and
  rollback plan?"
- A release shipped and nobody scheduled the post-release measurement: "schedule
  the value review for this spec".

### What it needs

- The selected initiative (`docs/product/YYYY-MM-DD-<initiative>.md`).
- The business spec (`docs/chains/YYYY-MM-DD-<topic>/spec.md`) — its §6 success metrics
  table is the authoritative measurement list. If the spec has no §6 table, fix the
  spec with `brainstorm` first; the launch plan cannot invent metrics.
- The delivery report or as-built record under `docs/audits/` when it exists, and a
  process map when one exists — both are read as data.
- From you, because artifacts do not know them: launch date and owner, audiences
  and channels, enablement materials and owners, rollout phases, flags or access
  steps, risk triggers and rollback owners, and the value-review date.

### What you get

`docs/product/launches/YYYY-MM-DD-<initiative>-launch.md` in your team's working
language, with fixed section order and table columns:

- Header fields: `Initiative` (link), `Spec` (link), `Launch date` (YYYY-MM-DD or a
  validated TBD), `Launch owner`.
- `Audience and communication` — `Audience | Message | Channel | When | Owner`.
- `Enablement` — what support, sales, or operations must know and who trains them.
- `Rollout and access` — phases, flags, access, data migration, support window.
- `Measurement` — one row per spec §6 metric:

```markdown
| Metric | Target | When measured | Metric owner | Data source | Value review date |
|---|---|---|---|---|---|
| Checkout conversion | 70% | 30 days after release | Head of Growth | funnel dashboard | 2027-01-20 |
| Order confirmation time | 5 min | 30 days after release | Ops lead | ops export | 2027-01-20 |
```

The metric name, target, when-measured, owner, and source are copied from the
spec — not renamed and not extended; the value-review date is the date you set.

- `Risks and rollback` — one bullet per risk:

```markdown
- Payment provider outage — trigger: error rate above 5% for 10 minutes — rollback: disable flag checkout_v2 — owner: Tech lead
```

- `Decision needed` — what the business must decide before launch, each with an
  owner; write `None — <why>` when nothing is pending.

### Filling it without inventing

- **Spec §6 is the metric authority.** Every spec metric appears once; no metric
  outside the spec is added. An invented metric or a missing one fails the check.
- **No invented dates or owners.** A launch date, training date, or metric owner
  nobody has confirmed is written as `TBD — needs validation via <how>`.
- **Explicit dates help the measurement calendar.** The portfolio calendar derives
  status from an explicit ISO date in `When measured`; a relative window such as
  "30 days after release" becomes `no date` until the metric owner sets a date in
  the spec (see the portfolio section below).
- **No live actions.** The skill writes the plan; it does not send messages, flip
  flags, or open access. Execution is yours.

### Check and fix

```bash
node "<skill-dir>/scripts/launch-check.mjs" "docs/product/launches/YYYY-MM-DD-<initiative>-launch.md"
```

Exit 0 is a clean plan; exit 1 lists every finding. Typical fixes:

| Finding | Fix |
|---|---|
| missing spec metric or invented metric | Copy the metric rows from spec §6 exactly; remove any metric the spec does not carry |
| measurement row missing target/when/owner/source/value review date | Fill from spec §6 and set the value-review date together with its owner |
| risk item missing owner | Add `— owner: <name or role>`; if unknown, use a validated TBD or ask the user |
| broken initiative or spec path | Use the path relative to the product root; confirm the file exists |
| bare `TBD` | Write `TBD — needs validation via <how>` |
| spec has no success-metrics table | Run `brainstorm` (or `readiness-check`) to add §6 metrics before re-planning |

### Handoff

The plan is the bridge to `value-review`: when the value-review date arrives,
`value-review` compares your actual metric data with the targets named here.
`value-review` surfaces that date in the measurement calendar. Failed business
sign-off scenarios that become launch risks belong in this plan's risk table.

## 2. Portfolio review and the measurement calendar: `value-review`

### When to reach for it

- On a regular cadence (for example monthly or quarterly).
- "What needs attention in the portfolio right now?", "which value reviews are
  overdue?", "what are we measuring next?"

### Step 1 — refresh the measurement calendar

```bash
node "<skill-dir>/scripts/measurement-calendar.mjs" "<product-root>" --today YYYY-MM-DD --write
```

| Flag | Effect |
|---|---|
| `<product-root>` | product root holding `docs/product/` and the spec chains `docs/chains/` (legacy `docs/specs/`) |
| `--today YYYY-MM-DD` | the review date used for `due` / `overdue`; defaults to today |
| `--write` | writes `docs/product/measurement-calendar.md`; without it the model is only printed |
| `--specs <dir>` | adds a member repository's specs directory — its `docs/chains/` (chain folders) or legacy `docs/specs/`; repeat for multi-repository products |
| `--json` | prints the same model as JSON for tooling |

The calendar has one row per spec §6 metric with target, when measured, metric
owner, data source, and a derived status:

| Status | Meaning |
|---|---|
| `reviewed` | a matching value review exists under `docs/product/*-value.md` — matched by spec file name and metric name |
| `scheduled` | `When measured` carries an explicit future ISO date |
| `due` | the explicit date equals `--today` |
| `overdue` | the explicit date is before `--today` and no matching value review exists |
| `no date` | the window is prose with no explicit ISO date — ask its owner to set one |

Rules that matter:

- **Generated only.** Never edit `measurement-calendar.md` by hand; re-run the
  script after every spec or value-review change. A second run on unchanged inputs
  for the same date is byte-identical.
- **Explicit dates only.** The script does not turn "30 days after release" into a
  date; it reports `no date` and names the spec row whose owner should set one.
- **No invented values or verdicts.** The calendar quotes targets and windows from
  the spec; it never writes an actual value or a pass/fail verdict — actual data
  belongs to `value-review`.
- **Specs without §6 metrics are listed separately**, not silently dropped.

### Step 2 — check the roadmap

Run the roadmap check from `discovery` (initiatives mode) over `docs/product/roadmap.md`.
List initiatives whose horizon is `Now` but that have no spec, and any
"consciously not doing" row without a reason. Fix those with `discovery` (initiatives mode),
not by hand-editing the agenda.

### Step 3 — collect what is waiting on people

- Open decisions and assumptions past their review date from
  `docs/product/decisions/` and `docs/product/assumptions.md` (owned by
  `decision-record` (product mode)).
- Opportunity-scan candidates still marked "requires confirmation from owner".
- Findings for the next discovery from recent value reviews.
- Overdue open questions from initiatives.

### Step 4 — write the review agenda

Ask for a portfolio review for a date (or on your cadence). The agenda lands in
`docs/product/reviews/YYYY-MM-DD-portfolio-review.md` with fixed sections:

- `Summary` — 3–5 lines: what was reviewed, what needs a decision, which artifact
  is stale.
- `Measurement` — links the calendar, copies its counts (reviewed, scheduled, due,
  overdue, no date), and names the metrics needing action with their spec path.
- `Roadmap and initiatives` — initiatives with issues, each citing its path.
- `Decisions and assumptions` — passed review dates and open assumptions, cited.
- `Candidates for the next discovery` — with evidence path and "requires
  confirmation from owner".
- `Decisions requested from the user` — `# | Decision | Options | Recommended |
  Owner`.

Every bullet cites the artifact path it comes from. Counts are copied from the
calendar; nothing is recomputed, and no progress percentage is inferred.

### Step 5 — decide, record, route

The review asks you only what needs a decision: re-run `discovery` (initiatives mode) for new
candidates, schedule a `value-review` for due or overdue metrics, close or re-date
an assumption, supersede a decision, move a stale initiative into "consciously not
doing". Record decisions with `decision-record` (product mode). The skill writes only the calendar
and the agenda; fixes go back to the owning skills.

### A monthly routine you can copy

1. Refresh the calendar (`--today <first of month> --write`).
2. Check the roadmap; note `Now` initiatives without specs.
3. List open decisions, assumptions, candidates, value-review findings, overdue
   open questions.
4. Ask the agent to write the portfolio review agenda for that date.
5. Hold the review; record each decision with `decision-record` (product mode).
6. Route follow-ups: new candidates → `discovery` (initiatives mode); due metrics →
   `value-review`; assumption owners → re-date or validate.

### Troubleshooting

| Symptom | What to do |
|---|---|
| many metrics show `no date` | Ask each metric owner to replace the prose window in spec §6 with an explicit ISO date |
| a metric is `overdue` but the feature has not released | Correct the date in the spec (with the owner) or record the schedule decision; do not fabricate a value review |
| a value review exists but the status is not `reviewed` | Check that the file is under `docs/product/*-value.md` and names the same spec file and metric name |
| a metric is missing from the calendar | Its spec has no §6 table; add metrics via `brainstorm` and re-run |
| member repositories are absent | Pass `--specs <dir>` once per member repository (`docs/chains/` or legacy `docs/specs/`) |
| the file did not change | Run with `--write`; without it the calendar is only printed |

## 3. Stakeholder update: `business-reports` (update mode)

### When to reach for it

"Write a status update for the steering committee", "prepare our monthly
stakeholder summary", "where are we — summarized from the docs". The skill is a
read-only summary: it writes only the dated update file and edits nothing else.

### What it needs

- The product root and the artifacts that already exist: `docs/product/roadmap.md`,
  initiatives, value reviews, `docs/product/decisions/`,
  `docs/product/assumptions.md`, `docs/product/processes/`.
- Repo artifacts when present: `docs/chains/*/spec.md` (legacy `docs/specs/`) and delivery reports or audits under
  `docs/audits/` (they are read as data where they exist).
- The reporting period and the audience.

### What you get

`docs/product/updates/YYYY-MM-DD-status.md`:

- Header fields: `Date` (YYYY-MM-DD), `Period`, `Audience`.
- `Summary` — 3–5 sentences of facts only: what shipped, what is next, what is
  blocked, which decision is needed.
- `Done`, `Next`, `Blocked` — bullets that cite their source.
- `Decisions needed` — each bullet names an owner.
- `Sources` — the links used.

```markdown
## Done
- Checkout two-step form shipped — source: [delivery report](docs/audits/DELIVERY-014.md)

## Next
- One-click reorder stays in Now — source: [roadmap](docs/product/roadmap.md)

## Blocked
- Payment-provider contract status is not recorded in the artifacts — source: [initiative](docs/product/2026-12-14-shorten-checkout.md)

## Decisions needed
- Approve the checkout redesign budget — owner: Head of Product
```

A section with nothing to report says so in one line; missing evidence is written
as "no data in the artifacts" — never as "on track" or a guessed percentage.

### Rules

- **Every `Done` and `Next` bullet carries a source** — `— source:` followed by a
  markdown link, a backticked path, a plain path relative to the product root, or a
  URL. Local paths must exist.
- **Percentages need a source.** A `N%` figure in `Done`, `Next`, or `Blocked` must
  come with a source marker; nothing is computed.
- **Decisions name their owner.** An ownerless request is not a decision request.
- **No invented progress** — no completion percentages, velocity, or averages. A
  number appears only as it exists in an artifact, with its source and date.
- **Every `TBD` carries its validation path.**
- **Sending is manual.** The markdown is meant to be copied into Confluence,
  Notion, an email, or a slide.

### Check and fix

```bash
node "<skill-dir>/scripts/update-check.mjs" "docs/product/updates/YYYY-MM-DD-status.md"
```

| Finding | Fix |
|---|---|
| Done/Next item missing source | Add `— source:` with a link or path relative to the product root |
| source path does not exist | Point at the real artifact path (or a URL) |
| percentage without a source | Quote the artifact that states the number with its source/date, or remove it |
| decision item missing owner | Add `— owner: <name or role>` |
| a section is empty | Say "Nothing shipped this period" or the analogous one-liner |
| bare `TBD` | Write `TBD — needs validation via <how>` |
| missing or invalid Date header | Use `Date: YYYY-MM-DD` |

### Handoff

If the update surfaces follow-up actions or new priorities, send them to
`discovery` (initiatives mode). If a decision is taken in the conversation, record it with
`decision-record` (product mode) so the next update can cite it.

## Command summary

| Tool | Command |
|---|---|
| launch plan check | `node "<skill-dir>/scripts/launch-check.mjs" "docs/product/launches/YYYY-MM-DD-<initiative>-launch.md"` |
| measurement calendar | `node "<skill-dir>/scripts/measurement-calendar.mjs" "<product-root>" --today YYYY-MM-DD --write` |
| stakeholder update check | `node "<skill-dir>/scripts/update-check.mjs" "docs/product/updates/YYYY-MM-DD-status.md"` |

All checkers exit 0 when clean, 1 on findings, and 2 on usage or unreadable input.

## Next steps

- Bring the actual metric data when a value review is due (`value-review`).
- Prepare the business acceptance of the delivered feature with
  [money and acceptance](business-case-and-signoff.md).
- Sharpen the requirements and criteria behind the feature with
  [the analyst's toolkit](analyst-toolkit.md).
- Full artifact formats and rules: [the business layer reference](../business-layer.md).
