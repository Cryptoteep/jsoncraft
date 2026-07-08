# Contributing to jsoncraft

First off, thank you for considering contributing to `jsoncraft`! 🎉

This project is community-driven and lives because people like you spend their
time improving it. The guidelines below will help keep the project healthy and
your contributions smooth.

## Code of Conduct

Participation in this project is governed by the [Code of Conduct](./CODE_OF_CONDUCT.md).
By participating, you are expected to uphold this code. Please report
unacceptable behavior to the maintainers.

## How can I contribute?

### Reporting bugs

Before creating a bug report, please **search existing issues** to avoid
duplicates. When you create one, use the **Bug Report** template and include:

- A minimal reproduction (a short code snippet or an input file).
- The expected behavior and the actual behavior.
- Your environment: Node/Bun/Deno version, OS, and `jsoncraft` version.

### Suggesting enhancements

Enhancement suggestions are tracked as GitHub issues. Use the **Feature
Request** template and describe:

- The problem you're trying to solve.
- The solution you'd like.
- Alternatives you've considered.

### Pull requests

1. **Fork** the repo and create your branch from `main`.
2. **Install dependencies**: `bun install`
3. **Make your changes**. Keep PRs focused — one feature or fix per PR.
4. **Build**: `bun run build` must pass with no errors.
5. **Lint**: `bun run lint` should be clean.
6. **Document**: update `README.md` and doc comments where relevant.
7. **Commit** using [Conventional Commits](https://www.conventionalcommits.org/):
   - `feat: add sortBy transform`
   - `fix: handle negative slice indices`
   - `docs: clarify YAML limitations`
8. **Open a pull request** and fill in the template.

## Development setup

```bash
git clone https://github.com/Cryptoteep/jsoncraft.git
cd jsoncraft
bun install
bun run build
```

Run the CLI locally:

```bash
bun run src/cli.ts query '$.store.book[*].author' examples/books.json
```

## Architecture

The library is organized into focused modules under `src/`:

| Module | Responsibility |
|--------|----------------|
| `types.ts` | Shared type definitions |
| `query.ts` | JSONPath query engine |
| `transform.ts` | Immutable transformations |
| `convert.ts` | Format conversion (YAML/CSV/JSONL/Properties/TOML) |
| `format.ts` | Pretty printing & ANSI colors |
| `diff.ts` | Deep diffing & patching |
| `merge.ts` | Merge strategies |
| `validate.ts` | Lightweight schema validation |
| `cli.ts` | Command-line interface |
| `index.ts` | Public API surface |

### Design principles

- **Zero dependencies.** This is a hard constraint. If a feature requires a
  dependency, it belongs in a separate optional package.
- **Immutability.** Transform functions never mutate their inputs.
- **Type safety.** Strict TypeScript everywhere. Avoid `any`.
- **Small surface.** Prefer a few powerful, composable functions over many
  narrow ones.
- **Runnable everywhere.** The core must work in Node, Bun, Deno, and browsers.
  Only the CLI may use Node-specific APIs.

## Style guide

- TypeScript with strict mode.
- 2-space indentation, no trailing whitespace.
- Prefer `const` and pure functions.
- Every public function has a JSDoc comment with at least one `@example`.
- Internal helpers are marked `@internal`.

## Adding a new transform

1. Add the function to `src/transform.ts`.
2. Export it from `src/index.ts`.
3. Add a JSDoc example.
4. (Optional) Wire it into the CLI in `src/cli.ts`.
5. Update `README.md` with usage.

## Releasing

Releases are handled by maintainers using semantic versioning:

- `patch`: bug fixes
- `minor`: backwards-compatible features
- `major`: breaking changes

## Questions?

Feel free to [open a discussion](https://github.com/Cryptoteep/jsoncraft/discussions)
or an issue. There are no silly questions.

Thanks again! 💚
