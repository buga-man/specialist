# The digest — the authoring guide

The digest is the middle layer of a document: what the document **knows**,
written as 3 to 8 facts into its frontmatter. An agent answers from the digest
and opens the body only at an anchor, to quote. The body stays the raw layer;
the index face (id, title, gist) stays the first impression.

## The shape

```yaml
---
id: REQ-015
title: Pass-through point
status: draft
digest:
  - "The point serves vehicles under 3.5 t only; heavier ones go to the north gate. [§Scope]"
  - "The checkpoint answers the carrier within 20 minutes. [§Service level]"
digest-of: 147d1d94fceb
---
```

- `digest` — a list of facts; a single string counts as one fact;
- `digest-of` — the stamp: the hash of the body that `kb.mjs digest` prints.
  It covers the body only, so a metadata edit (a status flip, an alias) never
  stales the digest, and rewriting the digest never stales itself.

## The rules

- **3 to 8 facts.** The contract holds a document to the cap (8 facts) and the
  length (240 characters per fact); three is the floor a useful digest starts at.
- **One fact is one claim** — something a reader can act on without opening the
  body. Not a table of contents, not a restatement of the status: the face
  (`status`, `title`) already carries it, and a status fact reads stale the day
  the status flips — the stamp covers the body only and cannot see the flip.
- **Every fact ends with at least one anchor** `[§<heading>]` naming an ATX
  heading the body carries, outside fenced code. Headings, never line numbers:
  a `§heading:line` anchor would rot silently — growing the frontmatter shifts
  every absolute line while the body hash stays equal, so the digest would read
  fresh over dead anchors. A heading moves only when the body changes, and a
  changed body is stale by definition.
- **A fact proves that its section exists, not that the claim is true.** An
  invented fact citing a real heading passes fresh and grounded — only a reader
  sees it. Write facts you can quote the body for.

## The write-time workflow

1. Edit the body first — the digest stamps the body, not itself.
2. Run the verdict:

   ```bash
   node "<skill-dir>/scripts/kb.mjs" digest docs/<document>.md
   ```

   It prints what is wrong (dead anchors, over-length facts, the state) and,
   always, the `body hash` line.
3. Refresh the facts so each one is a claim with a live anchor.
4. Paste the printed hash into `digest-of`.

The stamp does not depend on the digest text, so steps 3 and 4 work in any
order — write the facts before or after pasting the hash.

The refreshed frontmatter is a change to the document: rebuild the index
afterwards (`kb.mjs build`) — the Stop gate asks for exactly this order.

## The four states

| State | What it means | What it asks for |
|---|---|---|
| `none` | the document carries no digest | write the facts, then stamp |
| `unverified` | facts without a `digest-of` stamp | run `digest`, paste the hash |
| `stale` | the body changed after the stamp | re-read the body, refresh the facts, stamp again |
| `fresh` | the stamp matches the body | nothing — the middle layer is readable |

A document in a required namespace (`digestRequired` in `.kbindex.json`)
passes the contract only when it is `fresh` and carries no issues. The whole
corpus verdict is `kb.mjs health` — coverage, freshness, grounding.
