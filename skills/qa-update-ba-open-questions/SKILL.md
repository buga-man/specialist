---
name: qa-update-ba-open-questions
description: Open questions to the requirement owner — one question = one file plus a row in the open-questions registry. Filed only through the qa-failure-triage gate. Use when a cluster's root turns out to be a requirement, a scope boundary, or a canon clash, or when the user asks to draft or update a question.
---

# Skill: qa-update-ba-open-questions

A question appears when a failure reduces to a contradiction or a gap in the
requirements, and nothing moves without a decision by the owning role (analyst, PO,
solution architect). The question goes out to a person — hence a separate file, not a
section in a shared registry. Question files live in `docs/qa/questions/`, the
registry — `docs/qa/questions/open-questions.md`. If the project keeps its own
layout, the user names it once; record it in the session report.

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
   paragraphs, always: (1) the first — a one-sentence context — which form/screen/
   function (the source section/scenario) and under which role; (2) 3–5 sentences
   without paths and code — what was found, why it is a question, which choice is
   needed, what QA proposes. Readable without the rest of the file. The test: paste
   it to the addressee as-is and they understand which screen and role it is about.
3. **The question** — closed: a choice between the options (A/B, in/later/archive),
   never "what do you think?". An options table — what each means for the user,
   "good because" / "bad because", the consequences for the tests / automation /
   seed. One question = one decision; several decisions — several questions. Never
   offer an automation/seed workaround as the product canon.
4. **QA's proposal** — which option and why.
5. **The technical details** — the fact with the proof grade, the requirement with
   the quote, the discrepancy, the rebuttal (what to re-check before treating the
   question as settled).
6. Frontmatter: `addressee` — who decides; `blocking` — what waits until the answer.

## The open-questions registry

One row per question: open (sorted by the cluster's N fail descending, then skip)
and closed. The row cell keeps the anchor `<a id="c{n}-q-nn">` — old references from
protocols and reports lead to it. New references lead to the question file. Never
copy the question text into the registry.

## The answer

Only after the answer protocol (`qa-record-ba-answer`):

1. The "Answer" section in the question file — the date, the role, the chosen
   option, the consequences; update the frontmatter. Never delete the question text.
2. The registry row moves to "Closed".
3. Lift `blocked-on-answer` from the work items that waited on this question; if the
   cluster's status changes — `qa-fail-cluster` "Status".

## Exit

The question files and the registry. In the chat: the open questions by descending
N fail, what got answered in this pass. No commit.
