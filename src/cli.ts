#!/usr/bin/env node
/**
 * jsoncraft CLI — `jc`
 *
 * A zero-dependency JSON toolkit for the command line.
 *
 * Usage:
 *   jc <command> [options] [file]
 *
 * Commands:
 *   query <path>          Query JSON with JSONPath
 *   pick <keys>           Pick keys from object(s)
 *   omit <keys>           Omit keys from object(s)
 *   convert --to <fmt>    Convert between formats (json/yaml/csv/jsonl/properties/toml)
 *   format                Pretty-print with syntax highlighting
 *   diff <file2>          Diff two JSON files
 *   merge <file2>         Merge two JSON files
 *   validate <schema>     Validate against schema
 *   stats                 Show JSON statistics
 *   flatten               Flatten nested object to dot-paths
 *   unflatten             Unflatten dot-path object to nested
 *   version               Show version
 *   help                  Show help
 *
 * Input: read from a file argument, or stdin if no file / file is "-".
 *
 * @license MIT
 */

import { readFileSync } from 'node:fs';
import process from 'node:process';

import {
  query,
  pick,
  omit,
  parse,
  stringify,
  format,
  diff,
  merge,
  validate,
  formatErrors,
  flatten,
  unflatten,
  countNodes,
  depth as depthFn,
  size,
  type OutputFormat,
  type JsonValue,
} from './index.js';

const VERSION = '0.1.0';

const HELP = `
  jsoncraft (jc) v${VERSION} — a zero-dependency JSON toolkit

  USAGE
    jc <command> [options] [file]

  COMMANDS
    query <path>              Query JSON using JSONPath
                              jc query '$.store.book[*].author' books.json
                              jc query '$..book[?(@.price < 10)]' books.json

    pick <keys>               Pick keys from object(s) (comma-separated)
                              jc pick id,name users.json

    omit <keys>               Omit keys from object(s) (comma-separated)
                              jc omit password,token users.json

    convert --to <fmt>        Convert JSON to: yaml, csv, jsonl, properties, toml, json
                              jc convert --to yaml config.json
                              jc convert --from yaml --to json config.yaml

    format                    Pretty-print JSON with syntax highlighting
    stats                     Show statistics about the JSON

    flatten                   Flatten nested object to dot-paths
    unflatten                 Unflatten dot-path object to nested

    diff <file2>              Diff two JSON files, output as JSON
    merge <file2>             Merge two JSON files (deep merge)

    validate <schema-file>    Validate JSON against a schema file

    version                   Show version
    help                      Show this help

  GLOBAL OPTIONS
    --color / --no-color      Force enable/disable colored output
    --indent <n>              Indentation spaces (default: 2)
    --compact                 Compact output
    --sort-keys               Sort object keys alphabetically
    --from <fmt>              Input format (default: json)
    --to <fmt>                Output format (default: json)

  INPUT
    Read from a file argument, or from stdin if no file is given or file is "-".

  EXAMPLES
    cat data.json | jc query '$.users[*].name'
    jc convert --to yaml package.json
    jc pick name,version package.json
    jc diff old.json new.json
    echo '{"a":1,"b":2}' | jc pick a
`;

interface CliOptions {
  color: boolean | null;
  indent: number;
  compact: boolean;
  sortKeys: boolean;
  from: OutputFormat | null;
  to: OutputFormat | null;
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    process.stdout.write(HELP + '\n');
    process.exit(0);
  }

  const command = args[0];

  if (command === 'help' || command === '--help' || command === '-h') {
    process.stdout.write(HELP + '\n');
    return;
  }
  if (command === 'version' || command === '--version' || command === '-v') {
    process.stdout.write(`jsoncraft v${VERSION}\n`);
    return;
  }

  const { positional, options } = parseArgs(args.slice(1));
  const opts = normalizeOptions(options);

  switch (command) {
    case 'query': return cmdQuery(positional, opts);
    case 'pick': return cmdPick(positional, opts);
    case 'omit': return cmdOmit(positional, opts);
    case 'convert': return cmdConvert(positional, opts);
    case 'format': return cmdFormat(positional, opts);
    case 'stats': return cmdStats(positional, opts);
    case 'flatten': return cmdFlatten(positional, opts);
    case 'unflatten': return cmdUnflatten(positional, opts);
    case 'diff': return cmdDiff(positional, opts);
    case 'merge': return cmdMerge(positional, opts);
    case 'validate': return cmdValidate(positional, opts);
    default:
      process.stderr.write(`Unknown command: ${command}\n`);
      process.stderr.write(HELP + '\n');
      process.exit(1);
  }
}

/** @internal */
function parseArgs(args: string[]): { positional: string[]; options: Record<string, string | boolean> } {
  const positional: string[] = [];
  const options: Record<string, string | boolean> = {};
  let i = 0;
  while (i < args.length) {
    const a = args[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      if (key.includes('=')) {
        const [k, v] = key.split('=');
        options[k] = v;
      } else if (key === 'color' || key === 'no-color' || key === 'compact' || key === 'sort-keys') {
        options[key] = true;
      } else {
        const next = args[i + 1];
        if (next && !next.startsWith('--')) {
          options[key] = next;
          i++;
        } else {
          options[key] = true;
        }
      }
    } else {
      positional.push(a);
    }
    i++;
  }
  return { positional, options };
}

/** @internal */
function normalizeOptions(o: Record<string, string | boolean>): CliOptions {
  return {
    color: 'color' in o ? true : ('no-color' in o ? false : null),
    indent: o.indent ? parseInt(String(o.indent), 10) : 2,
    compact: o.compact === true,
    sortKeys: o['sort-keys'] === true,
    from: o.from ? (String(o.from) as OutputFormat) : null,
    to: o.to ? (String(o.to) as OutputFormat) : null,
  };
}

