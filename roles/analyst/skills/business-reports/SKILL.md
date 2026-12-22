---
name: business-reports
description: Three modes — launch plans the launch and measurement of a delivered initiative; case builds a business case from user-supplied numbers (payback, NPV, ROI); update prepares a factual product status update from artifacts. Use for a rollout plan, a financial case, or a status update.
---

# business-reports — launch, money, status

One report skill for the business layer's three outputs: planning what comes
after a delivery, justifying the initiative before it, and telling
stakeholders where things stand. Each mode reads the product root, writes one
committed artifact, and never invents numbers, dates, or owners.

## Modes

| Mode | Job | Reference |
|---|---|---|
| `launch` | the launch and measurement plan of a delivered initiative | `references/launch.md` |
| `case` | the business case with payback, NPV, ROI, sensitivity | `references/case.md` |
| `update` | the factual status update from existing artifacts | `references/update.md` |

Read the mode reference for the trigger prompts, the inputs, the flow, and the
report format of that mode.

## Rules

- Every number carries a user-supplied source; missing data means
  "unmeasurable" or a stated assumption, never a filler value.
- No invented dates, owners, or progress percentages — every claim links its
  source artifact.
- The artifact is committed markdown under the product tree
  (`docs/product/` or the chain's `docs/`); the check scripts validate the
  inputs and the committed structure.
- `launch` measures the spec's §6 success metrics as written; `update`
  changes no artifact but the update itself; `case` computes, never
  estimates.