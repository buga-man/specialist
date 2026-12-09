# QA plan skeleton

Every plan of `qa-plan-creator` carries the eight standard sections, in this
order. The per-type deltas (context fields, strategy rows, specific
deliverables) — `plan-types.md`.

## The eight standard sections

1. **Scope** — what is in, what is out (with rationale for exclusions).
2. **Objectives** — measurable (SMART); what this plan proves.
3. **Strategy** — a table: activity/phase → approach → tools/owner.
4. **Schedule** — phases, milestones, dates; a Gantt via `qa-diagram-generator`
   (auto-include for every plan).
5. **Resources** — environments, people, tools, access.
6. **Risks** — risk → impact → mitigation.
7. **Deliverables** — checkable artifacts of this plan.
8. **Approval criteria** — testable exit conditions; who signs off.

## The master test plan variant (ISO/IEC/IEEE 29119-3)

For the test-plan type, the standard sections map onto the ISO document:
Introduction (purpose, scope, definitions) → Test Items (features to test / not
to test, with rationale) → Test Approach (per level: unit, integration, system,
acceptance) → Pass/Fail criteria → Entry criteria → Exit criteria →
Suspension/Resumption → Deliverables (test specifications, execution logs,
status report, completion report) → Test Environment → Schedule → Staffing →
Risks & Contingencies → Approvals (role, name, date).