/** Read input from a file or stdin. @internal */
function readInput(fileArg: string | undefined, opts: CliOptions): JsonValue {
  const fmt: OutputFormat = opts.from ?? 'json';
  let raw: string;
  if (!fileArg || fileArg === '-') {
    raw = readFileSync(0, 'utf-8'); // fd 0 = stdin
  } else {
    raw = readFileSync(fileArg, 'utf-8');
  }
  return parse(raw, fmt);
}

/** Write output to stdout. @internal */
function output(value: JsonValue, opts: CliOptions): void {
  const formatTo: OutputFormat = opts.to ?? 'json';
  const color = opts.color === null ? process.stdout.isTTY : opts.color;
  let out: string;
  if (formatTo === 'json') {
    if (opts.compact) {
      out = JSON.stringify(value);
    } else {
      out = format(value, {
        indent: opts.indent,
        sortKeys: opts.sortKeys,
        color: color ?? false,
      });
    }
  } else {
    out = stringify(value, formatTo);
  }
  process.stdout.write(out + '\n');
}

// ─── Commands ──────────────────────────────────────────────────────────────

function cmdQuery(positional: string[], opts: CliOptions): void {
  const path = positional[0];
  if (!path) { process.stderr.write('Error: query requires a path argument\n'); process.exit(1); }
  const file = positional[1];
  const data = readInput(file, opts);
  const results = query(data, path);
  if (results.length === 0) {
    process.stderr.write('(no matches)\n');
    return;
  }
  output(results.length === 1 ? results[0] : (results as JsonValue), opts);
}

function cmdPick(positional: string[], opts: CliOptions): void {
  const keysArg = positional[0];
  if (!keysArg) { process.stderr.write('Error: pick requires a comma-separated keys argument\n'); process.exit(1); }
  const keys = keysArg.split(',').map((k) => k.trim());
  const file = positional[1];
  const data = readInput(file, opts);
  if (Array.isArray(data)) {
    output(data.map((item) => pick(item, keys)) as JsonValue, opts);
  } else {
    output(pick(data, keys), opts);
  }
}

function cmdOmit(positional: string[], opts: CliOptions): void {
  const keysArg = positional[0];
  if (!keysArg) { process.stderr.write('Error: omit requires a comma-separated keys argument\n'); process.exit(1); }
  const keys = keysArg.split(',').map((k) => k.trim());
  const file = positional[1];
  const data = readInput(file, opts);
  if (Array.isArray(data)) {
    output(data.map((item) => omit(item, keys)) as JsonValue, opts);
  } else {
    output(omit(data, keys), opts);
  }
}

function cmdConvert(positional: string[], opts: CliOptions): void {
  if (!opts.to) { process.stderr.write('Error: convert requires --to <format>\n'); process.exit(1); }
  const file = positional[0];
  const data = readInput(file, opts);
  output(data, opts);
}

function cmdFormat(positional: string[], opts: CliOptions): void {
  const file = positional[0];
  const data = readInput(file, opts);
  output(data, opts);
}

function cmdStats(positional: string[], opts: CliOptions): void {
  const file = positional[0];
  const data = readInput(file, opts);
  const stats = {
    type: Array.isArray(data) ? 'array' : data === null ? 'null' : typeof data,
    nodes: countNodes(data),
    depth: depthFn(data),
    sizeBytes: size(data),
    sizeHuman: humanSize(size(data)),
    topKeys: data !== null && typeof data === 'object' && !Array.isArray(data)
      ? Object.keys(data)
      : (Array.isArray(data) ? [`<array of ${data.length}>`] : []),
  };
  output(stats as JsonValue, opts);
}

function cmdFlatten(positional: string[], opts: CliOptions): void {
  const file = positional[0];
  const data = readInput(file, opts);
  output(flatten(data), opts);
}

function cmdUnflatten(positional: string[], opts: CliOptions): void {
  const file = positional[0];
  const data = readInput(file, opts);
  output(unflatten(data), opts);
}

function cmdDiff(positional: string[], opts: CliOptions): void {
  const file1 = positional[0];
  const file2 = positional[1];
  if (!file2) { process.stderr.write('Error: diff requires two files\n'); process.exit(1); }
  const a = readInput(file1, opts);
  const b = readInput(file2, opts);
  const entries = diff(a, b);
  output(entries as unknown as JsonValue, opts);
}

function cmdMerge(positional: string[], opts: CliOptions): void {
  const file1 = positional[0];
  const file2 = positional[1];
  if (!file2) { process.stderr.write('Error: merge requires two files\n'); process.exit(1); }
  const a = readInput(file1, opts);
  const b = readInput(file2, opts);
  output(merge(a, b), opts);
}

function cmdValidate(positional: string[], opts: CliOptions): void {
  const schemaFile = positional[0];
  const dataFile = positional[1];
  if (!schemaFile) { process.stderr.write('Error: validate requires a schema file\n'); process.exit(1); }
  const schemaRaw = readFileSync(schemaFile, 'utf-8');
  const schema = parse(schemaRaw, 'json');
  const data = readInput(dataFile, opts);
  const result = validate(data, schema as never);
  if (result.valid) {
    process.stdout.write('✓ Valid\n');
    output(result.value, opts);
  } else {
    process.stdout.write(formatErrors(result) + '\n');
    process.exit(1);
  }
}

/** @internal */
function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

main();
