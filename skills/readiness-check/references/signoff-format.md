# The business sign-off format

Path: `<product-root>/docs/product/signoff/YYYY-MM-DD-<feature>-signoff.md`.
Written in the team's working language; the section order, table columns, IDs,
and verdict tokens are fixed. Every path is relative to the product root.

```markdown
---
id: YYYY-MM-DD-<feature>-signoff
status: draft
last-updated: YYYY-MM-DD
---

# <Feature> — business sign-off

- Spec: [<spec>](docs/chains/YYYY-MM-DD-<topic>/spec.md)
- Process map: [<map>](docs/product/processes/YYYY-MM-DD-<process>.md) or —
- Prepared by: <name or role>
- Sign-off owner: <name or role>
- Environment / data: <environment and data used>

## Scenarios

| ID | Criterion | Role | Preconditions | Steps | Expected result | Verdict | Evidence / note |
|---|---|---|---|---|---|---|---|
| UAT-1 | AC-1 | <business role> | <state before the check> | <numbered or concise steps> | <what the business must observe> | not run |  |
```

## Rules

- **Header fields:** Spec, Prepared by, Sign-off owner, Environment / data are
  required and filled; Process map is optional (`—` when none). A `TBD` must
  carry its validation path: `TBD — needs validation via <how>`.
- **Spec path:** exists under the product root; its section 4 Acceptance
  criteria (`## 4. Acceptance criteria` or the Russian heading) holds the
  numbered criteria AC-1..AC-n in order.
- **Scenarios table columns (all eight):** ID, Criterion, Role,
  Preconditions, Steps, Expected result, Verdict, Evidence / note. Do not use
  a pipe character inside a cell.
- **IDs:** `UAT-n`, unique. **Criterion:** one `AC-n` or several separated by
  comma or semicolon. Every spec AC is covered at least once; an AC not in
  the spec is a finding.
- **Role, Steps, Expected result:** non-empty. Preconditions may be empty or
  `none` when the scenario has none.
- **Verdict tokens (exact, case-insensitive):** `not run`, `pass`, `fail`,
  `blocked`. `pass`, `fail`, and `blocked` require a non-empty Evidence / note;
  `not run` may leave it empty.
- **Who writes verdicts:** the sign-off owner or a witness — the agent records
  what they say and never fills a verdict on its own.

## Mechanical check

```bash
node "<skill-dir>/scripts/signoff-check.mjs" "<signoff.md>" [--root <product-root>]
```

Exit 0 on a clean checklist; exit 1 lists every finding; exit 2 — usage or
unreadable file. Without `--root` the product root is derived from the file
location (`docs/product/signoff/<file>` → three levels up).
