---
name: qa-fail-cluster
description: The failure-cluster card — create, update, move between statuses, close. One cluster = one root = one decision. A human summary first, then the technical evidence and the root, risks and forecast, work items, history. Use when a new cluster comes out of a run analysis or the user asks to work a cluster card. The run-wide pipeline is qa-test-run-triage; one failure's verdict against the requirements is qa-failure-triage.
---

# Failure-cluster cards

A cluster card records one problem that makes several different tests fail. One
cluster = one root = one decision. Cards live in `docs/qa/clusters/C<N>.md`; the
status lives in the card's frontmatter — one copy of the status, no status folders,
no date pockets. Work items (W1..Wnn) live in the card's Work section; questions go
out as separate files — `qa-requirement-questions`.

The card is a Record-class document in the report contract v2
(`code-review`, `references/report-contract.md`): identity frontmatter →
Summary → the body layers → Result/status. The Report core (`Summary / Findings /
Verdict / Next actions`) belongs to Report-class artifacts — run analyses, triage
reports — not to cards.

## The readers and the layers

Three audiences read the card. The section order goes from the widest audience to the
narrowest — each stops when it has its answer:

| Layer | Sections | Who reads | What it gets |
|---|---|---|---|
| Human | "Summary", "The user-facing contradiction" | PM, owner, customer, a newcomer | what broke, what it threatens, what needs a decision |
| Technical | "Technical details", "Risks and conclusions" | QA, dev, architect | the evidence, the root, what is checked and what is not |
| Working | "Work", "History" | QA | what to do next, how we got here |

The technical details are **not** shortened — the next analysis needs them. They get
**preceded** by the human explanation, not replaced by it.

## The card content — references

The human-layer rules (BLUF, the substitution glossary) and the section content
(frontmatter, evidence, hypotheses, risks, forecast, result, history) —
`references/card-content.md`.

## Status

The status lives in the card frontmatter and in the compact record the run report
references. Never keep a second copy of a status anywhere else.

| `status` | When |
|---|---|
| `untriaged` | collected by signature, the triage not yet done |
| `wip` | QA acts on it itself — no external blocker |
| `blocked-on-answer` | waiting on a requirements decision (an open question) |
| `blocked-on-fix` | the requirement is clear — waiting on a dev fix |
| `wait-implementation` | the screen/function is not built yet |
| `tc-review` | the test case is stale or models a wrong UI — rewrite the test (a QA debt; mark the test `blocked(tc_review)`) |
| `closed` | N fail = 0 and holding; the card is never deleted |

A cluster that only has a suspicion line in the report (no re-pass yet) does not get
a card — it has nothing to describe yet.

On **every** status change, in the same step:

1. Update `status` and `status_since` in the frontmatter; add a History line.
2. Update the incoming references to the old status — the run report's deferral
   table, question files, the tracker if the project uses one. One copy of the
   status — no "for memory" duplicates.

## A new cluster

1. The ID — `max(C)+1` across the cards; never reuse a number. "The same root as a
   closed C<M>" — do not reopen C<M>; a new ID with a link to the twin — a separate
   ID only when the mechanical label differs.
2. The card follows the template; anchors in lowercase (`<a id="c{n}">`,
   `<a id="c{n}-w-01">`).
3. A mechanical bucket covering several roots — split into separate clusters; never
   glue them "for the report's convenience".

## Closure

1. The condition — N fail = 0 on a verify run (full, or spot over the cluster's
   tests) and all work items done. An open work item on a closed cluster is a
   placement error — move the cluster back or split it.
2. Fill in "Result", set `status: closed`, add the History line.
3. A closure paragraph in the card — what it was, how it was closed; the card stays.

## Old cards

The template is mandatory for new cards. Bring an existing card to the template **at
its next substantive edit** (never for format's sake): rewrite the header and the
Summary, split the text into sections, turn dated appendices into History. Closed
cards stay untouched.

## Exit

The card; on a move — the updated references. In the chat — one sentence on what
changed in the cluster, the moves between statuses. No commit.

## Related

- `qa-test-run-triage` — the orchestrator, the step order after a run analysis.
- `qa-requirement-questions` — the question files, the answer protocols.
- `qa-failure-triage` — the requirements gate, the status axes.
- `qa-bug-ticket-creator` — when a defect matures into a ticket.
