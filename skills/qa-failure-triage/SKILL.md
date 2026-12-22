---
name: qa-failure-triage
description: Triage one failed test or product-vs-spec discrepancy against requirements and own the question lifecycle to the requirement owner — decide whether a failure is a requirements question, compare requirement, test expectation and observed fact, grade the evidence, frame the closed decision with source citation and goal impact, file the question and registry row, record the owner's answer protocol, close the question and lift blocked-on-answer. Use for one failure, a requirement or canon clash, or when an answer arrives.
---

# Failure triage and requirement questions (one failure vs the requirements)

The scope of this skill is **one failure / one discrepancy** and the **question lifecycle**
it opens — gate, question file, answer protocol, close, unblock. Run-wide analysis is
`qa-analyze-test-run`; defect queues are `defect-triage`; the cluster card itself is
`qa-analyze-test-run`. The framework's artifacts live under `docs/qa/` (cluster cards in
`docs/qa/clusters/`, questions in `docs/qa/questions/`, answer protocols in
`docs/qa/questions/answers/`). On first triage work in a project, ask the user where its
requirement sources live and whether it keeps its own artifact layout; record the answer
in the session report, not in this skill.

The records this skill writes — card updates, question files, registry rows, answer
protocols — are Record-class documents in the report contract v2 (`code-review`,
`references/report-contract.md`): identity → Summary → body → status/result.

The scales here and in `defect-triage` are deliberately different: this proof grade is
about the evidence behind a requirements question; `defect-triage`'s confidence scale
grades defect reproducibility at queue level, and its root-cause classes are the
queue-level four — the run analysis (`qa-analyze-test-run`) distinguishes six root
types.

## The gate — is this a requirements question?

First, the failure gets a cluster (see `qa-analyze-test-run`). The requirement owner
(analyst, PO, solution architect) gets a question **only** when the root cause is:

- a requirement, a scope boundary, or an acceptance criterion — ambiguous, missing, or
  contradicting what the product does;
- a referenced spec that does not exist in the repo;
- an acceptance canon the tests and the product disagree about.

**Not** a requirements question (owner is QA or dev — say so explicitly in the card):
a selector, a wait, an auth token, throttling, test-data setup, an API alias made "so
the test passes".

## Three layers, plus the spec may not exist

Add the requirements comparison to the code evidence:

| Layer | What |
|---|---|
| Requirement | the top source file + section + **the concrete scenario** (an AC number if that is what the question is about) + the quote |
| Test expectation | the step / the expected result |
| Observed fact | environment, date, role, HTTP/UI behavior |
| Proof grade | confirmed / unconfirmed / suspicion — see `qa-analyze-test-run` |

Quote the top source **by file**, never from memory. A prototype or a legacy test is
**not** a requirement. Cite scenarios the way the source's own headings name them — not
"the feature in general words" and not just a chapter number. A link to a spec without
a scenario does **not** substitute the scenario.

**The spec may be missing.** Check the repo's documentation and the parent requirement
for it. If there is no file, write "spec NNN is not in the repo" — this is an
**addition** to the citation, not a replacement for source + scenario. What exists and
what does not — as a table. After the search comes up empty, write "not found in the
source" plus the search contour (which files and sections were looked at) — not a guess
and not an invented scenario number.

## Routing the discrepancy

| Discrepancy | Owner |
|---|---|
| Test ↔ product, the spec agrees | a product or automation defect — not a question |
| Spec ↔ test, the product is right | fix the test — no question needed |
| Spec ↔ product, the test is right | a question on the canon (the A/B decision below) |

## The second axis — does it block the goal?

The root type does not answer "does this block acceptance". The second axis is the
**goal impact**; the two axes are independent — the same product defect can block one
feature and be deferrable for another.

| Status | Meaning | Who moves it |
|---|---|---|
| `blocking` | the goal or the key result is not reached | product fix / an answered question |
| `deferral-candidate` | QA proposes the deferral; no decision yet | the user decides |
| `deferred-accepted` | deferral accepted; the constraint and the card are recorded | — |
| `deferral-rejected` | deferral declined; the finding is `blocking` again | — |
| `not-applicable` | internal QA/automation/test-data debt — not a product card | QA itself |

Always `blocking`: the goal or the primary result is not reached; the primary scenario
does not work without a workaround; a data-loss/corruption, security, or compliance risk;
a mandatory constraint violated; the primary AC is unverifiable; an open question
changes the canon of the primary behavior; the "deferral" would change the AC, the goal,
or the boundaries — that is a requirements change, not a deferral.

**QA never accepts a deferral alone** — QA formulates the candidate with facts,
evidence, the goal-impact estimate, the risk, and the workaround; the user decides and
creates the card. Internal QA debt (a locator, seed data, a test oracle) is not a
deferral candidate — it is a work item on the cluster card.

## The closed question

Without a citation to **the place in the source and the concrete scenario** — no
question. The only exception — "not found in the source" + the search contour. "The spec
is missing" by itself is not grounds for a question. Language for the owner: the role,
the screen, **the source scenario**, the fact vs the spec — no tracebacks and no
locators.

The question record carries, in order:

