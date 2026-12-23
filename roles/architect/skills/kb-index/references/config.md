# The configuration — `.kbindex.json`

The project may hold a `.kbindex.json` in its root:

```json
{
  "roots": ["docs"],
  "include": ["*.md"],
  "exclude": ["**/source-briefs/**"],
  "digestRequired": ["docs/*-design.md"],
  "baseBranches": ["main", "dev", "stage"],
  "conventions": ["meta/**", "templates/**"],
  "gistMaxChars": 120,
  "bodySearch": true
}
```

- `roots` — only these top-level directories are indexed;
- `include` — only the paths that match one of the patterns;
- `exclude` — the paths indexed **without their body**: no gist, anchor, links, or
  section terms — for customer material the plugin must not copy anywhere;
- `digestRequired` — the namespaces held to the digest contract (the `exclude`
  glob syntax): every document there must carry a `fresh`, grounded digest;
- `baseBranches` — the branches on which the Stop gate and the git-watch index
  signal enforce a fresh index. Empty (the default) means every branch. On any
  other branch the gates stay silent: the index describes the base corpus,
  `kb.mjs delta` shows what the branch changed, and every `search` prints a
  stamp when the index lags the files. No git, a detached HEAD or a broken
  config → enforcement (fail-safe).
- `conventions` — the convention-material globs: the audit keeps `orphans` complete
  and names the exempt subset (`conventionOrphans`) the docs-audit sanity sweep reads;
- `gistMaxChars` — how long the gist of a map row may be (120 by default);
- `bodySearch` — `false` turns the body tier off: no section statistics, the search
  stays face-only. On by default.

The index is also read federated: when a product layer exists above this repository
(`.product/product.json`), `product-index` searches this index alongside the other
members' — see `docs/product-layer-design.md`.
