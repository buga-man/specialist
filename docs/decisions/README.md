# Decisions

The decision corpus — records of decisions that outlive their feature: hard to reverse,
surprising without context, weighed against named alternatives (the `decision-record` skill, technical mode). The
corpus is append-only: supersession adds a record and flips the old row's Status; no file
is deleted or rewritten.

| ADR | Title | Status | Date |
|---|---|---|---|
| ADR-0001 | [The central store is a filesystem of snapshots behind one query contract](0001-central-store-snapshots-as-files-behind-one-contract.md) | accepted (amended 2026-12-10 — the one-folder product case) | 2026-12-03 |
