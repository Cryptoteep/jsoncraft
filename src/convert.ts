/**
 * jsoncraft/convert — format conversion
 *
 * Convert between JSON and other structured formats without external dependencies.
 * Supported: JSON, YAML (subset), CSV, JSONL, Properties, TOML (subset).
 *
 * The YAML and TOML implementations cover the common cases used in config files.
 * They are not full spec implementations — see docs for limitations.
 */

import type { JsonValue, JsonObject, JsonArray, OutputFormat } from './types.js';

/** Parse a string in the given format into a JSON value. */
export function parse(input: string, format: OutputFormat): JsonValue {
  switch (format) {
    case 'json': return JSON.parse(input);
    case 'jsonl': return parseJsonl(input);
    case 'csv': return parseCsv(input);
    case 'yaml': return parseYaml(input);
    case 'properties': return parseProperties(input);
    case 'toml': return parseToml(input);
  }
}

/** Serialize a JSON value into the given format. */
export function stringify(value: JsonValue, format: OutputFormat): string {
  switch (format) {
    case 'json': return JSON.stringify(value, null, 2);
    case 'jsonl': return stringifyJsonl(value);
    case 'csv': return stringifyCsv(value);
    case 'yaml': return stringifyYaml(value);
    case 'properties': return stringifyProperties(value);
    case 'toml': return stringifyToml(value);
  }
}

/** Convert from one format to another (both as strings). */
export function convert(input: string, from: OutputFormat, to: OutputFormat): string {
  const data = parse(input, from);
  return stringify(data, to);
}

// ─── JSONL ────────────────────────────────────────────────────────────────

/** Parse JSON Lines: one JSON value per line. Returns an array. */
export function parseJsonl(input: string): JsonArray {
  const result: JsonValue[] = [];
  for (const line of input.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    result.push(JSON.parse(trimmed));
  }
  return result;
}

/** Serialize to JSON Lines. Arrays become one object per line; scalars wrap in a single line. */
export function stringifyJsonl(value: JsonValue): string {
  if (Array.isArray(value)) {
    return value.map((v) => JSON.stringify(v)).join('\n');
  }
  return JSON.stringify(value);
}

// ─── CSV ──────────────────────────────────────────────────────────────────

/**
 * Parse CSV into an array of objects (using the first row as headers).
 * Handles quoted fields, escaped quotes, and CRLF.
 */
export function parseCsv(input: string): JsonArray {
  const rows = parseCsvRows(input);
  if (rows.length === 0) return [];
  const headers = rows[0].map((h) => h.trim());
  const result: JsonObject[] = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const obj: JsonObject = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = coerceCsvCell(row[c] ?? '');
    }
    result.push(obj);
  }
  return result;
}

/** Serialize an array of objects into CSV. */
export function stringifyCsv(value: JsonValue): string {
  if (!Array.isArray(value)) {
    // Wrap a single object
    if (value !== null && typeof value === 'object') {
      return stringifyCsv([value]);
    }
    return '';
  }
  const arr = value as JsonValue[];
  if (arr.length === 0) return '';
  // Collect all keys (union of all object keys, preserving first-seen order)
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const item of arr) {
    if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
      for (const k of Object.keys(item as JsonObject)) {
        if (!seen.has(k)) { seen.add(k); keys.push(k); }
      }
    }
  }
  const lines: string[] = [];
  lines.push(keys.map(escapeCsv).join(','));
  for (const item of arr) {
    const obj = (item ?? {}) as JsonObject;
    const row = keys.map((k) => escapeCsv(stringifyCell(obj[k])));
    lines.push(row.join(','));
  }
  return lines.join('\n');
}

/** Parse CSV rows respecting quotes. @internal */
function parseCsvRows(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') { cell += '"'; i++; }
        else inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (ch === '\r') { /* skip */ }
      else cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row); }
  return rows;
}

/** Coerce a CSV cell to a typed JSON value. @internal */
function coerceCsvCell(s: string): JsonValue {
  if (s === '') return '';
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null') return null;
  if (/^-?\d+$/.test(s)) return parseInt(s, 10);
  if (/^-?\d+\.\d+$/.test(s)) return parseFloat(s);
  return s;
}

