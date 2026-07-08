/**
 * jsoncraft/query — JSONPath-style query engine
 *
 * Supports a practical subset of JSONPath:
 *   $              — root
 *   .key           — object property
 *   ['key']        — object property (bracket form)
 *   [index]        — array index (supports negative)
 *   [start:stop]   — array slice
 *   [*]            — wildcard (all elements / all keys)
 *   ..key          — recursive descent
 *   [?(expr)]      — filter expression
 *
 * Filter expressions support:
 *   @              — current node
 *   @.field        — field of current node
 *   comparison     — == != < <= > >=
 *   @.field < 10   — numeric or string comparison
 *   @.field == 'x' — string literal
 *   exists(@.x)    — existence check
 *
 * Zero dependencies. Pure TypeScript.
 */

import type { JsonValue, QueryOptions } from './types.js';

/** A parsed query token. */
type Token =
  | { kind: 'root' }
  | { kind: 'key'; name: string }
  | { kind: 'index'; value: number }
  | { kind: 'slice'; start?: number; stop?: number }
  | { kind: 'wildcard' }
  | { kind: 'recursive'; name?: string }
  | { kind: 'filter'; expr: string };

/**
 * Tokenize a JSONPath expression into a list of tokens.
 * @internal
 */
export function tokenize(path: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = path.trim();

  // Must start with $ (root) — but allow implicit root.
  if (s.startsWith('$')) {
    tokens.push({ kind: 'root' });
    i = 1;
  }

  while (i < s.length) {
    const ch = s[i];

    // Recursive descent: ..key or ..['key'] or ..[*] or ..[?(...)]
    if (ch === '.' && s[i + 1] === '.') {
      i += 2;
      // If followed by [ it's recursive + bracket
      if (s[i] === '[') {
        const bracket = readBracket(s, i);
        tokens.push({ kind: 'recursive' });
        tokens.push(bracket.token);
        i = bracket.next;
      } else if (s[i] === '*') {
        tokens.push({ kind: 'recursive' });
        tokens.push({ kind: 'wildcard' });
        i++;
      } else {
        const name = readIdent(s, i);
        if (name.text === '') {
          throw new SyntaxError(`Expected identifier after '..' at position ${i}`);
        }
        tokens.push({ kind: 'recursive', name: name.text });
        i = name.next;
      }
      continue;
    }

    // Dot accessor: .key
    if (ch === '.') {
      i++;
      if (s[i] === '*') {
        tokens.push({ kind: 'wildcard' });
        i++;
        continue;
      }
      const name = readIdent(s, i);
      if (name.text === '') {
        throw new SyntaxError(`Expected identifier after '.' at position ${i}`);
      }
      tokens.push({ kind: 'key', name: name.text });
      i = name.next;
      continue;
    }

    // Bracket accessor: [key], [index], [slice], [filter], [*]
    if (ch === '[') {
      const bracket = readBracket(s, i);
      tokens.push(bracket.token);
      i = bracket.next;
      continue;
    }

    // Bare identifier (treat as key)
    if (/[a-zA-Z_$]/.test(ch)) {
      const name = readIdent(s, i);
      tokens.push({ kind: 'key', name: name.text });
      i = name.next;
      continue;
    }

    // Whitespace between tokens is tolerated
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    throw new SyntaxError(`Unexpected character '${ch}' at position ${i} in path "${path}"`);
  }

  return tokens;
}

/** Read a bracket expression starting at s[i] === '['. @internal */
function readBracket(s: string, i: number): { token: Token; next: number } {
  // Find matching closing bracket, respecting quotes and parens.
  let depth = 1;
  let j = i + 1;
  let quote: string | null = null;
  let parenDepth = 0;
  while (j < s.length && depth > 0) {
    const c = s[j];
    if (quote) {
      if (c === '\\') { j += 2; continue; }
      if (c === quote) quote = null;
      j++;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; j++; continue; }
    if (c === '[') depth++;
    else if (c === ']') { depth--; if (depth === 0) break; }
    else if (c === '(') parenDepth++;
    else if (c === ')') parenDepth--;
    j++;
  }
  if (depth !== 0) throw new SyntaxError(`Unterminated bracket starting at position ${i}`);
  const inner = s.slice(i + 1, j).trim();
  const next = j + 1;

  // Wildcard
  if (inner === '*') return { token: { kind: 'wildcard' }, next };

  // Filter: ?(expr)
  if (inner.startsWith('?') && inner.includes('(')) {
    const expr = inner.replace(/^\?\s*\(/, '').replace(/\)\s*$/, '');
    return { token: { kind: 'filter', expr: expr.trim() }, next };
  }

  // Quoted string key: 'name' or "name"
  if ((inner.startsWith("'") && inner.endsWith("'")) || (inner.startsWith('"') && inner.endsWith('"'))) {
    return { token: { kind: 'key', name: inner.slice(1, -1) }, next };
  }

  // Slice: start:stop or :stop or start:
  if (/^-?\d*:-?\d*$/.test(inner) && inner.includes(':')) {
    const [a, b] = inner.split(':');
    return {
      token: {
        kind: 'slice',
        start: a === '' ? undefined : parseInt(a, 10),
        stop: b === '' ? undefined : parseInt(b, 10),
      },
      next,
    };
  }

  // Numeric index
  if (/^-?\d+$/.test(inner)) {
    return { token: { kind: 'index', value: parseInt(inner, 10) }, next };
  }

  // Bare name
  return { token: { kind: 'key', name: inner }, next };
}

