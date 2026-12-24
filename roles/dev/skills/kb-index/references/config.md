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
  "derived": ["roles/**"],
  "knowledgeMap": "docs/KNOWLEDGE-MAP.md",
  "knowledgeGraph": "docs/KNOWLEDGE-MAP.html",
  "linkPass": "report",
  "docTypes": ["spec", "design", "plan"],
  "statuses": ["draft", "approved", "done"],
  "entityFields": ["source", "origin"],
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
- `derived` — the globs of derived trees (copies of canonical documents, e.g. `roles/**`
  mirroring `skills/**`). Inside a content-hash group the record outside these globs is the
  canonical document and every other member gains `mirrorOf`. Empty by default — nothing is
  guessed; suggestions, hubs, orphans and the exported map count canonical documents only;
- `knowledgeMap` — the path `kb.mjs export --write` writes the knowledge map to
  (`docs/KNOWLEDGE-MAP.md` by default; add it to `exclude` and `conventions` so the map
  never indexes itself — the audit still lists it among `orphans` and names it in
  `conventionOrphans`);
- `linkPass` — the Stop gate's third half: `"report"` (default, the half is silent) or
  `"enforce"` (a base branch blocks while a canonical document is `unprocessed` or `stale`
  in `.kbindex/link-pass.json`). A malformed value reads as the default — a config never
  turns a gate on by accident;
- `knowledgeGraph` — the path `weave.mjs graph --html` writes the corpus page of the human view to (`docs/KNOWLEDGE-MAP.html` by default; a path that leaves the project is refused);
- `docTypes` — the approved `doc-type` vocabulary: a document's `docType` outside it is a `lint` finding (`unknown-doc-type`) and kb-weave refuses to write it; empty means nothing is approved yet;
- `statuses` — the approved `status` vocabulary, the same contract as `docTypes` (`unknown-status`);
- `entityFields` — the frontmatter fields the identifier map reads beside the body's identifiers (`["source", "origin"]` by default);
- `gistMaxChars` — how long the gist of a map row may be (120 by default);
- `bodySearch` — `false` turns the body tier off: no section statistics, the search
  stays face-only. On by default.

An unknown key is ignored and named once on stderr (a misspelled key would otherwise
disable a feature in silence). A malformed value reads as the default.

The index is also read federated: when a product layer exists above this repository
(`.product/product.json`), `product-index` searches this index alongside the other
members' — see `docs/product-layer-design.md`.
