#!/usr/bin/env node
/**
 * performance-monitor.mjs — CLI for performance monitoring with progress bars
 *
 * Usage:
 *   node scripts/performance-monitor.mjs report
 *   node scripts/performance-monitor.mjs reset
 *   node scripts/performance-monitor.mjs watch
 */

import { join } from "node:path";
import {
  getPerformanceReport,
  resetPerformance,
  monitor,
  globalCache
} from "../hooks/lib/performance-optimizer.mjs";

const args = process.argv.slice(2);
const command = args[0] || "report";

/**
 * Create a progress bar
 */
function createProgressBar(percentage, width = 20) {
  const filled = Math.round((percentage / 100) * width);
  const empty = width - filled;
  const bar = "█".repeat(filled) + "░".repeat(empty);
  const color = percentage > 80 ? "🔴" : percentage > 50 ? "🟡" : "🟢";
  return `${color} ${bar} ${percentage.toFixed(1)}%`;
}

function printReport() {
  const report = getPerformanceReport();
  
  console.log("\n" + "=".repeat(60));
  console.log("📊 SPECIALIST PERFORMANCE REPORT");
  console.log("=".repeat(60));
  console.log(`⏱️  Generated: ${report.timestamp}`);
  console.log(`⏱️  Uptime: ${formatDuration(report.monitor.uptime)}`);
  console.log();
  
  // Cache stats with progress bars
  console.log("💾 CACHE USAGE:");
  console.log("-".repeat(60));
  for (const [level, stats] of Object.entries(report.cache)) {
    const percentage = (stats.size / stats.max) * 100;
    const bar = createProgressBar(percentage, 15);
    console.log(`  ${level.padEnd(4)} ${bar}`);
    console.log(`       ${stats.size}/${stats.max} entries`);
  }
  console.log();
  
  // Operations stats with visual indicators
  console.log("⚡ OPERATIONS STATISTICS:");
  console.log("-".repeat(60));
  
  const operations = report.monitor.operations;
  if (Object.keys(operations).length === 0) {
    console.log("  📭 No operations recorded yet");
  } else {
    for (const [name, stats] of Object.entries(operations)) {
      const failureRate = stats.failureRate * 100;
      const statusIcon = failureRate > 10 ? "🔴" : failureRate > 5 ? "🟡" : "🟢";
      
      console.log(`\n  ${statusIcon} ${name}:`);
      console.log(`     Calls: ${stats.count} | Avg: ${stats.avgDuration.toFixed(2)}ms`);
      console.log(`     Min/Max: ${stats.minDuration.toFixed(2)}ms / ${stats.maxDuration.toFixed(2)}ms`);
      
      // Failure rate progress bar
      const failBar = createProgressBar(failureRate, 10);
      console.log(`     Failures: ${failBar}`);
    }
  }
  console.log();
  console.log("=".repeat(60));
  console.log("💡 Tip: Use 'npm run perf:watch' for real-time monitoring");
}

function formatDuration(ms) {
  if (ms < 1000) return `${ms.toFixed(0)}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}m`;
}

function watch() {
  console.log("👀 Watching performance metrics (Ctrl+C to exit)...\n");
  
  setInterval(() => {
    console.clear();
    printReport();
  }, 5000);
}

// Main command dispatcher
switch (command) {
  case "report":
    printReport();
    break;
  
  case "reset":
    resetPerformance();
    console.log("✅ Performance metrics reset");
    break;
  
  case "watch":
    watch();
    break;
  
  case "cache-clear":
    globalCache.clear();
    console.log("✅ Cache cleared");
    break;
  
  default:
    console.log(`
📊 Specialist Performance Monitor

Usage: node scripts/performance-monitor.mjs <command>

Commands:
  report        Show performance report with progress bars (default)
  reset         Reset all metrics
  watch         Watch metrics in real-time (updates every 5s)
  cache-clear   Clear all caches

Examples:
  npm run perf:report
  npm run perf:watch
  npm run perf:reset
    `);
}