/** Read an identifier (alphanumeric, underscore, $, dot-in-name not allowed). @internal */
function readIdent(s: string, i: number): { text: string; next: number } {
  let j = i;
  let text = '';
  while (j < s.length && /[a-zA-Z0-9_$-]/.test(s[j])) {
    text += s[j];
    j++;
  }
  return { text, next: j };
}

/**
 * Query a JSON value using a JSONPath expression.
 *
 * @example
 * ```ts
 * query(data, '$.store.book[*].author');
 * query(data, '$..book[?(@.price < 10)]');
 * query(data, '$.users[0].name', { first: true });
 * ```
 */
export function query(data: JsonValue, path: string, options: QueryOptions = {}): JsonValue[] {
  const tokens = tokenize(path);
  const results: JsonValue[] = [];
  const limit = options.limit ?? Infinity;
  const first = options.first ?? false;

  walk(data, data, tokens, 0, [], results, first ? 1 : limit);
  return results;
}

/** Internal recursive walker. @internal */
function walk(
  current: JsonValue,
  root: JsonValue,
  tokens: Token[],
  pos: number,
  path: (string | number)[],
  results: JsonValue[],
  limit: number,
): void {
  if (results.length >= limit) return;

  // End of tokens → collect current value.
  if (pos >= tokens.length) {
    results.push(current);
    return;
  }

  const token = tokens[pos];

  switch (token.kind) {
    case 'root':
      walk(root, root, tokens, pos + 1, path, results, limit);
      return;

    case 'key': {
      if (current !== null && typeof current === 'object' && !Array.isArray(current)) {
        const obj = current as Record<string, JsonValue>;
        if (token.name in obj) {
          walk(obj[token.name], root, tokens, pos + 1, [...path, token.name], results, limit);
        }
      }
      return;
    }

    case 'index': {
      if (Array.isArray(current)) {
        const len = current.length;
        let idx = token.value;
        if (idx < 0) idx += len;
        if (idx >= 0 && idx < len) {
          walk(current[idx], root, tokens, pos + 1, [...path, idx], results, limit);
        }
      }
      return;
    }

    case 'slice': {
      if (Array.isArray(current)) {
        const len = current.length;
        const start = token.start ?? 0;
        const stop = token.stop ?? len;
        const from = start < 0 ? Math.max(len + start, 0) : Math.min(start, len);
        const to = stop < 0 ? Math.max(len + stop, 0) : Math.min(stop, len);
        for (let k = from; k < to; k++) {
          if (results.length >= limit) return;
          walk(current[k], root, tokens, pos + 1, [...path, k], results, limit);
        }
      }
      return;
    }

    case 'wildcard': {
      if (Array.isArray(current)) {
        for (let k = 0; k < current.length; k++) {
          if (results.length >= limit) return;
          walk(current[k], root, tokens, pos + 1, [...path, k], results, limit);
        }
      } else if (current !== null && typeof current === 'object') {
        for (const [k, v] of Object.entries(current)) {
          if (results.length >= limit) return;
          walk(v, root, tokens, pos + 1, [...path, k], results, limit);
        }
      }
      return;
    }

    case 'recursive': {
      // First, the current node itself matches if the name matches (or no name).
      if (token.name === undefined) {
        // Descend into everything, applying remaining tokens from here.
        descend(current, root, tokens, pos + 1, path, results, limit);
      } else {
        // Match any descendant whose key equals name.
        descendNamed(current, root, tokens, pos, path, results, limit, token.name);
      }
      return;
    }

    case 'filter': {
      if (Array.isArray(current)) {
        for (let k = 0; k < current.length; k++) {
          if (results.length >= limit) return;
          if (evalFilter(token.expr, current[k], root)) {
            walk(current[k], root, tokens, pos + 1, [...path, k], results, limit);
          }
        }
      } else if (current !== null && typeof current === 'object') {
        for (const [k, v] of Object.entries(current)) {
          if (results.length >= limit) return;
          if (evalFilter(token.expr, v, root)) {
            walk(v, root, tokens, pos + 1, [...path, k], results, limit);
          }
        }
      }
      return;
    }
  }
}

