---
name: docs-audit
description: Keep documentation true and traceable — audit mode compares specs against code and builds the end-user manual (HTML + PDF); sanity mode sweeps the corpus for inconsistencies and noise with quotes from both sides; trace mode walks the spec pipeline's artifact tree for broken promises. Use for spec sync, a user guide, a corpus sweep, or a traceability audit. Proposals only; deletion is the owner's call.
---

# Docs audit

Three chairs over the documentation corpus — pick by the question:

| Mode | Trigger | Artifact |
|---|---|---|
| `audit` | specs must stay true to the code after a merge/release; or a user guide is wanted | findings + ready amendment texts for user approval; the manual `docs/manual` (md → HTML + PDF) |
| `sanity` | the corpus says conflicting things about the same thing, or noise is suspected | candidates report — every finding quotes both sides; deletion is the owner's call |
| `trace` | the pipeline's promises must be audited mechanically | walk report — broken criteria/links/IDs; fixes belong to the owning roles |

## Audit mode

Apply `references/audit.md` — the spec audit (compare specs against code since the
last audit, propose amendments for approval, never edit silently) and the user-manual
build (approved specs + live-stand screenshots → standalone HTML and PDF;
`scripts/build-manual.mjs` builds it).

## Sanity mode

Apply `references/sanity.md` — deterministic narrowing, side-by-side comparison,
proven findings with quotes, graded significance, report and routing. Corpus format
rules — `references/report-format.md`; `scripts/check-report.mjs` validates the
sweep report before handoff.

## Trace mode

Apply `references/trace.md` — `scripts/walk.mjs` catches what needs no judgment
(must criteria without `Verify:`, parent/child desync, dead links, TEST-ID reuse,
stale blocking, outgrown drafts); the judgment checks add unreviewed implementations,
unclosed findings, and the untriaged queue. Reports only.

## Boundaries

Not for locating documentation (`kb-index`) or acceptance verdicts (`spec-review`).
Reports run the report core (report contract v2 — `sh-contracts`'s `references/report-contract.md`):

Report core: Summary / Findings / Verdict / Next actions.

Proposals need the owner's approval; nothing in this skill edits specs, sources, or
the corpus silently.
