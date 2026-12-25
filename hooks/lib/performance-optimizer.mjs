/**
 * performance-optimizer.mjs — Comprehensive performance optimization suite
 *
 * Implements all performance improvements:
 * 1. Async/await instead of spawnSync
 * 2. Parallel hook execution
 * 3. Multi-level caching strategy
 * 4. Lazy loading for heavy modules
 * 5. Batch processing
 * 6. Connection pooling
 * 7. Memoization
 * 8. Compression for cache
 * 9. Performance monitoring
 */

import { spawn } from "node:child_process";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";

// ============================================================================
// 1. Async Process Runner (replaces spawnSync)
// ============================================================================

/**
 * Async process runner - non-blocking alternative to spawnSync
 */
export function runAsync(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      ...opts,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true
    });
    
    let stdout = "";
    let stderr = "";
    
    child.stdout.on("data", (data) => {
      stdout += data.toString();
    });
    
    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });
    
    child.on("close", (code) => {
      resolve({
        code,
        stdout: stdout || "",
        stderr: stderr || ""
      });
    });
    
    child.on("error", (error) => {
      reject(error);
    });
    
    // Timeout handling
    if (opts.timeout) {
      setTimeout(() => {
        child.kill();
        reject(new Error(`Process timed out after ${opts.timeout}ms`));
      }, opts.timeout);
    }
  });
}

/**
 * Async shell command runner
 */
export function runShellAsync(commandLine, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(String(commandLine), {
      ...opts,
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true
    });
    
    let stdout = "";
    let stderr = "";
    
    child.stdout.on("data", (data) => {
      stdout += data.toString();
    });
    
    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });
    
    child.on("close", (code) => {
      resolve({
        code,
        stdout: stdout || "",
        stderr: stderr || ""
      });
    });
    
    child.on("error", (error) => {
      reject(error);
    });
  });
}

// ============================================================================
// 2. Multi-Level Cache with Compression
// ============================================================================

/**
 * Multi-level cache: L1 (fast, small), L2 (medium), L3 (large, compressed)
 */
class MultiLevelCache {
  constructor() {
    this.L1 = new Map(); // Fast, small, 1000 entries max
    this.L2 = new Map(); // Medium, 10000 entries max
    this.L3 = new Map(); // Large, compressed
    
    this.L1_MAX = 1000;
    this.L2_MAX = 10000;
    this.L3_MAX = 50000;
    
    this.L1_TTL = 1000;   // 1 second
    this.L2_TTL = 30000;  // 30 seconds
    this.L3_TTL = 300000; // 5 minutes
  }

  set(key, value, level = "auto") {
    const compressed = this.shouldCompress(value);
    const entry = {
      value: compressed ? gzipSync(value) : value,
      compressed,
      timestamp: Date.now()
    };
    
    if (level === "auto") {
      // Auto-select level based on size
      const size = JSON.stringify(value).length;
      if (size < 1024) {
        this.setL1(key, entry);
      } else if (size < 10240) {
        this.setL2(key, entry);
      } else {
        this.setL3(key, entry);
      }
    } else if (level === "L1") {
      this.setL1(key, entry);
    } else if (level === "L2") {
      this.setL2(key, entry);
    } else {
      this.setL3(key, entry);
    }
  }

  setL1(key, entry) {
    if (this.L1.size >= this.L1_MAX) {
      const firstKey = this.L1.keys().next().value;
      this.L1.delete(firstKey);
    }
    this.L1.set(key, entry);
  }

  setL2(key, entry) {
    if (this.L2.size >= this.L2_MAX) {
      const firstKey = this.L2.keys().next().value;
      this.L2.delete(firstKey);
    }
    this.L2.set(key, entry);
  }

  setL3(key, entry) {
    if (this.L3.size >= this.L3_MAX) {
      const firstKey = this.L3.keys().next().value;
      this.L3.delete(firstKey);
    }
    this.L3.set(key, entry);
  }

  get(key) {
    // Try L1 first
    let entry = this.getFromLevel(this.L1, key, this.L1_TTL);
    if (entry) {
      // Promote to L1 if found in L2/L3
      this.L1.set(key, entry);
      return this.decode(entry);
    }
    
    // Try L2
    entry = this.getFromLevel(this.L2, key, this.L2_TTL);
    if (entry) {
      this.L1.set(key, entry);
      return this.decode(entry);
    }
    
    // Try L3
    entry = this.getFromLevel(this.L3, key, this.L3_TTL);
    if (entry) {
      this.L2.set(key, entry);
      return this.decode(entry);
    }
    
    return null;
  }

  getFromLevel(level, key, ttl) {
    const entry = level.get(key);
    if (!entry) return null;
    
    if (Date.now() - entry.timestamp > ttl) {
      level.delete(key);
      return null;
    }
    
    // Move to end (LRU)
    level.delete(key);
    level.set(key, entry);
    return entry;
  }

