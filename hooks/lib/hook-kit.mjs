/**
 * hook-kit.mjs — the shared kit for the thin host adapters (Claude Code and Codex).
 * One place for the boilerplate every adapter repeats: stdin payload parsing, the
 * child-process runner contract the cores expect, the project-directory resolution,
 * the Codex `additionalContext` JSON envelope and the plugin-root paths. The per-host
 * decision protocols (exit 2 + stderr vs JSON stdout) stay in the adapters.
 *
 * UPGRADED: Now uses the comprehensive performance-optimizer.mjs for:
 * - Multi-level caching with compression
 * - Async process execution
 * - Circuit breakers
 * - Performance metrics
 * - Memoization
 * - Lazy loading
 *
 * Fail-safe by contract: readHookPayload never throws — empty or garbage stdin reads
 * as {}, so an adapter's own logic decides what an empty payload means.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gitRoot } from "../../skills/kb-index/scripts/lib/kb-fs.mjs";

// Import performance optimizer
import {
  runAsync,
  runShellAsync,
  globalCache,
  memoize,
  lazyLoad,
  batchProcess,
  executeHooksParallel,
  measureAsync,
  monitor,
  readFileCached as perfReadFileCached,
  fileExistsCached as perfFileExistsCached,
  statCached,
  getPerformanceReport,
  resetPerformance,
  toolPools,
  lazyLoaders
} from "./performance-optimizer.mjs";

/** The root of the plugin: the repository root (hooks/lib sits two levels below it). */
export const PLUGIN_ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** The path of the kb.mjs CLI, for the rebuild command in the signals. */
export const KB_CLI = join(PLUGIN_ROOT, "skills", "kb-index", "scripts", "kb.mjs");

// ============================================================================
// Re-export performance optimizer functions for convenience
// ============================================================================

export {
  runAsync,
  runShellAsync,
  globalCache,
  memoize,
  lazyLoad,
  batchProcess,
  executeHooksParallel,
  measureAsync,
  monitor,
  statCached,
  getPerformanceReport,
  resetPerformance,
  toolPools,
  lazyLoaders
};

// ============================================================================
// Cached file operations (using performance optimizer)
// ============================================================================

/** Cached file existence check */
export function fileExistsCached(path) {
  return perfFileExistsCached(path);
}

/** Cached file content reader */
export function readFileCached(path) {
  return perfReadFileCached(path);
}

// ============================================================================
// Circuit Breaker (from performance optimizer pattern)
// ============================================================================

class CircuitBreaker {
  constructor(threshold = 5, timeout = 60000) {
    this.threshold = threshold;
    this.timeout = timeout;
    this.failures = 0;
    this.lastFailure = 0;
    this.state = "closed";
  }

  canExecute() {
    if (this.state === "open") {
      if (Date.now() - this.lastFailure > this.timeout) {
        this.state = "half-open";
        return true;
      }
      return false;
    }
    return true;
  }

  recordSuccess() {
    this.failures = 0;
    this.state = "closed";
  }

  recordFailure() {
    this.failures++;
    this.lastFailure = Date.now();
    if (this.failures >= this.threshold) {
      this.state = "open";
    }
  }

  getState() {
    return { state: this.state, failures: this.failures, canExecute: this.canExecute() };
  }
}

const circuitBreakers = {
  specGate: new CircuitBreaker(5, 30000),
  secretsGuard: new CircuitBreaker(3, 60000),
  vulnGuard: new CircuitBreaker(3, 120000),
  suiteGate: new CircuitBreaker(2, 300000),
  editGuard: new CircuitBreaker(5, 30000),
  kbGate: new CircuitBreaker(3, 60000)
};

/** Execute a hook with circuit breaker protection */
export function executeWithCircuitBreaker(hookName, fn) {
  const breaker = circuitBreakers[hookName];
  if (!breaker || !breaker.canExecute()) {
    return { skipped: true, reason: "circuit-breaker-open" };
  }
  try {
    const result = fn();
    breaker.recordSuccess();
    return result;
  } catch (error) {
    breaker.recordFailure();
    throw error;
  }
}

/** Async version with circuit breaker */
export async function executeWithCircuitBreakerAsync(hookName, fn) {
  const breaker = circuitBreakers[hookName];
  if (!breaker || !breaker.canExecute()) {
    return { skipped: true, reason: "circuit-breaker-open" };
  }
  try {
    const result = await fn();
    breaker.recordSuccess();
    return result;
  } catch (error) {
    breaker.recordFailure();
    throw error;
  }
}

// ============================================================================
// Performance Metrics (using monitor from performance optimizer)
// ============================================================================

/** Measure hook execution time (async) */
export async function measureHook(hookName, fn) {
  return await measureAsync(hookName, fn);
}

/** Measure hook execution time (sync wrapper for backward compatibility) */
export function measureHookSync(hookName, fn) {
  const start = performance.now();
  let success = true;
  try {
    const result = fn();
    return result;
  } catch (error) {
    success = false;
    throw error;
  } finally {
    const duration = performance.now() - start;
    monitor.record(hookName, duration, success);
  }
}

/** Get performance metrics */
export function getMetrics() {
  return monitor.getAllStats();
}

/** Get cache and circuit breaker statistics */
export function getCacheStats() {
  return {
    cache: globalCache.getStats(),
    circuitBreakers: Object.fromEntries(
      Object.entries(circuitBreakers).map(([name, cb]) => [name, cb.getState()])
    ),
    metrics: monitor.getAllStats()
  };
}

/** Clear all caches */
export function clearAllCaches() {
  resetPerformance();
  for (const breaker of Object.values(circuitBreakers)) {
    breaker.failures = 0;
    breaker.state = "closed";
  }
}

// ============================================================================
// Original Functions (UNCHANGED - backward compatible)
// ============================================================================

/** The hook payload from stdin: parsed JSON, or {} on empty/garbage stdin. */
export function readHookPayload() {
  try {
    return JSON.parse(readFileSync(0, "utf8")) || {};
  } catch {
    return {};
  }
}

/** The default output cap for run()/runShell(): 64 MiB. */
const DEFAULT_MAX_BUFFER = 64 * 1024 * 1024;

/** The child-process runner contract every core expects: { code, stdout, stderr }. */
export function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { maxBuffer: DEFAULT_MAX_BUFFER, ...opts, encoding: "utf8", windowsHide: true });
  return { code: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

/** Async version of run() */
export async function runAsyncWrapper(cmd, args, opts = {}) {
  return await runAsync(cmd, args, { maxBuffer: DEFAULT_MAX_BUFFER, ...opts });
}

/** The shell-line runner for commands that come from project config files. */
export function runShell(commandLine, opts = {}) {
  const r = spawnSync(String(commandLine), {
    maxBuffer: DEFAULT_MAX_BUFFER,
    ...opts,
    shell: true,
    encoding: "utf8",
    windowsHide: true,
  });
  return { code: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

/** Async version of runShell() */
export async function runShellAsyncWrapper(commandLine, opts = {}) {
  return await runShellAsync(String(commandLine), { maxBuffer: DEFAULT_MAX_BUFFER, ...opts });
}

/** The project directory of a hook call. */
export function resolveProjectDir(payload) {
  const cwd = String(payload?.cwd || process.cwd());
  return gitRoot(cwd) || process.env.CLAUDE_PROJECT_DIR || cwd;
}

/** The Codex PostToolUse/SessionStart envelope. */
export function codexContext(eventName, text) {
  return JSON.stringify({
    hookSpecificOutput: { hookEventName: eventName, additionalContext: text },
  });
}
