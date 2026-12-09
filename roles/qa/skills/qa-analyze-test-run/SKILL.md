---
name: qa-analyze-test-run
description: Analyze any test run — a full regression, one story, a bug fix, or a partial plan — into metrics and pass rate, run suitability, failure clusters by root cause, evidence grading, and the dated analysis report. Use when the user asks to analyze or triage a test run. One failure vs requirements is qa-failure-triage; placing the clusters afterwards is qa-test-run-triage.
---

# Run analysis triage

Analyze a test run. The pipeline after "analyze this run" — steps 2–3 (the report and
the placement) **must not be skipped**; steps 4–6 (traceability, coverage, the chat
exit) may be skipped only with an explicit qualifier ("report only" still requires
step 2, and the placement of step 3).

Framework artifacts live under `docs/qa/`: the dated analysis report in
`docs/qa/runs/`, live cluster cards in `docs/qa/clusters/`. On first analysis in a
project, ask the user where run artifacts should live and which skip classes the
project uses; record the answers in the report, not in this skill.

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

## 2–3. The report and the placement — references

Detailed rules — in the references of this skill (read before the corresponding step):

- `references/run-report.md` — step 2 — the metrics, the pass rate, the suitability,
  the clusters by root, the evidence grades, the ACH matrix, the risks, the quarantine
  thresholds;
- `references/triage-placement.md` — step 3 — the one-copy-of-status principle, the
  situation → action table, the completion gate of step 3;
- `references/followup.md` — steps 4–6 — traceability, coverage confidence, the chat exit.

The run report carries the report core (report contract v2 — the mirror in
`references/report-contract.md` of this skill): `## Summary` → the slice and the
clusters (context zone) → `## Findings` → `## Verdict` → the risks (impact zone) →
`## Next actions` (+ optional `## Set aside`). The exact skeleton is in
`references/run-report.md`.

Report core: Summary / Findings / Verdict / Next actions.

Steps 2–3 must not be skipped — a report without the placement is not triage.
