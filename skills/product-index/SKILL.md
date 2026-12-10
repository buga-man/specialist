---
name: product-index
description: Initialize and query the product layer — the federated catalog over the repositories of one product folder. Load for product init (analyze the product root, propose the manifest, run bootstrap or refresh in every member by subagent waves of two, then build the catalog and the root-documents index), or when a task spans several repositories of the product and document or code search must cross repo boundaries — product search fans out over every member's kb-index and codemap and returns hits stamped with the member commit and fresh-or-stale freshness. Also for product scan, product status and product build.
---

# product-index — the product layer over one product folder

The product layer (`.product/` at the product root) federates the per-repository
kb-indexes and codemaps: one manifest declares the members, one catalog stamps their
freshness, and one search fans out over all of them with honest per-member stamps.
The full contract lives in `docs/product-layer-design.md`.

Commands — `product scan` (propose the manifest), `product build` (catalog, member
indexes, root-documents index, the absorbed report), `product status` (the member
table and why a path is invisible), `product search` (the fan-out) — land with the
0.62 plan (`docs/plans/2026-12-10-product-layer-062.md`), as does the full `product
init` orchestration workflow (Task 12 of the plan).
