# The stakeholder update format

Path: `<product-root>/docs/product/updates/YYYY-MM-DD-status.md`. Written in
the team's working language; the section order and source markers are fixed.

```markdown
---
id: YYYY-MM-DD-status
status: draft
last-updated: YYYY-MM-DD
---

# <Product> — status update

- Date: YYYY-MM-DD
- Period: YYYY-MM-DD..YYYY-MM-DD
- Audience: <who reads this>

## Summary
<3–5 sentences of facts only: what shipped, what is next, what is blocked, which decision is needed.>

## Done
- <fact> — source: [<label>](docs/chains/YYYY-MM-DD-<topic>/spec.md)

## Next
- <planned item> — source: [<label>](docs/product/roadmap.md)

## Blocked
- <blocker> — source: [<label>](docs/product/YYYY-MM-DD-<initiative>.md)

## Decisions needed
- <decision> — owner: <who decides>

## Sources
- [<label>](docs/product/roadmap.md)
```

## Rules

- **Header fields:** `Date` (YYYY-MM-DD), `Period`, `Audience` — all present.
- **Sections present and non-empty:** Summary, Done, Next, Blocked, Decisions
  needed, Sources. A section with nothing to report says so in one line.
- **Sources on Done and Next:** every bullet carries `— source:` followed by a
  markdown link, a backticked path, or a plain path relative to the product
  root; a URL is allowed. The file must exist for a local path.
- **Percentages need a source:** a `N%` figure in Done, Next, or Blocked must
  come with a source marker; never compute one.
- **Owners on decisions:** every Decisions needed bullet names
  `owner: <name or role>`.
- **Every `TBD` carries its validation path** — `TBD — needs validation via
  <how>` — never a bare placeholder.
- **No progress estimates:** do not write "on track", "mostly done", or a
  guessed completion percentage.

## Mechanical check

```bash
node "<skill-dir>/scripts/update-check.mjs" "<update.md>"
```

Exit 0 on a clean update; exit 1 lists missing fields or sections, a Done or
Next bullet without a source, a source path that does not exist, a percentage
without a source, a decision without an owner, a broken Sources link, or a
bare `TBD`.
