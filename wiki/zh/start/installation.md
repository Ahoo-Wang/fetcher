---
title: 安装 Fetcher
description: 创建独立 ESM 项目并安装核心 HTTP 客户端。
---

# 安装 Fetcher

核心包支持 Node `>=18.20.8`。先创建独立目录，使样例不依赖本仓库的 workspace 链接：

```bash
mkdir fetcher-first-request
cd fetcher-first-request
```

创建启用 ESM 的 `package.json`：

```json
{
  "name": "fetcher-first-request",
  "private": true,
  "type": "module"
}
```

安装已发布的客户端与 TypeScript：

```bash
pnpm add @ahoo-wang/fetcher
pnpm add -D typescript
```

以上是消费者项目的设置。参与本仓库开发则需要 Node `>=22.12.0`、pnpm `10.34.9`，并使用[开发指南](../contributing/development.md)中的命令。

安装后继续[第一个请求](./first-request.md)。

## React 起点

已有 React 应用请使用 [React 示例的完整 peer 安装与挂载步骤](../examples/react.md)。UI Hook 需要在核心 HTTP 包之外安装 React peer 依赖；先按[起点选择](./index.md)确定任务。

## 仓库外的生态包

Wow 客户端、OpenAPI 客户端生成器与数据视图引擎位于 [Wow 仓库](https://github.com/Ahoo-Wang/Wow/tree/main/typescript)（`@ahoo-wang/wow-client`、`@ahoo-wang/wow-react`、`@ahoo-wang/wow-generator`、`@ahoo-wang/wow-view-engine`），见 [Wow 集成指南](../guides/integrations/wow.md)。CoSec 认证位于 [CoSec 仓库](https://github.com/Ahoo-Wang/CoSec)（`@ahoo-wang/cosec-fetcher`、`@ahoo-wang/cosec-react`），见 [CoSec 迁移指南](../guides/integrations/cosec.md)。
