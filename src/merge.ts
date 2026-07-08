/**
 * jsoncraft/merge — JSON merge strategies
 *
 * Deep merge objects and arrays with configurable strategies.
 * All operations are immutable — inputs are never mutated.
 */

import type { JsonValue, JsonObject, MergeOptions } from './types.js';

/**
 * Deep-merge two (or more) JSON values.
 *
 * - Objects are merged recursively.
 * - Arrays use the configured strategy (default: replace).
 * - Primitives from the right operand win.
 *
 * @example
 * ```ts
 * merge({ a: 1, b: { x: 1 } }, { b: { y: 2 }, c: 3 })
 * // { a: 1, b: { x: 1, y: 2 }, c: 3 }
 * ```
 */
export function merge(left: JsonValue, right: JsonValue, options: MergeOptions = {}): JsonValue {
  return mergeMany([left, right], options);
}

/**
 * Merge multiple JSON values left-to-right.
 */
export function mergeMany(values: JsonValue[], options: MergeOptions = {}): JsonValue {
  const { arrays = 'replace', skipUndefined = false } = options;
  let result: JsonValue = values[0];
  for (let i = 1; i < values.length; i++) {
    result = mergeTwo(result, values[i], arrays, skipUndefined);
  }
  return result;
}

/** @internal */
function mergeTwo(
  left: JsonValue,
  right: JsonValue,
  arrayStrategy: 'replace' | 'concat' | 'merge-by-index',
  skipUndefined: boolean,
): JsonValue {
  if (right === undefined) {
    return skipUndefined ? left : right;
  }

  // If either is not an object/array, right wins (unless skipUndefined & right is undefined).
  if (left === null || typeof left !== 'object' || right === null || typeof right !== 'object') {
    return right;
  }

  // Both arrays
  if (Array.isArray(left) && Array.isArray(right)) {
    switch (arrayStrategy) {
      case 'concat':
        return [...left, ...right];
      case 'merge-by-index': {
        const max = Math.max(left.length, right.length);
        const result: JsonValue[] = [];
        for (let i = 0; i < max; i++) {
          if (i >= left.length) result.push(right[i]);
          else if (i >= right.length) result.push(left[i]);
          else result.push(mergeTwo(left[i], right[i], arrayStrategy, skipUndefined));
        }
        return result;
      }
      case 'replace':
      default:
        return right;
    }
  }

  // One array, one object → right wins
  if (Array.isArray(left) !== Array.isArray(right)) return right;

  // Both objects
  const result: JsonObject = { ...(left as JsonObject) };
  for (const [k, v] of Object.entries(right as JsonObject)) {
    if (v === undefined) {
      if (!skipUndefined) result[k] = v;
      continue;
    }
    if (k in result) {
      result[k] = mergeTwo(result[k], v, arrayStrategy, skipUndefined);
    } else {
      result[k] = v;
    }
  }
  return result;
}

/**
 * Compute the intersection of two objects — keys present in both, with values from right.
 * For nested objects, recurses; primitives must be deeply equal to be kept.
 */
export function intersect(left: JsonValue, right: JsonValue): JsonValue {
  if (left === right) return left;
  if (left === null || right === null) return null;
  if (typeof left !== 'object' || typeof right !== 'object') return null;
  if (Array.isArray(left) || Array.isArray(right)) return null;

  const result: JsonObject = {};
  const lo = left as JsonObject;
  const ro = right as JsonObject;
  for (const k of Object.keys(lo)) {
    if (k in ro) {
      if (lo[k] === ro[k]) {
        result[k] = ro[k];
      } else if (typeof lo[k] === 'object' && typeof ro[k] === 'object' && !Array.isArray(lo[k]) && !Array.isArray(ro[k])) {
        const sub = intersect(lo[k], ro[k]);
        if (sub !== null && Object.keys(sub as JsonObject).length > 0) {
          result[k] = sub;
        }
      }
    }
  }
  return result;
}

/**
 * Compute the union of two arrays (deduplicated).
 */
export function union(left: JsonValue, right: JsonValue): JsonValue {
  if (!Array.isArray(left) || !Array.isArray(right)) return left;
  const seen: string[] = [];
  const result: JsonValue[] = [];
  for (const v of [...left, ...right]) {
    const key = JSON.stringify(v);
    if (!seen.includes(key)) {
      seen.push(key);
      result.push(v);
    }
  }
  return result;
}
