---
status: approved
---

# kb-gate exclude: the staleness comparison ignores `.kbindex.json` exclude (0.61.2)

Date: 2026-12-10 · Source: the user-reported bug (verified by reading the main
tree): `build` applies exclude — an excluded file gets a stub record (no
gist/anchor/links, with a hash, mtime and bytes) — while the staleness
comparison builds its corpus through `selectPaths` (roots+include only, exclude
never applied). The adapters hand `indexStaleness` a ready `paths` list built
by the same `selectPaths`, so the gate compares every excluded file live: any
edit in an excluded directory (the user's case: active worktrees under a
non-git workspace root, 2209 records + 6630 stubs) reads as `changed: N` and
blocks the Stop of every session. Not fixable by configuration.

Fix doctrine: exclude stays "the configuration's business" at the comparison
layer only. Build semantics are untouched — stub records keep serving
`resolveRefs` link targets and the digest "configuration contradicts itself"
report (`digestStaleness` state `excluded`), `INDEX_SHAPE_VERSION` does not
move, existing indexes stay valid. `selectPaths` itself does NOT gain the
filter (it feeds build; filtering there would silently drop stubs, starve
`resolveRefs`, and make the digest contradiction state unreachable). Both
sides of the comparison (corpus and index records) must hide excluded paths
together, or every stub would read as `missing`.

## Tasks

### Task 1: the comparison corpus and the comparison index both hide excluded paths
- Done: 97b03a7
A new pure helper in kb-core next to `selectPaths`/`isExcluded` — it returns
the two comparison inputs with excluded paths dropped from both sides, one
place owning the invariant (two separate filters could be applied unevenly and
re-introduce the stubs-as-missing bug). `indexStaleness` uses it for both its
corpus branches (the `paths` argument and the `selectPaths` fallback —
`git-watch-host` calls with no paths) and feeds the filtered index to
`compareIndex`; `digestStaleness` is untouched. `cmdStatus` (`kb.mjs status`)
carries the same disease — same fix; its header counts stay informational
(raw index length, raw listed corpus). Tests: the helper (both sides, empty
exclude = identity); the gate — an edited stub, an added file and a deleted
file under an exclude pattern all read as null while a real included change is
still named; the existing "excluded required path counts as below the
contract" digest behavior stays asserted by its current test.
- Files: `skills/kb-index/scripts/lib/kb-core.mjs`, `skills/kb-index/scripts/lib/kb-core.test.mjs`,
`hooks/lib/kb-gate-core.mjs`, `hooks/lib/kb-gate-core.test.mjs`,
`skills/kb-index/scripts/kb.mjs`.

### Task 2: release 0.61.2
- Done: 3d318d3 (the merge; tag v0.61.2, the cache relinked)
Sources committed first; then `node scripts/version.mjs set 0.61.2` and
`node scripts/compliance.mjs --fix` from a clean tree (mirrors + catalog
rebuild, explicit staging — never `add -u` for new files, never `add -A` over
the untracked WIP); CHANGELOG entry; PR; ci-gate green; merge; tag v0.61.2 on
the main tip; the plugin cache relink; the Done markers land in the same PR.
- Files: `CHANGELOG.md`, `docs/plans/2026-12-10-kb-gate-exclude-0612.md` (the Done
markers), `package.json` (through `scripts/version.mjs`, not an editor write).
