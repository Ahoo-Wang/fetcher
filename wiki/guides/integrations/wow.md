---
title: Use the Wow Packages and Migrate from Fetcher 5.x
description: Replace fetcher-wow, fetcher-generator, fetcher-viewer, and the 5.x Wow React hooks with the packages maintained in the Wow repository.
---

# Use the Wow Packages and Migrate from Fetcher 5.x

Fetcher 8 ships no Wow client, OpenAPI code generator, or data-viewer packages. Since Fetcher 6.0, those packages live in the [Wow repository](https://github.com/Ahoo-Wang/Wow/tree/main/typescript) under `typescript/`, are released with Wow, and are documented at [wow.ahoo.me](https://wow.ahoo.me). Dependencies run one way only: the Wow packages depend on Fetcher as peer dependencies; nothing in Fetcher depends on them.

| Fetcher 5.x                                                            | Wow repository (`typescript/`) |
| ---------------------------------------------------------------------- | ------------------------------ |
| `@ahoo-wang/fetcher-wow`                                               | `@ahoo-wang/wow-client`        |
| Wow query hooks in `@ahoo-wang/fetcher-react`                          | `@ahoo-wang/wow-react`         |
| `@ahoo-wang/fetcher-generator`                                         | `@ahoo-wang/wow-generator`     |
| `@ahoo-wang/fetcher-viewer` and data-monitor hooks (deprecated on npm) | `@ahoo-wang/wow-view-engine`   |

The rest of `@ahoo-wang/fetcher-react` (general request, query, debounce, storage, and event hooks) stays in this repository.

## Peer compatibility and the `5.x` branch

The Wow TypeScript packages declare `@ahoo-wang/fetcher` (and `@ahoo-wang/fetcher-decorator`, `@ahoo-wang/fetcher-eventstream`, `@ahoo-wang/fetcher-openapi`, or `@ahoo-wang/fetcher-react` where used) as peer dependencies, and those peer ranges decide which Fetcher major version a given Wow release supports. Check the version you plan to install:

```bash
npm view @ahoo-wang/wow-client peerDependencies
npm view @ahoo-wang/wow-react peerDependencies
```

| Your application runs | Packages to install                                                                                                                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fetcher 8             | Install the Wow release whose `peerDependencies` include Fetcher 8 (`@ahoo-wang/wow-client`, and `@ahoo-wang/wow-react`, `@ahoo-wang/wow-generator`, or `@ahoo-wang/wow-view-engine` as needed).     |
| Fetcher 5.x (legacy)  | Stay on the [`5.x` branch](https://github.com/Ahoo-Wang/fetcher/tree/5.x) (npm `5.1.x`) until you replace `@ahoo-wang/fetcher-wow`, `@ahoo-wang/fetcher-generator`, and `@ahoo-wang/fetcher-viewer`. |

## Steps to migrate from Fetcher 5.x

1. Check the target Wow package `peerDependencies` with `npm view` so your chosen Wow release accepts the Fetcher version you are upgrading to.
2. Replace the legacy 5.x packages with their Wow successors:

   ```bash
   pnpm remove @ahoo-wang/fetcher-wow @ahoo-wang/fetcher-generator @ahoo-wang/fetcher-viewer
   pnpm add @ahoo-wang/wow-client
   pnpm add @ahoo-wang/wow-react        # React applications using Wow hooks
   pnpm add -D @ahoo-wang/wow-generator # OpenAPI client generation
   pnpm add @ahoo-wang/wow-view-engine  # Replacing fetcher-viewer
   ```

3. Update imports, CLI commands (`wow-generator`), and view definitions using the current documentation at [wow.ahoo.me](https://wow.ahoo.me) and the [`$fetcher-v6-migration` skill](../../skills/openapi-and-migration.md).
4. Upgrade the remaining `@ahoo-wang/fetcher*` packages to `^8.1.0`. If your application also used `@ahoo-wang/fetcher-cosec`, follow the [CoSec migration guide](./cosec.md) before upgrading to Fetcher 8.

[Return to this task group](./index.md); [review integration boundaries](../../architecture/integration-decisions.md).
