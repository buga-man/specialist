# The report sections — review-code (quality mode)

The section-by-section detail of the quality report. The **shape** of the report —
the fixed order of the sections, the 50-row cap with its overflow line, the
re-verification trio, the source-kind rule, the `Recurring:` line — belongs to the
report contract (`sh-contracts`'s `references/report-contract.md`); this file carries what is
specific to a code review: what each section holds, the change map, and the finding
classes.

## Summary — the BLUF

What was reviewed (the topic, the diff) and the outcome in the verdict words, in
one or two lines.

## Context zone — the change map

The review order of the skill's §1 made visible to the reader: the **heart** (the
files carrying the change's intent), the **consequences** (what the heart moves:
callers, tests, config), the **glue** (generated files, renames, mechanical churn)
— one sentence on why the heart is the heart, not a file-by-file retelling; the diff
itself is the inventory. A small diff's map is a single line. The map ends with the
coverage line `Not reviewed: N — <files>`, written as `Not reviewed: none` when N
is 0: every changed file is in the map, in the findings, or named as not reviewed —
a reviewer quietly skipping files is the report's blind spot.

## Findings — the table

One row per finding: `location | class | severity | direction` — the classes come
from the passes (naming, structure, duplication, dead weight, error idioms, tests;
needless work, data fit, hot path, accidental complexity, premature optimization;
decisions — a recorded decision contradicted) — so the next pass and tech-writer's
report card can count them. Each finding: location (`file:line`), what and why, a
proposed direction — a direction, not a patch; the reviewer does not fix. When a
previous `*-quality` report exists, the `Re-verified: N closed, M not closed, K
regressions` line opens the section.

## Verdict — the outcome

**clean** / **worth a pass** / **rework required** — clean is an approve, never
withheld for the look of rigor. The loop's terminal marker lands here: a re-review
after fixes that yields zero blockers and zero worth-fixing findings is terminal —
`Converged: pass N`, no new sections written to look busy. Until then every pass
names what is still open.

## Impact zone — the stale-impact lists

The three lists of the skill's §4: re-run / may-now-lie / no-longer-covered, each
entry with its Must/Should/Optional tag; an empty pass is written as empty ("the
diff leaves the existing suite untouched" is a claim the report owns).

## Next actions — the handback

Blockers and worth-fixing findings go back into the plan as tasks; notes ride
along. Empty is written `Next actions: none`, never omitted.

## Set aside — what was not judged

Everything considered but not judged: the smell dismissed, the risky pattern read
as deliberate — one line each; the executor rules on each, and nothing dies
silently in the reviewer's head.
