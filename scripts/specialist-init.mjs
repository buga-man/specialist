#!/usr/bin/env node
/**
 * specialist-init.mjs — Quick start script for the specialist plugin
 *
 * Initializes the plugin with a simplified setup for quick onboarding.
 *
 * Usage:
 *   node scripts/specialist-init.mjs [profile]
 *
 * Profiles:
 *   simple     - Minimal setup (4 skills, essential hooks only)
 *   standard   - Balanced setup (recommended for most projects)
 *   enterprise - Full setup (all features enabled)
 */

import { join } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { initConfig, PROFILES } from "./lib/config-manager.mjs";

const args = process.argv.slice(2);
const profile = args[0] || "standard";

console.log(`
╔════════════════════════════════════════════════════╗
║         Specialist Plugin Quick Start             ║
║         Full-cycle feature development framework   ║
╚════════════════════════════════════════════════════╝
`);

console.log(`Initializing with '${profile}' profile...\n`);

// Validate profile
if (!PROFILES[profile]) {
  console.error(`❌ Unknown profile: ${profile}`);
  console.log("\nAvailable profiles:");
  for (const [name, prof] of Object.entries(PROFILES)) {
    console.log(`  - ${name}: ${prof.description}`);
  }
  process.exit(1);
}

const projectDir = process.cwd();
const configDir = join(projectDir, ".specialist");

// Create .specialist directory if it doesn't exist
if (!existsSync(configDir)) {
  mkdirSync(configDir, { recursive: true });
  console.log(`📁 Created directory: ${configDir}`);
}

// Initialize configuration
if (initConfig(projectDir, profile)) {
  const prof = PROFILES[profile];
  
  console.log(`\n✅ Specialist plugin initialized successfully!`);
  console.log(`\nProfile: ${prof.name}`);
  console.log(`Description: ${prof.description}`);
  
  console.log(`\nNext steps:`);
  console.log(`  1. Review configuration: node scripts/specialist-config.mjs show`);
  console.log(`  2. Read documentation: cat README.md`);
  console.log(`  3. Start with dispatch: Use the dispatch skill to classify your task`);
  
  console.log(`\nAvailable skills in '${profile}' profile:`);
  const skills = prof.config.skills;
  if (Array.isArray(skills)) {
    skills.forEach(s => console.log(`  - ${s}`));
  } else {
    console.log(`  - All ${profile} skills`);
  }
  
  console.log(`\n📚 Documentation:`);
  console.log(`  - Quick start: docs/guides/quick-start.md`);
  console.log(`  - Full docs: README.md`);
  console.log(`  - Hooks: docs/hooks.md`);
  
} else {
  console.error(`\n❌ Failed to initialize specialist plugin`);
  process.exit(1);
}
