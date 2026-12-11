---
name: qa-requirement-questions
description: The lifecycle of questions to the requirement owner — file a closed question out of the qa-failure-triage gate (one question = one file plus a registry row), record the owner's decisions as dated answer protocols, close the questions in the registry, and lift blocked-on-answer from the waiting work items. Use when a cluster's root is a requirement, a scope boundary, or a canon clash, or when the user reports decisions ("the analyst answered", "record the answers").
---

# Requirement questions (file → answer → close)

A question appears when a failure reduces to a contradiction or a gap in the
requirements, and nothing moves without a decision by the owning role (analyst,
PO, solution architect). The question goes out to a person — hence a separate
file, not a section in a shared registry. Question files live in
`docs/qa/questions/`, the registry — `docs/qa/questions/open-questions.md`, the
answer protocols — `docs/qa/questions/answers/`. If the project keeps its own
layout, the user names it once; record it in the session report.

Question files, the registry rows, and the answer protocols are Record-class
documents in the report contract v2
(`code-review`, `references/report-contract.md`): identity → Summary → body →
status/result — the question's status frontmatter, the protocol's recorded
decision.

## When to file

The `qa-failure-triage` gate ("is this a requirements question?"). Do **not** file:

- a root in the automation / seed / environment — the run report says "not a
  requirements question";
- without the top source file + section + **the concrete source scenarios** (or
  "not found" + the search contour) — "the spec is missing" does not substitute a
  scenario;
- a duplicate root — append the fact to the existing question;
- an already-answered cluster with the same symptom — do not reopen.

## The question file

1. The ID — `C<N>-Q-<nn>`, `nn` within the cluster, no gaps, never reused. Anchor:
   `<a id="c{n}-q-nn">`.
2. **"Short, to forward"** — by the human-layer rules of `qa-fail-cluster`. Two
   paragraphs, always: (1) a one-sentence context — which form/screen/function
   (the source section/scenario) and under which role; (2) 3–5 sentences without
   paths and code — what was found, why it is a question, which choice is needed,
   what QA proposes. The test: paste it to the addressee as-is and they understand
   which screen and role it is about.
3. **The question** — closed: a choice between the options (A/B, in/later/archive),
   never "what do you think?". An options table — what each means for the user,
   "good because" / "bad because", the consequences for the tests / automation /
   seed. One question = one decision; several decisions — several questions. The
   options come from the requirement's own semantics — an automation or seed
   workaround is never offered as an option (the canon rules — `qa-failure-triage`).
4. **QA's proposal** — which option and why.
5. **The technical details** — the fact with the proof grade, the requirement with
   the quote, the discrepancy, the rebuttal (what to re-check before treating the
   question as settled).
6. Frontmatter: `addressee` — who decides; `blocking` — what waits until the answer.

## The open-questions registry

One row per question: open (sorted by the cluster's N fail descending, then skip)
and closed. The row cell keeps the anchor `<a id="c{n}-q-nn">` — old references
from protocols and reports lead to it; new references lead to the question file.
Never copy the question text into the registry.

## Who may answer

The requirement owner — by the framework's role model: the analyst, the solution
architect, or the PO. The project may authorize other roles — the user names
them. An answer from any authorized owner closes the question through the
protocol; a repeat confirmation from another owner is **not** required. Never
record "QA named it, the owner did not confirm" as an answer.

Do not confuse with the **dev lead**: automation testability / seed / access
infrastructure are not requirements canon — such notes go into the protocol as
separate lines, they are not an owner's answer.

## The answer protocol

One file = one meeting / one batch of answers; the date in the name is the
meeting date, not the recording date:
`docs/qa/questions/answers/YYYY-MM-DD[-2].md` — the `-2` suffix only for a
second, distinct meeting on the same day. This is **not** the questions registry
and **not** the fix plan: the protocol is the proof of the choice; a registry
status change without a protocol file is not allowed.

- No open question in the registry → do not invent an answer; file the question
  first (the `qa-failure-triage` gate, then this skill).
- The answer is not a closed choice (not A/B and not in/later/archive) → do not
  record it; return it to the author for a decision.
- A repeat of the same meeting → extend the same file; do not spawn a second
  file for the same date.
- No template in the project → the structure below is the template.

For every answered question — a card:

1. The ID + the question's short formulation (do not copy the whole registry).
2. **The choice** (A/B or in/later/archive) — verbatim, not "we discussed it".
3. The consequence: the tests / automation / coverage / product.
4. What is **not** decided (stays open).

The cards sort like the registry (N fail descending). Clusters without an
answer today stay out of the protocol.

## After recording (mandatory)

1. The "Answer" section in the question file — the date, the role, the chosen
   option, the consequences, the link to the protocol; update the frontmatter.
   Never delete the question text.
2. The registry row moves to "Closed".
3. Lift `blocked-on-answer` from the work items that waited on the question; if
   the cluster's status changes — `qa-fail-cluster` "Status".
4. Do not edit the requirements silently. Do not fix the product and do not
   rewrite the expected behavior of spec-based tests until the **B** variant is
   explicitly chosen by an authorized owner.

A question is settled only by a recorded answer — a green test run, a
workaround, or "we did it this way in the automation" settles nothing.

## Exit

The question files, the registry, the protocol paths; in the chat — the open
questions by descending N fail and what got answered in this pass. No commit.
