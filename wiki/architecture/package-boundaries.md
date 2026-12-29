---
title: Package boundaries
description: Separate declared installation dependencies from runtime request paths, and see which packages moved to the Wow repository.
---

# Package boundaries

The core package has no internal runtime or peer dependencies. Select additional capabilities by their responsibility, then satisfy the selected packages' peer requirements. “Optional for your application” does not mean a declared peer can be ignored. See [packages/fetcher/package.json:31](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/package.json#L31).

## Declared internal peers

Every arrow below means **the source package declares the target as an internal peer dependency**. It is an installation graph, not a request call graph. Names abbreviate `@ahoo-wang/fetcher-*`; `fetcher` is `@ahoo-wang/fetcher`. EventBus and OpenAPI have no internal peers (OpenAPI supplies types only).

```mermaid
flowchart LR
  decorator --> fetcher
  eventstream --> fetcher
  storage --> eventbus
  openai --> fetcher & eventstream & decorator
  react --> fetcher & eventbus & storage
  openapi
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
```

| Layer                  | Responsibility and cost                                                                                                          | Manifest evidence                                                                                                                                                                                                                                    |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| fetcher                | HTTP defaults, interception, extraction; no internal dependency                                                                  | [packages/fetcher/package.json:31](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/package.json#L31)                                                                                                                                 |
| decorator              | Declarative services; metadata setup and runtime `reflect-metadata` dependency                                                   | [packages/decorator/package.json:62](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/decorator/package.json#L62)                                                                                                                             |
| eventbus / eventstream | Event delivery (no internal peers) / SSE processing (peers with core)                                                            | [packages/eventbus/package.json:26](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventbus/package.json#L26), [packages/eventstream/package.json:61](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/package.json#L61) |
| storage                | Storage events; additional state lifetime to own                                                                                 | [packages/storage/package.json:64](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/storage/package.json#L64)                                                                                                                                 |
| openai                 | Service-specific runtime client using core, decorators, and streams                                                              | [packages/openai/package.json:67](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/openai/package.json#L67)                                                                                                                                   |
| react                  | Request and integration Hooks; React peer (`^19.0.0`), direct `dequal` and `immer` dependencies; `/core` and `/fetcher` subpaths | [packages/react/package.json:74](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/package.json#L74)                                                                                                                                     |
| openapi                | OpenAPI 3 type vocabulary; neither sends requests nor validates input                                                            | [packages/openapi/src/index.ts:19](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/openapi/src/index.ts#L19)                                                                                                                                 |

## Installation is not execution

A React peer edge to storage or the event bus does not mean every Hook persists state or publishes events. Importing `@ahoo-wang/fetcher-react/core` loads only React, and `@ahoo-wang/fetcher-react/fetcher` loads only `@ahoo-wang/fetcher`, but the declared peers remain installation requirements; see [React subpath entries](../reference/react/index.md#subpath-entries). The [request lifecycle](./request-lifecycle.md) shows execution instead.

OpenAPI types themselves neither send requests nor validate input. React Compiler tooling listed as development dependencies does not by itself impose the repository's compiler pipeline on every consumer. Follow [declarative services](../guides/services/declarative-client.md) for service declarations, and see [runtime support](./runtime-support.md) before choosing consumer versions.

## Packages that moved to external repositories {#packages-that-moved-to-the-wow-repository}

Dependencies run one way only: **Wow → Fetcher** and **CoSec → Fetcher**. Nothing in this repository depends on `@ahoo-wang/wow-*` or `@ahoo-wang/cosec-*`.

| Former package                                                | Current package and repository                                                                        | Guide                                                                                                          |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `@ahoo-wang/fetcher-wow` (5.x)                                | `@ahoo-wang/wow-client` in [Wow `typescript/`](https://github.com/Ahoo-Wang/Wow/tree/main/typescript) | [Wow integration](../guides/integrations/wow.md), [wow.ahoo.me](https://wow.ahoo.me)                           |
| Wow query hooks in `@ahoo-wang/fetcher-react` (5.x)           | `@ahoo-wang/wow-react` in the Wow repository                                                          | [Wow integration](../guides/integrations/wow.md), [wow.ahoo.me](https://wow.ahoo.me)                           |
| `@ahoo-wang/fetcher-generator` (5.x)                          | `@ahoo-wang/wow-generator` in the Wow repository                                                      | [Wow integration](../guides/integrations/wow.md), [wow.ahoo.me](https://wow.ahoo.me)                           |
| `@ahoo-wang/fetcher-viewer`, data-monitor hooks (5.x, frozen) | Deprecated on npm; superseded by `@ahoo-wang/wow-view-engine` in the Wow repository                   | [Wow integration](../guides/integrations/wow.md), [wow.ahoo.me](https://wow.ahoo.me)                           |
| `@ahoo-wang/fetcher-cosec` & security hooks (6.x)             | `@ahoo-wang/cosec-fetcher` & `@ahoo-wang/cosec-react` in [CoSec](https://github.com/Ahoo-Wang/CoSec)  | [CoSec migration](../guides/integrations/cosec.md), [cosec.ahoo.me](https://cosec.ahoo.me/integration/clients) |

Legacy 5.x fixes remain on the [`5.x` branch](https://github.com/Ahoo-Wang/fetcher/tree/5.x), and CoSec 7.x compatibility remains on the [`6.x` branch](https://github.com/Ahoo-Wang/fetcher/tree/6.x). Follow the [Wow integration guide](../guides/integrations/wow.md) or [CoSec migration guide](../guides/integrations/cosec.md) when upgrading an application to Fetcher 8.
