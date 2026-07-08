/**
 * jsoncraft/format — pretty printing & syntax highlighting
 *
 * Format JSON values with optional ANSI color output for terminals,
 * key sorting, depth limiting, and compact mode. Zero dependencies.
 */

import type { JsonValue, JsonObject, FormatOptions } from './types.js';

// ANSI color codes (no external dependency)
const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
};

/**
 * Format a JSON value into a pretty string.
 *
 * @example
 * ```ts
 * format(data, { indent: 2, color: true, sortKeys: true })
 * ```
 */
export function format(value: JsonValue, options: FormatOptions = {}): string {
  const {
    indent = 2,
    sortKeys = false,
    compact = false,
    maxDepth = Infinity,
    color = false,
  } = options;

  const ctx: FormatContext = {
    indent,
    sortKeys,
    compact,
    maxDepth,
    color,
    depth: 0,
  };

  return formatValue(value, ctx, '') + (color ? C.reset : '');
}

interface FormatContext {
  indent: number;
  sortKeys: boolean;
  compact: boolean;
  maxDepth: number;
  color: boolean;
  depth: number;
}

/** @internal */
function formatValue(value: JsonValue, ctx: FormatContext, _path: string): string {
  if (value === null) return ctx.color ? `${C.dim}null${C.reset}` : 'null';
  if (value === undefined) return ctx.color ? `${C.dim}undefined${C.reset}` : 'undefined';

  if (typeof value === 'string') {
    const s = JSON.stringify(value);
    return ctx.color ? `${C.green}${s}${C.reset}` : s;
  }
  if (typeof value === 'number') {
    return ctx.color ? `${C.yellow}${value}${C.reset}` : String(value);
  }
  if (typeof value === 'boolean') {
    return ctx.color ? `${C.magenta}${value}${C.reset}` : String(value);
  }

  // Depth limit
  if (ctx.depth >= ctx.maxDepth) {
    return ctx.color ? `${C.dim}...${C.reset}` : '...';
  }

  if (Array.isArray(value)) {
    return formatArray(value, ctx);
  }
  return formatObject(value as JsonObject, ctx);
}

/** @internal */
function formatArray(arr: JsonValue[], ctx: FormatContext): string {
  if (arr.length === 0) return '[]';
  const childCtx = { ...ctx, depth: ctx.depth + 1 };

  if (ctx.compact) {
    return '[' + arr.map((v) => formatValue(v, childCtx, '')).join(',') + ']';
  }

  const pad = ' '.repeat(ctx.indent * ctx.depth);
  const innerPad = ' '.repeat(ctx.indent * (ctx.depth + 1));
  const lines = arr.map((v) => innerPad + formatValue(v, childCtx, ''));
  return '[\n' + lines.join(',\n') + '\n' + pad + ']';
}

/** @internal */
function formatObject(obj: JsonObject, ctx: FormatContext): string {
  const keys = Object.keys(obj);
  if (keys.length === 0) return '{}';
  const sortedKeys = ctx.sortKeys ? [...keys].sort() : keys;

  const childCtx = { ...ctx, depth: ctx.depth + 1 };

  if (ctx.compact) {
    const parts = sortedKeys.map((k) => {
      const key = ctx.color ? `${C.blue}"${k}"${C.reset}` : `"${k}"`;
      return key + ':' + formatValue(obj[k], childCtx, k);
    });
    return '{' + parts.join(',') + '}';
  }

  const pad = ' '.repeat(ctx.indent * ctx.depth);
  const innerPad = ' '.repeat(ctx.indent * (ctx.depth + 1));
  const lines = sortedKeys.map((k) => {
    const key = ctx.color ? `${C.blue}"${k}"${C.reset}${C.dim}:${C.reset}` : `"${k}":`;
    return innerPad + key + ' ' + formatValue(obj[k], childCtx, k);
  });
  return '{\n' + lines.join(',\n') + '\n' + pad + '}';
}

/**
 * Format a value as a single line (compact, no colors).
 */
export function formatCompact(value: JsonValue): string {
  return format(value, { compact: true });
}

/**
 * Colorize a JSON string (parse + reformat with colors).
 */
export function colorize(input: string): string {
  return format(JSON.parse(input), { color: true });
}

/**
 * Get the size (in bytes) of a JSON-serialized value.
 */
export function size(value: JsonValue): number {
  return JSON.stringify(value).length;
}

/**
 * Count nodes in a JSON tree.
 */
export function countNodes(value: JsonValue): number {
  if (value === null || typeof value !== 'object') return 1;
  if (Array.isArray(value)) return 1 + value.reduce<number>((acc, v) => acc + countNodes(v), 0);
  return 1 + Object.values(value as JsonObject).reduce<number>((acc, v) => acc + countNodes(v), 0);
}

/**
 * Get the maximum nesting depth of a JSON value.
 */
export function depth(value: JsonValue): number {
  if (value === null || typeof value !== 'object') return 0;
  if (Array.isArray(value)) {
    if (value.length === 0) return 1;
    return 1 + Math.max(...value.map((v) => depth(v)));
  }
  const vals = Object.values(value as JsonObject);
  if (vals.length === 0) return 1;
  return 1 + Math.max(...vals.map((v) => depth(v)));
}
