# The customer journey map format

Path: `<product-root>/docs/product/research/YYYY-MM-DD-<topic>-journey.md`.
Written in the team's working language; it builds on a research synthesis and
cites its evidence IDs.

```markdown
---
id: YYYY-MM-DD-<topic>-journey
status: draft
last-updated: YYYY-MM-DD
---

# <Persona or scenario> — customer journey map

- Persona / actor: <who makes this journey>
- Scenario / goal: <the goal and the trigger>
- Synthesis: 2026-12-14-checkout.md

## Stages
| Stage | Touchpoint | Customer action | Pain | Evidence | Opportunity |
|---|---|---|---|---|---|
| J1 Decide to buy | Website catalog | Compares items | Price is not visible until checkout | E2 | Show price earlier |
| J2 Checkout | Address form | Enters the address twice | Duplicate field | E1 | One address field |

## Moments of truth
- J2 Checkout — entering the address; evidence E1.

## What to validate next
- Is the duplicate field present on mobile? Owner: PM; evidence E1.
```

## Rules

- **Stage IDs** `J1`, `J2`, ... — stable in the table; the stage cell starts
  with its ID.
- **Header fields:** `Persona / actor`, `Scenario / goal`, `Synthesis` — the
  last is a path to the synthesis file in the same research folder.
- **Stages table columns:** Stage, Touchpoint, Customer action, Pain, Evidence,
  Opportunity — every row carries them; `Evidence` lists evidence IDs (`E1`,
  `E3`) from the synthesis and they must exist there.
- **Moments of truth** and **What to validate next** are present and non-empty.
- **This is not a process map:** a journey describes the customer's experience;
  `system-analysis` describes the internal process reconstructed from code and
  specs. Do not copy code paths here.

## Mechanical check

```bash
node "<skill-dir>/scripts/research-check.mjs" "<journey.md>"
```

Exit 0 on a clean journey; exit 1 lists a missing header field or section, a
missing column, an empty cell, a synthesis file that does not exist, an
evidence ID not found in the synthesis, or a bare `TBD`.
