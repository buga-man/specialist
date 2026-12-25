#!/usr/bin/env node
/**
 * specialist-config.mjs — CLI for managing specialist plugin configuration
 *
 * Usage:
 *   node scripts/specialist-config.mjs init [profile]
 *   node scripts/specialist-config.mjs show
 *   node scripts/specialist-config.mjs set <key> <value>
 *   node scripts/specialist-config.mjs migrate
 *   node scripts/specialist-config.mjs list-profiles
 */

import { join } from "node:path";
import { existsSync } from "node:fs";
import {
  getConfig,
  initConfig,
  saveConfig,
  getDefaultConfig,
  getConfigSummary,
  PROFILES,
  clearCache
} from "./lib/config-manager.mjs";

const args = process.argv.slice(2);
const command = args[0];

// Get project directory (current working directory or git root)
function getProjectDir() {
  return process.cwd();
}

function printUsage() {
  console.log(`
Specialist Configuration Manager

Usage:
  node scripts/specialist-config.mjs <command> [options]

Commands:
  init [profile]     Initialize configuration (profiles: simple, standard, enterprise)
  show               Show current configuration
  set <key> <value>  Set a configuration value
  get <key>          Get a configuration value
  migrate            Migrate from legacy config files
  list-profiles      List available profiles
  validate           Validate current configuration
  clear-cache        Clear configuration cache

Examples:
  node scripts/specialist-config.mjs init simple
  node scripts/specialist-config.mjs show
  node scripts/specialist-config.mjs set specGate.mode hard
  node scripts/specialist-config.mjs list-profiles
`);
}

function printProfiles() {
  console.log("\nAvailable Profiles:\n");
  for (const [name, profile] of Object.entries(PROFILES)) {
    console.log(`  ${name.toUpperCase()}`);
    console.log(`  ${profile.description}`);
    console.log(`  Hooks: ${Object.keys(profile.config).filter(k => 
      typeof profile.config[k] === 'object' && profile.config[k].enabled !== false
    ).join(', ')}`);
    console.log(`  Skills: ${Array.isArray(profile.config.skills) ? profile.config.skills.join(', ') : profile.config.skills}`);
    console.log("");
  }
}

function showConfig() {
  const projectDir = getProjectDir();
  const config = getConfig(projectDir);
  const summary = getConfigSummary(config);
  
  console.log("\nCurrent Configuration:\n");
  console.log(`Profile: ${summary.profile}`);
  console.log(`Version: ${summary.version}`);
  console.log(`Skills: ${summary.skillsCount}`);
  console.log(`\nEnabled Hooks (${summary.enabledHooks.length}):`);
  summary.enabledHooks.forEach(h => console.log(`  ✅ ${h}`));
  
  if (summary.disabledHooks.length > 0) {
    console.log(`\nDisabled Hooks (${summary.disabledHooks.length}):`);
    summary.disabledHooks.forEach(h => console.log(`  ⭕ ${h}`));
  }
  
  console.log("\nFull Config:");
  console.log(JSON.stringify(config, null, 2));
}

function setConfigValue(key, value) {
  const projectDir = getProjectDir();
  const config = getConfig(projectDir);
  
  // Parse key path (e.g., "specGate.mode")
  const keys = key.split(".");
  let current = config;
  
  for (let i = 0; i < keys.length - 1; i++) {
    if (!current[keys[i]]) current[keys[i]] = {};
    current = current[keys[i]];
  }
  
  // Set value (try to parse as JSON for complex types)
  try {
    current[keys[keys.length - 1]] = JSON.parse(value);
  } catch {
    current[keys[keys.length - 1]] = value;
  }
  
  if (saveConfig(projectDir, config)) {
    console.log(`✅ Set ${key} = ${value}`);
  } else {
    console.error(`❌ Failed to save configuration`);
  }
}

function getConfigValue(key) {
  const projectDir = getProjectDir();
  const config = getConfig(projectDir);
  
  const keys = key.split(".");
  let current = config;
  
  for (const k of keys) {
    if (current && typeof current === "object" && k in current) {
      current = current[k];
    } else {
      console.log(`Key '${key}' not found`);
      return;
    }
  }
  
  console.log(JSON.stringify(current, null, 2));
}

function migrateConfig() {
  const projectDir = getProjectDir();
  console.log("Migrating from legacy configuration files...");
  
  // Clear cache to force reload
  clearCache();
  
  const config = getConfig(projectDir);
  
  if (saveConfig(projectDir, config)) {
    console.log("✅ Migration completed successfully");
    console.log(`   Config saved to: ${join(projectDir, ".specialist", "config.json")}`);
  } else {
    console.error("❌ Migration failed");
  }
}

function validateConfig() {
  const projectDir = getProjectDir();
  const config = getConfig(projectDir);
  
  console.log("Validating configuration...");
  
  // Basic validation
  const errors = [];
  
  if (!config.version) errors.push("Missing version");
  if (!config.profile) errors.push("Missing profile");
  
  if (config.specGate && config.specGate.mode && 
      !["soft", "hard", "fast", "off"].includes(config.specGate.mode)) {
    errors.push(`Invalid specGate.mode: ${config.specGate.mode}`);
  }
  
  if (errors.length > 0) {
    console.log("❌ Configuration errors:");
    errors.forEach(e => console.log(`  - ${e}`));
    return false;
  }
  
  console.log("✅ Configuration is valid");
  return true;
}

// Main command dispatcher
switch (command) {
  case "init":
    const profile = args[1] || "standard";
    if (!PROFILES[profile]) {
      console.error(`❌ Unknown profile: ${profile}`);
      console.error(`Available profiles: ${Object.keys(PROFILES).join(', ')}`);
      process.exit(1);
    }
    initConfig(getProjectDir(), profile);
    break;
  
  case "show":
    showConfig();
    break;
  
  case "set":
    if (args.length < 3) {
      console.error("Usage: set <key> <value>");
      process.exit(1);
    }
    setConfigValue(args[1], args[2]);
    break;
  
  case "get":
    if (args.length < 2) {
      console.error("Usage: get <key>");
      process.exit(1);
    }
    getConfigValue(args[1]);
    break;
  
  case "migrate":
    migrateConfig();
    break;
  
  case "list-profiles":
    printProfiles();
    break;
  
  case "validate":
    validateConfig();
    break;
  
  case "clear-cache":
    clearCache();
    console.log("✅ Cache cleared");
    break;
  
  default:
    printUsage();
}
