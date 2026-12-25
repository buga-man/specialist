/**
 * config-validator.mjs — Configuration validation with JSON Schema
 *
 * Validates specialist configuration against a schema and provides
 * detailed error messages with suggestions for fixes.
 */

import { ValidationError } from "./error-handler.mjs";

// ============================================================================
// JSON Schema for Specialist Configuration
// ============================================================================

export const CONFIG_SCHEMA = {
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Specialist Plugin Configuration",
  "description": "Configuration schema for the specialist plugin",
  "type": "object",
  "required": ["version", "profile"],
  "properties": {
    "version": {
      "type": "string",
      "pattern": "^\\d+\\.\\d+\\.\\d+$",
      "description": "Configuration schema version"
    },
    "profile": {
      "type": "string",
      "enum": ["simple", "standard", "enterprise"],
      "description": "Configuration profile"
    },
    "specGate": {
      "type": "object",
      "properties": {
        "mode": {
          "type": "string",
          "enum": ["soft", "hard", "fast", "off"],
          "default": "soft",
          "description": "Spec gate mode"
        },
        "role": {
          "type": "string",
          "enum": ["analyst", "architect", "dev", "writer", "qa"],
          "description": "Pinned role for the session"
        }
      },
      "additionalProperties": false
    },
    "secretsGuard": {
      "type": "object",
      "properties": {
        "enabled": {
          "type": "boolean",
          "default": true,
          "description": "Enable secrets guard"
        },
        "allowlist": {
          "type": "array",
          "items": { "type": "string" },
          "default": [],
          "description": "Regex patterns to allow"
        },
        "strict": {
          "type": "boolean",
          "default": false,
          "description": "Strict mode for likely secrets"
        }
      },
      "additionalProperties": false
    },
    "vulnGuard": {
      "type": "object",
      "properties": {
        "enabled": {
          "type": "boolean",
          "default": false,
          "description": "Enable vulnerability guard"
        },
        "mode": {
          "type": "string",
          "enum": ["auto", "always", "off"],
          "default": "auto",
          "description": "Vulnerability scan mode"
        }
      },
      "additionalProperties": false
    },
    "suiteGate": {
      "type": "object",
      "properties": {
        "enabled": {
          "type": "boolean",
          "default": false,
          "description": "Enable test suite gate"
        },
        "command": {
          "type": "string",
          "description": "Test command to run"
        },
        "requirePass": {
          "type": "boolean",
          "default": false,
          "description": "Require tests to pass"
        }
      },
      "additionalProperties": false
    },
    "editGuard": {
      "type": "object",
      "properties": {
        "enabled": {
          "type": "boolean",
          "default": true,
          "description": "Enable edit guard"
        },
        "format": {
          "type": "boolean",
          "default": true,
          "description": "Auto-format after edit"
        },
        "lint": {
          "type": "boolean",
          "default": false,
          "description": "Auto-lint after edit"
        },
        "semgrep": {
          "type": "boolean",
          "default": false,
          "description": "Run semgrep scan"
        }
      },
      "additionalProperties": false
    },
    "kbGate": {
      "type": "object",
      "properties": {
        "enabled": {
          "type": "boolean",
          "default": false,
          "description": "Enable knowledge base gate"
        },
        "strict": {
          "type": "boolean",
          "default": false,
          "description": "Strict index validation"
        }
      },
      "additionalProperties": false
    },
    "productGate": {
      "type": "object",
      "properties": {
        "enabled": {
          "type": "boolean",
          "default": false,
          "description": "Enable product gate"
        }
      },
      "additionalProperties": false
    },
    "mutationGuard": {
      "type": "object",
      "properties": {
        "enabled": {
          "type": "boolean",
          "default": false,
          "description": "Enable mutation guard"
        },
        "blockPush": {
          "type": "boolean",
          "default": false,
          "description": "Block git push"
        },
        "blockRewrite": {
          "type": "boolean",
          "default": false,
          "description": "Block history rewrite"
        }
      },
      "additionalProperties": false
    },
    "skills": {
      "oneOf": [
        { "type": "string", "enum": ["all"] },
        {
          "type": "array",
          "items": { "type": "string" },
          "minItems": 1,
          "uniqueItems": true
        }
      ],
      "default": "all",
      "description": "Enabled skills"
    },
    "audit": {
      "type": "object",
      "properties": {
        "enabled": {
          "type": "boolean",
          "default": false,
          "description": "Enable audit logging"
        },
        "logLevel": {
          "type": "string",
          "enum": ["debug", "info", "warn", "error"],
          "default": "info",
          "description": "Log level"
        }
      },
      "additionalProperties": false
    }
  },
  "additionalProperties": false
};

// ============================================================================
// Validator Implementation
// ============================================================================

/**
 * Simple JSON Schema validator (simplified implementation)
 */
export class ConfigValidator {
  /**
   * Validate configuration against schema
   */
  validate(config) {
    const errors = [];
    
    this.validateObject(config, CONFIG_SCHEMA, "", errors);
    
    if (errors.length > 0) {
      throw new ValidationError(
        `Configuration validation failed with ${errors.length} error(s)`,
        { errors },
        [
          "Run 'node scripts/specialist-config.mjs validate' for details",
          "Check the configuration schema at docs/config-schema.md"
        ]
      );
    }
    
    return true;
  }

