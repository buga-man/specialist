# The process-map format

Path: `<product-root>/docs/product/processes/YYYY-MM-DD-<process>.md`. Written
in the team's working language; the section order is fixed. One step has one ID
(`S1`, `S2`, …) in the text, in the Mermaid flowchart, and in the step table.
The text is the canon; the diagram illustrates it.

```markdown
---
id: YYYY-MM-DD-<process>
status: draft
last-updated: YYYY-MM-DD
---

# <Process name> — process map

- Date: YYYY-MM-DD
- Process: <process-slug>

## 1. Process passport
| Field | Value |
|---|---|
| Purpose | <why the process exists> |
| Actors | <comma-separated roles> |
| Trigger | <what starts it> |
| Inputs | <what enters> |
| Outputs | <what leaves> |
| Boundaries | <where the process ends> |
| Out of process | <what is explicitly outside> |

## 2. Summary (BLUF)
<3–5 sentences: what happens, for whom, what starts it and what ends it.>

## 3. Main scenario
1. **S1** — <actor action in business language>. [code: path/to/file:12]
2. **S2** — <next action>. [spec: docs/chains/2026-12-14-topic/spec.md §2]

## 4. Branches, exceptions and errors
- If <condition> — <what happens>, see S2. [code: path/to/file:30]
- <error path or "None found — <why>">

## 5. As-is vs to-be divergences
- **D1** — <code behavior> contradicts <spec promise>. [code: path/to/file:40] [spec: docs/chains/2026-12-14-topic/spec.md §2]
- <or "None found — code and spec agree on the observed path">

## 6. Diagrams

### Main flow

```mermaid
flowchart LR
  subgraph customer["Customer"]
    S1["S1 Places an order"]
  end
  subgraph warehouse["Warehouse"]
    S2["S2 Reserves stock"]
  end
  S1 --> S2
```

### Key scenario

```mermaid
sequenceDiagram
  participant C as Customer
  participant W as Warehouse
  C->>W: S1 Places an order
  W-->>C: S2 Reserves stock
```

## 7. Step table
| Step | Diagram node | Actor | Action | Result | Evidence |
|---|---|---|---|---|---|
| S1 | S1 | Customer | Places an order | Order created | [code: path/to/file:12] |
| S2 | S2 | Warehouse | Reserves stock | Stock reserved | [spec: docs/chains/2026-12-14-topic/spec.md §2] |

## 8. Developer notes
<Where this lives in code, services and contracts involved.>
```

## Rules

- **One ID, three places:** the step ID in Main scenario equals the Mermaid
  flowchart node ID and the Step table Step / Diagram node columns.
- **Evidence on every step:** `[code: path:line]` (relative to the project
  root), `[spec: docs/chains/… or docs/specs/… §N]`, `[answer: who/date]`, or
  `[assumption: why]`. A step backed only by an assumption is shown as a
  hypothesis, not a fact. Any selected evidence citation is opened and verified.
- **Diagram lanes are actors:** each node sits inside the `subgraph` of its
  actor; the Actor cell in the step table matches the lane label. Every node is
  connected; no orphan nodes.
- **Labels are business-readable:** roles and steps, no class, function, or
  snake_case identifiers in the diagram.
- **Divergences are separate:** code vs spec mismatches live in section 5 and
  are never smoothed into the main scenario.
- **Limit about 25 nodes:** a bigger process splits into subprocesses with
  links.
- **Derived HTML:** `process-map.mjs --html <map.md>` writes the same basename
  with `.html`; never edit the HTML by hand. `process-map.mjs check <map.md>`
  validates the map and reports a stale HTML.
