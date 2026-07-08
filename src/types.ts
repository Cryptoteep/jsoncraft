/**
 * jsoncraft — type definitions
 *
 * Core JSON value types used throughout the library.
 */

/** A primitive JSON value. */
export type JsonPrimitive = string | number | boolean | null;

/** A JSON-compatible value (recursive). */
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

/** A JSON object. */
export type JsonObject = { [key: string]: JsonValue };

/** A JSON array. */
export type JsonArray = JsonValue[];

/** A function that receives a value and returns a boolean. */
export type Predicate<T = JsonValue> = (value: T, path: string, root: JsonValue) => boolean;

/** Options for query operations. */
export interface QueryOptions {
  /** Return the first match only (default: false). */
  first?: boolean;
  /** Maximum number of results (default: Infinity). */
  limit?: number;
}

/** Options for transform operations. */
export interface TransformOptions {
  /** Recurse into nested objects/arrays (default: true). */
  deep?: boolean;
}

/** Options for formatting JSON output. */
export interface FormatOptions {
  /** Number of spaces for indentation (default: 2). */
  indent?: number;
  /** Sort object keys alphabetically (default: false). */
  sortKeys?: boolean;
  /** Compact output, no whitespace (default: false). */
  compact?: boolean;
  /** Maximum depth before truncating with "..." (default: Infinity). */
  maxDepth?: number;
  /** Colorize output with ANSI codes (default: false). */
  color?: boolean;
}

/** Supported conversion formats. */
export type OutputFormat = 'json' | 'yaml' | 'csv' | 'jsonl' | 'properties' | 'toml';

/** A single diff entry. */
export interface DiffEntry {
  /** JSONPath of the changed node. */
  path: string;
  /** Type of change. */
  type: 'add' | 'remove' | 'change';
  /** The value after the change (absent for "remove"). */
  value?: JsonValue;
  /** The value before the change (absent for "add"). */
  oldValue?: JsonValue;
}

/** Options for merging. */
export interface MergeOptions {
  /** Strategy for arrays: "replace" | "concat" | "merge-by-index" (default: "replace"). */
  arrays?: 'replace' | 'concat' | 'merge-by-index';
  /** Skip undefined values instead of overwriting (default: false). */
  skipUndefined?: boolean;
}

/** A lightweight schema definition node. */
export interface SchemaNode {
  type?: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'null' | 'any';
  required?: boolean;
  default?: JsonValue;
  items?: SchemaNode;
  properties?: Record<string, SchemaNode>;
  enum?: JsonValue[];
  min?: number;
  max?: number;
  pattern?: string;
  coerce?: boolean;
}

/** A validation error. */
export interface ValidationError {
  path: string;
  message: string;
  expected?: string;
  received?: string;
}

/** Result of schema validation. */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  /** The (possibly coerced) value. */
  value: JsonValue;
}
