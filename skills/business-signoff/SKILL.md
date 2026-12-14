---
name: business-signoff
description: Prepare and check a business sign-off (UAT) checklist for a feature or initiative — a scenario table tied to the business spec's acceptance criteria with role, steps, expected result, verdict, and evidence — leaving the verdict to the sign-off owner. Use when the user asks to prepare user acceptance, a sign-off checklist, or confirm that the business accepted delivered criteria. Never invents a verdict or evidence.
---

# business-signoff — the business accepts, with evidence

A business spec says what the business needs; acceptance says whether the
delivered thing meets it. This skill prepares the user acceptance checklist
that ties every acceptance criterion of the spec to concrete business
scenarios, and validates that the checklist is complete. The agent prepares
the checklist and checks its structure; **the sign-off owner fills the verdicts
and owns the decision** — the agent never marks work accepted on their behalf.

## Input

- The product root: walk up for `.product/product.json`, else the git
  repository root, else the docs-only workspace folder from `project-brief`.
- The business spec (`docs/specs/YYYY-MM-DD-<topic>.md`) — its section 4
  Acceptance criteria is the authoritative criterion list.
- The implemented feature or initiative, the process map
  (`docs/product/processes/YYYY-MM-DD-<process>.md`) or launch plan when they
  exist, and the user's environment and data details.
- Verdicts and evidence **from the sign-off owner or witnesses**, never invented.

## Flow

1. **Read spec section 4.** List every numbered criterion as AC-1..AC-n; do
   not reword criteria, add new ones, or drop any. A criterion that is not
   verifiable from the business side is a finding for `brainstorm` — report
   it instead of silently rewriting.
2. **Design scenarios.** One row per business check; a row may cover several
   ACs, but every AC must be covered at least once. Each scenario names the
   role, preconditions, steps, expected result, and the criterion reference.
   Use the team's working language for prose; keep IDs and verdict tokens
   exactly as the format says.
3. **Write the checklist** at
   `<product-root>/docs/product/signoff/YYYY-MM-DD-<feature>-signoff.md`,
   format in `references/signoff-format.md`. Leave every verdict `not run`
   until the owner runs the scenario and records evidence.
4. **Validate mechanically:**

```bash
node "<skill-dir>/scripts/signoff-check.mjs" "<signoff.md>"
```

   Exit 0 on a clean checklist; exit 1 names missing headers, a broken spec
   or process map path, missing columns, uncovered or unknown ACs, duplicate
   or malformed IDs, empty role/steps/expected result, unknown verdicts,
   pass/fail/blocked without evidence, or a bare TBD.
5. **Ask the owner for verdicts and evidence**, then re-run the check. Record
   `pass`, `fail`, `blocked`, or `not run` exactly as the owner states; a fail
   goes to `defect-triage` or the `launch-plan` risks as the user directs.

## Hard boundaries

- **The agent does not accept work.** Verdicts are the sign-off owner's; an
  agent-filled `pass` without evidence is a finding, not a result.
- **No invented evidence.** Evidence names what was observed and where it is
  recorded; missing evidence stays empty and the verdict stays `not run`.
- **Spec section 4 is the criterion authority.** No new criteria, no reworded
  criteria, no skipped criteria. A gap is reported, not patched here.
- **Not QA test design or bug triage.** `test-analysis` and `spec-review`
  cover test design against specs; this checklist is the business side's
  acceptance, not a test plan.

## Handoff

Failed scenarios feed `defect-triage`; launch risks and rollback live in
`launch-plan`; the acceptance outcome and the date feed `decision-log` and
`stakeholder-update`.

References: `references/signoff-format.md`.
