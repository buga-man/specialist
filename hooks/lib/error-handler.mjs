/**
 * error-handler.mjs — Enhanced error handling and user-friendly messages
 *
 * Provides:
 * - Structured error types
 * - User-friendly error messages
 * - Suggested fixes
 * - Error context and debugging info
 * - Internationalization support (EN/RU)
 */

// ============================================================================
// Error Types
// ============================================================================

export class SpecialistError extends Error {
  constructor(code, message, context = {}, suggestions = []) {
    super(message);
    this.name = "SpecialistError";
    this.code = code;
    this.context = context;
    this.suggestions = suggestions;
    this.timestamp = new Date().toISOString();
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      context: this.context,
      suggestions: this.suggestions,
      timestamp: this.timestamp,
      stack: this.stack
    };
  }
}

export class ConfigError extends SpecialistError {
  constructor(message, context = {}, suggestions = []) {
    super("CONFIG_ERROR", message, context, suggestions);
    this.name = "ConfigError";
  }
}

export class HookError extends SpecialistError {
  constructor(hookName, message, context = {}, suggestions = []) {
    super("HOOK_ERROR", message, { ...context, hookName }, suggestions);
    this.name = "HookError";
  }
}

export class ValidationError extends SpecialistError {
  constructor(message, context = {}, suggestions = []) {
    super("VALIDATION_ERROR", message, context, suggestions);
    this.name = "ValidationError";
  }
}

// ============================================================================
// Error Messages (Internationalized)
// ============================================================================

const MESSAGES = {
  en: {
    CONFIG_NOT_FOUND: {
      message: "Configuration file not found",
      suggestion: "Run 'node scripts/specialist-init.mjs' to initialize"
    },
    CONFIG_INVALID: {
      message: "Configuration file is invalid",
      suggestion: "Run 'node scripts/specialist-config.mjs validate' to check"
    },
    HOOK_FAILED: {
      message: "Hook '{hook}' failed: {reason}",
      suggestion: "Check the hook configuration and try again"
    },
    SPEC_GATE_BLOCKED: {
      message: "Edit blocked: file is outside the plan scope",
      suggestion: "Update the plan's Files list or create a new task"
    },
    SECRETS_DETECTED: {
      message: "Potential secret detected in commit",
      suggestion: "Remove the secret or add an exception to .secrets-allow"
    },
    VULN_DETECTED: {
      message: "Vulnerability detected in staged files",
      suggestion: "Run 'semgrep --config=auto' to see details"
    },
    TESTS_FAILED: {
      message: "Test suite failed",
      suggestion: "Fix failing tests before committing"
    },
    PERMISSION_DENIED: {
      message: "Permission denied for operation '{operation}'",
      suggestion: "Check file permissions and try again"
    }
  },
  ru: {
    CONFIG_NOT_FOUND: {
      message: "Файл конфигурации не найден",
      suggestion: "Запустите 'node scripts/specialist-init.mjs' для инициализации"
    },
    CONFIG_INVALID: {
      message: "Файл конфигурации некорректный",
      suggestion: "Запустите 'node scripts/specialist-config.mjs validate' для проверки"
    },
    HOOK_FAILED: {
      message: "Хук '{hook}' завершился с ошибкой: {reason}",
      suggestion: "Проверьте конфигурацию хука и попробуйте снова"
    },
    SPEC_GATE_BLOCKED: {
      message: "Редактирование заблокировано: файл вне области плана",
      suggestion: "Обновите список Files в плане или создайте новую задачу"
    },
    SECRETS_DETECTED: {
      message: "Обнаружен потенциальный секрет в коммите",
      suggestion: "Удалите секрет или добавьте исключение в .secrets-allow"
    },
    VULN_DETECTED: {
      message: "Обнаружена уязвимость в закомиченных файлах",
      suggestion: "Запустите 'semgrep --config=auto' для деталей"
    },
    TESTS_FAILED: {
      message: "Тесты не прошли",
      suggestion: "Исправьте падающие тесты перед коммитом"
    },
    PERMISSION_DENIED: {
      message: "Доступ запрещен для операции '{operation}'",
      suggestion: "Проверьте права доступа к файлам"
    }
  }
};

