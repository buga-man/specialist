---
name: qa-test-run-triage
description: The orchestrator of post-analysis triage — places every outcome of a run where it lives. Cluster changes go to qa-fail-cluster cards, requirements questions to qa-update-ba-open-questions, mature defects to qa-bug-ticket-creator, summaries stay in the run report. Use after qa-analyze-test-run, when the user says "update the triage", or when a run analysis needs its follow-ups placed.
---

# Skill: qa-test-run-triage

It places nothing itself — it decides which entity to touch and hands over to the
owning skill. The analysis (clustering, grading, the report) — `qa-analyze-test-run`;
this skill is the "place the results" step.

Artifacts live in `docs/qa/` (cards in `clusters/`, questions in `questions/`). If
the project keeps its own layout, the user names it — once, recorded in the session
report.

## The entities

| Entity | Tracker analog | Where it lives | Skill |
|---|---|---|---|
| Cluster `C<N>` | a bug | a card in `docs/qa/clusters/` | `qa-fail-cluster` |
| Work item `C<N>-W-nn` | a task | the card's Work section | `qa-fail-cluster` |
| Question `C<N>-Q-nn` | a question / a decision request | a question file + a registry row | `qa-update-ba-open-questions` |
| Bug ticket | a ticket to dev | a ticket file next to the card (+ a tracker write on command) | `qa-bug-ticket-creator` |
| Run summary / journal | a dashboard | the dated analysis report | `qa-analyze-test-run` |

The cluster ID space is shared across cards, questions, and the report. Do not
duplicate questions and work items — reference them by ID.

## The order

1. **The source.** Fresh from an analysis — that run's report; otherwise the latest
   full report under `docs/qa/runs/` — never a YAML `related:` list.
2. **Clusters.** For every cluster from the report — new → `qa-fail-cluster` "A new
   cluster" (including the mechanical labels); existing → update `n_fail`/`n_skip`,
   the evidence, the History. Every cluster from the report gets its placement in the
   same session — never "we'll place it later".
3. **Questions.** The root is in the requirements (the `qa-failure-triage` gate) →
   `qa-update-ba-open-questions`. After an answer protocol — the Answer section goes
   there too.
4. **Work.** New actions, status changes, lifting `blocked-on-answer` after an answer
   → the card's Work section (`qa-fail-cluster`).
5. **Cluster statuses.** Every status change → `qa-fail-cluster` "Status". N fail = 0
   and everything done → "Closure".
6. **A defect matures into a ticket** → `qa-bug-ticket-creator`.
7. **Summaries** → the run report: the run row, the re-sorted deferral table, the
   closures.

## The run outcome classes

Split the run's skips and fails into the project's outcome classes (ask the user on
first analysis; the generic set — a missing feature, an unready story, waiting on
development, out of scope, external conditions, real reds, tests queued for a rewrite,
an accepted deferral). Only **real reds** are triaged into clusters; tests queued for
a rewrite are tracked separately (a QA debt); the other classes are rows/counts, not
per-item clusters. Run suitability = reds / (reds + pass); an accepted deferral counts
into neither reds nor pass. A skip's reason comes from its label in the junit — not
from a guess.

## The forks

- A root without a cluster → create the cluster first; do not spawn work items in a
  vacuum.
- `blocked-on-answer` without an open question → create the question or lift the block.
- A suspicion "the same root as a closed C<M>" → do not reopen; a new ID with a link.
- A mechanical bucket with several roots → split it.
- An answer does not license fixing a spec-based test under a prototype until the
  **B** variant is explicitly chosen.

## Prohibitions

Do not fix the product "so the test passes". Do not promise "the whole suite green"
from one seed. Do not write recaps or "New findings" pockets into summaries. Commit
and push — only on the user's explicit command (`sh-tracker` carries the same
discipline for tracker writes).

## Exit

Updated cards, questions, and the report. In the chat: the open work items by N fail,
what is `blocked-on-answer`, which clusters changed status, which closed.
