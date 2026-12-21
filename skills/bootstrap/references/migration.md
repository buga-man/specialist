# Existing agent-harness inventory

Bootstrap treats existing agent instructions as sources to reconcile, not files to copy
into a second home. The inventory is read-only until the user approves a pilot.

## 1. Discover the sources

Survey only the repository and explicitly supplied methodology locations:

- context files (`AGENTS.md`, `CLAUDE.md`) and their nested variants;
- agent rule directories, role workflows and templates;
- existing skill directories and the host's plugin/link/filter configuration;
- instruction indexes, installation scripts and the project's methodology documentation.

Record every source's owner and loading mechanism. A document that merely describes agent
work is not yet a rule or a skill; an installed link is not a second source of truth.

## 2. Build the reconciliation table

One row per coherent procedure or rule set, not per Markdown file:

| Field | Question |
|---|---|
| Source | Where is the authoritative text now? |
| Intent | What decision or behavior does it produce? |
| Trigger/output | When does it run and what artifact or verdict results? |
| Kind | Core rule, routed rule, generic skill, project profile, reference/template, or prose documentation? |
| Existing equivalent | Which installed skill/rule already owns the behavior, including a merged or renamed one? |
| Project values | Which paths, tracker fields, roles, naming schemes and artifact locations must leave a generic? |
| Loading | Always, folder-scoped, task-routed, or explicit only? |
| Decision | Reuse, map, retain, propose, or intentionally drop — with evidence |

Name equality is only a hint. Compare intent, procedure, references and outputs before
calling two entries duplicates. Search prior reviews and decision records for intentional
merges and drops; never resurrect a rejected skill merely because its source remains in an
old pack.

## 3. Choose the owning layer

- **Existing framework skill** — reuse it. Project values belong in a project profile or
  routed project rule, not in a copied fork of the generic.
- **Merged or renamed behavior** — map the old source to its current owner and verify that
  the trigger and output survive. The old name may remain in a migration ledger, not as a
  second autoloaded skill.
- **Generic behavior absent from the framework** — propose a candidate with its negative
  space and evidence that existing skills cannot compose it. Bootstrap does not manufacture
  a permanent skill from every methodology document.
- **Project-specific workflow** — retain or author a project skill/profile in the project's
  own repository.
- **Invariant** — keep it as a short rule. Detailed runbooks and rare operations are routed,
  not always loaded.
- **Reference material or template** — retain it as a reference/template; no new trigger is
  needed.
- **Intentional drop** — record the reason and the existing replacement. Do not silently
  delete the source.

One fact has one owner. Other layers link to it rather than copying it.

## 4. Pilot and cut over

1. Choose one representative source that has an existing equivalent and one that does not.
2. Show the proposed inventory rows, content mapping and loading changes.
3. Run the existing and proposed routes on the same representative task; compare trigger,
   required project values, output and safety boundaries.
4. Obtain the user's acceptance before batch migration.
5. Change the connection/routing layer first. Keep sources and git history intact; only an
   explicit later cleanup may remove accepted legacy sources.
6. Update routers and links, then run the host's actual skill listing/rendering to prove
   that duplicates are gone and required skills still resolve.

A second bootstrap run reconciles against the current canonical layers and proposes only
new drift. It never copies a newer generic back over a project profile or resets an
accepted intentional drop.

## 5. Synchronization record

For reused or migrated material, record source path/repository, source revision, canonical
owner and migration decision. Later edits go to the canonical owner. A source revision that
changed after migration is reported as drift for review, never auto-copied over a rewritten
or generalized plugin skill.