/** Stringify a cell value for CSV output. @internal */
function stringifyCell(v: JsonValue): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/** Escape a CSV cell. @internal */
function escapeCsv(s: string): string {
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

// ─── YAML (subset) ─────────────────────────────────────────────────────────

/**
 * Serialize a JSON value to YAML (block style).
 * Supports nested mappings, sequences, strings, numbers, booleans, null.
 */
export function stringifyYaml(value: JsonValue, indent = 0): string {
  return toYaml(value, indent).trimEnd() + '\n';
}

/** @internal */
function toYaml(value: JsonValue, indent: number): string {
  const pad = '  '.repeat(indent);
  if (value === null) return 'null\n';
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]\n';
    let out = '';
    for (const item of value) {
      const isComplex = item !== null && typeof item === 'object';
      if (isComplex) {
        const inner = toYaml(item, indent + 1);
        // First line after "- "
        const lines = inner.split('\n').filter((l) => l !== '');
        out += `${pad}- ${lines[0].trimStart()}\n`;
        for (let l = 1; l < lines.length; l++) {
          out += `${lines[l]}\n`;
        }
      } else {
        out += `${pad}- ${yamlScalar(item)}\n`;
      }
    }
    return out;
  }
  if (typeof value === 'object') {
    const obj = value as JsonObject;
    const keys = Object.keys(obj);
    if (keys.length === 0) return '{}\n';
    let out = '';
    for (const k of keys) {
      const v = obj[k];
      if (v !== null && typeof v === 'object') {
        out += `${pad}${k}:\n`;
        out += toYaml(v, indent + 1);
      } else {
        out += `${pad}${k}: ${yamlScalar(v)}\n`;
      }
    }
    return out;
  }
  return `${pad}${yamlScalar(value)}\n`;
}

