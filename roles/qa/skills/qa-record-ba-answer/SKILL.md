---
name: qa-record-ba-answer
description: The answer protocol — one dated file per meeting or batch of decisions from the requirement owner. Closes the questions in the registry and unblocks the work items on the cluster cards. Use when the user reports decisions ("the analyst answered", "record the answers") or asks for a meeting protocol.
---

# Workflow: record-ba-answer

The answers protocol — one file = one meeting / one batch of answers; the date in the
name is the meeting date, not the recording date. Path:
`docs/qa/questions/answers/YYYY-MM-DD[-2].md` — the `-2` suffix only for a second,
distinct meeting on the same day. If the project keeps its own protocol layout, the
user names it once.

This is **not** the questions registry and **not** the fix plan. The protocol is the
proof of the choice; a registry status change without a protocol file is not allowed.

## Who may answer

The requirement owner — by the framework's role model: the analyst, the solution
architect, or the PO. The project may authorize other roles — the user names them.
An answer from any authorized owner closes the question through this protocol; a
repeat confirmation from another owner is **not** required. Never record "QA named it,
the owner did not confirm" as an answer.

Do not confuse with the **dev lead**: automation testability / seed / access
infrastructure are not requirements canon — such notes go into the protocol as
separate lines, they are not an owner's answer.

## The forks

- No open question in the registry → do not invent an answer; file the question
  first (`qa-failure-triage`, then `qa-update-ba-open-questions`).
- The answer is not a closed choice (not A/B and not in/later/archive) → do not
  record it; return it to the author for a decision.
- A repeat of the same meeting → extend the same file; do not spawn a second file
  for the same date.
- No template in the project → the structure below is the template.

## The answer cards

For every answered question:

1. The ID + the question's short formulation (do not copy the whole registry).
2. **The choice** (A/B or in/later/archive) — verbatim, not "we discussed it".
3. The consequence: the tests / automation / coverage / product.
4. What is **not** decided (stays open).

The cards sort like the registry (N fail descending). Clusters without an answer
today stay out of the protocol.

## After recording (mandatory)

1. `qa-update-ba-open-questions`: the "Answer" section in the question file (the
   date, the role, the option, the link to this protocol), the registry row moves to
   "Closed".
2. Lift `blocked-on-answer` from the work items that waited on the question; if the
   cluster's status changes — `qa-fail-cluster` "Status".
3. Do not edit the requirements silently. Do not fix the product and do not rewrite
   the expected behavior of spec-based tests until the choice is **B** — and only by
   an authorized owner.

A question is never settled by a green test run or by "we did it this way in the
automation".

## Exit

The protocol path; the list of answered questions; which work items got unblocked.
No commit.