// ============================================================================
// Error Handler
// ============================================================================

export class ErrorHandler {
  constructor(locale = "en") {
    this.locale = locale;
  }

  /**
   * Get localized message
   */
  getMessage(code, params = {}) {
    const messages = MESSAGES[this.locale] || MESSAGES.en;
    const template = messages[code] || messages[this.locale === "ru" ? "HOOK_FAILED" : "HOOK_FAILED"];
    
    if (!template) {
      return { message: code, suggestion: "" };
    }
    
    let message = template.message;
    let suggestion = template.suggestion;
    
    // Replace parameters
    for (const [key, value] of Object.entries(params)) {
      message = message.replace(`{${key}}`, value);
      suggestion = suggestion.replace(`{${key}}`, value);
    }
    
    return { message, suggestion };
  }

  /**
   * Handle and format an error
   */
  handle(error, context = {}) {
    if (error instanceof SpecialistError) {
      return this.formatSpecialistError(error, context);
    }
    
    // Generic error
    return {
      type: "error",
      code: "UNKNOWN_ERROR",
      message: error.message || "An unknown error occurred",
      suggestion: "Check the logs for more details",
      context,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Format a SpecialistError
   */
  formatSpecialistError(error, context = {}) {
    const { message, suggestion } = this.getMessage(error.code, {
      ...error.context,
      ...context
    });
    
    return {
      type: "error",
      code: error.code,
      message: message || error.message,
      suggestion: suggestion || error.suggestions[0] || "",
      suggestions: error.suggestions,
      context: { ...error.context, ...context },
      timestamp: error.timestamp
    };
  }

  /**
   * Create a user-friendly error response
   */
  createResponse(error, context = {}) {
    const formatted = this.handle(error, context);
    
    return {
      success: false,
      error: formatted,
      // For hooks: structured output
      hookOutput: {
        decision: "block",
        reason: formatted.message,
        context: formatted
      }
    };
  }
}

// ============================================================================
// Convenience Functions
// ============================================================================

const defaultHandler = new ErrorHandler(
  process.env.SPECIALIST_LOCALE || "en"
);

/**
 * Handle an error with default handler
 */
export function handleError(error, context = {}) {
  return defaultHandler.handle(error, context);
}

/**
 * Create an error response
 */
export function createErrorResponse(error, context = {}) {
  return defaultHandler.createResponse(error, context);
}

/**
 * Wrap a function with error handling
 */
export function withErrorHandling(fn, errorContext = {}) {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (error) {
      const response = handleError(error, errorContext);
      
      // For hook contexts, return structured error
      if (errorContext.hook) {
        return {
          hookSpecificOutput: {
            decision: "block",
            reason: response.error.message,
            error: response.error
          }
        };
      }
      
      throw error;
    }
  };
}

// ============================================================================
// Error Codes Reference
// ============================================================================

export const ERROR_CODES = {
  // Configuration errors
  CONFIG_NOT_FOUND: "Configuration file not found",
  CONFIG_INVALID: "Configuration file is invalid",
  CONFIG_VALIDATION_FAILED: "Configuration validation failed",
  
  // Hook errors
  HOOK_FAILED: "Hook execution failed",
  HOOK_TIMEOUT: "Hook execution timed out",
  HOOK_DISABLED: "Hook is disabled",
  
  // Gate errors
  SPEC_GATE_BLOCKED: "Edit blocked by spec-gate",
  SECRETS_DETECTED: "Secrets detected",
  VULN_DETECTED: "Vulnerabilities detected",
  TESTS_FAILED: "Test suite failed",
  
  // Permission errors
  PERMISSION_DENIED: "Permission denied",
  FILE_NOT_FOUND: "File not found",
  
  // General errors
  UNKNOWN_ERROR: "Unknown error",
  INVALID_ARGUMENT: "Invalid argument"
};

/**
 * Get error code description
 */
export function getErrorDescription(code) {
  return ERROR_CODES[code] || "Unknown error code";
}
