# Plan-type deltas

Per-type specifics over the common skeleton (`plan-skeleton.md`). Each type
fills the eight standard sections; only what differs from the skeleton is
listed here.

## Test plan (master, ISO 29119-3)

The ISO document structure — see `plan-skeleton.md`; no deltas beyond it.

## Sprint plan

- Context: sprint number/name, dates, one-line sprint goal.
- Strategy rows: story verification / regression scope / exploratory focus,
  each with an owner.
- Deliverables: story acceptance verification, regression results, sprint test
  summary.
- Approval: sprint demo readiness, release-branch criteria.

## Regression plan

- Context: release/version under test, trigger (pre-release, hotfix, sprint
  end), the previous stable baseline.
- Scope: risk-based priority tiers (High/Medium/Low).
- Strategy rows: Smoke / Core / Extended tiers with execution mode.
- Deliverables: regression execution log, pass/fail summary, defect report.
- Approval: the exit criteria for regression sign-off.

## Release plan

- Context: release version/name, target date, type (major/minor/hotfix).
- Scope: features in the release + explicit exclusions (deferred).
- Strategy rows: pre-release / release testing / post-release, with owners.
- Schedule: freeze dates and go/no-go dates alongside milestones.
- Deliverables: release test report, readiness checklist, sign-off docs.
- Approval = release readiness: all critical tests passed, no open P1/P2,
  documentation updated, stakeholder approval.

## UAT plan

- Context: UAT phase dates, stakeholders (business owners, key users).
- Scope: features/flows for UAT; technical-only areas excluded.
- Strategy rows: scenario execution / feedback collection / defect reporting,
  with participants.
- Deliverables: UAT execution log, feedback summary, UAT sign-off.
- Approval: business acceptance criteria for go-live.

## Performance plan

- Context: system under test, performance phase dates, the SLAs (targets).
- Strategy rows: Load / Stress / Endurance / Spike with tools.
- Deliverables: performance test report, SLA compliance summary,
  recommendations.
- Approval: the thresholds for performance sign-off.

## Migration plan

- Context: source → target, migration date, the rollback window.
- Objectives: data integrity, post-migration functionality, the rollback
  procedure confirmed.
- Strategy rows: pre-migration / migration execution / post-migration /
  rollback (if needed), with owners.
- Deliverables: migration validation report, data reconciliation summary,
  rollback verification.
- Approval: data integrity + functional verification + rollback readiness.

## Onboarding plan

- Context: the new QA, start date, duration (e.g., 4 weeks).
- Strategy (skills-integrated) rows:
  | Phase | Activities | Skills |
  |---|---|---|
  | Day 1–2 | Environment setup, tools access | `qa-environment-checker` |
  | Day 3–5 | Docs review, codebase tour | `qa-verify-requirements` |
  | Week 2 | Test cases from docs/UI, first reviews | `qa-testcase-from-ui`, `qa-manual-test-designer` |
  | Week 3 | First automation, CI/CD setup | the project's automation stack |
  | Week 4 | Independent testing, coverage analysis | the project's coverage report |
- Deliverables: environment verified, first test cases reviewed, first
  automated tests merged, checklist complete.
- Approval: mentor sign-off, first independent contribution.

## Introduction plan

- Context: audience (new QA, stakeholders, cross-team), purpose (quick
  orientation).
- Strategy rows: project overview / tech stack / QA tools / phases and
  timelines / team and contacts.
- Deliverables: orientation completed, access verified, first tasks assigned.
- Approval: attendee confirmation, access validated.

## Custom plan

The eight standard sections from `plan-skeleton.md`; borrow the context fields
and strategy rows from the closest type above and ask the user for the rest.
