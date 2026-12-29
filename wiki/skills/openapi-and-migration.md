---
title: OpenAPI and migration
description: OpenAPI types and 5.x-to-6.0 migration workflows — Fetcher agent workflows
pageClass: skills-page
---

# OpenAPI and migration

Choose a skill from the task’s inputs and outputs. Use `$fetcher-openapi-types` when working with OpenAPI 3.0/3.1 specifications in TypeScript, and `$fetcher-v6-migration` when auditing or upgrading a Fetcher 5.x codebase.

| Task              | Skill                                                                                                            | Reference                                                                                   |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| OpenAPI types     | [`$fetcher-openapi-types`](https://github.com/Ahoo-Wang/fetcher/blob/main/skills/fetcher-openapi-types/SKILL.md) | [openapi](../reference/openapi/index.md)                                                    |
| Upgrade 5.x → 6.0 | [`$fetcher-v6-migration`](https://github.com/Ahoo-Wang/fetcher/blob/main/skills/fetcher-v6-migration/SKILL.md)   | [6.0 release notes](https://github.com/Ahoo-Wang/fetcher/blob/main/docs/releases/v6.0.0.md) |

Client code generation (`@ahoo-wang/wow-generator`) and Wow CQRS clients moved to the Wow repository; see [Wow integration](../guides/integrations/wow.md). When continuing from 6.x to Fetcher 8 with CoSec authentication, see [CoSec migration](../guides/integrations/cosec.md).

## Provide this context

For OpenAPI work, supply the target OpenAPI 3.0/3.1 version, whether `$ref` resolution or `x-*` extensions are needed, and the type-only boundary (`import type`). For migration work, supply `package.json`, lockfile or installed versions, React version, and whether the repository uses Wow, CoSec, or Viewer packages.

## Review the result

Verify `import type` usage for `@ahoo-wang/fetcher-openapi` and confirm `$ref` narrowing on `X | Reference` slots. For migrations, verify every blocking usage has a file-and-line finding, confirm peer versions against npm, and run type-checking and package tests after rewrites.

[Installation and full catalog](./index.md)
