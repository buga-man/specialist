# The launch plan format

Path: `<product-root>/docs/product/launches/YYYY-MM-DD-<initiative>-launch.md`.
Written in the team's working language; the section order and table columns
are fixed. Every path is relative to the product root.

```markdown
---
id: YYYY-MM-DD-<initiative>-launch
status: draft
last-updated: YYYY-MM-DD
---

# <Initiative or feature> — launch plan

- Initiative: [<initiative>](docs/product/YYYY-MM-DD-<initiative>.md)
- Spec: [<spec>](docs/chains/YYYY-MM-DD-<topic>/spec.md)
- Launch date: YYYY-MM-DD
- Launch owner: <name or role>

## Audience and communication
| Audience | Message | Channel | When | Owner |
|---|---|---|---|---|
| <audience> | <one-line message> | <channel> | <date> | <owner> |

## Enablement
- <training or material> — owner: <name or role>

## Rollout and access
- <phase, flag, access, or migration step> — owner: <name or role>

## Measurement
| Metric | Target | When measured | Metric owner | Data source | Value review date |
|---|---|---|---|---|---|
| <metric from spec §6> | <target from spec> | <when from spec> | <owner from spec> | <source from spec> | YYYY-MM-DD |

## Risks and rollback
- <risk> — trigger: <condition> — rollback: <action> — owner: <name or role>

## Decision needed
- <what the business must decide> — owner: <who decides>
```

## Rules

- **Header fields:** Initiative, Spec, Launch date (YYYY-MM-DD or a validated
  TBD), Launch owner — all present. Initiative and Spec paths exist under the
  product root.
- **Sections present and non-empty:** Audience and communication, Enablement,
  Rollout and access, Measurement, Risks and rollback, Decision needed.
- **Measurement is exactly spec §6:** every metric from spec section 6 appears
  once; no extra metric is invented. Each row fills target, when measured,
  metric owner, data source (copied from the spec) and value review date.
- **Each risk carries a trigger, a rollback or mitigation, and an owner.**
- **Every `TBD` carries its validation path** — `TBD — needs validation via
  <how>` — never a bare placeholder.

## Mechanical check

```bash
node "<skill-dir>/scripts/launch-check.mjs" "<launch.md>"
```

Exit 0 on a clean plan; exit 1 lists every finding — missing fields or
sections, broken initiative or spec paths, a missing or invented metric, an
incomplete measurement row, a risk without an owner, a bare `TBD`.
