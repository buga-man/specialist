/**
 * performance-monitor.ts — pi extension for automatic performance monitoring
 *
 * Automatically monitors performance of all specialist hooks and extensions
 * when the specialist plugin is installed. No configuration required.
 *
 * Features:
 * - Monitors all tool calls and results
 * - Tracks hook execution times
 * - Collects cache statistics with progress bars
 * - Provides beautiful performance reports
 * - Zero configuration needed
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { measureAsync, getPerformanceReport, globalCache, monitor } from "../hooks/lib/performance-optimizer.mjs";

// Track active operations
const activeOperations = new Map<string, number>();

export default function (pi: ExtensionAPI) {
  // No console.log here: extension stdout lands in the agent's output stream and
  // shows up in the input area of the UI. Reports go through pi.sendMessage (/perf).

  // Monitor tool calls
  pi.on("tool_call", async (event, ctx) => {
    const operationId = `tool_call.${event.toolName || "unknown"}`;
    const startTime = performance.now();
    activeOperations.set(operationId, startTime);
    
    return undefined; // Continue with original handler
  });
  
  // Monitor tool results
  pi.on("tool_result", async (event, ctx) => {
    const operationId = `tool_result.${event.toolName || "unknown"}`;
    const startTime = activeOperations.get(operationId) || performance.now();
    const duration = performance.now() - startTime;
    
    // Record the metric
    monitor.record(operationId, duration, !event.isError, {
      toolName: event.toolName,
      isError: event.isError
    });
    
    activeOperations.delete(operationId);
    
    return undefined;
  });
  
  // Monitor agent turns
  pi.on("agent_turn", async (event, ctx) => {
    return await measureAsync("agent_turn", async () => {
      return undefined;
    });
  });
  
  // Monitor session events — silent by design: a lifecycle print would land in
  // the UI's input stream. The /perf command is the reporting surface.
  pi.on("session_start", async (event, ctx) => {
    monitor.record("session.start", 0, true);
  });
  
  // Provide a command to get performance report
  pi.on("command", async (event, ctx) => {
    if (event.command === "/perf" || event.command === "/performance") {
      const report = getPerformanceReport();
      
      await pi.sendMessage({
        customType: "performance-report",
        content: formatReport(report),
        display: true
      });
    }
  });
}

/**
 * Create a progress bar
 */
function createProgressBar(percentage: number, width: number = 20): string {
  const filled = Math.round((percentage / 100) * width);
  const empty = width - filled;
  const bar = "█".repeat(filled) + "░".repeat(empty);
  const color = percentage > 80 ? "🔴" : percentage > 50 ? "🟡" : "🟢";
  return `${color} ${bar} ${percentage.toFixed(1)}%`;
}

/**
 * Format performance report for display with progress bars
 */
function formatReport(report: any): string {
  const lines: string[] = [];
  
  lines.push("📊 PERFORMANCE REPORT");
  lines.push("=".repeat(50));
  lines.push(`⏱️  Uptime: ${formatDuration(report.monitor.uptime)}`);
  lines.push("");
  
  // Cache stats with progress bars
  lines.push("💾 CACHE USAGE:");
  lines.push("-".repeat(50));
  for (const [level, stats] of Object.entries(report.cache)) {
    const percentage = (stats.size / stats.max) * 100;
    const bar = createProgressBar(percentage, 15);
    lines.push(`  ${level.padEnd(4)} ${bar}`);
    lines.push(`       ${stats.size}/${stats.max} entries`);
  }
  lines.push("");
  
  // Operations with visual indicators
  lines.push("⚡ OPERATIONS:");
  lines.push("-".repeat(50));
  const ops = report.monitor.operations;
  if (Object.keys(ops).length === 0) {
    lines.push("  📭 No operations recorded yet");
  } else {
    for (const [name, stats] of Object.entries(ops)) {
      const failureRate = stats.failureRate * 100;
      const statusIcon = failureRate > 10 ? "🔴" : failureRate > 5 ? "🟡" : "🟢";
      
      lines.push(`  ${statusIcon} ${name}:`);
      lines.push(`     Calls: ${stats.count} | Avg: ${stats.avgDuration.toFixed(2)}ms`);
      lines.push(`     Min/Max: ${stats.minDuration.toFixed(2)}ms / ${stats.maxDuration.toFixed(2)}ms`);
      
      // Failure rate progress bar
      const failBar = createProgressBar(failureRate, 10);
      lines.push(`     Failures: ${failBar}`);
      lines.push("");
    }
  }
  
  lines.push("=".repeat(50));
  lines.push("💡 Tip: Use /perf to refresh this report");
  
  return lines.join("\n");
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms.toFixed(0)}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}m`;
}