  decode(entry) {
    if (entry.compressed) {
      return gunzipSync(entry.value).toString();
    }
    return entry.value;
  }

  shouldCompress(value) {
    const str = typeof value === "string" ? value : JSON.stringify(value);
    return str.length > 1024; // Compress if > 1KB
  }

  clear() {
    this.L1.clear();
    this.L2.clear();
    this.L3.clear();
  }

  getStats() {
    return {
      L1: { size: this.L1.size, max: this.L1_MAX },
      L2: { size: this.L2.size, max: this.L2_MAX },
      L3: { size: this.L3.size, max: this.L3_MAX }
    };
  }
}

const globalCache = new MultiLevelCache();

// ============================================================================
// 3. Memoization
// ============================================================================

/**
 * Memoize a function with LRU cache
 */
export function memoize(fn, maxSize = 1000, ttl = 30000) {
  const cache = new Map();
  
  return (...args) => {
    const key = createHash("md5").update(JSON.stringify(args)).digest("hex");
    
    const cached = cache.get(key);
    if (cached && (Date.now() - cached.timestamp) < ttl) {
      // Move to end (LRU)
      cache.delete(key);
      cache.set(key, cached);
      return cached.value;
    }
    
    const result = fn(...args);
    
    if (cache.size >= maxSize) {
      const firstKey = cache.keys().next().value;
      cache.delete(firstKey);
    }
    
    cache.set(key, { value: result, timestamp: Date.now() });
    return result;
  };
}

// ============================================================================
// 4. Lazy Loading
// ============================================================================

/**
 * Lazy load a module only when needed
 */
export function lazyLoad(modulePath, exportName = "default") {
  let module = null;
  let loading = null;
  
  return async () => {
    if (module) return module[exportName];
    
    if (!loading) {
      loading = import(modulePath).then(m => {
        module = m;
        return m[exportName];
      });
    }
    
    return loading;
  };
}

// Pre-defined lazy loaders for heavy modules
const lazyLoaders = {
  semgrep: lazyLoad("./vuln-core.mjs", "scanFile"),
  formatter: lazyLoad("./format-core.mjs", "formatFile"),
  linter: lazyLoad("./lint-core.mjs", "lintFile"),
  specCore: lazyLoad("./spec-core.mjs", "decide"),
  secretsCore: lazyLoad("./secrets-core.mjs", "checkGitCommand")
};

export { lazyLoaders };

// ============================================================================
// 5. Batch Processing
// ============================================================================

/**
 * Process items in batches with concurrency control
 */
export async function batchProcess(items, batchSize, processor, concurrency = 3) {
  const results = [];
  const batches = [];
  
  // Create batches
  for (let i = 0; i < items.length; i += batchSize) {
    batches.push(items.slice(i, i + batchSize));
  }
  
  // Process batches with concurrency limit
  for (let i = 0; i < batches.length; i += concurrency) {
    const batchGroup = batches.slice(i, i + concurrency);
    const groupResults = await Promise.all(
      batchGroup.map(batch => 
        Promise.all(batch.map(item => processor(item)))
      )
    );
    results.push(...groupResults.flat());
  }
  
  return results;
}

// ============================================================================
// 6. Connection Pooling
// ============================================================================

/**
 * Connection pool for external tools
 */
/**
 * A fixed-size pool. A released connection goes back to the pool and the most
 * recently released one is handed out first (LIFO); `active` counts the live
 * connections, so the cap is on created connections, not on checked-out ones.
 */
class ConnectionPool {
  constructor(createConnection, maxConnections = 5) {
    this.createConnection = createConnection;
    this.maxConnections = maxConnections;
    this.pool = [];
    this.active = 0;
    this.waitQueue = [];
  }

  async acquire() {
    if (this.pool.length > 0) {
      return this.pool.pop();
    }
    
    if (this.active < this.maxConnections) {
      this.active++;
      const connection = await this.createConnection();
      return connection;
    }
    
    // Wait for available connection
    return new Promise((resolve) => {
      this.waitQueue.push(resolve);
    });
  }

  release(connection) {
    if (this.waitQueue.length > 0) {
      const resolve = this.waitQueue.shift();
      resolve(connection);
    } else if (this.pool.length < this.maxConnections) {
      this.pool.push(connection);
    } else {
      // Close excess connection
      if (connection.close) connection.close();
      this.active--;
    }
  }

  async execute(fn) {
    const connection = await this.acquire();
    try {
      return await fn(connection);
    } finally {
      this.release(connection);
    }
  }
}

// Tool-specific connection pools
const toolPools = {
  semgrep: new ConnectionPool(async () => {
    // Simulate semgrep connection
    return { type: "semgrep", active: true };
  }, 3),
  formatter: new ConnectionPool(async () => {
    return { type: "formatter", active: true };
  }, 5)
};

