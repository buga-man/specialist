# Money and acceptance — business-case and readiness-check (sign-off mode)

Two decisions belong to the business, not to the agent: whether the money adds up,
and whether the delivered feature is accepted. These tools prepare the evidence for
both: `business-reports` (case mode) turns user-supplied numbers with sources into a reproducible
financial calculation, and `readiness-check` prepares and checks the user
acceptance (UAT) checklist tied to the spec's acceptance criteria. The agent
computes and prepares; the business owner decides and signs.

Full formats and rules: [the business layer reference](../business-layer.md).
Related guides: [the analyst's toolkit](analyst-toolkit.md) and
[from delivery to value](launch-and-portfolio.md).

## 1. Business case: `business-reports` (case mode)

### When to reach for it

"Make a business case for shorten-checkout", "is this worth the money?", "what is
the payback and ROI?", "prepare the numbers for the sign-off". The skill does not
estimate anything: if a number or a source is missing, it asks instead of guessing.

### What you must bring

| Input | Rule |
|---|---|
| `title` | non-empty name of the case |
| `currency` | one currency code or name; no conversion is performed inside the case |
| `periodUnit` | `year`, `quarter`, or `month` — one unit per case |
| `benefits` | non-empty array of finite numbers >= 0, one per period |
| `benefitsSource` | where the benefit numbers come from |
| `costs` | non-empty array of finite numbers >= 0, same length as `benefits` |
| `costsSource` | where the cost numbers come from |
| `discountRate` | finite number in `[0, 1)` — `0.1` means 10% |
| `discountRateSource` | where the rate comes from — even a standard rate needs one |
| `date` (optional) | `YYYY-MM-DD`; feeds the frontmatter id and `last-updated` |

A series source names the model, estimate, or document — for example "Growth model
2026-12" or "Delivery estimate 2026-12" — not a hunch. The first period is index 0
and represents period 1.

### Inputs file

`docs/product/business-cases/YYYY-MM-DD-<topic>.inputs.json`:

```json
{
  "title": "Shorten checkout",
  "currency": "USD",
  "periodUnit": "year",
  "discountRate": 0.1,
  "discountRateSource": "finance policy memo 2026-11",
  "benefits": [150, 150, 150],
  "benefitsSource": "Growth model 2026-12",
  "costs": [200, 100, 100],
  "costsSource": "Delivery estimate 2026-12",
  "date": "2026-12-14"
}
```

### Run it

```bash
node "<skill-dir>/scripts/business-case.mjs" "docs/product/business-cases/YYYY-MM-DD-<topic>.inputs.json" --out "docs/product/business-cases/YYYY-MM-DD-<topic>-business-case.md"
```

- **Exit 0** writes the markdown to `--out` (or prints it to stdout when `--out` is
  omitted).
- **Exit 1** lists every invalid or unsourced input and writes nothing.
- **Exit 2** means usage trouble, an unreadable input file, or invalid JSON.

Typical findings and fixes:

| Finding | Fix |
|---|---|
| missing title / currency / benefitsSource / costsSource / discountRateSource | Fill the field; a source is a real reference, not "assumption" |
| `periodUnit must be one of year, quarter, month` | Use one of the three allowed units |
| `discountRate must be a finite number in [0, 1)` | Pass a decimal rate, e.g. `0.1` for 10%, never `10` |
| `benefits` or `costs` must be non-empty arrays of finite numbers >= 0 | Remove negatives/strings; include at least one period |
| `benefits and costs must have the same number of periods` | Align both series; pad shorter horizon with zeros only if that is genuinely the model |
| `date must be YYYY-MM-DD when present` | Fix the date format or drop the optional field |

### How to read the output

The generated `docs/product/business-cases/YYYY-MM-DD-<topic>-business-case.md` has
four parts:

1. **Header fields** — currency, period unit and count, the discount rate with its
   source, and both series sources.
2. **`## Inputs`** — `Period | Benefits | Costs | Net`, plus a bold total row.
3. **`## Results`** — Payback, NPV, and ROI.
4. **`## Sensitivity (±20%)`** — `Scenario | Payback | NPV | ROI` for Base, Benefits
   -20%, Benefits +20%, Costs -20%, Costs +20%, Downside (benefits -20%, costs +20%),
   and Upside (benefits +20%, costs -20%).

With the sample inputs (`benefits [150, 150, 150]`, `costs [200, 100, 100]`,
`discountRate 0.1`, yearly periods), net is `[-50, 50, 50]`:

- **Payback = 2.00 years.** Cumulative net is -50 after period 1 and 0 after period
  2; the crossing happens inside period 2: `(2 - 1) + 50 / 50 = 2`.
- **NPV = 33.43 USD.** End-of-period discounting:
  `-50/1.1 + 50/1.1^2 + 50/1.1^3 = -45.45 + 41.32 + 37.57`.
- **ROI = 12.5%.** Total benefits 450 vs total costs 400: `(450 - 400) / 400 * 100`.
- **Downside sensitivity** (benefits -20%, costs +20%) shows the risk side: the
  calculation is arithmetic, not a forecast, so read those rows before presenting.

Definitions the script uses:

- **Payback** is 1 period when cumulative net is already non-negative after the
  first period; otherwise it is the crossing period with linear interpolation inside
  it: `(k - 1) + (-cumulative after k-1) / net of period k`. A series that never
  turns non-negative is reported as `not recovered within N <units>`.
- **NPV** sums `net[i] / (1 + discountRate)^i` for periods `i = 1..n` (end-of-period
  discounting).
- **ROI** is `(total benefits - total costs) / total costs * 100%`, or
  `n/a (no costs)` when total costs are zero.
- **Sensitivity** scales the whole benefits series or the whole costs series by
  ±20% independently; the Downside and Upside rows combine both moves.

### How to review a case

- Every series and the rate name a source; the rate was provided or confirmed by
  finance — the skill has no default rate.
- One currency and one period unit throughout; the horizon matches the decision
  horizon.
- The sensitivity exposes the bad case: point out any row where payback is not
  recovered inside the horizon or NPV goes negative. Do not soften it.
- **A case is a decision aid, not an approval.** The approval stays with the business
  owner; record the decision and its rationale with `decision-record` (product mode), and record
  assumptions with their validation path. Later, `value-review` compares actual
  measured values with the benefits claimed here; a mismatch feeds `decision-record` (product mode).

## 2. Business sign-off: `readiness-check`

### When to reach for it

"Prepare UAT for this feature", "business sign-off", "confirm the business
accepted the criteria". Reach for it after delivery, when the business spec's §4
acceptance criteria are ready to be checked with business scenarios.

The skill prepares the checklist and validates its structure. **The sign-off owner
runs the scenarios, records verdicts and evidence, and owns the decision** — the
agent never marks work accepted on the owner's behalf.

### What it needs

- The business spec (`docs/chains/YYYY-MM-DD-<topic>/spec.md`): its §4 Acceptance
  criteria section holds numbered criteria, mapped to `AC-1`..`AC-n` in order.
- The implemented feature or initiative, the process map
  (`docs/product/processes/YYYY-MM-DD-<process>.md`) or launch plan when they
  exist, and the environment and data used for acceptance.
- The sign-off owner and the witness evidence from them.

### How to prepare the checklist

1. **Read spec §4.** List every numbered criterion as AC-1..AC-n without rewording,
   adding, or dropping any. A criterion that is not verifiable from the business
   side is reported as a finding for `brainstorm`.
2. **Design business scenarios.** One row per business check; a row may cover
   several ACs (comma- or semicolon-separated), but every AC must be covered at
   least once. Each row names the role, preconditions, steps, expected result, and
   the criterion reference.
3. **Write the checklist** at
   `docs/product/signoff/YYYY-MM-DD-<feature>-signoff.md` with header fields `Spec`,
   `Process map` (optional, `—` when none), `Prepared by`, `Sign-off owner`, and
   `Environment / data`, then the `## Scenarios` table. Leave every verdict
   `not run` until the owner runs the scenario and records evidence.

```markdown
| ID | Criterion | Role | Preconditions | Steps | Expected result | Verdict | Evidence / note |
|---|---|---|---|---|---|---|---|
| UAT-1 | AC-1 | Buyer | Cart with one item | Open the cart and the payment step | Express checkout is shown with the total | not run |  |
| UAT-2 | AC-2 | Buyer | Cart under 50 USD | Open the cart and the payment step | Express checkout is hidden | not run |  |
```

4. **Validate mechanically:**

```bash
node "<skill-dir>/scripts/signoff-check.mjs" "docs/product/signoff/YYYY-MM-DD-<feature>-signoff.md"
```

   Without `--root`, the product root is derived from the file location
   (`docs/product/signoff/<file>` → three levels up) — pass `--root <product-root>`
   if your layout differs.

5. **Collect verdicts and evidence from the owner**, record them exactly as the
   owner states, and re-run the check. A fail routes to `triage` (queue mode) or to the
   the `business-reports` launch mode's risks, as the user directs.

### Verdict vocabulary

| Verdict | Meaning | Evidence / note |
|---|---|---|
| `not run` | scenario not executed yet | may be empty |
| `pass` | criterion met and observed | required: what was observed and where it is recorded |
| `fail` | criterion not met | required: what happened, trigger, and evidence |
| `blocked` | could not verify (environment, data, dependency) | required: the blocker and who can unblock it |

Verdict tokens are exact (case-insensitive); `pass`, `fail`, and `blocked` without a
non-empty `Evidence / note` are findings. `Preconditions` may be empty or `none`
when the scenario has none; `Role`, `Steps`, and `Expected result` must be filled.
IDs are `UAT-n` and unique. Every spec AC is covered; an AC referenced by a scenario
must exist in spec §4.

### Common findings and fixes

| Finding | Fix |
|---|---|
| missing Spec / Prepared by / Sign-off owner / Environment / data header | Fill the field; unknown owner is a validated TBD, not blank |
| Spec path does not exist under the product root | Use the relative path to the real spec file |
| process map path broken | Point at the real process map, or write `—` when there is none |
| missing table columns | Keep all eight: ID, Criterion, Role, Preconditions, Steps, Expected result, Verdict, Evidence / note |
| `spec criterion AC-N is not covered by any scenario` | Add a scenario referencing that AC |
| `scenario criterion AC-N is not in the spec acceptance criteria` | Fix the reference to an existing AC |
| duplicate or malformed scenario ID | Use unique `UAT-n` IDs |
| verdict not in the vocabulary | Use `not run`, `pass`, `fail`, or `blocked` |
| `verdict "pass" needs an evidence or note` | Record what the owner observed and where; the owner sets the verdict, not the agent |
| bare `TBD` | Write `TBD — needs validation via <how>` |

### Who owns what, and what this is not

- **Agent:** prepares scenarios, maps every AC, validates structure and coverage,
  and records the owner's verdicts verbatim.
- **Sign-off owner / witnesses:** run the scenarios, give verdicts, supply evidence,
  and make the acceptance decision.
- **Not QA test design or bug triage.** `test-design` and `spec-review` cover test
  design against specs and technical acceptance; this checklist is the business
  side's acceptance, not a test plan.
- **After sign-off:** failed scenarios feed `triage` (queue mode); launch risks and
  rollback live in the `business-reports` launch mode; the acceptance outcome and date feed
  `decision-record` (product mode) and can be cited in `business-reports` (update mode).

## 3. When the two meet

A feature often goes to the business with both artifacts at once: the
`business-reports` (case mode) shows whether the investment pays back from sourced numbers, and
the `readiness-check` checklist shows whether every spec criterion was observed
and accepted. Keep the responsibilities separate:

- The case is evidence for the business's cost/benefit judgment; the decision that
  results (approved, rejected, re-scoped) is recorded with `decision-record` (product mode).
- The sign-off checklist records criterion verdicts with evidence; it has no
  "budget rejected" verdict token — a business decision not to release is a
  product decision, not a criterion verdict.
- After release, `value-review` compares actual measured values with the case's
  claimed benefits and the launch plan's targets; a mismatch feeds `decision-record` (product mode)
  and the next `discovery` (initiatives mode) pass.

## Command summary

| Tool | Command |
|---|---|
| business case | `node "<skill-dir>/scripts/business-case.mjs" "docs/product/business-cases/YYYY-MM-DD-<topic>.inputs.json" --out "docs/product/business-cases/YYYY-MM-DD-<topic>-business-case.md"` |
| business sign-off | `node "<skill-dir>/scripts/signoff-check.mjs" "docs/product/signoff/YYYY-MM-DD-<feature>-signoff.md"` |

Both checkers exit 0 when clean, 1 on findings, and 2 on usage or unreadable input.

## Next steps

- Record the decision and assumptions with `decision-record` (product mode) — see
  [the analyst's toolkit](analyst-toolkit.md).
- Plan the release and the post-release measurement with
  [from delivery to value](launch-and-portfolio.md).
- Full artifact formats and rules: [the business layer reference](../business-layer.md).
