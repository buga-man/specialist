# Plugin schema notes

The repository's scars — non-obvious host and marketplace constraints that cost a debugging
session once and are written down so they are never rediscovered the hard way (each section:
symptom → cause → rule).

## Skill frontmatter: a real YAML parser on the other side

- **Symptom:** a skill stops loading in the host (pi at least) — the frontmatter looks
  perfectly fine to a human reader.
- **Cause:** the host parses `description` with a real YAML parser. A plain scalar with
  `": "` inside (`description: Use it: everywhere`) reads as a nested mapping, and the
  whole load fails. The historical bug — fixed in commit 86be51f; `scripts/compliance.mjs`
  now rejects the shape before it ships.
- **Rule:** `description` is one line without colons — where one would stand, an em dash.

## Installing the plugin into ZCode by hand

- **Symptom:** there is no `zcode` CLI, and the app's marketplace flow is not an option
  (an unpushed commit, an offline machine) — the plugin has to be placed by hand.
- **Cause:** ZCode keeps two trees — the marketplace source
  (`~/.zcode/cli/plugins/marketplaces/<marketplace>/`) and the installed plugin
  (`~/.zcode/cli/plugins/cache/<marketplace>/<plugin>/<version>/`) — wired together by
  `installed_plugins.json`, whose `installPath` field points at the cache copy. None of
  it regenerates on its own.
- **Rule:** repack — `git archive <commit> | tar -x` into both the cache and the
  marketplaces directory. In git-bash, forward-slash paths only. The `installPath` edit
  in the manifest is never done through a `node -e` one-liner — bash mangles the quotes
  and escaping; a temporary `.js` script file makes the edit and is deleted after.

## MiniMax Code: manifest priority, the 10-second hook cap, the 64-skill agent-plugin cap

- **Symptom:** a package dropped into `<data-dir>/plugins/<name>/` loads only skills, or
  its hooks silently never run.
- **Cause:** MiniMax Code recognizes several manifests in one local package and picks
  the first valid one: root `plugin.json` (Agent Plugins V1) wins over everything, and
  its reader caps skills at 64 and returns no hooks; otherwise `.minimax-plugin/plugin.json`
  (native MiniMax), then `.claude-plugin/plugin.json` (Claude-compatible, adapted),
  then `.codex-plugin/plugin.json`. The hook parser accepts **every** host's handlers
  only with an integer `timeout` from 1 to 10 seconds — a larger `timeout` (Claude
  Code's 30/120/600) makes the parser drop the handler as `HOOK_SCHEMA_INVALID`, and
  the runtime caps output at 64 KiB with a 15-second budget per ordinary event.
- **Rule:** the MiniMax package is assembled clean — no root `plugin.json`, no
  `.claude-plugin` — by `scripts/install-minimax.mjs` into `~/.minimax/plugins/specialist/`;
  its native manifest lists every skill path explicitly and registers hooks through
  `hooks/hooks-minimax.json` with timeouts ≤10 s. The native payload speaks lowercase
  tool names (`bash`, `write` with `path`, `edit`, `skill` with `name`) — the
  `*-minimax.mjs` bridge wrappers normalize it before the Claude adapters run.
  `suite-gate` cannot fit the cap and is documented as absent there.

## File names in hooks/: node --test is watching

- **Symptom:** a new hook file lands in `hooks/lib/`, and `npm test` goes red on a file
  that is not a test at all.
- **Cause:** `npm test` runs `node --test hooks scripts skills`, and the runner adopts
  every file matching its test-name patterns — `test-*.mjs` among them. A hook named
  `test-<hook>.mjs` is executed as a test file and takes the suite down.
- **Rule:** hook files never start with `test-` (the reminder comment sits on
  `suite-gate.mjs`); test twins keep the `*.test.mjs` suffix.

## plugin.json: paths, not inventories — one version everywhere

- **Symptom:** Codex does not see the plugin's skills and hooks, or `npm test` goes red
  on a version field.
- **Cause:** the Codex manifest (`plugin.json`, the agent-plugins 1.0.0 schema) takes
  **paths** in `skills` and `hooks` — `./skills` and `./hooks/hooks-codex.json` — not
  file lists or globs. And every manifest — this one, `.claude-plugin/plugin.json`,
  `.zcode-plugin/plugin.json`, `package.json`, the marketplace fields, the generated
  role manifests — must carry the same version; `hooks/lib/hooks-manifest.test.mjs`
  enforces the sync.
- **Rule:** the two fields stay paths. A version change goes into `package.json` and the
  root manifests in one pass, the role trees are rebuilt with
  `node scripts/compliance.mjs --fix` — never sync one manifest by hand and hope the
  rest follow.
