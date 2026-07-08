# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Ideas

- Interactive TUI explorer for the CLI
- JSON Schema (draft-2020-12) bridge for the validator
- MessagePack and UBJSON encoders
- Streaming query for large files

## [0.1.0] — 2025-01-15

### Added

- **Query engine** (`query`, `queryFirst`, `exists`, `tokenize`) supporting a
  practical JSONPath subset: root, dot/bracket accessors, indices (incl.
  negative), slices, wildcards, recursive descent, and filter expressions with
  comparisons and `exists()`.
- **Transformations** (`pick`, `omit`, `map`, `filter`, `renameKeys`,
  `flatten`, `unflatten`, `groupBy`, `sortBy`, `chunk`, `unique`, `clone`).
  All transformations are immutable.
- **Format conversion** (`parse`, `stringify`, `convert`) between JSON, YAML
  (subset), CSV, JSONL, Java Properties, and TOML (subset).
- **Pretty printing** (`format`, `formatCompact`, `colorize`) with ANSI colors,
  key sorting, depth limiting, and compact mode. Plus `size`, `countNodes`,
  and `depth` helpers.
- **Diffing & patching** (`diff`, `applyPatch`, `summarizeDiff`) with JSONPath
  locations for add/remove/change entries.
- **Merging** (`merge`, `mergeMany`, `intersect`, `union`) with configurable
  array strategies: replace, concat, merge-by-index.
- **Validation** (`validate`, `formatErrors`) — a tiny Zod-inspired schema
  validator with type checks, required fields, enums, numeric ranges, regex
  patterns, defaults, and coercion.
- **CLI** (`jc`) with subcommands: `query`, `pick`, `omit`, `convert`,
  `format`, `stats`, `flatten`, `unflatten`, `diff`, `merge`, `validate`,
    `version`, `help`. Reads from files or stdin, writes to stdout.
- Full TypeScript type definitions and JSDoc.
- Zero runtime dependencies.

[Unreleased]: https://github.com/Cryptoteep/jsoncraft/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Cryptoteep/jsoncraft/releases/tag/v0.1.0
