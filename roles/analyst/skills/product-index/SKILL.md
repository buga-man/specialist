---
name: product-index
description: Initialize and query the product layer — the federated catalog over the repositories of one product folder. Load for product init (analyze the product root, propose the manifest, run bootstrap or refresh in every member by subagent waves of two, then build the catalog and the root-documents index), or when a task spans several repositories of the product and document or code search must cross repo boundaries — product search fans out over every member's kb-index and codemap and returns hits stamped with the member commit and fresh-or-stale freshness. Also for product scan, product status and product build.
---

# product-index — the product layer over one product folder

The product layer (`.product/` at the product root) federates the per-repository
kb-indexes and codemaps: one manifest declares the members, one catalog stamps their
freshness, and one search fans out over all of them with honest per-member stamps.
The full contract lives in `docs/product-layer-design.md`.

## The commands

The CLI lives in the skill itself — one invocation per command:

```bash
node "<skill-dir>/scripts/product.mjs" <command>
```

`<skill-dir>` is the directory of this SKILL.md — the host reports it when the
skill loads; resolve the path from there. The four commands are `scan`, `status`,
`build` and `search` — the bullets below name them `product <command>`, the script
takes the bare name.

- `product scan [--write]` — depth-one discovery of the product root: git members,
  docs members, junk-named candidates (§5.5 of the design — proposals, never
  auto-exclusion), worktrees refused. `--write` creates `product.json`; an existing
  manifest switches scan to delta mode.
- `product build` — ensures every member's `.kbindex` (fresh in-process build, the
  report shows the gist coverage — the agent fills empty gists per the kb-index
  convention), builds the root-documents index into `.product/index/`, writes the
  catalog (`members.json`, commit stamps + exclude fingerprints) and prints the
  absorbed report — nothing hides silently.
- `product status [--why <path>]` — the member table (head, kbindex, codemap,
  fresh/STALE/uncataloged) and the reverse exclude question: which layer and pattern
  hide a path, or that nothing does.
- `product search <query> [--json]` — the fan-out: documents tier through each
  member's `.kbindex` (kb-core's face + body tiers), code tier through each member's
  derived `.codemap/index.json` (a file contract — no auto-build anywhere), and the
  product-docs tier. Every line carries `[name@head · fresh|STALE]`; the footer names
  what is not collected. Never auto-builds at search time.

## The product init workflow

1. **Analyze** — `product scan` in the product root; read the proposal with the user:
   members, junk candidates (confirmed decisions only become manifest excludes),
   worktrees refused.
2. **One user question** — bootstrap or refresh over N repositories by subagents?
   The permission is asked once, here; never per member.
3. **Subagent waves of two** (the host's concurrency limit; resume a silent scout
   rather than spawning a replacement). Each subagent works one member, mechanically
   and question-free — the permission was granted by `product init`, so the subagent
   asks nothing: where `.spec-gate` exists it refreshes (rebuild the index, re-check
   the markers), where it does not it runs the `bootstrap` skill. The subagent reports
   freshness, not questions.
4. **`product build`** — the catalog, the member indexes, the root-documents index,
   the absorbed report.
5. **The report** — members fresh/STALE/uncataloged, absorbed counts per layer, what
   still needs a `product build`.

## Reading the stamps

`[refbook@9f2c1a7 · fresh]` — the catalog's head matches the member's live HEAD.
`[alpha@44e0d21 · STALE]` — the member moved after the last build; the hits are shown
anyway and honestly labeled — re-run `product build` to re-stamp. `uncataloged` — the
member joined after the last build. Freshness is commit heads and content hashes;
mtime never enters (the reference-workspace pilot measured the drift).

## Boundaries

- The product is one folder; the store (`.product/`) lives at its root and is derived
  and erasable — `product build` rebuilds it. Bodies are never copied into it.
- The Stop gate (`product-gate`) never blocks: it updates the member stamp silently
  and advises on manifest drift. The plan-context block tells every session the
  product exists.
- A member not in the manifest is invisible by design; the plan-context advisory and
  `product scan` surface it.