1. The fact (environment / run / test / cluster + N fail) + the proof grade (the
   evidence grading of `qa-analyze-test-run` — independent sources, not artifacts); at
   least three evidence items listed briefly.
2. The citation — file + section + **the source scenario** + the quote; otherwise "not
   found" + the contour; "the spec is missing" as a separate line, if relevant.
3. The discrepancy in one sentence.
4. The **closed** decision (mutually exclusive options):
   - **A** — the source is the canon (the product catches up; the test stays);
   - **B** — the observed system behavior is the canon (correct the requirement / move
     to later / archive the test).
   An orphan finding (no spec at all): **in-scope — write the spec** / **later** /
   **archive the test** / **prototype-smoke only**. Do not mix this set with the A/B
   canon decision.
5. QA's proposal — which option and why.
6. The rebuttal — which evidence would dissolve the discrepancy without a decision
   (what to re-check before treating the question as settled) — one line.

Each option carries its consequence for the tests / automation / coverage. Never offer
an automation or seed workaround as the product canon. One question = one decision.

## Cluster status — the axes, never mixed

Compact record in the card and the question files:
`C<N> [proof | authority | impact | P?]`.

| Axis | Values | Meaning |
|---|---|---|
| Proof | confirmed / unconfirmed / suspicion — `qa-analyze-test-run` | the evidence grade |
| Authority | QA hypothesis / owner decision received | whether the question is settled by the owning role |
| Goal impact | `blocking` / `deferral-candidate` / `deferred-accepted` / `not-applicable` | the second triage axis |
| Coverage claim (about an AC or a feature, not the cluster) | within coverage / limited / unstable N% / not checked | the wording bands of `qa-analyze-test-run` |

Proof and authority are different things — a "confirmed" fact may have no decision yet,
and a decision may sit on an "unconfirmed" fact (then push for evidence, not for a
decision). Do not raise a P0/P1 from a bare "suspicion" — keep it at P2 until the grade
reaches "unconfirmed", unless the cost of downtime justifies acting immediately (and
then say so explicitly).

## The question lifecycle — file → answer → close

The full file templates, registry shape, and answer-protocol rules live in
`references/question-lifecycle.md`; this is the working sequence.

- **When to file** — only after the gate passes. Do **not** file: a root in automation
  / seed / environment; a finding without the top source file + section + concrete
  source scenarios (or "not found" + the search contour); a duplicate root (append the
  fact to the existing question); an already-answered cluster with the same symptom.
- **The question file** — `docs/qa/questions/C<N>-Q-<nn>.md`, ID `C<N>-Q-<nn>`,
  `nn` within the cluster, no gaps, never reused; anchor `<a id="c{n}-q-nn">`. Two
  human paragraphs first ("Short, to forward" — by the human-layer rules of
  `qa-analyze-test-run`), then the closed question with an options table and consequences,
  QA's proposal, technical details with the proof grade and quotation, and frontmatter
  `addressee` + `blocking`.
- **The registry** — `docs/qa/questions/open-questions.md`: one row per question, open
  sorted by the cluster's N fail descending then skip, and closed. The row keeps the
  anchor; never copy the question text into the registry.
- **Who may answer** — the requirement owner by the role model (analyst, solution
  architect, or PO; the project may authorize other roles). Never record "QA named it,
  the owner did not confirm" as an answer. The dev lead is not the requirements owner;
  automation/accessibility/seed notes go into the protocol as separate lines.
- **The answer protocol** — one file = one meeting / one batch of answers:
  `docs/qa/questions/answers/YYYY-MM-DD[-2].md` (the date is the meeting date; `-2`
  only for a second distinct meeting on the same day). No open question → do not invent
  an answer. The answer is not a closed choice (not A/B and not in/later/archive) → do
  not record it; return it to the author. A repeat meeting extends the same file. Cards
  carry the ID + question's short form, the choice verbatim, the consequence, and what
  is not decided.
- **After recording (mandatory)** — the "Answer" section in the question file (date,
  role, chosen option, consequences, protocol link; never delete the question text);
  the registry row moves to "Closed"; lift `blocked-on-answer` from waiting work and,
  if the cluster's status changes, apply `qa-analyze-test-run` "Status". Never edit the
  requirements silently; do not fix the product or rewrite the expected behavior of
  spec-based tests until the **B** variant is explicitly chosen by an authorized owner.

## While there is no decision

Do not close a question by silently editing the requirements. Do not fix the product
"so the test passes". Do not rewrite the expected behavior of a spec-based test before
the **B** decision is made by an authorized owner (default — analyst, PO, or solution
architect; the project may name others through the user). Allowed meanwhile: skip with
a reason, a missing-prerequisite gate. Mark automation/seed workarounds as workarounds —
they are not the canon.

A question is settled only by a recorded answer, never by a green test run and never by
"we did it this way in the automation".

Run `node scripts/check-report.mjs <report-path>` before handoff (exit 0 clean, 1 findings naming the heading).

## Exit

The question files, the registry, the protocol paths, and the updated card/status
references; in the chat — the open questions by descending N fail and what got answered
in this pass. No commit.