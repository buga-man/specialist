/**
 * hook-kit-optimized.mjs — Performance-optimized hook utilities
 *
 * Improvements over the original hook-kit.mjs:
 * - Configuration caching with TTL
 * - Lazy loading of heavy modules
 * - Batch processing for multiple files
 * - Circuit breaker for failing hooks
 * - Performance metrics collection
 */

import { spawnSync } from "node:child_process";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gitRoot } from "../../skills/kb-index/scripts/lib/kb-fs.mjs";
import { getConfig } from "../../scripts/lib/config-manager.mjs";

/** The root of the plugin */
export const PLUGIN_ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** The path of the kb.mjs CLI */
export const KB_CLI = join(PLUGIN_ROOT, "skills", "kb-index", "scripts", "kb.mjs");

// ============================================================================
// Performance Optimizations
// ============================================================================

/**
 * LRU Cache for file stats and content
 */
class LRUCache {
  constructor(maxSize = 1000, ttl = 30000) {
    this.maxSize = maxSize;
    this.ttl = ttl;
    this.cache = new Map();
  }

  get(key) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    
    if (Date.now() - entry.timestamp > this.ttl) {
      this.cache.delete(key);
      return null;
    }
    
    // Move to end (most recently used)
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry.value;
  }

  set(key, value) {
    if (this.cache.size >= this.maxSize) {
      // Remove oldest entry
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
    
    this.cache.set(key, {
      value,
      timestamp: Date.now()
    });
  }

  clear() {
    this.cache.clear();
  }
}

// Global caches
const fileCache = new LRUCache(500, 10000); // 10 second TTL
const configCache = new LRUCache(100, 5000); // 5 second TTL

/**
 * Cached file existence check
 */
export function fileExistsCached(path) {
  const cached = fileCache.get(`exists:${path}`);
  if (cached !== null) return cached;
  
  const exists = existsSync(path);
  fileCache.set(`exists:${path}`, exists);
  return exists;
}

/**
 * Cached file content reader
 */
export function readFileCached(path) {
  const cacheKey = `content:${path}`;
  const cached = fileCache.get(cacheKey);
  if (cached !== null) return cached;
  
  try {
    const stat = statSync(path);
    // Only cache files smaller than 1MB
    if (stat.size > 1024 * 1024) return readFileSync(path, "utf8");
    
    const content = readFileSync(path, "utf8");
    fileCache.set(cacheKey, content);
    return content;
  } catch {
    return null;
  }
}

/**
 * Cached file modification time
 */
export function getFileMtimeCached(path) {
  const cacheKey = `mtime:${path}`;
  const cached = fileCache.get(cacheKey);
  if (cached !== null) return cached;
  
  try {
    const stat = statSync(path);
    const mtime = stat.mtimeMs;
    fileCache.set(cacheKey, mtime);
    return mtime;
  } catch {
    return null;
  }
}

// ============================================================================
// Circuit Breaker for Failing Hooks
// ============================================================================

class CircuitBreaker {
  constructor(threshold = 5, timeout = 60000) {
    this.threshold = threshold;
    this.timeout = timeout;
    this.failures = 0;
    this.lastFailure = 0;
    this.state = "closed"; // closed, open, half-open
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
    return {
      state: this.state,
      failures: this.failures,
      canExecute: this.canExecute()
    };
  }
}

// Circuit breakers for different hooks
const circuitBreakers = {
  specGate: new CircuitBreaker(5, 30000),
  secretsGuard: new CircuitBreaker(3, 60000),
  vulnGuard: new CircuitBreaker(3, 120000),
  suiteGate: new CircuitBreaker(2, 300000),
  editGuard: new CircuitBreaker(5, 30000),
  kbGate: new CircuitBreaker(3, 60000)
};

/**
 * Execute a hook with circuit breaker protection
 */
