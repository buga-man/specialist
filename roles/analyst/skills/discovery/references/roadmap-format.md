# The portfolio roadmap format

`docs/product/roadmap.md` lives beside the initiative files in the product
root. The roadmap is assembled from the initiative files and never duplicates
their bodies: a row carries only the identifier, the link to the file, the
priority by the one model with its rationale, the horizon, and dependencies —
no acceptance criteria, no initiative body.

```markdown
# Roadmap

## Executive summary
- We do now: <one line>
- Next: <one line>
- Later: <one line>
- We consciously do not do: <one line>
- Decision needed: <one line, from whom>

## Roadmap
| ID | Initiative | Priority (impact × confidence ÷ effort) | Rationale | Horizon | Depends on |
|---|---|---|---|---|---|
| I-1 | [<initiative name>](YYYY-MM-DD-<initiative>.md) | <score> | <why this score, one line> | Now | — |
| I-2 | [<initiative name>](YYYY-MM-DD-<initiative>.md) | <score> | <why this score, one line> | Next | I-1 |

## Consciously not doing
| Initiative | Link | Reason |
|---|---|---|
| <initiative name> | [<name>](YYYY-MM-DD-<initiative>.md) | <reason> |
```

## Rules

- **Executive summary at the top** — 5–7 lines: what we do now, what is next,
  what we do not do, which decision is needed. Self-contained enough to paste
  into an email or a slide.
- **One prioritization model** — `impact × confidence ÷ effort`; the score and
  its rationale are both present.
- **Horizon** — one of `Now`, `Next`, `Later`.
- **Dependencies** — named in the row; write `—` when there are none.
- **Link** — every roadmap row and every not-doing row links the initiative
  file (relative path in `docs/product/`).
- **Consciously not doing** — a non-empty section, a reason on every row.
- **Completeness** — every initiative file in `docs/product/` (except
  `brief.md`, `roadmap.md`, `*-value.md`, scans, and reports) is either a
  roadmap row or a not-doing row.

## Mechanical check

```bash
node "<skill-dir>/scripts/roadmap-check.mjs" "<product-root>/docs/product"
```

Exit 0 on a clean portfolio; exit 1 prints every violation — an orphan
initiative, a roadmap row without a link to an existing file, a missing
priority/rationale/horizon/dependencies, a not-doing row without a reason, a
missing executive summary.
