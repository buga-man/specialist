# Quick Start Guide

Get started with the specialist plugin in minutes.

## Installation

The specialist plugin works with multiple coding agents. Choose your host:

- **Claude Code** — hooks in `hooks/hooks.json`
- **Codex CLI** — hooks in `hooks/hooks-codex.json`
- **pi agent** — extensions in `extensions/`
- **oh-my-pi** — extensions in `extensions/`
- **OpenCode** — skills in `skills/`
- **MiniMax Code** — hooks in `hooks/hooks-minimax.json`
- **ZCode** — hooks in `hooks/hooks.json`

## Automatic Performance Monitoring (pi agent)

When installed on **pi agent** or **oh-my-pi**, the specialist plugin automatically enables performance monitoring:

- 📊 All tool calls and results are tracked
- ⚡ Hook execution times are measured
- 💾 Cache statistics are collected
- 📈 Performance reports available via `/perf` command

No configuration required — monitoring starts automatically!

## Quick Start (5 minutes)

### 1. Initialize the Plugin

```bash
# For a new project with minimal setup
node scripts/specialist-init.mjs simple

# Or with standard setup (recommended)
node scripts/specialist-init.mjs standard

# Or full enterprise setup
node scripts/specialist-init.mjs enterprise
```

### 2. Verify Installation

```bash
# Check configuration
node scripts/specialist-config.mjs show

# List available profiles
node scripts/specialist-config.mjs list-profiles
```

### 3. Your First Task

Use the `dispatch` skill to classify your task:

```
I want to add user authentication to my app
```

The dispatch skill will:
1. Classify your task by role (analyst, architect, dev, writer, qa)
2. Route you to the right stage skill
3. Guide you through the pipeline

## Profiles Explained

| Profile | Best For | Skills | Hooks |
|---------|----------|--------|-------|
| **simple** | Quick prototypes, small tasks | 4 core skills | Essential only |
| **standard** | Most projects | All skills | Balanced set |
| **enterprise** | Large teams, strict compliance | All skills | Full set |

## Configuration

The guards read the project's own steering files — `.spec-gate` (the gate mode, the
`role:` pin, `mutation-guard`, `scouts`), `.suite-gate` (the project's test command),
`.secrets-allow` and `.kbindex.json`. `npm run init` and `npm run config` also write
`.specialist/config.json`, but no hook reads that file yet — it is a scaffold, not a
second source of truth, and the profiles below are not enforced by anything.

```json
{
  "version": "1.0.0",
  "profile": "standard",
  "specGate": { "mode": "soft" },
  "secretsGuard": { "enabled": true },
  "vulnGuard": { "enabled": true, "mode": "auto" },
  "suiteGate": { "enabled": true },
  "editGuard": { "enabled": true, "format": true, "lint": true },
  "kbGate": { "enabled": true },
  "mutationGuard": { "enabled": true }
}
```

Modify configuration:

```bash
# Change spec-gate mode
node scripts/specialist-config.mjs set specGate.mode hard

# Enable/disable hooks
node scripts/specialist-config.mjs set vulnGuard.enabled false
```

## Performance Monitoring Commands (pi agent)

When using pi agent or oh-my-pi, you can check performance metrics:

```
/perf          # Show performance report
/performance   # Alias for /perf
```

Or from the command line:

```bash
npm run perf:report      # One-time report
npm run perf:watch       # Real-time monitoring
npm run perf:reset       # Reset metrics
```

## The Pipeline

```
task → brainstorm → business spec
      business spec → system-analysis → hardened spec
      business spec → system-thinking → system spec
            system spec → decompositor → repo spec
                  repo spec → implementation-plan → task plan
                        task plan → spec-implementation → code
                              code → spec-review → acceptance
```

## Common Tasks

### Start a New Feature

```
Use the brainstorm skill to turn "add dark mode" into a business spec
```

### Implement a Planned Task

```
Use the spec-implementation skill to code task #3 from docs/plans/auth.md
```

### Review Code

```
Use the spec-review skill to verify the implementation against the spec
```

### Fix a Bug

```
Use the root-cause skill to investigate and fix the login bug
```

## Hooks Reference

| Hook | Purpose | Default |
|------|---------|---------|
| `spec-gate` | Blocks edits outside plan scope | soft |
| `secrets-guard` | Prevents secret commits | enabled |
| `vuln-guard` | Scans for vulnerabilities | auto |
| `suite-gate` | Blocks commits with red tests | enabled |
| `edit-guard` | Auto-format and lint after edits | enabled |
| `kb-gate` | Keeps docs index in sync | enabled |
| `mutation-guard` | Blocks dangerous git ops | enabled |

## Troubleshooting

### Hooks Not Working?

```bash
# Validate configuration
node scripts/specialist-config.mjs validate

# Check hook status
node scripts/specialist-config.mjs show
```

### Need to Reset?

```bash
# Clear cache and reinitialize
node scripts/specialist-config.mjs clear-cache
node scripts/specialist-init.mjs standard
```

### Migration from Legacy Config?

```bash
# Migrate .spec-gate, .secrets-allow to new format
node scripts/specialist-config.mjs migrate
```

## Next Steps

- Read the [full documentation](../../README.md)
- Explore [all 36 skills](../skill-index.md)
- Learn about [hooks and extensions](../hooks.md)
- Join the [community](https://github.com/your-org/specialist)