  /**
   * Validate an object against a schema node
   */
  validateObject(obj, schema, path, errors) {
    // Type check
    if (schema.type && !this.checkType(obj, schema.type)) {
      errors.push({
        path: path || "root",
        message: `Expected type '${schema.type}', got '${typeof obj}'`,
        value: obj
      });
      return;
    }
    
    // Enum check
    if (schema.enum && !schema.enum.includes(obj)) {
      errors.push({
        path: path || "root",
        message: `Value must be one of: ${schema.enum.join(', ')}`,
        value: obj
      });
    }
    
    // Pattern check
    if (schema.pattern && typeof obj === "string") {
      const regex = new RegExp(schema.pattern);
      if (!regex.test(obj)) {
        errors.push({
          path: path || "root",
          message: `Value does not match pattern: ${schema.pattern}`,
          value: obj
        });
      }
    }
    
    // Object validation
    if (schema.type === "object" && typeof obj === "object" && obj !== null) {
      // Required properties
      if (schema.required) {
        for (const req of schema.required) {
          if (!(req in obj)) {
            errors.push({
              path: path ? `${path}.${req}` : req,
              message: `Required property missing`,
              value: undefined
            });
          }
        }
      }
      
      // Property validation
      if (schema.properties) {
        for (const [key, propSchema] of Object.entries(schema.properties)) {
          if (key in obj) {
            this.validateObject(obj[key], propSchema, path ? `${path}.${key}` : key, errors);
          } else if (propSchema.default !== undefined && schema.required?.includes(key)) {
            // Apply default for required fields
            obj[key] = propSchema.default;
          }
        }
      }
      
      // Additional properties
      if (schema.additionalProperties === false) {
        for (const key of Object.keys(obj)) {
          if (!schema.properties || !(key in schema.properties)) {
            errors.push({
              path: path ? `${path}.${key}` : key,
              message: `Additional property not allowed`,
              value: obj[key]
            });
          }
        }
      }
    }
    
    // Array validation
    if (schema.type === "array" && Array.isArray(obj)) {
      if (schema.minItems && obj.length < schema.minItems) {
        errors.push({
          path: path || "root",
          message: `Array must have at least ${schema.minItems} items`,
          value: obj.length
        });
      }
      
      if (schema.uniqueItems) {
        const unique = new Set(obj);
        if (unique.size !== obj.length) {
          errors.push({
            path: path || "root",
            message: `Array items must be unique`,
            value: obj
          });
        }
      }
      
      if (schema.items) {
        obj.forEach((item, index) => {
          this.validateObject(item, schema.items, `${path}[${index}]`, errors);
        });
      }
    }
    
    // OneOf validation
    if (schema.oneOf) {
      let valid = false;
      for (const subSchema of schema.oneOf) {
        const tempErrors = [];
        this.validateObject(obj, subSchema, path, tempErrors);
        if (tempErrors.length === 0) {
          valid = true;
          break;
        }
      }
      if (!valid) {
        errors.push({
          path: path || "root",
          message: `Value does not match any of the allowed schemas`,
          value: obj
        });
      }
    }
  }

  /**
   * Check if value matches expected type
   */
  checkType(value, type) {
    if (Array.isArray(type)) {
      return type.some(t => this.checkType(value, t));
    }
    
    switch (type) {
      case "string": return typeof value === "string";
      case "number": return typeof value === "number";
      case "boolean": return typeof value === "boolean";
      case "object": return typeof value === "object" && value !== null && !Array.isArray(value);
      case "array": return Array.isArray(value);
      case "null": return value === null;
      default: return true;
    }
  }
}

// ============================================================================
// Convenience Functions
// ============================================================================

const validator = new ConfigValidator();

/**
 * Validate configuration
 */
export function validateConfig(config) {
  return validator.validate(config);
}

/**
 * Validate and return errors without throwing
 */
export function validateConfigSafe(config) {
  try {
    validator.validate(config);
    return { valid: true, errors: [] };
  } catch (error) {
    if (error instanceof ValidationError) {
      return { valid: false, errors: error.context.errors };
    }
    throw error;
  }
}

/**
 * Get configuration schema
 */
export function getConfigSchema() {
  return CONFIG_SCHEMA;
}

/**
 * Generate configuration documentation
 */
export function generateConfigDocs() {
  const lines = [
    "# Configuration Schema",
    "",
    "This document describes the specialist plugin configuration schema.",
    "",
    "## Overview",
    "",
    "Configuration is stored in `.specialist/config.json`.",
    "",
    "## Schema",
    "",
    "```json",
    JSON.stringify(CONFIG_SCHEMA, null, 2),
    "```",
    "",
    "## Properties",
    ""
  ];
  
  for (const [key, schema] of Object.entries(CONFIG_SCHEMA.properties)) {
    lines.push(`### ${key}`);
    lines.push("");
    if (schema.description) {
      lines.push(schema.description);
      lines.push("");
    }
    if (schema.type) {
      lines.push(`- Type: \`${schema.type}\``);
    }
    if (schema.enum) {
      lines.push(`- Allowed values: ${schema.enum.map(v => `\`${v}\``).join(", ")}`);
    }
    if (schema.default !== undefined) {
      lines.push(`- Default: \`${JSON.stringify(schema.default)}\``);
    }
    lines.push("");
  }
  
  return lines.join("\n");
}
