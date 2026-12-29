---
prev: false
next: false
title: Find the API for your task
description: Find the API for your task
pageClass: reference-index-page
---

# Find the API for your task

Each package has an entry page and focused reference topics. Choose the responsibility first, then the API family. Complex packages have deeper navigation; small packages stay compact.

| Package                               | Responsibility          | Topics |
| ------------------------------------- | ----------------------- | ------ |
| [fetcher](./fetcher/index.md)         | HTTP requests           | 6      |
| [decorator](./decorator/index.md)     | Declarative services    | 3      |
| [eventbus](./eventbus/index.md)       | Event delivery          | 2      |
| [eventstream](./eventstream/index.md) | SSE consumption         | 3      |
| [storage](./storage/index.md)         | Stored values           | 2      |
| [openapi](./openapi/index.md)         | OpenAPI type contracts  | 3      |
| [openai](./openai/index.md)           | Chat and token streams  | 2      |
| [react](./react/index.md)             | Component request state | 7      |

External integrations built on Fetcher live in their own repositories: Wow clients, OpenAPI client generation, and the data-view engine live in the [Wow repository](https://github.com/Ahoo-Wang/Wow/tree/main/typescript) ([Wow integration guide](../guides/integrations/wow.md)), and CoSec authentication lives in the [CoSec repository](https://github.com/Ahoo-Wang/CoSec) ([CoSec migration guide](../guides/integrations/cosec.md)).

## Use the right depth

Entry pages explain purpose, prerequisites, and topic choices; each package ends with a complete symbol index. Topic pages explain parameters, defaults, results, failures, and lifecycle. Use [Guides](../guides/index.md) for end-to-end work and [Start](../start/index.md) for your first integration.

Reference follows current public exports and implementations. A source file inside a package does not imply a public package import.
