/**
 * jsoncraft/validate — lightweight schema validation
 *
 * A tiny, dependency-free schema validator inspired by Zod but focused on
 * JSON config validation. Supports type checks, required fields, enums,
 * numeric ranges, regex patterns, defaults, and coercion.
 */

import type { JsonValue, JsonObject, SchemaNode, ValidationResult, ValidationError } from './types.js';

/**
 * Validate a value against a schema.
 *
 * @example
 * ```ts
 * const schema = {
 *   type: 'object',
 *   properties: {
 *     name: { type: 'string', required: true },
 *     age: { type: 'number', min: 0, max: 150 },
 *     role: { type: 'string', enum: ['admin', 'user'] },
 *   },
 * };
 * validate(data, schema);
 * ```
 */
export function validate(value: JsonValue, schema: SchemaNode, path = '$'): ValidationResult {
  const errors: ValidationError[] = [];
  const coerced = validateNode(value, schema, path, errors);
  return { valid: errors.length === 0, errors, value: coerced };
}

/** @internal */
function validateNode(
  value: JsonValue,
  schema: SchemaNode,
  path: string,
  errors: ValidationError[],
): JsonValue {
  // Apply default if value is undefined
  if (value === undefined && schema.default !== undefined) {
    return schema.default;
  }

  // Required check (handled by parent, but guard here too)
  if (value === undefined && schema.required) {
    errors.push({ path, message: 'Value is required', expected: schema.type ?? 'any', received: 'undefined' });
    return null;
  }

  if (schema.type === undefined || schema.type === 'any') {
    return validateConstraints(value, schema, path, errors);
  }

  let v = value;

  // Coercion
  if (schema.coerce) {
    v = coerce(v, schema.type);
  }

  // Type check
  if (!checkType(v, schema.type)) {
    errors.push({
      path,
      message: `Expected ${schema.type}, got ${typeName(v)}`,
      expected: schema.type,
      received: typeName(v),
    });
    return v;
  }

  // Type-specific validation
  switch (schema.type) {
    case 'string':
      if (typeof v === 'string') {
        if (schema.pattern && !new RegExp(schema.pattern).test(v)) {
          errors.push({ path, message: `String does not match pattern ${schema.pattern}`, expected: `/${schema.pattern}/`, received: v });
        }
        if (schema.min !== undefined && v.length < schema.min) {
          errors.push({ path, message: `String length ${v.length} is less than minimum ${schema.min}`, expected: `min length ${schema.min}`, received: `length ${v.length}` });
        }
        if (schema.max !== undefined && v.length > schema.max) {
          errors.push({ path, message: `String length ${v.length} exceeds maximum ${schema.max}`, expected: `max length ${schema.max}`, received: `length ${v.length}` });
        }
      }
      break;

    case 'number':
      if (typeof v === 'number') {
        if (schema.min !== undefined && v < schema.min) {
          errors.push({ path, message: `Number ${v} is less than minimum ${schema.min}`, expected: `>= ${schema.min}`, received: String(v) });
        }
        if (schema.max !== undefined && v > schema.max) {
          errors.push({ path, message: `Number ${v} exceeds maximum ${schema.max}`, expected: `<= ${schema.max}`, received: String(v) });
        }
      }
      break;

    case 'array':
      if (Array.isArray(v) && schema.items) {
        v = v.map((item, i) => validateNode(item, schema.items!, `${path}[${i}]`, errors));
      }
      if (Array.isArray(v)) {
        if (schema.min !== undefined && v.length < schema.min) {
          errors.push({ path, message: `Array length ${v.length} is less than minimum ${schema.min}` });
        }
        if (schema.max !== undefined && v.length > schema.max) {
          errors.push({ path, message: `Array length ${v.length} exceeds maximum ${schema.max}` });
        }
      }
      break;

    case 'object':
      if (v !== null && typeof v === 'object' && !Array.isArray(v) && schema.properties) {
        const obj = v as JsonObject;
        const result: JsonObject = {};
        for (const [k, childSchema] of Object.entries(schema.properties)) {
          const childPath = `${path}.${k}`;
          if (k in obj) {
            result[k] = validateNode(obj[k], childSchema, childPath, errors) as JsonValue;
          } else if (childSchema.required) {
            errors.push({ path: childPath, message: `Required property "${k}" is missing`, expected: childSchema.type ?? 'any', received: 'undefined' });
          } else if (childSchema.default !== undefined) {
            result[k] = childSchema.default;
          }
        }
        // Preserve unknown keys
        for (const [k, val] of Object.entries(obj)) {
          if (!(k in schema.properties)) result[k] = val;
        }
        v = result;
      }
      break;
  }

  return validateConstraints(v, schema, path, errors);
}

/** Check enum constraint. @internal */
function validateConstraints(value: JsonValue, schema: SchemaNode, path: string, errors: ValidationError[]): JsonValue {
  if (schema.enum && !schema.enum.includes(value)) {
    errors.push({
      path,
      message: `Value ${JSON.stringify(value)} is not one of ${JSON.stringify(schema.enum)}`,
      expected: `enum: ${JSON.stringify(schema.enum)}`,
      received: JSON.stringify(value),
    });
  }
  return value;
}

/** @internal */
function checkType(v: JsonValue, type: SchemaNode['type']): boolean {
  switch (type) {
    case 'string': return typeof v === 'string';
    case 'number': return typeof v === 'number' && !Number.isNaN(v);
    case 'boolean': return typeof v === 'boolean';
    case 'null': return v === null;
    case 'array': return Array.isArray(v);
    case 'object': return v !== null && typeof v === 'object' && !Array.isArray(v);
    case 'any': case undefined: return true;
  }
}

/** @internal */
function coerce(v: JsonValue, type: SchemaNode['type']): JsonValue {
  switch (type) {
    case 'string': return v === null ? '' : String(v);
    case 'number': {
      if (typeof v === 'string') {
        const n = Number(v);
        return Number.isNaN(n) ? v : n;
      }
      return v;
    }
    case 'boolean':
      if (v === 'true' || v === 1) return true;
      if (v === 'false' || v === 0) return false;
      return v;
    default: return v;
  }
}

/** @internal */
function typeName(v: JsonValue): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

/**
 * Generate a human-readable summary of validation errors.
 */
export function formatErrors(result: ValidationResult): string {
  if (result.valid) return '✓ Valid';
  return result.errors.map((e) => `✗ ${e.path}: ${e.message}`).join('\n');
}
