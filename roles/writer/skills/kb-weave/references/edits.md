# Edits — what may be written, what becomes a finding

## Without asking (the tool writes it)

`weave.mjs apply --write` writes only:

- **frontmatter fields** absent from the document — merged into the frontmatter,
  preserving key order, quoting style, nested maps, line endings (a CRLF document stays
  CRLF); the body is byte-identical;
- **the `## Related` region** — inserted at the end of the body (above a trailing
  `Recurring:` line, so a report keeps the line its contract fixes as final), or replaced
  between `<!-- kb-weave:related -->` and `<!-- /kb-weave:related -->`; each line a markdown link
  to the target (its title, else its id, else its slug as the text; a path relative to the
  document's directory as the href, wrapped in `<>` when it holds a space or a bracket)
  followed by the one-line reason, and — when the edge carries an evidence reference — a
  nested `  - evidence: <path>:<line>` line under it; grouped and sorted.

The markers own a region only when each stands **alone on its own line, outside a fenced
code block**. A document that merely names them — a plan, a reference, an example — is
left alone and reported: the tool never rewrites prose it did not write.

Only a **canonical document of the index** is ever written: an unknown path, a mirror, an
excluded document and a document missing from disk are findings, never a write.

The wave's own accounting: `apply --write --json` prints what it wrote, and
`record <decisions> --from-apply <result>` turns it into the ledger's `bodyEdits` (kind and
one-line summary, never the text) — so the report quotes the blocks the tool itself wrote
instead of "0 body edits".

Dry-run is the default: without `--write` the command prints the diff and changes nothing —
and the diff carries the rendered lines of the region it would insert or replace, so the
block is read before it is written. A second apply over the same state writes nothing
(idempotent).

## Without asking (you write it, in your own edit)

- a **lead paragraph** where the gist is empty or boilerplate (the kb-index convention);
- a **cross-reference sentence** that names the target's id — additive prose;
- a **digest** for a document in a `digestRequired` namespace, or where the owner asked
  (the stamp comes from `kb.mjs digest`).

## Never, without the owner's word — a finding instead

- deleting, rewording or reordering an existing claim;
- changing a number, a status or a decision;
- renaming a heading (every digest citing its anchor breaks);
- overwriting an existing frontmatter value — a conflict is a finding, never an overwrite;
- giving frontmatter to a document that has none — refused, reported;
- touching a hand-written `## Related` section without the markers — left alone, reported;
- broken or unbalanced markers — refused, reported;
- **dropping a line an existing region already holds** — reported as `removed-edge` and the
  document is not written at all, so a committed edge never disappears in silence;
- appending into a document that ends inside a fenced code block — `open-fence`, refused
  (the block would be invisible and would change the fence balance every gate reads).

## The gate's contract — hard refusals

Never written, at all:

- the frontmatter of any document under `docs/plans/**` or `docs/chains/**` — `status:`
  there is what spec-gate reads to decide whether a task is open; the refusal is checked
  on the normalized path, so `./docs/plans/p.md` or `docs\plans\p.md` cannot walk around it;
- `status` or `docType` on those documents, even when their frontmatter is otherwise
  writable;
- a body line matching `- Files:`, `- Done:`, `- Файлы:` or `- Сделано:` — those lines
  are the gate's scope and closure contract.

## Split, merge, rename, move — proposals only

The report names them with evidence and records them as `proposals` (kind, target,
one-line reason):

- `split — docs/x.md: one document holding unrelated sections (<the two headings>)`;
- `merge — docs/x.md: same element as docs/y.md (<what overlaps>)`;
- `rename — docs/x.md: the name contradicts the content (<why>)`;
- `move — docs/x.md → docs/reviews/: the title says review, the directory says spec`.

Nothing is split, merged, renamed or moved by the skill. The owner decides; a
follow-up wave applies.

## Mirrors and excluded documents

- A mirror (`roles/**` mirroring `skills/**`) is never judged and never edited — it
  follows through `compliance --fix`; the wave report says how many were skipped.
- An excluded document (`exclude` globs) is never read beyond its metadata; it never
  enters a batch, never appears as `unprocessed`.
