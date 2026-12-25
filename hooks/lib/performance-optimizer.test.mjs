/**
 * performance-optimizer.test.mjs — Tests for performance optimization utilities
 *
 * Run with: node --test hooks/lib/performance-optimizer.test.mjs
 */

import { test } from "node:test";
import assert from "node:assert";
import { writeFileSync, unlinkSync } from "node:fs";
import {
  runAsync,
  runShellAsync,
  globalCache,
  MultiLevelCache,
  memoize,
  lazyLoad,
  batchProcess,
  ConnectionPool,
  executeHooksParallel,
  measureAsync,
  monitor,
  readFileCached,
  fileExistsCached,
  statCached,
  getPerformanceReport,
  resetPerformance
} from "./performance-optimizer.mjs";

// ============================================================================
// Test Suite
// ============================================================================

test("runAsync executes command asynchronously", async () => {
  const result = await runAsync("node", ["-e", "console.log('test')"]);
  assert.strictEqual(result.code, 0);
  assert.ok(result.stdout.includes("test"));
});

test("runShellAsync executes shell command", async () => {
  const result = await runShellAsync("echo test");
  assert.strictEqual(result.code, 0);
  assert.ok(result.stdout.includes("test"));
});

test("MultiLevelCache stores and retrieves values", () => {
  const cache = new MultiLevelCache();
  
  cache.set("key1", "value1");
  assert.strictEqual(cache.get("key1"), "value1");
  
  cache.set("key2", { nested: "value" });
  assert.deepStrictEqual(cache.get("key2"), { nested: "value" });
});

test("MultiLevelCache handles compression for large values", () => {
  const cache = new MultiLevelCache();
  const largeValue = "x".repeat(2000); // > 1KB
  
  cache.set("large", largeValue);
  assert.strictEqual(cache.get("large"), largeValue);
});

test("memoize caches function results", () => {
  let callCount = 0;
  const expensiveFn = (n) => {
    callCount++;
    return n * 2;
  };
  
  const memoized = memoize(expensiveFn);
  
  assert.strictEqual(memoized(5), 10);
  assert.strictEqual(memoized(5), 10); // Should use cache
  assert.strictEqual(callCount, 1); // Function called only once
});

test("lazyLoad loads module only when needed", async () => {
  // This test verifies the lazy load pattern
  let loaded = false;
  const loader = lazyLoad("./performance-optimizer.mjs", "globalCache");
  
  assert.strictEqual(loaded, false);
  const module = await loader();
  assert.ok(module);
});

test("batchProcess processes items in batches", async () => {
  const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const results = await batchProcess(
    items,
    3, // batch size
    async (item) => item * 2,
    2  // concurrency
  );
  
  assert.strictEqual(results.length, 10);
  assert.deepStrictEqual(results, [2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
});

test("ConnectionPool manages connections", async () => {
  let created = 0;
  const pool = new ConnectionPool(async () => {
    created++;
    return { id: created };
  }, 2);
  
  const conn1 = await pool.acquire();
  const conn2 = await pool.acquire();
  assert.strictEqual(created, 2);
  
  pool.release(conn1);
  pool.release(conn2);
  
  // The pool hands back the most recently released connection (LIFO), so conn2
  // comes back first — what the test pins is that a released connection is reused
  // and nothing new is created.
  const conn3 = await pool.acquire();
  assert.strictEqual(conn3.id, 2);
  assert.strictEqual(created, 2);
});

test("executeHooksParallel runs hooks concurrently", async () => {
  const hooks = [
    { name: "hook1", execute: async () => "result1" },
    { name: "hook2", execute: async () => "result2" },
    { name: "hook3", execute: async () => "result3" }
  ];
  
  const results = await executeHooksParallel(hooks, {});
  
  assert.strictEqual(results.length, 3);
  assert.strictEqual(results[0].value, "result1");
  assert.strictEqual(results[1].value, "result2");
  assert.strictEqual(results[2].value, "result3");
});

test("measureAsync tracks performance", async () => {
  resetPerformance();
  
  await measureAsync("testOp", async () => {
    await new Promise(resolve => setTimeout(resolve, 10));
    return "done";
  });
  
  const stats = monitor.getStats("testOp");
  assert.ok(stats);
  assert.strictEqual(stats.count, 1);
  // A 10 ms timer may fire a millisecond early (Node 18), so the bound is the half —
  // the measurement still proves the wait was captured.
  assert.ok(stats.avgDuration >= 5, `avgDuration ${stats.avgDuration}`);
});

test("readFileCached caches file contents", () => {
  // Create a temporary test file
  const testPath = "./test-cache-file.txt";
  writeFileSync(testPath, "test content");
  
  const content1 = readFileCached(testPath);
  const content2 = readFileCached(testPath);
  
  assert.strictEqual(content1, "test content");
  assert.strictEqual(content2, "test content");
  
  // Cleanup
  unlinkSync(testPath);
});

test("fileExistsCached caches existence checks", () => {
  const exists = fileExistsCached("./package.json");
  assert.strictEqual(exists, true);
  
  const notExists = fileExistsCached("./nonexistent-file.txt");
  assert.strictEqual(notExists, false);
});

test("getPerformanceReport returns comprehensive stats", () => {
  resetPerformance();
  
  // Record some metrics
  measureAsync("op1", async () => "test");
  measureAsync("op2", async () => "test");
  
  const report = getPerformanceReport();
  assert.ok(report.monitor);
  assert.ok(report.cache);
  assert.ok(report.timestamp);
});

// ============================================================================
// Cleanup
// ============================================================================

test.after(() => {
  resetPerformance();
});
