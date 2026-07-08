/**
 * jsoncraft/diff — deep JSON diffing & patching
 *
 * Compute structural differences between two JSON values and apply patches.
 */

import type { JsonValue, JsonObject, DiffEntry } from './types.js';

/**
 * Compute the diff between two JSON values.
 * Returns a list of add/remove/change entries with JSONPath locations.
 *
 * @example
 * ```ts
 * diff({ a: 1, b: 2 }, { a: 1, c: 3 })
 * // [
 * //   { path: '$.b', type: 'remove', oldValue: 2 },
 * //   { path: '$.c', type: 'add', value: 3 },
 * // ]
 * ```
 */
export function diff(left: JsonValue, right: JsonValue, path = '$'): DiffEntry[] {
  const entries: DiffEntry[] = [];

  // Strict equality handles primitives and identical references.
  if (left === right) return entries;

  // Type mismatch or one side is primitive → change.
  const lType = typeOf(left);
  const rType = typeOf(right);
  if (lType !== rType) {
    entries.push({ path, type: 'change', value: right, oldValue: left });
    return entries;
  }

  // Both arrays
  if (Array.isArray(left) && Array.isArray(right)) {
    const max = Math.max(left.length, right.length);
    for (let i = 0; i < max; i++) {
      const p = `${path}[${i}]`;
      if (i >= left.length) {
        entries.push({ path: p, type: 'add', value: right[i] });
      } else if (i >= right.length) {
        entries.push({ path: p, type: 'remove', oldValue: left[i] });
      } else {
        entries.push(...diff(left[i], right[i], p));
      }
    }
    return entries;
  }

  // Both objects
  if (lType === 'object' && rType === 'object') {
    const lo = left as JsonObject;
    const ro = right as JsonObject;
    const keys = new Set([...Object.keys(lo), ...Object.keys(ro)]);
    for (const k of keys) {
      const p = `${path}.${k}`;
      if (!(k in lo)) {
        entries.push({ path: p, type: 'add', value: ro[k] });
      } else if (!(k in ro)) {
        entries.push({ path: p, type: 'remove', oldValue: lo[k] });
      } else {
        entries.push(...diff(lo[k], ro[k], p));
      }
    }
    return entries;
  }

  // Primitive change
  entries.push({ path, type: 'change', value: right, oldValue: left });
  return entries;
}

/** @internal */
function typeOf(v: JsonValue): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

/**
 * Apply a diff (list of entries) to a value, producing a new value.
 * "remove" entries delete the path; "add"/"change" entries set the path.
 */
export function applyPatch(value: JsonValue, entries: DiffEntry[]): JsonValue {
  let result: JsonValue = structuredCloneSafe(value);
  for (const entry of entries) {
    const pathParts = parsePath(entry.path);
    if (entry.type === 'remove') {
      result = deletePath(result, pathParts) as JsonValue;
    } else {
      result = setPath(result, pathParts, entry.value as JsonValue) as JsonValue;
    }
  }
  return result;
}

/** Parse a JSONPath like $.a.b[0] into parts ['a', 'b', 0]. @internal */
function parsePath(path: string): (string | number)[] {
  // Strip leading $
  let s = path.replace(/^\$\.?/, '');
  const parts: (string | number)[] = [];
  let i = 0;
  while (i < s.length) {
    if (s[i] === '[') {
      const end = s.indexOf(']', i);
      const inner = s.slice(i + 1, end);
      parts.push(parseInt(inner, 10));
      i = end + 1;
    } else if (s[i] === '.') {
      i++;
    } else {
      let j = i;
      while (j < s.length && s[j] !== '.' && s[j] !== '[') j++;
      parts.push(s.slice(i, j));
      i = j;
    }
  }
  return parts;
}

/** Set a value at a path, returning a new structure. @internal */
function setPath(current: JsonValue, parts: (string | number)[], value: JsonValue): JsonValue {
  if (parts.length === 0) return value;
  const [head, ...rest] = parts;
  if (typeof head === 'number') {
    const arr = Array.isArray(current) ? [...current] : [];
    arr[head] = setPath(arr[head] ?? null, rest, value);
    return arr;
  }
  const obj = (current !== null && typeof current === 'object' && !Array.isArray(current))
    ? { ...(current as JsonObject) }
    : {};
  obj[head] = setPath(obj[head] ?? null, rest, value);
  return obj;
}

/** Delete a value at a path. @internal */
function deletePath(current: JsonValue, parts: (string | number)[]): JsonValue {
  if (parts.length === 0) return null;
  const [head, ...rest] = parts;
  if (parts.length === 1) {
    if (typeof head === 'number' && Array.isArray(current)) {
      const arr = [...current];
      arr.splice(head, 1);
      return arr;
    }
    if (typeof head === 'string' && current !== null && typeof current === 'object' && !Array.isArray(current)) {
      const obj = { ...(current as JsonObject) };
      delete obj[head];
      return obj;
    }
    return current;
  }
  if (typeof head === 'number' && Array.isArray(current)) {
    const arr = [...current];
    arr[head] = deletePath(arr[head], rest);
    return arr;
  }
  if (typeof head === 'string' && current !== null && typeof current === 'object' && !Array.isArray(current)) {
    const obj = { ...(current as JsonObject) };
    if (head in obj) obj[head] = deletePath(obj[head], rest);
    return obj;
  }
  return current;
}

/** Structured clone fallback. @internal */
function structuredCloneSafe<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

/**
 * Produce a human-readable summary of a diff.
 */
export function summarizeDiff(entries: DiffEntry[]): string {
  const added = entries.filter((e) => e.type === 'add').length;
  const removed = entries.filter((e) => e.type === 'remove').length;
  const changed = entries.filter((e) => e.type === 'change').length;
  return `${added} added, ${removed} removed, ${changed} changed (${entries.length} total)`;
}
