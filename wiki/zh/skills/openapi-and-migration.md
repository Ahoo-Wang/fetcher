---
title: OpenAPI 与迁移
description: OpenAPI 类型与 5.x 到 6.0 迁移工作流 — Fetcher agent workflows
pageClass: skills-page
---

# OpenAPI 与迁移

根据任务的输入和输出选择 Skill。在 TypeScript 中处理 OpenAPI 3.0/3.1 规范时使用 `$fetcher-openapi-types`，评估或升级 Fetcher 5.x 代码库时使用 `$fetcher-v6-migration`。

| 任务              | Skill                                                                                                            | 参考资料                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| OpenAPI 类型      | [`$fetcher-openapi-types`](https://github.com/Ahoo-Wang/fetcher/blob/main/skills/fetcher-openapi-types/SKILL.md) | [openapi](../reference/openapi/index.md)                                               |
| 从 5.x 升级到 6.0 | [`$fetcher-v6-migration`](https://github.com/Ahoo-Wang/fetcher/blob/main/skills/fetcher-v6-migration/SKILL.md)   | [6.0 发布说明](https://github.com/Ahoo-Wang/fetcher/blob/main/docs/releases/v6.0.0.md) |

OpenAPI 客户端代码生成（`@ahoo-wang/wow-generator`）与 Wow CQRS 客户端已迁往 Wow 仓库，见 [Wow 集成](../guides/integrations/wow.md)。若继续从 6.x 升级到 Fetcher 8 并涉及 CoSec 认证，见 [CoSec 迁移](../guides/integrations/cosec.md)。

## 提供这些上下文

处理 OpenAPI 时，说明目标 OpenAPI 3.0/3.1 版本、是否涉及 `$ref` 解析或 `x-*` 扩展，以及纯类型边界（`import type`）。执行迁移时，提供 `package.json`、锁文件或已安装版本、React 版本，以及仓库是否使用了 Wow、CoSec 或 Viewer 包。

## 验收结果

核对 `@ahoo-wang/fetcher-openapi` 是否仅使用 `import type`，以及所有 `X | Reference` 槽位是否做了 `$ref` 收窄。迁移任务中，确认每条阻塞用法都附带文件与行号，核对 npm 上的 peer 依赖版本，并在改写后运行类型检查与测试套件。

[安装与完整目录](./index.md)