/** Recursive descent that applies remaining tokens to every nested node. @internal */
function descend(
  current: JsonValue,
  root: JsonValue,
  tokens: Token[],
  pos: number,
  path: (string | number)[],
  results: JsonValue[],
  limit: number,
): void {
  // Apply remaining tokens at this node
  walk(current, root, tokens, pos, path, results, limit);
  if (results.length >= limit) return;
  // Then recurse into children
  if (Array.isArray(current)) {
    for (let k = 0; k < current.length; k++) {
      if (results.length >= limit) return;
      descend(current[k], root, tokens, pos, [...path, k], results, limit);
    }
  } else if (current !== null && typeof current === 'object') {
    for (const [k, v] of Object.entries(current)) {
      if (results.length >= limit) return;
      descend(v, root, tokens, pos, [...path, k], results, limit);
    }
  }
}

/** Recursive descent matching a named key. @internal */
function descendNamed(
  current: JsonValue,
  root: JsonValue,
  tokens: Token[],
  pos: number,
  path: (string | number)[],
  results: JsonValue[],
  limit: number,
  name: string,
): void {
  if (current !== null && typeof current === 'object') {
    const obj = current as Record<string, JsonValue>;
    if (name in obj) {
      walk(obj[name], root, tokens, pos + 1, [...path, name], results, limit);
    }
    if (results.length >= limit) return;
    for (const [k, v] of Object.entries(obj)) {
      if (results.length >= limit) return;
      descendNamed(v, root, tokens, pos, [...path, k], results, limit, name);
    }
  }
}

/**
 * Evaluate a filter expression against a node.
 * Supports: @.field <op> value, exists(@.field), @ == value
 * @internal
 */
function evalFilter(expr: string, node: JsonValue, _root: JsonValue): boolean {
  const e = expr.trim();

  // exists(@.field)
  const existsMatch = e.match(/^exists\(\s*@\.?([\w$-]*)\s*\)$/);
  if (existsMatch) {
    const field = existsMatch[1];
    const val = field === '' ? node : getField(node, field);
    return val !== undefined;
  }

  // Comparison: @.field OP value  OR  @ OP value
  const cmpMatch = e.match(/^(.+?)\s*(==|!=|<=|>=|<|>)\s*(.+)$/);
  if (cmpMatch) {
    const left = evalValue(cmpMatch[1].trim(), node);
    const op = cmpMatch[2];
    const right = evalLiteral(cmpMatch[3].trim());
    return compare(left, op, right);
  }

  // Truthy: @.field
  const val = evalValue(e, node);
  return !!val;
}

/** Resolve a value reference like @, @.field, or a literal. @internal */
function evalValue(ref: string, node: JsonValue): JsonValue | undefined {
  const r = ref.trim();
  if (r === '@') return node;
  if (r.startsWith('@.')) return getField(node, r.slice(2));
  if (r === '$') return undefined; // root not commonly needed here
  return evalLiteral(r);
}

/** Get a field from a node. @internal */
function getField(node: JsonValue, field: string): JsonValue | undefined {
  if (node !== null && typeof node === 'object' && !Array.isArray(node)) {
    return (node as Record<string, JsonValue>)[field];
  }
  return undefined;
}

/** Parse a literal: number, 'string', "string", true, false, null. @internal */
function evalLiteral(s: string): JsonValue {
  const t = s.trim();
  if ((t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"'))) {
    return t.slice(1, -1);
  }
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (t === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  // Bare word — treat as string
  return t;
}

/** Compare two values with an operator. @internal */
function compare(left: unknown, op: string, right: unknown): boolean {
  switch (op) {
    case '==': return left === right;
    case '!=': return left !== right;
    case '<': return (left as number) < (right as number);
    case '<=': return (left as number) <= (right as number);
    case '>': return (left as number) > (right as number);
    case '>=': return (left as number) >= (right as number);
    default: return false;
  }
}

/**
 * Query and return the first match, or `undefined` if none.
 */
export function queryFirst(data: JsonValue, path: string): JsonValue | undefined {
  const r = query(data, path, { first: true });
  return r[0];
}

/**
 * Check whether a path matches at least one node.
 */
export function exists(data: JsonValue, path: string): boolean {
  return query(data, path, { first: true }).length > 0;
}
