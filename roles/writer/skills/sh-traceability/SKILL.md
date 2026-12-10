---
name: sh-traceability
description: The shared traceability model for every role — requirement→spec→test case→test chains, the parent field, and the RTM link statuses. Use when building or maintaining traceability links; auditing an existing chain is trace-audit. Role skills execute the syncs against this model — never duplicate the model in a role skill.
---

The single source of the traceability model; duplicating the model in role skills is
forbidden. Role skills (a QA-side or analyst-side sync skill, if a project defines
one) are executors of syncs against this model.

## The project specifics — ask, do not assume

The instance specifics — document paths, the repo layout, the tracker gate column,
the ID conventions — come from the user on first traceability work in a project;
record the answers in the session report, not in this skill. No project specifics
yet — trace by this model with the values the user gives explicitly.

## The chain canon

```
REQ (mandatory — the business requirement / brief, with its ACs)
  → SPEC + ACs (optional)
    → UC / US (optional) → a tracker ticket
      → TC (test cases) → tests (automation code, tc_id → us_id linked)
```

Only the top level (the REQ/brief with its ACs — or the project's mandatory spec
layer, if the user names one) is hard-mandatory; the intermediate levels are optional
refinements.

## Which levels are mandatory

| Level | Mandatory? | If absent |
|---|---|---|
| REQ / brief (ACs) | **Yes** — the base source of the ACs | — |
| The project's mandatory spec layer | **Yes**, if the user named one | — |
| SPEC (ACs + a map) | No | Work from the REQ's ACs directly; the TC's `parent` = the REQ or an explicit external-source string |
| UC / US | No | A TC without `source_us`/`ticket` |

**Priority №1 — always the ACs of the top source.** SPEC and UC/US are
specifications and navigation (specs are often written by us, concretizing a brief —
hence the frequently missing step between a brief and a tech spec). If a SPEC/UC
contradicts the source's ACs — the source wins, and that is a finding
(`qa-verify-requirements`), not a silent divergence.

A SPEC may not exist for every REQ and new ones may not appear — that is normal.
If a SPEC **exists** — trace and orient by it. If UC/US **exist** — the same for the
technical decomposition.

### The `status` field of a SPEC is not a gate

The `status` field (`draft → review → approved → implemented → deprecated`) stays in
the SPEC template. But since specs are often written by us and the status rarely
moves past `draft`, traceability and test design are **not blocked** by the status:
`status: draft` is not a reason to ignore the SPEC. Trustworthiness is judged by the
ACs and testability — not by the status.

### Look-alike abbreviations of different entities

If a project uses similar IDs for two different concepts — when citing, always state
which of the two is meant (file + type); a bare "US4" in a report is a report defect
(`qa-failure-triage`). The project's conventions come from the user.

## The two schemes (a customer may bring either)

### A. BR → FR → TS → TC

The classic multi-level scheme (RTM textbooks): a business requirement decomposes
into functional requirements, then tech specs, then test cases.

### B. REQ → SPEC → TC → tests

This model's canon: `BR-001` → `SPEC-001` (AC-1..N) → `TC-014` → pytest with a
`tc_id`.

### Mapping A → B

| A | B |
|---|---|
| BR | `REQ` (BR-NNN) |
| FR | the SPEC content and/or ACs |
| TS | **SPEC** (UI/API) |
| NFR | ACs / constraints |
| TC | `TC-NNN` or a domain-scoped `TC-<MM>-NNN` (the number independent of the SPEC) |

Customer IDs may be kept in reports / a "source" column; in the e2e chain — a
`parent` to the SPEC **or** an explicit external-source string.

## Upstream YAML — `parent`, never `spec`

The universal parent field is **`parent`**. Older names of the same relation
(`spec`, `requirement`) are not a second relation kind — the canon is `parent`.

```yaml
# SPEC
parent: REQ-NNN

# TC
parent: SPEC-NNN   # the canon; fall back to REQ when there is no SPEC
ac: [AC-1, AC-2]
source_us: US-NNN-N   # optional — a technical user story
ticket: "https://<tracker>/XXXXXXX"   # optional — the tracker ticket for the source_us
```

