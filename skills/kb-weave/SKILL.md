---
name: kb-weave
description: Weave the documentation corpus into a typed network — judge the narrowed working set, record typed edges with reasons, apply accepted metadata and a marked Related block, and verify the wave. Use for linking scattered documents, structuring frontmatter, or writing digests.
---

# kb-weave

Turn scattered documents into one knowledge space. The deterministic layer narrows and
computes; **you judge**; the script applies the mechanical parts; you apply the prose
parts through your own edits. Nothing runs without an explicit command, and every wave
ends with a verification.

The CLI is `<skill-dir>/scripts/weave.mjs`; the index it reads is built by the kb-index
skill — `<kb-index-skill-dir>/scripts/kb.mjs`, where each `<*-skill-dir>` is the directory
of that skill's SKILL.md (the host reports it when the skill loads).

## Flow

```
1 prepare → 2 plan → 3 ask the grant once → 4 judge per batch → 5 apply (dry-run → --write)
→ 6 record at the post-apply hash → 7 verify → 8 report
```

## 1. Prepare

```bash
node "<kb-index-skill-dir>/scripts/kb.mjs" build
node "<kb-index-skill-dir>/scripts/kb.mjs" pass
node "<kb-index-skill-dir>/scripts/kb.mjs" coverage --json
```

`coverage` answers `verdict: pass | fail | unknown`. `unknown` means the index lags the
files — rebuild before planning. `pending` and `mentioned` never fail the verdict.

## 1a. Consult the graph first

Before planning, read what is already woven: `weave.mjs neighbors <path>` (typed edges with
their reasons), `weave.mjs explain <a> <b>` (the cheapest chain) and `kb.mjs related <path>`.
A wave starts from what is known, not from a blank corpus.

## 2. Plan

```bash
node "<skill-dir>/scripts/weave.mjs" plan --prefix docs/specs --limit 20 --json
```

The working set is every canonical document without a recorded decision at its current
hash; `--prefix <dir>` confines it to a subtree and `--limit <n>` bounds the run. `--min-score <n>`
raises the lexical candidate floor (default 0.3), and same-directory documents are offered as
candidates only with `--siblings` — by default they flood the judge with package cliques. Mirrors
and excluded documents never enter. Batches hold 10 to 20 documents by directory affinity,
ordered by value: strict orphans, then hubs, then documents without a fresh digest, then
the rest. Each document carries its face, its digest (when fresh), its candidate
neighbours with reasons and its existing edges. Details: [references/waves.md](references/waves.md).

A missing or stale index plans nothing — `build` first. `pass` and `coverage` are the
corpus's own state; they no longer decide what a wave covers.

## 3. Ask the scout grant once

For a wave wider than one batch, ask the owner once: may scouts fan out, and how many?
No answer → work sequentially in this context, and say so in the report. The grant
question and the fallback are in [references/waves.md](references/waves.md).

## 4. Judge per batch

Read the **face and the digest first** — the gist, the anchor, the frontmatter, the
digest facts when fresh. Open the body **at the anchor**, never a linear read. A
similarity score is a candidate, never an edge: pick from the closed vocabulary — `related`,
`depends_on`, `supersedes`, `parent`/`children`, `decisions` — and write a one-line reason
**and an evidence reference (a path and a line)** for every accepted edge and every rejected
candidate. An accepted edge without an evidence reference is refused, never written: the
judgement must be re-checkable. Typed tokens: the target's `id`
when it has one, else its slug; a **path** is accepted too (an exact path, or one without its
extension) — a frontmatter relation field is a different reader and tokenizes on `/`. The closed vocabulary, the reason rule and the digests
are in [references/decisions.md](references/decisions.md).

You may edit prose yourself (a lead paragraph where the gist is empty, a cross-reference
sentence, a digest) — never a claim, a number, a status or a heading, and never the
frontmatter of a plan or chain document. Those become findings. What may be written
without asking, the hard refusals and the split/merge/rename proposal format are in
[references/edits.md](references/edits.md).

## 5. Apply

Collect the decisions of the batch into a JSON file and apply **that file** — `record`
takes the hash from the index, so it comes after applying (step 7); the dry-run shows the
exact diff:

```bash
node "<skill-dir>/scripts/weave.mjs" apply decisions.json
node "<skill-dir>/scripts/weave.mjs" apply decisions.json --write
```

Without an argument `apply` reads the ledger's **last wave** — what a re-run over an already
recorded wave uses; it never rewrites the whole ledger.

