# Diagram recipes — the embedded service

When another skill needs a visualization, map the need here, take the type, and generate Mermaid per
`references/diagram-syntax.md`. From screenshots and images use `references/from-screenshot.md`.

## Visualization need → diagram type

| Visualization Need | Diagram Type | Reference |
|--------------------|--------------|-----------|
| State machines, lifecycle | `stateDiagram-v2` | `references/diagram-syntax.md` (State diagram) |
| API flows, interactions | `sequenceDiagram` | `references/diagram-syntax.md` (Sequence) |
| Decision logic, process flow | `flowchart` | `references/diagram-syntax.md` (Flowchart) |
| Timelines, schedules | `gantt` | `references/diagram-syntax.md` (Gantt) |
| Architecture layers | `C4Context` / `C4Container` / `C4Component` | `references/diagram-syntax.md` (C4 model) |
| Test data structure | `erDiagram` | `references/diagram-syntax.md` (ER diagram) |
| Coverage/feature breakdown | `mindmap` | `references/diagram-syntax.md` (Mind map) |
| User flows, E2E scenarios | `journey` | `references/diagram-syntax.md` (User journey) |
| Result distribution, risk | `pie` / `quadrantChart` | `references/diagram-syntax.md` (Pie and quadrant) |
| From screenshot/image | inferred type | `references/from-screenshot.md` |

Typical triggers per type: bug lifecycle and test case states (state); login flow and API contract
validation (sequence); test process and regression flow (flowchart); sprint plan and release
schedule (gantt); system context and container diagrams (C4); test DB schema and fixture models
(ER); test coverage map and feature tree (mindmap); UAT journey and UX test flow (journey);
pass/fail pie and risk quadrant (charts).

## QA recipe patterns

Compact patterns the skill teaches — each compresses to the skeleton in
`references/diagram-syntax.md`.

**Test process flow (flowchart).** Requirements and specs feed test case design, execution gates on
pass/fail, failures loop through log-bug → dev-fix back to execution. Direction `TB`, decision
diamond on the pass gate.

**Regression scope decision tree (flowchart).** One code change in, a decision diamond asks
"affected area?", the branches route to full regression, the module suite, or smoke only.
Direction `LR` — the scope answer is the whole point.

**Feature state model (state diagram).** Draft → Ready (review) → Executing → Passed/Failed/Blocked,
with rerun/unblock edges back to Ready; the same shape models a bug lifecycle
(New → InProgress → InReview → Done, with reject and reopen edges).

**Requirement-to-bug traceability (ER diagram).** `REQUIREMENT ||--o{ TEST_CASE : validates`,
`TEST_CASE ||--o{ BUG : reveals` — the chain proves every requirement is covered and every bug is
anchored to what it broke.

**Role journey with scores (journey).** Sections are the phases (enter → validate → success), each
action carries `score: role`; the low-score rows are the pain points and the test-focus areas.

**Result reporting (pie + quadrant).** Pass/fail/blocked/skip distribution as a pie for the run
report; features or areas plotted impact-vs-probability as a quadrant chart for risk
prioritization.
