# Mermaid patterns for process-map

The maps use two Mermaid diagrams. The canonical file is Markdown; Mermaid
renders on GitHub, GitLab, Confluence, and Notion. Labels are in the team's
working language and business-readable.

## 1. The main flow — actor lanes

A `flowchart` with one `subgraph` per actor: the lanes are actors, the
columns (left-to-right) are steps. The node ID is the step ID (`S1`, `S2`, …).

```mermaid
flowchart LR
  subgraph customer["Customer"]
    S1["S1 Places an order"]
  end
  subgraph warehouse["Warehouse"]
    S2["S2 Reserves stock"]
    S3["S3 Packs the order"]
  end
  S1 --> S2
  S2 --> S3
```

Rules:

- Every node sits inside exactly one actor `subgraph`; the subgraph label is
  the actor name used in the step table's Actor column.
- Node label starts with the step ID and continues in business language:
  `S1["S1 Places an order"]`.
- Edge syntax: `S1 --> S2`; an edge label is optional:
  `S1 -->|order accepted| S2`.
- Every node participates in at least one edge; no orphan nodes.
- Do not write class or function names, snake_case identifiers, `::`, or
  `name()` in node labels — put them in Developer notes.
- About 25 nodes is the limit; split a larger process into linked subprocess
  maps in `docs/product/processes/`.

## 2. The key scenario — sequence diagram

```mermaid
sequenceDiagram
  participant C as Customer
  participant W as Warehouse
  C->>W: S1 Places an order
  W-->>C: S2 Reserves stock
```

Rules:

- Participants are the business actors (same roles as the flowchart lanes).
- Message text may start with a step ID from the step table; every `S<n>`
  token in the sequence diagram must exist in the step table and in the main
  scenario.
- The sequence diagram covers the key scenario — it need not repeat every step.
