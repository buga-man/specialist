# Mermaid syntax by diagram type

One section per type, in the order the skill lists them. Each section: when to use, the minimal
syntax skeleton, and what to keep in mind. Nothing here invents syntax — every line compresses the
original per-type references.

## Flowchart

Use when: test process flows, decision trees, regression scope, pipeline gates.

```mermaid
flowchart LR
    A[Start] --> B{Decision}
    B -->|Yes| C[Action]
    B -->|No| D[End]
```

Keep in mind:
- Keyword `flowchart` (or `graph`); direction `TB` / `LR` / `RL` / `BT`.
- Node shapes: `[rect]`, `(rounded)`, `{diamond}` (decisions), `[(database)]`, `[[subroutine]]`.
- Edges: `-->` arrow, `---` line, `-.->` dotted, `==>` thick; labels ride `|Yes|`.

Related types (same section of the old references):

```mermaid
gitGraph
  commit
  branch develop
  checkout develop
  commit
  checkout main
  merge develop
```

```mermaid
block-beta
  columns 2
  block:core["API + DB"]
  block:qa["Tests"]
```

```mermaid
bpmn
  task(Submit)
  task(Review)
  task(Approve)
  Submit --> Review --> Approve
```

- Git graph: branch strategy, release flow. Block diagram (`block-beta`): component layout. BPMN: approval workflows.

## Sequence

Use when: API interactions, login flows, test execution order.

```mermaid
sequenceDiagram
    participant U as User
    participant A as API
    U->>A: request
    A-->>U: response
```

Keep in mind:
- Participants: `participant X as Name`, `actor User`.
- Arrows: `->>` sync, `-->>` async reply, `->>+` / `->>-` create/destroy.
- Blocks `loop`, `alt`/`else`, `opt`, `par` group messages and close with `end`.

## Class

Use when: test architecture, Page Object Model, test data structures.

```mermaid
classDiagram
    class TestCase {
        +string id
        +string title
        +run() Result
    }
    TestCase --> Assertion : uses
```

Keep in mind:
- Visibility prefixes: `+` public, `-` private, `#` protected.
- Relationships: `-->` association, `--|>` inheritance, `*--` composition, `o--` aggregation.
- Generics ride tildes: `List~TestCase~`.

## ER diagram

Use when: test data models, database schemas, traceability chains.

```mermaid
erDiagram
    USER ||--o{ ORDER : places
    ORDER ||--|{ ITEM : contains
    USER {
        string id PK
        string name
    }
```

Keep in mind:
- Attributes: `ENTITY { type name PK }` inside a block.
- Cardinality: `||--||` one-to-one, `||--o{` one-to-many, `}o--o{` many-to-many.
- Relationship labels follow the link after `:`.

## State diagram

Use when: bug lifecycle, test case states, session/auth states.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Running : start
    Running --> Idle : stop
```

Keep in mind:
- Keyword is `stateDiagram-v2`.
- `[*]` marks the start and terminal states; events ride `: event` after the transition.
- `state "Name" as id` gives a display name; composite states nest in `{ }`.

## Gantt

Use when: test schedules, sprint planning, release timelines, critical paths.

```mermaid
gantt
    title Example
    dateFormat YYYY-MM-DD
    section Phase 1
    Task A :a1, 2024-01-01, 7d
    Task B :a2, after a1, 5d
    section Phase 2
    Task C :crit, 2024-01-15, 3d
```

Keep in mind:
- `title` and `dateFormat` open the block; `section` groups phases.
- Task line: `name :id, start, length` — the id enables `after <id>` dependencies.
- `crit` flags the critical path.

## User journey

Use when: UX testing flows, UAT scenario design, pain-point hunting.

```mermaid
journey
    title User Journey
    section Phase 1
      Action 1: 5: User
      Action 2: 3: System
    section Phase 2
      Action 3: 5: User
```

Keep in mind:
- Task line shape: `Task name: score: participant`.
- `section` splits the phases.
- Low scores are the pain points — the test-focus signal.

## Mind map

Use when: test coverage mapping, feature decomposition, risk/priority mapping.

```mermaid
mindmap
  root((Topic))
    Branch A
    Branch B
      Sub 1
      Sub 2
```

Keep in mind:
- Root: `root((Topic))`; indentation alone defines the hierarchy — no arrows.
- `[]` and `(())` shapes style nodes.

## Pie and quadrant charts

Use when: result distribution, coverage breakdown, risk prioritization.

```mermaid
pie title Test Result Distribution
    "Pass" : 85
    "Fail" : 10
    "Blocked" : 3
    "Skip" : 2
```

```mermaid
quadrantChart
    title Risk Matrix
    x-axis Low Impact --> High Impact
    y-axis Low Probability --> High Probability
    quadrant-1 Monitor
    quadrant-2 Mitigate
    quadrant-3 Accept
    quadrant-4 Transfer
    "Feature A": [0.8, 0.6]
    "Feature B": [0.3, 0.9]
```

Keep in mind:
- Pie: `"label" : value` pairs after the title.
- Quadrant: declare `x-axis` / `y-axis` (with `-->` between the poles) and `quadrant-1`…`quadrant-4` before plotting points as `"Name": [x, y]`.

## C4 model

Use when: system architecture at context, container, or component level.

```mermaid
C4Context
    title System Context
    Person(user, "User")
    System(system, "System")
    Rel(user, system, "Uses")
```

Keep in mind:
- Three block keywords: `C4Context`, `C4Container`, `C4Component`.
- Elements: `Person(id, "Name")`, `System(...)`, `Container(id, "Name", "Tech")`, `Component(...)`; relations `Rel(a, b, "label")`.
- Component views wrap in `Container_Boundary(name, "Label") { ... }`.
- Stick to the standard forms above — Mermaid version differences break experimental C4 features.
