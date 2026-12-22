---
name: qa-analyze-test-run
description: Analyze any test run (regression, story, bug fix, partial plan) into metrics, pass rate, suitability, failure clusters by root cause, evidence grades, and a dated report; place every outcome into cards, questions, tickets, or the summary; and run the cluster-card lifecycle (create, update, status, close) plus bug-ticket emission to a tracker only on the user's explicit command. Use when asked to analyze or triage a test run, work a failure-cluster card, or turn a matured defect into a ticket. One failure vs requirements is qa-failure-triage.
---

# Run analysis and triage

Analyze a test run and place its outcomes. Steps 2–3 (the report and the placement)
**must not be skipped**; steps 4–6 (traceability, coverage, the chat exit) may be
skipped only with an explicit qualifier ("report only" still requires step 2, and the
placement of step 3).

Framework artifacts live under `docs/qa/`: the dated analysis report in
`docs/qa/runs/`, live cluster cards in `docs/qa/clusters/`, questions in
`docs/qa/questions/`. On first analysis in a project, ask the user where run
artifacts should live and which skip classes the project uses; record the answers
in the report, not in this skill.

## 0. Input

The run stream/suite — its junit and/or the runner output, run artifacts, previous
reports. The environment and the test layer come from the run; do not mix layers in
one summary.

No junit and no explicit log → stop; do not invent metrics.

The mechanical part (a summary + failure clusters, metrics and skip classes, a
comparison with the previous slice, a spot recount across runs) — through the
project's own analysis tooling **if the user names one**; not with one-off ad-hoc
scripts. The tool does not decide for the agent — mechanical grouping goes by error
text, not always by root; merging and splitting by root, and the evidence grade,
stay the agent's judgment. If no tool exists, or its output disagrees with a spot
check — analyze by hand, do not block.

## 1. Unanalyzed runs (ask)

Before analyzing, **ask** whether to check for test runs **without an analysis file**.

If yes — match run artifacts against the archive of past analyses (junit
timestamps/suites, saved slices). A run counts as "unanalyzed" when no analysis report
references its junit. Show the list; ask which runs to analyze (the current one / all
unanalyzed / a named one). Do not scan if the user declined.

## 2. The report and references

Detailed rules live in this skill's references (read before the corresponding step):

- `references/run-report.md` — step 2 — the metrics, the pass rate, the suitability,
  the clusters by root, the evidence grades, the ACH matrix, the risks, the quarantine
  thresholds;
- `references/triage-placement.md` — step 3 — the handover entities, the placement
  order, the situation → card status table, the completion gate of step 3;
- `references/followup.md` — steps 4–6 — traceability, coverage confidence, the chat exit.

The run report carries the report core (report contract v2 — the mirror in
`references/report-contract.md` of this skill): `## Summary` → the slice and the
clusters (context zone) → `## Findings` → `## Verdict` → the risks (impact zone) →
`## Next actions` (+ optional `## Set aside`). The exact skeleton is in
`references/run-report.md`.

Report core: Summary / Findings / Verdict / Next actions.

Run `node scripts/check-report.mjs <report-path>` before handoff (exit 0 clean, 1 findings naming the heading).

## 3. Placement — hand over to the owning skill

Placement decides which entity to touch and hands over to the owning skill; it
writes nothing itself:

| Entity | Tracker analog | Where it lives | Skill |
|---|---|---|---|
| Cluster `C<N>` | a bug | a card in `docs/qa/clusters/` | `qa-analyze-test-run` |
| Work item `C<N>-W-nn` | a task | the card's Work section | `qa-analyze-test-run` |
| Question `C<N>-Q-nn` | a question / decision request | a question file + registry row | `qa-failure-triage` |
| Bug ticket | a ticket to dev | a ticket file next to the card (+ tracker write on command) | `qa-analyze-test-run` |
| Run summary / journal | a dashboard | the dated analysis report | this skill |

The cluster ID space is shared across cards, questions, and the report. Do not
duplicate questions and work items — reference them by ID.

1. **The source.** Fresh from an analysis — that run's report; otherwise the latest
   full report under `docs/qa/runs/` — never a YAML `related:` list.
2. **Clusters.** For every cluster from the report — new → `qa-analyze-test-run` "A new
   cluster" (including the mechanical labels); existing → update `n_fail`/`n_skip`,
   the evidence, the History. Every cluster gets its placement in the same session —
   never "we'll place it later".
3. **Questions.** The root is in the requirements (the `qa-failure-triage` gate) →
   `qa-failure-triage`. After an answer protocol — the Answer section goes
   there too.
4. **Work.** New actions, status changes, lifting `blocked-on-answer` after an answer
   → the card's Work section (`qa-analyze-test-run`).
5. **Cluster statuses.** Every status change → `qa-analyze-test-run` "Status". N fail = 0
   and everything done → "Closure".
6. **A defect matures into a ticket** → `qa-analyze-test-run`.
7. **Summaries** → the run report: the run row, the re-sorted deferral table, the closures.

The situation → card status mapping lives in `references/triage-placement.md`. Only
**real reds** are triaged into clusters (tests queued for a rewrite are QA debt tracked
separately; the other outcome classes are rows/counts, not per-item clusters), and a
skip's reason comes from its label in the junit — not from a guess.

Forks: a root without a cluster → create the cluster first; `blocked-on-answer`
without an open question → create the question or lift the block; "the same root as a
closed C<M>" and a mechanical bucket with several roots → the ID rules of
`qa-analyze-test-run` "A new cluster"; an answer does not license fixing a spec-based test
under a prototype until the **B** variant is chosen (`qa-failure-triage`).

Do not fix the product "so the test passes"; do not write recaps or "New findings"
pockets into summaries; commit and push only on the user's explicit command
(`sh-tracker` carries the same discipline for tracker writes).

## Cluster-card mode

Cards live in `docs/qa/clusters/C<N>.md`; one cluster = one root = one decision. Apply
`references/cluster-cards.md` for the reader layers (human summary first, then technical
evidence, then working state), statuses, new-cluster IDs, closure only on a sustained
zero-fail verify run, and old-card upgrades; content rules are in
`references/card-content.md`. Status lives only in frontmatter — never keep a second
copy; on every status change update the incoming references in the same step. Questions
go through `qa-failure-triage`.

## Bug-ticket mode

When a defect matures into a ticket, apply `references/bug-ticket.md` — expected vs
actual, reproduction steps, evidence, severity/priority per `references/severity-guide.md`,
duplicate detection, ISO 29119-3 structure, and the record contract with
`sh-tracker`: the ticket file comes first, the tracker/GitHub issue only on the user's
explicit command. Template — `templates/bug-ticket-template.md`; format —
`references/bug-report-format.md`.

## Exit

Detailed steps 4–6 are in `references/followup.md`. In the chat: the open work items by
N fail, what is `blocked-on-answer`, which clusters changed status, which closed.
