---
title: 使用 Wow 生态包并从 Fetcher 5.x 迁移
description: 用 Wow 仓库维护的包替换 fetcher-wow、fetcher-generator、fetcher-viewer 与 5.x 中的 Wow React Hook。
---

# 使用 Wow 生态包并从 Fetcher 5.x 迁移

Fetcher 8 不再包含任何 Wow 客户端、OpenAPI 代码生成器或数据 Viewer 代码。自 Fetcher 6.0 起，这些包位于 [Wow 仓库](https://github.com/Ahoo-Wang/Wow/tree/main/typescript)的 `typescript/` 目录下，随 Wow 发布，文档见 [wow.ahoo.me](https://wow.ahoo.me)。依赖方向严格单向：Wow 的包以 Fetcher 为对等依赖，Fetcher 中没有任何代码依赖它们。

| Fetcher 5.x                                                  | Wow 仓库（`typescript/`）    |
| ------------------------------------------------------------ | ---------------------------- |
| `@ahoo-wang/fetcher-wow`                                     | `@ahoo-wang/wow-client`      |
| `@ahoo-wang/fetcher-react` 中的 Wow 查询 Hook                | `@ahoo-wang/wow-react`       |
| `@ahoo-wang/fetcher-generator`                               | `@ahoo-wang/wow-generator`   |
| `@ahoo-wang/fetcher-viewer` 与数据监控 Hook（已在 npm 弃用） | `@ahoo-wang/wow-view-engine` |

`@ahoo-wang/fetcher-react` 的其余部分（通用请求、查询、防抖、存储与事件 Hook）保留在本仓库中。

## 对等依赖兼容性与 `5.x` 分支

Wow 的 TypeScript 包将 `@ahoo-wang/fetcher`（以及按需使用的 `@ahoo-wang/fetcher-decorator`、`@ahoo-wang/fetcher-eventstream`、`@ahoo-wang/fetcher-openapi` 或 `@ahoo-wang/fetcher-react`）声明为对等依赖，搭配哪个 Fetcher 大版本以这些 `peerDependencies` 范围为准。安装前请核对目标版本：

```bash
npm view @ahoo-wang/wow-client peerDependencies
npm view @ahoo-wang/wow-react peerDependencies
```

| 应用现状            | 推荐方案                                                                                                                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fetcher 8           | 安装 `peerDependencies` 支持 Fetcher 8 的 Wow 发行版（`@ahoo-wang/wow-client`，按需加装 `@ahoo-wang/wow-react`、`@ahoo-wang/wow-generator` 或 `@ahoo-wang/wow-view-engine`）。           |
| Fetcher 5.x（存量） | 在替换掉 `@ahoo-wang/fetcher-wow`、`@ahoo-wang/fetcher-generator` 与 `@ahoo-wang/fetcher-viewer` 之前，留在 [`5.x` 分支](https://github.com/Ahoo-Wang/fetcher/tree/5.x)（npm `5.1.x`）。 |

## 从 Fetcher 5.x 迁移的步骤

1. 使用 `npm view` 确认目标 Wow 包的 `peerDependencies` 范围接受你准备升级到的 Fetcher 版本。
2. 移除旧的 5.x 包，并安装对应的 Wow 后继包：

   ```bash
   pnpm remove @ahoo-wang/fetcher-wow @ahoo-wang/fetcher-generator @ahoo-wang/fetcher-viewer
   pnpm add @ahoo-wang/wow-client
   pnpm add @ahoo-wang/wow-react        # 使用 Wow Hook 的 React 应用
   pnpm add -D @ahoo-wang/wow-generator # OpenAPI 客户端代码生成
   pnpm add @ahoo-wang/wow-view-engine  # 替代 fetcher-viewer
   ```

3. 参照 [wow.ahoo.me](https://wow.ahoo.me) 与 [`$fetcher-v6-migration` skill](../../skills/openapi-and-migration.md) 更新导入路径、CLI 命令（`wow-generator`）以及数据视图定义。
4. 将其余 `@ahoo-wang/fetcher*` 包升级到 `^8.1.0`。若应用同时使用了 `@ahoo-wang/fetcher-cosec`，请在升级到 Fetcher 8 前先完成 [CoSec 迁移指南](./cosec.md)。

[返回本任务组](./index.md)；[查看集成边界](../../architecture/integration-decisions.md)。
