# Portfolio-review mode — what needs attention across the portfolio

The value loop has stages that rely on memory: a metric's measurement date arrives and
nobody opens `value-review`; a decision's review date passes; an initiative sits in
`Now` for months. This mode turns the portfolio artifacts into one factual review — a
generated measurement calendar and an agenda for the next `discovery` (initiatives mode) pass. It
reads evidence and changes only its own two outputs.

## Input

- The product root: walk up for `.product/product.json`, else the git repository root,
  else the docs-only workspace folder from `discovery` (brief mode).
- `docs/product/` — brief, initiatives, roadmap, value reviews, decisions, assumptions
  register, opportunity scans.
- `docs/chains/<slug>/spec.md` — the business specs whose §6 success metrics feed the
  calendar (legacy `docs/specs/*.md` still feeds it). For a multi-repository product
  pass `--specs <dir>` once per member repository — its `docs/chains/` directory (or
  legacy `docs/specs/`); both layouts are read.
- The review date (`--today YYYY-MM-DD`; defaults to today).

## Flow

1. **Refresh the measurement calendar** — generated, never hand-edited:

```bash
node "<skill-dir>/scripts/measurement-calendar.mjs" "<product-root>" --today YYYY-MM-DD --write
```

`<skill-dir>` is the installed `value-review` skill directory.

It writes `docs/product/measurement-calendar.md`: one row per spec metric with the
target, when measured, owner, data source, and a derived status — `reviewed` (a matching
value review exists), `scheduled`, `due`, `overdue`, or `no date` (the window is
prose with no explicit date; ask its owner to set one). Specs without a
success-metrics table are listed separately, not hidden. The script builds the calendar
from `docs/product/*-value.md` as the record of a completed review; it never invents a
value.

2. **Check the roadmap** — run the roadmap check from `discovery` (initiatives mode) over
   `docs/product/roadmap.md`; list every initiative whose horizon is `Now` but that has
   no spec, and every not-doing decision without a reason.
3. **Collect what is waiting on people** — open decisions and assumptions past their
   review date from `docs/product/decisions/` and `docs/product/assumptions.md` (the
   artifacts of `decision-record` (product mode)); opportunity candidates still marked "requires
   confirmation from owner"; findings for the next discovery from recent value reviews;
   overdue open questions from initiatives.
4. **Write the review agenda** to
   `<product-root>/docs/product/reviews/YYYY-MM-DD-portfolio-review.md`, format in
   `references/review-contract.md`. Every line cites its artifact path; nothing is
   inferred as progress.
5. **Ask the user to decide** only the items that need a decision: re-run
   `discovery` (initiatives mode) for new candidates, schedule a value review for overdue metrics,
   close or re-date an assumption, supersede a decision, drop a stale initiative into
   "consciously not doing".

## Measurement calendar rules

- **Generated only.** Run the script after every spec or value-review change; never
  edit the calendar by hand. `--json` prints the same model for tooling; a second run
  on unchanged inputs is byte-identical for the same date.
- **Explicit dates only.** A relative window ("30 days after release") becomes
  `no date` until the metric owner sets a date in the spec — do not calculate the date
  silently.
- **Matches are by spec file name and metric name** in a value review under
  `docs/product/*-value.md`.
- **No invented numbers:** the calendar quotes target and window from the spec; it
  never writes an actual value or a verdict.

## Hard boundaries

- **Read-only review.** The mode writes only `measurement-calendar.md` and the dated
  review agenda; fixes go back to the owning skills (`discovery` (initiatives mode),
  `value-review`, `decision-record` (product mode)).
- **No invented progress** — status is derived mechanically from the calendar and
  artifact links, not from a guessed percentage.
- **Not a project manager.** It does not assign work or create task plans; it names
  what needs a product decision.

## Next

The agenda feeds `discovery` (initiatives mode) (new candidates and re-ranked initiatives),
`value-review` (metrics due or overdue), and `decision-record` (product mode) (review dates and open
assumptions).
