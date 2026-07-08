/**
 * jsoncraft/transform — fluent JSON transformations
 *
 * Pure, immutable transformation helpers. Each function returns a new value
 * rather than mutating the input.
 */

import type { JsonValue, JsonObject, Predicate, TransformOptions } from './types.js';

/** Deep clone a JSON value (structured clone semantics). */
export function clone<T extends JsonValue>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Pick only the specified keys from an object (shallow by default).
 * Non-existent keys are silently ignored.
 *
 * @example
 * ```ts
 * pick(user, ['id', 'name']) // { id, name }
 * ```
 */
export function pick(value: JsonValue, keys: string[], _options: TransformOptions = {}): JsonValue {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value;
  const result: JsonObject = {};
  for (const k of keys) {
    if (k in (value as JsonObject)) {
      result[k] = (value as JsonObject)[k];
    }
  }
  return result;
}

/**
 * Omit the specified keys from an object.
 *
 * @example
 * ```ts
 * omit(user, ['password', 'token'])
 * ```
 */
export function omit(value: JsonValue, keys: string[], options: TransformOptions = {}): JsonValue {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value;
  const set = new Set(keys);
  const deep = options.deep ?? false;
  const result: JsonObject = {};
  for (const [k, v] of Object.entries(value as JsonObject)) {
    if (set.has(k)) continue;
    result[k] = deep ? transformDeep(v, (child) => omit(child, keys, options)) : v;
  }
  return result;
}

/**
 * Map every element of an array through a function.
 */
export function map(value: JsonValue, fn: (v: JsonValue, i: number) => JsonValue): JsonValue {
  if (!Array.isArray(value)) return value;
  return value.map((v, i) => fn(v, i));
}

/**
 * Filter elements of an array by a predicate.
 */
export function filter(value: JsonValue, predicate: Predicate): JsonValue {
  if (!Array.isArray(value)) return value;
  return value.filter((v, i) => predicate(v, String(i), value));
}

/**
 * Rename keys of an object (and recursively if deep).
 *
 * @example
 * ```ts
 * renameKeys(user, { firstName: 'first_name' })
 * ```
 */
export function renameKeys(
  value: JsonValue,
  map: Record<string, string>,
  options: TransformOptions = {},
): JsonValue {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value;
  const deep = options.deep ?? false;
  const result: JsonObject = {};
  for (const [k, v] of Object.entries(value as JsonObject)) {
    const newKey = map[k] ?? k;
    result[newKey] = deep ? transformDeep(v, (child) => renameKeys(child, map, options)) : v;
  }
  return result;
}

/**
 * Flatten a nested object into a single-level object using dot-paths.
 *
 * @example
 * ```ts
 * flatten({ a: { b: { c: 1 } } }) // { 'a.b.c': 1 }
 * ```
 */
export function flatten(value: JsonValue, prefix = ''): JsonValue {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return prefix ? { [prefix]: value } : value;
  }
  const result: JsonObject = {};
  for (const [k, v] of Object.entries(value as JsonObject)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(result, flatten(v, key));
    } else {
      result[key] = v;
    }
  }
  return result;
}

/**
 * Unflatten a dot-path object back into a nested structure.
 *
 * @example
 * ```ts
 * unflatten({ 'a.b.c': 1 }) // { a: { b: { c: 1 } } }
 * ```
 */
export function unflatten(value: JsonValue): JsonValue {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value;
  const result: JsonObject = {};
  for (const [k, v] of Object.entries(value as JsonObject)) {
    setPath(result, k.split('.'), v);
  }
  return result;
}

/** Set a value at a deep path. @internal */
function setPath(obj: JsonObject, parts: string[], value: JsonValue): void {
  let cur: JsonObject = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    if (cur[key] === undefined || cur[key] === null || typeof cur[key] !== 'object') {
      cur[key] = {};
    }
    cur = cur[key] as JsonObject;
  }
  cur[parts[parts.length - 1]] = value;
}

/**
 * Group an array of objects by a key or key function.
 *
 * @example
 * ```ts
 * groupBy(users, 'role') // { admin: [...], user: [...] }
 * groupBy(orders, o => o.status)
 * ```
 */
export function groupBy(
  value: JsonValue,
  keyOrFn: string | ((item: JsonObject) => string),
): JsonValue {
  if (!Array.isArray(value)) return value;
  const fn = typeof keyOrFn === 'string'
    ? (item: JsonObject) => String(item[keyOrFn] ?? 'undefined')
    : keyOrFn;
  const result: Record<string, JsonValue[]> = {};
  for (const item of value) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) continue;
    const key = fn(item as JsonObject);
    (result[key] ??= []).push(item);
  }
  return result;
}

/**
 * Sort an array of values.
 *
 * @example
 * ```ts
 * sortBy(users, 'age')           // ascending by age
 * sortBy(users, 'age', 'desc')   // descending
 * sortBy(nums, null, 'asc')      // sort primitives
 * ```
 */
export function sortBy(
  value: JsonValue,
  key: string | null,
  order: 'asc' | 'desc' = 'asc',
): JsonValue {
  if (!Array.isArray(value)) return value;
  const sign = order === 'desc' ? -1 : 1;
  const arr = value.slice();
  arr.sort((a, b) => {
    const av = key === null ? a : (a as JsonObject)?.[key];
    const bv = key === null ? b : (b as JsonObject)?.[key];
    if (av === bv) return 0;
    if (av === undefined || av === null) return 1;
    if (bv === undefined || bv === null) return -1;
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * sign;
    return String(av).localeCompare(String(bv)) * sign;
  });
  return arr;
}

/**
 * Chunk an array into groups of the given size.
 */
export function chunk(value: JsonValue, size: number): JsonValue {
  if (!Array.isArray(value) || size < 1) return value;
  const result: JsonValue[] = [];
  for (let i = 0; i < value.length; i += size) {
    result.push(value.slice(i, i + size));
  }
  return result;
}

/**
 * Get unique values from an array.
 */
export function unique(value: JsonValue): JsonValue {
  if (!Array.isArray(value)) return value;
  const seen: string[] = [];
  const result: JsonValue[] = [];
  for (const item of value) {
    const key = JSON.stringify(item);
    if (!seen.includes(key)) {
      seen.push(key);
      result.push(item);
    }
  }
  return result;
}

/** Apply a transform recursively to all object values. @internal */
function transformDeep(value: JsonValue, fn: (v: JsonValue) => JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map((v) => transformDeep(v, fn));
  if (value !== null && typeof value === 'object') {
    const result: JsonObject = {};
    for (const [k, v] of Object.entries(value)) {
      result[k] = transformDeep(v, fn);
    }
    return fn(result);
  }
  return fn(value);
}
