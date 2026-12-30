# Интеграция оптимизаций производительности

Руководство по безопасной интеграции оптимизаций производительности в код плагина.

## 📦 Что доступно

Все оптимизации находятся в [`hooks/lib/performance-optimizer.mjs`](../hooks/lib/performance-optimizer.mjs):

| Утилита | Описание | Использование |
|---------|----------|---------------|
| `runAsync()` | Асинхронное выполнение команд | `await runAsync("npm", ["test"])` |
| `globalCache` | Многоуровневый кэш со сжатием | `globalCache.set("key", value)` |
| `memoize()` | Кэширование результатов функций | `const memoized = memoize(fn)` |
| `lazyLoad()` | Ленивая загрузка модулей | `const mod = await lazyLoad("./module.mjs")` |
| `batchProcess()` | Пакетная обработка | `await batchProcess(items, 10, processor)` |
| `measureAsync()` | Измерение производительности | `await measureAsync("op", async () => {...})` |
| `executeHooksParallel()` | Параллельное выполнение хуков | `await executeHooksParallel(hooks, payload)` |

## 🔧 Как интегрировать

### В core modules (spec-core.mjs, secrets-core.mjs)

```javascript
// Добавьте импорт в начало файла
import { readFileCached, memoize, globalCache } from "./performance-optimizer.mjs";

// Замените readFileSync на readFileCached
const content = readFileCached(filePath);

// Кэшируйте дорогие функции
const expensiveFunction = memoize((arg) => {
  // сложные вычисления
});
```

### В extensions

```typescript
// Добавьте импорт
import { measureAsync } from "../hooks/lib/performance-optimizer.mjs";

// Оберните hook логику
pi.on("tool_call", async (event, ctx) => {
  return await measureAsync("myHook", async () => {
    // ваша логика хука
  });
});
```

### В hooks (Claude Code / Codex)

```javascript
// В hook adapter файлах
import { measureHook, executeWithCircuitBreaker } from "./hook-kit.mjs";

// Оберните проверку
const result = await measureHook("specGate", async () => {
  return await executeWithCircuitBreaker("specGate", async () => {
    // ваша логика
  });
});
```

## 📊 Мониторинг

```bash
# Показать отчет
npm run perf:report

# Watch в реальном времени  
npm run perf:watch

# Сбросить метрики
npm run perf:reset
```

## ⚠️ Важные замечания по безопасности

1. **Не модифицируйте security-critical hooks напрямую** — создайте обертки
2. **Тестируйте изменения** — `npm test` перед коммитом
3. **Постепенная миграция** — один файл за раз
4. **Code review** — обязательно для изменений в hooks

## 📝 Примеры интеграции

### Пример 1: Кэширование чтения файлов

```javascript
// Было
import { readFileSync } from "node:fs";
const content = readFileSync(path, "utf8");

// Стало
import { readFileCached } from "./performance-optimizer.mjs";
const content = readFileCached(path); // С кэшированием!
```

### Пример 2: Асинхронные операции

```javascript
// Было
import { spawnSync } from "node:child_process";
const result = spawnSync("npm", ["test"]);

// Стало
import { runAsync } from "./performance-optimizer.mjs";
const result = await runAsync("npm", ["test"]);
```

### Пример 3: Memoization

```javascript
// Было
function calculateHash(content) {
  return crypto.createHash("md5").update(content).digest("hex");
}

// Стало
import { memoize } from "./performance-optimizer.mjs";
const calculateHash = memoize((content) => {
  return crypto.createHash("md5").update(content).digest("hex");
});
```

## 🎯 Приоритеты интеграции

| Приоритет | Файлы | Причина |
|-----------|-------|---------|
| P0 | config-manager.mjs | Подключён только к CLI (`specialist-config.mjs`, `specialist-init.mjs`); ни один хук его не читает |
| P0 | hook-kit.mjs | Импортирует `performance-optimizer.mjs`, но ни один адаптер не вызывает его API |
| P1 | spec-core.mjs | Кэширование планов |
| P1 | secrets-core.mjs | Async git operations |
| P2 | extensions/*.ts | Мониторинг производительности |
| P3 | Другие hooks | Постепенная миграция |

## 📚 Дополнительные ресурсы

- [Performance Optimizer Source](../hooks/lib/performance-optimizer.mjs)
- [Test Suite](../hooks/lib/performance-optimizer.test.mjs)  
- [Quick Start](./guides/quick-start.md)
- [Improvements](./improvements.md)
