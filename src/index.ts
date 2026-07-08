/**
 * jsoncraft — A zero-dependency, TypeScript-first JSON toolkit
 *
 * Query, transform, convert, format, diff, merge, and validate JSON data.
 *
 * @packageDocumentation
 */

// Query engine (JSONPath)
export {
  query,
  queryFirst,
  exists,
  tokenize,
} from './query.js';

// Transformations
export {
  clone,
  pick,
  omit,
  map,
  filter,
  renameKeys,
  flatten,
  unflatten,
  groupBy,
  sortBy,
  chunk,
  unique,
} from './transform.js';

// Format conversion
export {
  parse,
  stringify,
  convert,
  parseJsonl,
  stringifyJsonl,
  parseCsv,
  stringifyCsv,
  parseYaml,
  stringifyYaml,
  parseProperties,
  stringifyProperties,
  parseToml,
  stringifyToml,
} from './convert.js';

// Pretty printing
export {
  format,
  formatCompact,
  colorize,
  size,
  countNodes,
  depth,
} from './format.js';

// Diffing & patching
export {
  diff,
  applyPatch,
  summarizeDiff,
} from './diff.js';

// Merging
export {
  merge,
  mergeMany,
  intersect,
  union,
} from './merge.js';

// Validation
export {
  validate,
  formatErrors,
} from './validate.js';

// Types
export type {
  JsonPrimitive,
  JsonValue,
  JsonObject,
  JsonArray,
  Predicate,
  QueryOptions,
  TransformOptions,
  FormatOptions,
  OutputFormat,
  DiffEntry,
  MergeOptions,
  SchemaNode,
  ValidationError,
  ValidationResult,
} from './types.js';

/**
 * The current version of jsoncraft.
 */
export const VERSION = '0.1.0';
