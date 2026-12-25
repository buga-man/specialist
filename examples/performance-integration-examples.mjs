/**
 * examples/performance-integration-examples.mjs
 *
 * Примеры интеграции оптимизаций производительности в существующий код.
 * Эти примеры показывают, как безопасно применить оптимизации.
 */

// ============================================================================
// Пример 1: Кэширование чтения файлов в spec-core.mjs
// ============================================================================

/**
 * ДО:
 * ```javascript
 * import { readFileSync, existsSync } from "node:fs";
 *
 * export function readPlan(projectDir) {
 *   const planPath = join(projectDir, "docs", "plans", "current.md");
 *   if (!existsSync(planPath)) return null;
 *   return readFileSync(planPath, "utf8");
 * }
 * ```
 *
 * ПОСЛЕ:
 */
import { readFileCached, fileExistsCached } from "../hooks/lib/performance-optimizer.mjs";
import { join } from "node:path";

export function readPlanOptimized(projectDir) {
  const planPath = join(projectDir, "docs", "plans", "current.md");
  if (!fileExistsCached(planPath)) return null;
  return readFileCached(planPath); // Кэшировано!
}

// ============================================================================
// Пример 2: Memoization для дорогих вычислений
// ============================================================================

/**
 * ДО:
 * ```javascript
 * function calculateFileHash(content) {
 *   return crypto.createHash("md5").update(content).digest("hex");
 * }
 * ```
 *
 * ПОСЛЕ:
 */
import { memoize } from "../hooks/lib/performance-optimizer.mjs";
import { createHash } from "node:crypto";

export const calculateFileHash = memoize((content) => {
  return createHash("md5").update(content).digest("hex");
}, 1000, 30000); // Кэш на 1000 entries, TTL 30 сек

// ============================================================================
// Пример 3: Асинхронные git операции
// ============================================================================

/**
 * ДО:
 * ```javascript
 * import { spawnSync } from "node:child_process";
 *
 * function getGitDiff() {
 *   const result = spawnSync("git", ["diff", "--cached"]);
 *   return result.stdout.toString();
 * }
 * ```
 *
 * ПОСЛЕ:
 */
import { runAsync } from "../hooks/lib/performance-optimizer.mjs";

export async function getGitDiffAsync() {
  const result = await runAsync("git", ["diff", "--cached"]);
  return result.stdout;
}

// ============================================================================
// Пример 4: Lazy loading тяжелых модулей
// ============================================================================

/**
 * ДО:
 * ```javascript
 * import { scanFile } from "./vuln-core.mjs"; // Загружается всегда
 * ```
 *
 * ПОСЛЕ:
 */
import { lazyLoaders } from "../hooks/lib/performance-optimizer.mjs";

export async function scanWithSemgrep(filePath) {
  // Загружается только при первом вызове
  const scanFile = await lazyLoaders.semgrep();
  return await scanFile(filePath);
}

// ============================================================================
// Пример 5: Batch processing для множества файлов
// ============================================================================

/**
 * ДО:
 * ```javascript
 * for (const file of files) {
 *   await processFile(file);
 * }
 * ```
 *
 * ПОСЛЕ:
 */
import { batchProcess } from "../hooks/lib/performance-optimizer.mjs";

export async function processFilesOptimized(files) {
  return await batchProcess(
    files,
    10,        // batch size
    async (file) => await processFile(file),
    3          // concurrency
  );
}

async function processFile(file) {
  // Ваша логика обработки файла
  return { file, processed: true };
}

// ============================================================================
// Пример 6: Мониторинг производительности в hooks
// ============================================================================

/**
 * ДО:
 * ```javascript
 * pi.on("tool_call", async (event) => {
 *   // hook logic
 * });
 * ```
 *
 * ПОСЛЕ:
 */
import { measureAsync } from "../hooks/lib/performance-optimizer.mjs";

export function createMonitoredHook(pi) {
  pi.on("tool_call", async (event, ctx) => {
    return await measureAsync("myHook.tool_call", async () => {
      // Ваша hook логика здесь
      return { block: false };
    });
  });
}

// ============================================================================
// Пример 7: Parallel execution hooks
// ============================================================================

/**
 * ДО:
 * ```javascript
 * await hook1.execute(payload);
 * await hook2.execute(payload);
 * await hook3.execute(payload);
 * ```
 *
 * ПОСЛЕ:
 */
import { executeHooksParallel } from "../hooks/lib/performance-optimizer.mjs";

export async function executeAllHooks(payload) {
  const hooks = [
    { name: "specGate", execute: async (p) => ({ allowed: true }) },
    { name: "secretsGuard", execute: async (p) => ({ allowed: true }) },
    { name: "configGuard", execute: async (p) => ({ allowed: true }) }
  ];
  
  return await executeHooksParallel(hooks, payload);
}

// ============================================================================
// Пример 8: Connection Pooling для внешних инструментов
// ============================================================================

/**
 * Использованиеconnection pool для semgrep
 */
import { toolPools } from "../hooks/lib/performance-optimizer.mjs";

export async function scanWithPool(filePath) {
  return await toolPools.semgrep.execute(async (connection) => {
    // Используйте connection для сканирования
    return { file: filePath, vulnerabilities: [] };
  });
}

// ============================================================================
// Экспорт всех примеров
// ============================================================================

export {
  readPlanOptimized,
  calculateFileHash,
  getGitDiffAsync,
  scanWithSemgrep,
  processFilesOptimized,
  createMonitoredHook,
  executeAllHooks,
  scanWithPool
};
