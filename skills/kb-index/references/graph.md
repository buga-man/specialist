# The graph — neighbours and chains

The index holds the links between documents: markdown links and the resolved
relation fields (`parent`, `depends_on`, `children`, `br`, `us`,
`supersedes`). `supersedes` is the chain edge — the new document names the old one,
and `audit` reports an edge whose target is missing, ambiguous, or not marked
`superseded`.

The scripts live in the skill itself — `<skill-dir>/scripts/kb.mjs`, where
`<skill-dir>` is the directory of the SKILL.md (the host reports it when the skill
loads; resolve the path from there).

## Neighbours of a document

What it points at and what points at it, each with its gist on the line below:

```bash
node "<skill-dir>/scripts/kb.mjs" related "docs/req/REQ-015.md"
```

The gist decides the follow-up: most neighbours are visited only to be ruled out,
and now they are ruled out from the output. Arguments resolve to a path, a unique
`id` or a unique file slug (`related REQ-015` works too). An ambiguous `id`
comes back with the list of candidates — pick one, do not guess.

## Chain between two documents

The shortest path across the corpus:

```bash
node "<skill-dir>/scripts/kb.mjs" path "REQ-015" "ADR-007"
```

Use it when two documents are related but the middle of the chain is unknown.