Dry-run is the default and changes nothing. `--write` merges accepted metadata into the
frontmatter (key order, quoting, CRLF and the body preserved; a conflicting value is a
finding, never an overwrite) and inserts or replaces the marked `## Related` region —
markdown links relative to the document's directory, one line per accepted edge with its
reason and its evidence reference under it. The link text is the target's title when it
has one, else its id, else its slug; a destination holding a space or a bracket is wrapped
in `<>`. The reciprocal side of a symmetric edge carries its evidence to the other
document as well. A document under `docs/plans/**` or `docs/chains/**` is refused for every field,
and a hand-written `## Related` section is left alone and reported.

A decisions entry may carry `judgedHash` — the hash `plan --json` printed for the document.
`apply` compares it with the index and refuses a mismatch (`stale-decision`) unless
`--force`, so a document that changed between judging and applying is never written blind.

## 6. Record at the post-apply hash

```bash
node "<skill-dir>/scripts/weave.mjs" record decisions.json --json
node "<skill-dir>/scripts/weave.mjs" decisions
```

Recording before `apply` would leave every woven document `stale` in both ledgers and
make `verify`'s `pass` unreachable — the stored hash is the index hash at record time.
After `apply --write` the index lags the files, so `record` refuses until it is rebuilt:
pass `--rebuild` (it runs `build`, then records) or run `kb.mjs build` yourself.
Every entry carries the **wave** it was judged in: `record` opens the next one
(`--wave <n>` names it explicitly) and a re-record at the same hash keeps it, so the
report of a wave is that wave's, not the ledger's whole history.
The ledger is `.kbindex/weave-ledger.json` (derived, never committed, `clean` removes it
with the store): accepted edges, rejected candidates, metadata, body-edit summaries,
proposals and the digest flag — one-line reasons only, never prose.

## 7. Verify

```bash
node "<skill-dir>/scripts/weave.mjs" verify
node "<skill-dir>/scripts/weave.mjs" verify --wave <n>
node "<skill-dir>/scripts/weave.mjs" verify --out docs/reviews/<date>-<topic>-wave.md
```

Runs `build` → `pass` → `audit` → `coverage` → `lint` in that order and renders the report
under the report core (report contract v2 — `sh-contracts`'s `references/report-contract.md`):

Report core: Summary / Findings / Verdict / Next actions.

`pass` requires coverage `pass` and no broken edge; an unknown coverage verdict stays
unknown, never pass. The report names each half's result, quotes every body edit (before
and after, at most two lines each, from the wave's `git diff`), lists the rejections and
the proposals awaiting a human, and states how many records were skipped as mirrors or
excluded documents. A wave with no recorded decisions is a finding, never a silent empty
report. `verify` writes no document — the one exception is `--out <file>`, which writes the
wave report as markdown to a path you name (the convention: `docs/reviews/<date>-<topic>-wave.md`),
so the wave's review surface is a file next to the wave commit, not only stdout.

## 8. The human view

`weave.mjs graph --html --out <file>` renders the web as one self-contained page: the
ego graph of a document (`--ego <path> --depth <n>`), the delta of a wave
(`--wave <n>`, written next to the wave report) or the whole corpus. The page is a
deterministic render of the same model the queries answer with — no inference of its own.

## 9. Report

The `verify` output is the wave report: Summary, Findings, Verdict, Next actions. One
wave is one commit — the diff is the review surface, the report is its description. A
wave that touched a digest refreshes it in the same commit: the stamp comes from
`kb.mjs digest <document>`, never invented.

## Rules that outrank convenience

- **Never silent.** No existing claim is deleted, reworded or reordered; the need becomes
  a finding with both sides quoted — the owner's call.
- **The taxonomy is the owner's.** `docTypes` and `statuses` in `.kbindex.json` are the
  only writable vocabulary; a value outside them is a finding, never an invention, and an
  unapproved (empty) list writes neither field. The written key is `doc-type`.
- **Only a canonical document of the index is written.** An unknown path, a mirror, an
  excluded document and a document missing from disk are findings — never a write.
- **Mirrors are never edited** (`roles/**` mirrors `skills/**`, regenerated by
  `compliance --fix`); an excluded document is never read beyond its metadata.
- **Split, merge, rename and move are proposals** — recorded, reported, never performed.
- **Anchors are headings** — a heading is never renamed without the owner's word.
