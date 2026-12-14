---
name: launch-plan
description: Plan the launch and measurement of a delivered initiative or feature — audience and communication, support and sales enablement, rollout and access, who measures which spec metric and when, the value-review date, and risks with rollback — as a launch plan that bridges delivery to value-review. Use when the user asks how to roll out a feature, prepare go-live communications, or schedule the post-release value review. No invented dates or owners.
---

# launch-plan — from delivery to a measured release

After code ships there is a gap: nobody planned who hears about the change,
who is trained to support it, when access opens, or who measures the spec
metrics and when. `value-review` starts only when someone remembers. This
skill writes the plan that closes the gap after a delivery report exists and
before the value review is due.

## Input

- The product root: walk up for `.product/product.json`, else the git
  repository root, else the docs-only workspace folder from `project-brief`.
- The selected initiative (`docs/product/YYYY-MM-DD-<initiative>.md`) and the
  business spec (`docs/specs/YYYY-MM-DD-<topic>.md`) — the spec's §6 success
  metrics are the authoritative measurement list.
- The delivery report or as-built record when it exists (under `docs/audits/`,
  written by the writer role — read it as data); a process map when one
  exists; answers from the user on dates, audiences, and owners.

## Flow

1. **Read the spec §6 and the initiative.** Copy the metric names, targets,
   when measured, metric owners, and data sources from the spec — do not
   rename or add metrics.
2. **Write the plan** at
   `<product-root>/docs/product/launches/YYYY-MM-DD-<initiative>-launch.md`,
   format in `references/launch-format.md`, in the team's working language:
   - **Audience and communication** — who must hear about the change, the
     message, channel, when, and owner.
   - **Enablement** — what support, sales, or operations need to know and who
     trains them.
   - **Rollout and access** — phases, access, feature flags, data migration,
     and the support window.
   - **Measurement** — one row per spec §6 metric with target, when measured,
     metric owner, data source copied from the spec, and a **value review
     date** the user sets.
   - **Risks and rollback** — each risk has a trigger, a rollback or
     mitigation, and an owner.
   - **Decision needed** — what the business must decide before launch, with
     an owner; write `None — <why>` when nothing is pending.
3. **Ask only what the artifacts cannot answer** — dates, owners, audiences.
   Unknowns stay `TBD — needs validation via <how>`; never invent a date or an
   owner.
4. **Validate mechanically:**

```bash
node "<skill-dir>/scripts/launch-check.mjs" "<launch.md>"
```

Exit 0 on a clean plan; exit 1 names missing fields or sections, a broken
initiative or spec path, a missing metric from spec §6, an invented metric, a
row missing target/when/owner/source/value-review-date, a risk without an
owner, or a bare `TBD`.

## Hard boundaries

- **Spec §6 is the metric authority.** Every metric appears once; no metric
  outside the spec is added. If the spec has no success-metrics table, the
  plan fails the check and the fix belongs in `brainstorm`.
- **No invented dates or owners.** A launch date, training date, or metric
  owner nobody confirmed is `TBD — needs validation via <how>`.
- **No live actions.** The skill writes the plan; it does not send messages,
  flip flags, or open access. Sending is the user's action.
- **A plan is not a spec and not a value review.** Acceptance criteria stay in
  `brainstorm`; verdicts and actual metric data stay in `value-review`.

## Handoff

The launch plan bridges the delivery report to `value-review`: when the value
review date arrives, `value-review` compares the user's actual data with the
targets named here. `portfolio-review` surfaces the date in the measurement
calendar.
