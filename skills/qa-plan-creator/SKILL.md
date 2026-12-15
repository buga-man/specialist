---
name: qa-plan-creator
description: Generate QA plan documents of ten types — test, sprint, regression, release, UAT, performance, migration, onboarding, introduction, and custom. Use when a plan document is wanted; executable case design belongs to test-design.
---

# QA plan creator

Generate a QA planning document of the requested type with a consistent structure and
embedded Gantt and phase diagrams.

## Plan types

| Plan type | Description |
|---|---|
| Test plan | Master test plan for full project scope per ISO 29119-3 |
| Sprint test plan | Sprint-scoped plan for Agile iterations |
| Regression plan | Regression scope, selection, and execution strategy |
| Release test plan | Release readiness, sign-off gates, deployment validation |
| UAT plan | User acceptance with business scenarios and acceptance criteria |
| Performance test plan | Load profiles, SLAs, thresholds, environments, tools |
| Migration test plan | Data validation, rollback strategy, compatibility matrix |
| QA onboarding plan | Week-by-month plan for a new QA engineer |
| QA introduction plan | Project overview: tools, frameworks, phases, timelines, team |
| Custom plan | Free-form plan from the user's description |

## Output structure

The plan is a Plan-class document in the report contract v2
(`code-review`, `references/report-contract.md`) — the goal statement is the Summary
slot and the approval sign-off is the Status slot. Every plan type carries Scope
(in and out), Objectives (measurable), Strategy (approach, techniques, tools),
Schedule (phases, milestones, Gantt), Resources (roles, responsibilities), Risks with
mitigations, Deliverables, and Approval criteria (entry and exit gates, sign-off).

## Workflow

1. **Input** — plan type plus context: project, scope, dates, constraints.
2. **Template** — load the matching reference from `references/`.
3. **Content** — fill every section for the chosen type; replace vague approval
   criteria with measurable exit conditions.
4. **Diagram** — timeline as a Mermaid Gantt through `qa-diagram-generator`'s
   `references/diagram-syntax.md` (Gantt section), phase flow (Flowchart section), or
   resource allocation (Mind map section).
5. **Output** — the complete plan with the embedded diagram.

## Onboarding plans and the QA toolkit

| Phase | Activities | Skills |
|---|---|---|
| Day 1–2 | Environment setup, tool access | `qa-environment-checker` |
| Day 3–5 | Documentation review | `qa-verify-requirements` on found documents |
| Week 2 | Test case generation, first reviews | `qa-manual-test-designer`, `qa-review-tc` |
| Week 3 | First automation, CI setup | `qa-python-test-writer`, `qa-nfr-test-writer` |
| Week 4 | Independent testing, coverage analysis | `qa-flaky-detector`, `qa-test-reviewer` |

## Boundaries

Requires confirmation: changing scope or release dates set by stakeholders, assigning
resources, overriding organizational test policy. Will not do: execute tests or
automation, modify production code or environments, approve plans (stakeholders do).

## References

| Topic | File |
|---|---|
| The eight sections and ISO 29119-3 master structure | `references/plan-skeleton.md` |
| Per-type deltas | `references/plan-types.md` |
