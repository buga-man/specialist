---
name: qa-diagram-generator
description: Generate Mermaid diagrams of 14 types — standalone or as an embedded service for the other skills, which reference this skill's pattern files and render inline. Use when a diagram is wanted.
---

# Diagram generator (Mermaid)

## Purpose

Universal diagram generator for the QA skills ecosystem. Works in two modes:
- **Standalone:** User directly asks for a diagram (e.g., "create a flowchart for the login test process")
- **Embedded:** Other QA skills invoke this skill's patterns when they need visualizations

## Dual-Use Pattern

| Mode | Trigger | Output |
|------|---------|--------|
| **Standalone** | User: "Draw a sequence diagram for API auth flow" | Full Mermaid diagram + explanation |
| **Embedded** | another skill needs a state diagram | Reference `references/diagram-recipes.md` + generate inline |

When embedded, the calling skill maps its need in `references/diagram-recipes.md` and generates Mermaid code following `references/diagram-syntax.md`.

## Reference Files

- `references/diagram-syntax.md` — one section per type: the use-when line, the minimal syntax skeleton, the pitfalls. All 14 types.
- `references/diagram-recipes.md` — the embedded service: need → type mapping table plus the QA recipe patterns.
- `references/from-screenshot.md` — the screenshot/image workflow: image content → diagram type.

## Input Sources

- **Text description** — User or skill describes the flow/structure
- **Screenshot/image analysis** — UI, architecture diagrams, whiteboards → appropriate diagram type
- **Existing documentation** — Extract structure from specs, requirements, test plans
- **Code analysis** — Infer from code structure (classes, flows, state machines)

## Supported Diagram Types

| Type | Use Cases | Mermaid Syntax | Reference |
|------|-----------|----------------|-----------|
| **Flowchart** | Test process flows, decision trees, regression flow | `flowchart` | `references/diagram-syntax.md` (Flowchart) |
| **Sequence Diagram** | API interactions, login flow, test execution flow | `sequenceDiagram` | `references/diagram-syntax.md` (Sequence) |
| **Class Diagram** | Test architecture, Page Object Model | `classDiagram` | `references/diagram-syntax.md` (Class) |
| **State Diagram** | Bug lifecycle, test case states, user session states | `stateDiagram-v2` | `references/diagram-syntax.md` (State diagram) |
| **ER Diagram** | Test data models, database schemas | `erDiagram` | `references/diagram-syntax.md` (ER diagram) |
| **Mind Map** | Test coverage mapping, feature decomposition | `mindmap` | `references/diagram-syntax.md` (Mind map) |
| **Gantt Chart** | Test schedules, sprint planning, release timelines | `gantt` | `references/diagram-syntax.md` (Gantt) |
| **C4 Model** | System architecture (context/container/component) | `C4Context`, `C4Container`, `C4Component` | `references/diagram-syntax.md` (C4 model) |
| **User Journey** | User experience testing flows, E2E scenarios | `journey` | `references/diagram-syntax.md` (User journey) |
| **Pie Chart** | Test result distribution, coverage breakdown | `pie` | `references/diagram-syntax.md` (Pie and quadrant) |
| **Quadrant Chart** | Risk matrix, priority vs effort, impact vs likelihood | `quadrantChart` | `references/diagram-syntax.md` (Pie and quadrant) |
| **Git Graph** | Branch strategy, release flow, merge workflows | `gitGraph` | `references/diagram-syntax.md` (Flowchart section) |
| **Block Diagram** | System components, data flow blocks | `block-beta` | `references/diagram-syntax.md` (Flowchart section) |
| **BPMN** | Business process flows, approval workflows | `bpmn` | `references/diagram-syntax.md` (Flowchart section) |

## Embedding Pattern for Other Skills

When another skill needs a diagram, reference the appropriate file:

| Visualization Need | Reference | Example |
|--------------------|-----------|---------|
| State machines, lifecycle | `references/diagram-recipes.md` | Bug lifecycle, test case states |
| API flows, interactions | `references/diagram-recipes.md` | Login flow, API contract validation |
| Decision logic, process flow | `references/diagram-recipes.md` | Test process, regression flow |
| Timelines, schedules | `references/diagram-recipes.md` | Sprint plan, release schedule |
| Architecture layers | `references/diagram-recipes.md` | System context, container diagram |
| Test data structure | `references/diagram-recipes.md` | Test DB schema, fixture models |
| Coverage/feature breakdown | `references/diagram-recipes.md` | Test coverage map, feature tree |
| User flows, E2E scenarios | `references/diagram-recipes.md` | UAT journey, UX test flow |
| Result distribution, risk | `references/diagram-recipes.md` | Pass/fail pie, risk quadrant |
| From screenshot/image | `references/from-screenshot.md` | UI → flowchart, whiteboard → diagram |

## Workflow

1. **Input:** Determine source (text, screenshot, doc, code)
2. **Diagram type:** Select from 14 types based on content and purpose
3. **Generate:** Produce valid Mermaid syntax per reference patterns
4. **Output:** Markdown with fenced Mermaid block, ready for rendering

## Scope

Can do: generate any of the 14 diagram types, infer the type from content,
serve as the embedded diagram service for other skills, suggest a diagram from
a screenshot. Will not do: render (output is Mermaid source only), modify
source documents, non-Mermaid formats unless explicitly requested. Diagram
type contradicting the user's intent — ask, do not guess.

## Quality Checklist

- [ ] Diagram type matches content and purpose
- [ ] Mermaid syntax is valid (no parse errors)
- [ ] Labels and nodes are descriptive and QA-relevant
- [ ] No sensitive data in labels

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---------|--------------|-----|
| Mermaid parse error | Invalid syntax, reserved keywords | Check reference syntax; escape special chars |
| Wrong diagram type | Ambiguous input | Ask user or infer from dominant structure (flow vs state vs sequence) |
| Too complex | Too many nodes/edges | Split into multiple diagrams or simplify |
| Embedded skill gets wrong ref | Mismatch between need and ref | Use embedding table to map visualization need → reference |
| Screenshot analysis fails | Low quality or non-diagram image | Fall back to text description; ask user to describe |
| C4/ER syntax errors | Mermaid version differences | Use standard syntax from references; avoid experimental features |
