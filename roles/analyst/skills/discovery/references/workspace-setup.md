# Workspace setup for a project without code

Decide the shape first, then create only what the user confirmed. Existing files
are echoed, never overwritten. The product root is versioned — that is what
keeps the brief, initiatives, and roadmap in history and in search.

## Case 1 — a folder with no git repository and no `.product/`

1. Propose **one product root folder** (the current folder or a named one) and
   create `docs/product/` inside it.
2. Create a minimal docs-only `.kbindex.json` so the documentation index can
   find `docs/product/`:

   ```json
   {
     "roots": ["docs"],
     "include": ["**/*.md"],
     "exclude": ["node_modules/**", ".git/**", ".kbindex/**"]
   }
   ```

   Follow the configuration documented by `kb-index` for the fields the
   installed version accepts; add nothing that is not needed for a docs-only
   corpus.
3. Do **not** create `CODESTYLE.md`, `.spec-gate` code gates, `docs/chains/`, or the
   legacy `docs/specs/` and `docs/plans/` unless the user asks — there is no code to gate yet.
4. Offer `git init` **only with the user's explicit consent**, and do not make
   a commit — the files land in the working tree, exactly like `bootstrap`.

## Case 2 — one repository without `.product/`

Create `docs/product/` at the repository root. Do not run `git init` and do not
create a `.product/` manifest for a single repository; `product-index` is for a
folder with several members.

## Case 3 — a folder with several repositories

The product root is the folder that holds `.product/` and the versioned
`docs/product/` beside it:

1. Run the `product-index` CLI `product scan --write` in the product root to
   propose the manifest; confirm members and excludes with the user.
2. Run `product build` to build the catalog and member indexes.
3. Create `docs/product/` at the product root — not inside a member repository,
   where the federated product search takes its documents from the member's own
   index and product initiatives would fall out of `product-index` and the
   opportunity scan.

## Confirmation

Show the planned paths and files, ask once for the workspace setup and once for
`git init` if it applies. No answer means do not create.