export { toolPools };

// ============================================================================
// 7. Parallel Hook Execution
// ============================================================================

/**
 * Execute multiple hooks in parallel
 */
export async function executeHooksParallel(hooks, payload) {
  const results = await Promise.allSettled(
    hooks.map(hook => hook.execute(payload))
  );
  
  return results.map((result, index) => ({
    hook: hooks[index].name,
    status: result.status,
    value: result.status === "fulfilled" ? result.value : undefined,
    error: result.status === "rejected" ? result.reason : undefined
  }));
}

// ============================================================================
// 8. Performance Monitoring
// ============================================================================

/**
 * Performance monitor with detailed metrics
 */
class PerformanceMonitor {
  constructor() {
    this.metrics = new Map();
    this.startTime = Date.now();
  }

  start(operation) {
    return {
      operation,
      startTime: performance.now(),
      end: (success = true, metadata = {}) => {
        const duration = performance.now() - this.metrics.get(operation)?.startTime || 0;
        this.record(operation, duration, success, metadata);
      }
    };
  }

  record(operation, duration, success = true, metadata = {}) {
    if (!this.metrics.has(operation)) {
      this.metrics.set(operation, {
        count: 0,
        totalDuration: 0,
        failures: 0,
        minDuration: Infinity,
        maxDuration: 0,
        history: []
      });
    }
    
    const m = this.metrics.get(operation);
    m.count++;
    m.totalDuration += duration;
    if (!success) m.failures++;
    m.minDuration = Math.min(m.minDuration, duration);
    m.maxDuration = Math.max(m.maxDuration, duration);
    m.history.push({ duration, success, timestamp: Date.now(), metadata });
    
    // Keep only last 100 entries
    if (m.history.length > 100) {
      m.history = m.history.slice(-100);
    }
  }

  getStats(operation) {
    const m = this.metrics.get(operation);
    if (!m) return null;
    
    return {
      count: m.count,
      avgDuration: m.totalDuration / m.count,
      minDuration: m.minDuration,
      maxDuration: m.maxDuration,
      failureRate: m.failures / m.count,
      totalDuration: m.totalDuration,
      recentHistory: m.history.slice(-10)
    };
  }

  getAllStats() {
    const stats = {};
    for (const [operation] of this.metrics) {
      stats[operation] = this.getStats(operation);
    }
    return {
      uptime: Date.now() - this.startTime,
      operations: stats,
      cache: globalCache.getStats()
    };
  }

  reset() {
    this.metrics.clear();
    this.startTime = Date.now();
  }
}

const monitor = new PerformanceMonitor();

/**
 * Measure async operation
 */
export async function measureAsync(operation, fn) {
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
    monitor.record(operation, duration, success);
  }
}

export { monitor };

// ============================================================================
// 9. Smart File Operations with Caching
// ============================================================================

/**
 * Cached file reader with compression
 */
export function readFileCached(path) {
  const cacheKey = `file:${path}`;
  const cached = globalCache.get(cacheKey);
  if (cached !== null) return cached;
  
  try {
    const stat = statSync(path);
    // Don't cache very large files
    if (stat.size > 5 * 1024 * 1024) { // 5MB
      return readFileSync(path, "utf8");
    }
    
    const content = readFileSync(path, "utf8");
    globalCache.set(cacheKey, content);
    return content;
  } catch {
    return null;
  }
}

/**
 * Cached file existence check
 */
export function fileExistsCached(path) {
  const cacheKey = `exists:${path}`;
  const cached = globalCache.get(cacheKey);
  if (cached !== null) return cached;
  
  const exists = existsSync(path);
  globalCache.set(cacheKey, exists, "L1"); // Fast level for existence checks
  return exists;
}

/**
 * Cached file stat
 */
export function statCached(path) {
  const cacheKey = `stat:${path}`;
  const cached = globalCache.get(cacheKey);
  if (cached !== null) return cached;
  
  try {
    const stat = statSync(path);
    const result = {
      size: stat.size,
      mtime: stat.mtimeMs,
      isFile: stat.isFile(),
      isDirectory: stat.isDirectory()
    };
    globalCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}

// ============================================================================
// 10. Export Everything
// ============================================================================

export {
  globalCache,
  MultiLevelCache,
  ConnectionPool,
  PerformanceMonitor
};

/**
 * Get comprehensive performance report
 */
export function getPerformanceReport() {
  return {
    monitor: monitor.getAllStats(),
    cache: globalCache.getStats(),
    timestamp: new Date().toISOString()
  };
}

/**
 * Clear all caches and reset monitor
 */
export function resetPerformance() {
  globalCache.clear();
  monitor.reset();
}