`source_us`/`ticket` is a relation separate from `parent` (may exist with or without
a SPEC). A list, when one TC covers several stories:
`source_us: [US-NNN-1, US-NNN-2]`. The UC number derives from the US itself
(`US-NNN-*` → `UC-NNN`) — no separate `uc` field.

The `us_id` marker on automation tests is set **automatically** from the
`source_us` of the TC file the test's `tc_id` references — never written by hand.
Filtering by story and running a story — the project's own e2e runner (a `--us-id`
flag or similar).

## The DoR gate over a tracker column (`dor` / `dor_reason`)

When (re)tracing a TC that carries `source_us`/`ticket`, check the **live** tracker
column of the ticket — not the status text in the story file (it does not sync) —
through the tracker's MCP/API. The gate column ("ready for testing") and its order
come from the user; verify by the card-move history, not by the column name alone.

If a story sits **to the left of the gate** — the TCs/scenarios it covers are not
ready to be checked:

- set `dor: false` and `dor_reason: "<US-id> in column <name> (ticket #<id>) — left
  of the gate column"` in the TC YAML;
- at or right of the gate — `dor: true` (no `dor_reason`);
- **several `source_us` on one TC** — a single `dor` for the whole file is valid only
  when the scenarios genuinely and inseparably depend on **all** the listed stories
  at once. If the scenarios map to the stories 1:1, a single `dor` is **wrong** (it
  blocks ready scenarios because of one lagging story) — use `source_us_override`:
  a **list** of blocks (`- source_us / ticket / dor / dor_reason / ids: [...]`),
  each with its own `dor`/`dor_reason` for its `ids`. A scenario outside all `ids`
  falls to the base block — keep a **safe default** `dor: false` with an explicit
  reason on the base block ("the scenario is covered by no override"), so a skipped
  scenario is visibly skipped;
- if the scenarios do not split per story (a scenario tests two stories
  interacting) — do not split the TC and do not write an override; such a TC's
  `ticket` usually points at a bug ticket, not a story card, and does not belong in
  a per-story summary. If every story's card is needed in the summary — separate
  unambiguous TCs (or overrides).

**A skip by `dor: false`** is mechanical, in the project's conftest: a test with a
`tc_id` whose TC (or the matching override by scenario name) carries `dor: false`
skips with the `dor_reason` as the message. This is an earlier, separate gate from
environment gates — that one checks environment availability, this one checks
implementation readiness per the tracker.

`dor` is not set when the TC has no `source_us`/`ticket` at all — then the `no_spec`
tag below applies, not `dor`.

## The `no_spec` tag

If a TC has **no** `source_us`/`ticket` **and/or** its `parent` does not point at a
`SPEC-NNN[-NN]` (it points straight at a REQ/brief, at an infrastructure test
outside the chain, or the source was not found) — add `no_spec` to the TC's `tags:`.

The condition is **or**, not "and": a TC with a `source_us` but no SPEC also gets
`no_spec`, even when its `dor` is set (the tags are independent — `no_spec` is about
documentation, `dor` is about development readiness).

`no_spec` is **not an execution gate** and does not contradict the mandatory-levels
rule. The tag is a navigation signal: reports/audits show such TCs separately from
the `dor`-gated ones.

## The link statuses (RTM)

| Status | Meaning |
|---|---|
| `verified` | confirmed by the files |
| `proposed` | an agent hypothesis / draft / AI-PROPOSED |
| `stale` | the parent changed later than the child |
| `rejected` | declined by a human |

A passing run ≠ a verified link.

## The SPEC lifecycle

`draft → review → approved → implemented → deprecated`

## REQ/TC statuses (for reference, not a gate — the same principle as for a SPEC)

The canon: REQ — `draft → review → active → deprecated`; TC —
`draft | active | deprecated`, or the project's variant (`ready` after a self-check)
— project divergences are recorded by the user's answer, never silently rewritten to
the canon. Like the SPEC's `status` — navigation information, not an automatic gate
(the readiness gate is `dor`).
