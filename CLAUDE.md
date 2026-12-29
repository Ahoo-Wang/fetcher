# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Read [AGENTS.md](./AGENTS.md) (and any applicable nested `AGENTS.md`, such as `packages/<package>/AGENTS.md` or `wiki/AGENTS.md`) for repository rules, verification requirements, skills/docs maintenance, and change boundaries.

## Project Overview

Fetcher is a modular HTTP client ecosystem built on the native Fetch API. It provides an Axios-like experience with interceptor-powered middleware, TypeScript-first design, and native LLM streaming API support. Published as an npm monorepo under `@ahoo-wang/*`.

## Build & Development Commands

```bash
# Install dependencies
pnpm install

# Build all packages
pnpm build

# Run unit tests (all packages)
pnpm test:unit

# Run integration tests (required cases; starts a local JSONPlaceholder server)
pnpm test:it

# Run the advisory integration cases that reach public-internet hosts
pnpm test:it:external

# Run tests for a single package
pnpm --filter @ahoo-wang/fetcher test
pnpm --filter @ahoo-wang/fetcher-react test

# Run a single test file
pnpm --filter @ahoo-wang/fetcher exec vitest run test/fetcher.test.ts

# Lint all packages
pnpm lint

# Format code
pnpm format

# Clean all build artifacts
pnpm clean

# Storybook (http, events, storage and react stories)
pnpm storybook

# Update version across all packages
pnpm update-version <version>
```

Each package also supports its own scripts directly: `pnpm --filter <package-name> <script>`.

## Monorepo Structure

pnpm workspaces monorepo with 8 packages in `packages/` plus `integration-test/` and `wiki/`. Dependency versions are centralized via the `catalog:` protocol in `pnpm-workspace.yaml`.

### Package Dependency Graph

```
openapi  (standalone types, no internal deps)
eventbus (standalone typed event bus, no internal deps)
  +-- storage (depends on eventbus)

fetcher  (core HTTP client, no internal deps)
  +-- decorator   (depends on fetcher, uses reflect-metadata)
  +-- eventstream (depends on fetcher, adds SSE/LLM streaming via side-effect import)
  +-- openai      (depends on fetcher + eventstream + decorator)
  +-- react       (depends on fetcher + eventbus + storage)
```

### Moved to the Wow repository