/** Format a scalar YAML value. @internal */
function yamlScalar(v: JsonValue): string {
  if (v === null) return 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return String(v);
  const s = String(v);
  // Quote if it looks like a keyword, number, or contains special chars
  if (s === '' || /^(true|false|null|yes|no|~|\d)/.test(s) || /[:#\-?\[\]{},&*!|>'"%@`]/.test(s) || /\s/.test(s)) {
    return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }
  return s;
}

/**
 * Parse a subset of YAML into JSON.
 * Supports: nested mappings, block sequences, inline scalars, comments (#), quoted strings.
 * Does NOT support: anchors, aliases, flow style [a,b], multi-line strings, tags.
 */
export function parseYaml(input: string): JsonValue {
  const lines = input.split(/\r?\n/).map((l) => l.replace(/\s+#.*$/, '')); // strip comments
  // Remove trailing empty lines
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
  if (lines.length === 0) return null;
  const parser = new YamlParser(lines);
  return parser.parseBlock(0);
}

// (leading-indent tracking is handled inside YamlParser)

/** A minimal indent-based YAML parser. @internal */
class YamlParser {
  constructor(private lines: string[]) {}

  /** Parse a block starting at line index, expected indent level. */
  parseBlock(indent: number): JsonValue {
    const first = this.lines[0];
    if (first === undefined) return null;
    const trimmed = first.trimStart();

    // Sequence
    if (trimmed.startsWith('- ') || trimmed === '-') {
      const arr: JsonValue[] = [];
      while (this.lines.length > 0) {
        const line = this.lines[0];
        const t = line.trimStart();
        const lead = line.length - t.length;
        if (lead < indent) break;
        if (lead > indent) break; // belongs to a deeper block (handled by nested parseBlock)
        if (!(t.startsWith('- ') || t === '-')) break;
        // Remove the "- " prefix; the content starts at column (lead + 2)
        const rest = t === '-' ? '' : t.slice(2);
        this.lines.shift();
        const itemIndent = lead + 2;
        if (rest.trim() === '') {
          // Nested block follows on subsequent (deeper) lines
          arr.push(this.parseBlock(itemIndent));
        } else if (findColon(rest) !== -1 && !rest.startsWith('"') && !rest.startsWith("'")) {
          // Inline mapping item: "- key: value" possibly followed by more keys
          // Re-insert the content as a mapping line at itemIndent and let parseBlock handle it.
          this.lines.unshift(' '.repeat(itemIndent) + rest);
          arr.push(this.parseBlock(itemIndent));
        } else {
          arr.push(parseYamlScalar(rest.trim()));
        }
      }
      return arr;
    }

    // Mapping
    const obj: JsonObject = {};
    while (this.lines.length > 0) {
      const line = this.lines[0];
      const t = line.trimStart();
      const lead = line.length - t.length;
      if (t === '') { this.lines.shift(); continue; }
      if (lead < indent) break;
      if (lead > indent) break; // belongs to a deeper block
      const colonIdx = findColon(t);
      if (colonIdx === -1) {
        this.lines.shift();
        continue;
      }
      const key = t.slice(0, colonIdx).trim();
      const valuePart = t.slice(colonIdx + 1).trim();
      this.lines.shift();
      if (valuePart === '') {
        // Nested block
        obj[key] = this.parseBlock(indent + 2);
      } else {
        obj[key] = parseYamlScalar(valuePart);
      }
    }
    return obj;
  }
}

/** Find the colon that separates key from value (not inside quotes). @internal */
function findColon(s: string): number {
  let inQuote: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuote) {
      if (c === inQuote) inQuote = null;
    } else {
      if (c === '"' || c === "'") inQuote = c;
      else if (c === ':') return i;
    }
  }
  return -1;
}

/** Parse a YAML scalar string into a typed value. @internal */
function parseYamlScalar(s: string): JsonValue {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  if (t === 'null' || t === '~' || t === '') return null;
  if (t === 'true' || t === 'yes') return true;
  if (t === 'false' || t === 'no') return false;
  if (/^-?\d+$/.test(t)) return parseInt(t, 10);
  if (/^-?\d+\.\d+$/.test(t)) return parseFloat(t);
  return t;
}

// ─── Properties (Java-style) ───────────────────────────────────────────────

/** Parse Java-style .properties into a nested object (dot-paths become nested keys). */
export function parseProperties(input: string): JsonValue {
  const result: JsonObject = {};
  for (const raw of input.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#') || line.startsWith('!')) continue;
    const eq = line.indexOf('=');
    const sep = eq === -1 ? line.indexOf(':') : eq;
    if (sep === -1) continue;
    const key = line.slice(0, sep).trim();
    const value = line.slice(sep + 1).trim();
    setNestedPath(result, key.split('.'), parseYamlScalar(value));
  }
  return result;
}

/** Serialize a nested object to .properties format (using dot-paths). */
export function stringifyProperties(value: JsonValue, prefix = ''): string {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return prefix ? `${prefix}=${value ?? ''}\n` : '';
  }
  let out = '';
  for (const [k, v] of Object.entries(value as JsonObject)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      out += stringifyProperties(v, key);
    } else {
      out += `${key}=${v ?? ''}\n`;
    }
  }
  return out;
}

/** @internal */
function setNestedPath(obj: JsonObject, parts: string[], value: JsonValue): void {
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (cur[k] === undefined || typeof cur[k] !== 'object') cur[k] = {};
    cur = cur[k] as JsonObject;
  }
  cur[parts[parts.length - 1]] = value;
}

// ─── TOML (subset) ────────────────────────────────────────────────────────

/**
 * Serialize a JSON value to TOML (subset).
 * Top-level must be an object. Nested objects become [tables]. Arrays of objects become [[arrays of tables]].
 */
export function stringifyToml(value: JsonValue): string {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return '';
  }
  const out: string[] = [];
  tomlTable(value as JsonObject, [], out);
  return out.join('\n') + '\n';
}