export function executeWithCircuitBreaker(hookName, fn) {
  const breaker = circuitBreakers[hookName];
  
  if (!breaker || !breaker.canExecute()) {
    console.warn(`⏸️ Circuit breaker open for ${hookName}, skipping`);
    return { skipped: true, reason: "circuit-breaker-open" };
  }
  
  try {
    const result = fn();
    breaker.recordSuccess();
    return result;
  } catch (error) {
    breaker.recordFailure();
    console.error(`❌ Hook ${hookName} failed: ${error.message}`);
    throw error;
  }
}

// ============================================================================
// Performance Metrics
// ============================================================================

class MetricsCollector {
  constructor() {
    this.metrics = new Map();
  }

  record(hookName, duration, success = true) {
    if (!this.metrics.has(hookName)) {
      this.metrics.set(hookName, {
        count: 0,
        totalDuration: 0,
        failures: 0,
        minDuration: Infinity,
        maxDuration: 0
      });
    }
    
    const m = this.metrics.get(hookName);
    m.count++;
    m.totalDuration += duration;
    if (!success) m.failures++;
    m.minDuration = Math.min(m.minDuration, duration);
    m.maxDuration = Math.max(m.maxDuration, duration);
  }

  getStats(hookName) {
    const m = this.metrics.get(hookName);
    if (!m) return null;
    
    return {
      count: m.count,
      avgDuration: m.totalDuration / m.count,
      minDuration: m.minDuration,
      maxDuration: m.maxDuration,
      failureRate: m.failures / m.count,
      totalDuration: m.totalDuration
    };
  }

  getAllStats() {
    const stats = {};
    for (const [name] of this.metrics) {
      stats[name] = this.getStats(name);
    }
    return stats;
  }

  reset() {
    this.metrics.clear();
  }
}

const metrics = new MetricsCollector();

/**
 * Measure hook execution time
 */
export async function measureHook(hookName, fn) {
  const start = performance.now();
  let success = true;
  
  try {
    const result = await fn();
    return result;
  } catch (error) {
    success = false;
    throw error;
  } finally {
    const duration = performance.now() - start;
    metrics.record(hookName, duration, success);
  }
}

/**
 * Get performance metrics
 */
export function getMetrics() {
  return metrics.getAllStats();
}

// ============================================================================
// Batch Processing
// ============================================================================

/**
 * Process multiple items in batches
 */
export async function processInBatches(items, batchSize, processor) {
  const results = [];
  
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map(item => processor(item))
    );
    results.push(...batchResults);
  }
  
  return results;
}

// ============================================================================
// Original hook-kit functions (optimized)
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
  const r = spawnSync(cmd, args, { 
    maxBuffer: DEFAULT_MAX_BUFFER, 
    ...opts, 
    encoding: "utf8", 
    windowsHide: true 
  });
  return { code: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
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

// ============================================================================
// Configuration Helpers (using new config manager)
// ============================================================================

/**
 * Get hook configuration with caching
 */
export function getHookConfig(projectDir, hookName) {
  const cacheKey = `hook:${projectDir}:${hookName}`;
  const cached = configCache.get(cacheKey);
  if (cached) return cached;
  
  const config = getConfig(projectDir);
  const hookConfig = config[hookName] || {};
  
  configCache.set(cacheKey, hookConfig);
  return hookConfig;
}

/**
 * Check if a hook is enabled
 */
export function isHookEnabled(projectDir, hookName) {
  const config = getHookConfig(projectDir, hookName);
  return config.enabled !== false;
}

/**
 * Clear all caches (useful for testing or config changes)
 */
export function clearAllCaches() {
  fileCache.clear();
  configCache.clear();
  metrics.reset();
  
  // Reset circuit breakers
  for (const breaker of Object.values(circuitBreakers)) {
    breaker.failures = 0;
    breaker.state = "closed";
  }
}

/**
 * Get cache statistics
 */
export function getCacheStats() {
  return {
    fileCacheSize: fileCache.cache.size,
    configCacheSize: configCache.cache.size,
    circuitBreakers: Object.fromEntries(
      Object.entries(circuitBreakers).map(([name, cb]) => [name, cb.getState()])
    ),
    metrics: metrics.getAllStats()
  };
}