The Wow-coupled packages live in [Ahoo-Wang/Wow](https://github.com/Ahoo-Wang/Wow/tree/main/typescript) under `typescript/`, versioned with Wow: `@ahoo-wang/wow-client` (was `fetcher-wow`), `@ahoo-wang/wow-react` (the Wow hooks from `fetcher-react`), `@ahoo-wang/wow-view-engine` (was `fetcher-view-engine`) and `@ahoo-wang/wow-generator` (was `fetcher-generator`). `@ahoo-wang/fetcher-viewer` (deprecated on npm, replaced by `@ahoo-wang/wow-view-engine`) and the data-monitor hooks were not moved; they stay on the `5.x` branch, which keeps the 5.x line. The new packages, `@ahoo-wang/wow-view-engine` included, are on npm from Wow 9.2.0 (first stable release); from Wow 9.2.1 their fetcher peer range is `^5.1.5 || ^6.0.0`. The 5.x line (`5.x` branch, 5.1.x on npm) still carries `@ahoo-wang/fetcher-wow`, the Wow hooks in `@ahoo-wang/fetcher-react`, `@ahoo-wang/fetcher-generator` and `@ahoo-wang/fetcher-viewer` for existing consumers; users upgrading to 6.0 switch to the Wow packages (9.2.1 or later) first. Docs: https://wow.ahoo.me.

### Moved to the CoSec repository

CoSec authentication lives in the CoSec repository under `typescript/`, versioned with CoSec: `@ahoo-wang/cosec-fetcher` (was `fetcher-cosec`) and `@ahoo-wang/cosec-react` (the security hooks from `fetcher-react`). Docs: https://cosec.ahoo.me/integration/clients; migration page: `wiki/guides/integrations/cosec.md`. Fetcher 6.x (`6.x` branch) is the last line that carries `@ahoo-wang/fetcher-cosec`, for applications whose server runs CoSec 7.x; fetcher 8 carries none.

Dependencies run one way, **Wow → fetcher** and **CoSec → fetcher**: no package, integration test or documentation example here may depend on `@ahoo-wang/wow-*`, `@ahoo-wang/cosec-*` or `@ahoo-wang/fetcher-cosec` (checked by `.github/scripts/dependency-direction.mjs` in Engineering Quality). `downstream-wow.yml` runs Wow's TypeScript tests against changes to the core packages Wow uses: `fetcher`, `decorator`, `eventstream`, `openapi`, and `react` (advisory). `downstream-cosec.yml` does the same for CoSec's TypeScript against its peers `fetcher`, `eventbus` and `storage`, on CoSec's own Node and pnpm (advisory).

### Package Build Config

All packages use Vite for building with `unplugin-dts` for type declarations. Each package outputs:

- ESM: `dist/index.es.js`, typed by `dist/index.d.ts` (`exports[...].import`)
- UMD: `dist/index.umd.cjs`, typed by `dist/index.d.cts` (`exports[...].require`)

unplugin-dts emits both declaration sets (`outDirs: [{ dir: 'dist', moduleFormat: 'cjs' }, 'dist']`) with runtime extensions on relative specifiers, so types resolve under node16/nodenext. `pnpm check:package-types` (after `pnpm build`) packs every published package and checks it with `@arethetypeswrong/cli`; it runs in Engineering Quality.

The React package also uses `@vitejs/plugin-react` with React Compiler.

### Testing

- **Unit tests**: Vitest with `@vitest/coverage-v8` for coverage
- **Browser tests**: `@vitest/browser` with Playwright (Storybook interaction tests, `pnpm test:storybook`)
- **Integration tests**: Separate `integration-test` workspace with real API calls
- **MSW**: Used for HTTP mocking in unit tests (fetcher package)
- **Vitest globals**: `globals: true` — use `describe`, `it`, `expect`, `vi` without imports
- **React tests**: Run in `jsdom` environment
- **Node >=25 local hint**: Pass `NODE_OPTIONS=--no-experimental-webstorage` when running local tests if Node's experimental Web Storage global interferes with browser-vs-server storage detection
- Test files live in each package's `test/` directory and follow the `*.test.ts` / `*.test.tsx` naming convention
- ESLint: 7 of 8 packages lint test files (ignoring only `['dist', 'coverage', 'node_modules']`); `packages/react` ignores `*.test.ts`, `*.test.tsx`, and `*.stories.tsx`, and root `eslint.config.js` ignores `**/dist/**`, `**/coverage/**`, `**/**.test.ts`, and `**/node_modules/**`

## Architecture

### Core (`packages/fetcher`)

The foundation HTTP client. Key concepts:

- **Fetcher**: Main client class wrapping native Fetch with baseURL, timeout, and interceptors
- **NamedFetcher**: Named registry pattern for managing multiple fetcher instances
- **FetcherRegistrar**: Registry for named fetchers, used by decorator and other packages
- **Interceptor system**: Ordered request/response/error interceptors via `InterceptorManager`
- **UrlBuilder**: Handles path parameter templates (`{id}` / `:id`) and query parameters

### Decorator (`packages/decorator`)

Uses `reflect-metadata` to create declarative API service classes:

- `@api(basePath, options)` - class-level decorator for service definition
- `@get/@post/@put/@del/@patch` - method decorators for HTTP verbs
- `@path/@query/@header/@body` - parameter decorators for argument binding
- Methods are auto-implemented; throw `autoGeneratedError()` as placeholder

### EventStream (`packages/eventstream`)

**Side-effect module** - importing `@ahoo-wang/fetcher-eventstream` patches `Response.prototype` with `eventStream()` and `jsonEventStream()` methods. This is the mechanism for SSE/LLM streaming support.

## Code Style

- **TypeScript strict mode** enabled across all packages
- **Root tsconfig** enables `experimentalDecorators` and `emitDecoratorMetadata` (supports decorator package)
- **Prettier** config: single quotes, trailing commas, semicolons, 80 char width, no arrow parens
- **ESLint**: `@typescript-eslint/no-explicit-any` is `'warn'` across the root config and all packages
- **ESLint**: `@typescript-eslint/consistent-type-imports` with `prefer: "type-imports"` is `'error'` across all 8 packages as well as `integration-test` and story files
- **ES modules**: `"type": "module"` throughout
- All source files have Apache 2.0 license headers
- Chinese READMEs (`README.zh-CN.md`) maintained alongside English ones
- Each package has an `analyze` script (`vite-bundle-analyzer`) for bundle size inspection