/** @internal */
function tomlTable(obj: JsonObject, path: string[], out: string[]): void {
  const scalars: string[] = [];
  const tables: Array<[string, JsonObject]> = [];
  const arrTables: Array<[string, JsonArray]> = [];

  for (const [k, v] of Object.entries(obj)) {
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      tables.push([k, v as JsonObject]);
    } else if (Array.isArray(v) && v.length > 0 && v.every((x) => x !== null && typeof x === 'object' && !Array.isArray(x))) {
      arrTables.push([k, v as JsonArray]);
    } else if (Array.isArray(v)) {
      scalars.push(`${k} = [${v.map(tomlScalar).join(', ')}]`);
    } else {
      scalars.push(`${k} = ${tomlScalar(v)}`);
    }
  }

  if (path.length > 0) {
    out.push(`[${path.join('.')}]`);
  }
  out.push(...scalars);

  for (const [k, child] of tables) {
    out.push('');
    tomlTable(child, [...path, k], out);
  }
  for (const [k, arr] of arrTables) {
    for (const item of arr) {
      out.push('');
      out.push(`[[[...path, k].join('.')]]`);
      tomlTable(item as JsonObject, [...path, k], out);
    }
  }
}

/** @internal */
function tomlScalar(v: JsonValue): string {
  if (v === null) return '""';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return String(v);
  const s = String(v);
  if (/["\n\r]/.test(s)) return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  if (/^\w+$/.test(s)) return s;
  return `"${s}"`;
}

/**
 * Parse a subset of TOML into JSON.
 * Supports: [tables], [[array of tables]], key = value, basic strings, integers, booleans, arrays.
 */
export function parseToml(input: string): JsonValue {
  const root: JsonObject = {};
  let current: JsonObject = root;
  const lines = input.split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    // Strip inline comment (naive — ignores # inside strings)
    const hashIdx = stripCommentIndex(line);

    // Array of tables: [[name]]
    if (line.startsWith('[[') && line.endsWith(']]')) {
      const name = line.slice(2, -2).trim();
      const path = name.split('.').map((p) => p.trim());
      current = ensureArrayTable(root, path);
      continue;
    }
    // Table: [name]
    if (line.startsWith('[') && line.endsWith(']')) {
      const name = line.slice(1, -1).trim();
      const path = name.split('.').map((p) => p.trim());
      current = ensureTable(root, path);
      continue;
    }
    // key = value
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim().replace(/^["']|["']$/g, '');
    const valueStr = line.slice(eq + 1, hashIdx === -1 ? undefined : hashIdx).trim();
    current[key] = parseTomlValue(valueStr);
  }
  return root;
}

/** @internal */
function stripCommentIndex(line: string): number {
  let inStr: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inStr) { if (c === inStr) inStr = null; }
    else if (c === '"' || c === "'") inStr = c;
    else if (c === '#') return i;
  }
  return -1;
}

/** @internal */
function ensureTable(root: JsonObject, path: string[]): JsonObject {
  let cur = root;
  for (const p of path) {
    if (cur[p] === undefined || !Array.isArray(cur[p]) === false) {
      if (typeof cur[p] !== 'object') cur[p] = {};
    }
    cur = cur[p] as JsonObject;
  }
  return cur;
}

/** @internal */
function ensureArrayTable(root: JsonObject, path: string[]): JsonObject {
  let cur = root;
  for (let i = 0; i < path.length - 1; i++) {
    const p = path[i];
    if (typeof cur[p] !== 'object') cur[p] = {};
    cur = cur[p] as JsonObject;
  }
  const last = path[path.length - 1];
  if (!Array.isArray(cur[last])) cur[last] = [];
  const newObj: JsonObject = {};
  (cur[last] as JsonArray).push(newObj);
  return newObj;
}

/** @internal */
function parseTomlValue(s: string): JsonValue {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (t.startsWith('[') && t.endsWith(']')) {
    const inner = t.slice(1, -1).trim();
    if (inner === '') return [];
    return inner.split(',').map((p) => parseTomlValue(p.trim()));
  }
  if (/^-?\d+$/.test(t)) return parseInt(t, 10);
  if (/^-?\d+\.\d+$/.test(t)) return parseFloat(t);
  return t;
}
