# Fetcher

[![npm version](https://img.shields.io/npm/v/@ahoo-wang/fetcher.svg)](https://www.npmjs.com/package/@ahoo-wang/fetcher)
[![Build Status](https://github.com/Ahoo-Wang/fetcher/actions/workflows/ci.yml/badge.svg)](https://github.com/Ahoo-Wang/fetcher/actions)
[![codecov](https://codecov.io/gh/Ahoo-Wang/fetcher/graph/badge.svg?token=JGiWZ52CvJ)](https://codecov.io/gh/Ahoo-Wang/fetcher)
[![License](https://img.shields.io/npm/l/@ahoo-wang/fetcher.svg)](https://github.com/Ahoo-Wang/fetcher/blob/main/LICENSE)
[![npm downloads](https://img.shields.io/npm/dm/@ahoo-wang/fetcher.svg)](https://www.npmjs.com/package/@ahoo-wang/fetcher)
[![npm bundle size](https://img.shields.io/bundlephobia/minzip/%40ahoo-wang%2Ffetcher)](https://www.npmjs.com/package/@ahoo-wang/fetcher)
[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/Ahoo-Wang/fetcher)
[![Storybook](https://img.shields.io/badge/Storybook-交互式文档-FF4785)](https://fetcher.ahoo.me/storybook/)

[English](./README.md) · [文档](https://fetcher.ahoo.me/zh/) ·
[Skills](https://fetcher.ahoo.me/zh/skills/) ·
[Storybook](https://fetcher.ahoo.me/storybook/) ·
[npm](https://www.npmjs.com/package/@ahoo-wang/fetcher)

Fetcher 是围绕平台 `fetch` 构建的 TypeScript HTTP 客户端生态。先使用类型化请求、
拦截器、超时和流式响应；只有应用需要时，再添加 React、OpenAPI 类型或存储包。

## 安装

```bash
pnpm add @ahoo-wang/fetcher
```

需要 Node.js 18.20.8 或更高版本（本仓库开发需要 Node.js `>=22.12.0`）。

## 第一个请求

```ts
import { Fetcher, FetcherError } from '@ahoo-wang/fetcher';

interface User {
  id: string;
  name: string;
}

const api = new Fetcher({
  baseURL: 'https://api.example.com',
  timeout: 10_000,
});

try {
  const response = await api.get('/users/{id}', {
    urlParams: {
      path: { id: 'u-42' },
      query: { include: 'team' },
    },
  });
  const user: User = await response.json();
  console.log(user.name);
} catch (error) {
  if (error instanceof FetcherError) {
    console.error(error.message);
  }
}
```

## 按任务选择包

| 任务                    | 包                               |
| ----------------------- | -------------------------------- |
| HTTP 客户端与拦截器     | `@ahoo-wang/fetcher`             |
| 声明式服务类            | `@ahoo-wang/fetcher-decorator`   |
| 类型化事件              | `@ahoo-wang/fetcher-eventbus`    |
| Server-Sent Events      | `@ahoo-wang/fetcher-eventstream` |
| OpenAI Chat Completions | `@ahoo-wang/fetcher-openai`      |
| OpenAPI TypeScript 类型 | `@ahoo-wang/fetcher-openapi`     |
| React Hooks             | `@ahoo-wang/fetcher-react`       |
| 类型化存储              | `@ahoo-wang/fetcher-storage`     |

[选择包](https://fetcher.ahoo.me/zh/architecture/package-boundaries)说明 peer 依赖和最小可用组合。

### 已迁往 Wow 仓的包

与 Wow 紧耦合的包已迁到 [Wow 仓库](https://github.com/Ahoo-Wang/Wow/tree/main/typescript)，
版本跟随 Wow，依赖上面这些 fetcher 包：

| 原来                                  | 现在                                                                                                                        |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `@ahoo-wang/fetcher-wow`              | `@ahoo-wang/wow-client`                                                                                                     |
| `fetcher-react` 里的 Wow 查询 Hook    | `@ahoo-wang/wow-react`                                                                                                      |
| `@ahoo-wang/fetcher-generator`        | `@ahoo-wang/wow-generator`（命令 `wow-generator`）                                                                          |
| `@ahoo-wang/fetcher-view-engine`      | `@ahoo-wang/wow-view-engine`                                                                                                |
| `@ahoo-wang/fetcher-viewer`（已弃用） | 未迁移：冻结在 [`5.x` 分支](https://github.com/Ahoo-Wang/fetcher/tree/5.x)；由 `@ahoo-wang/wow-view-engine`（Wow 9.2+）替代 |

新包（包括 `@ahoo-wang/wow-view-engine`）自 Wow 首个稳定版 9.2.0 起已发布到 npm；自 Wow 9.2.1 起兼容 fetcher 6（peer 范围 `^5.1.5 || ^6.0.0`）。升级 5.x 应用时，先切换到 Wow 包（9.2.1 及以上），再升级 fetcher；使用 Wow 包的应用升级到 fetcher 8 之前，先确认它们的 fetcher peer 范围包含 8。迁移见 [Wow 集成指南](https://fetcher.ahoo.me/zh/guides/integrations/wow)；文档见 [wow.ahoo.me](https://wow.ahoo.me)。
fetcher 5.x 版本线继续从 `5.x` 分支发布修复。

### 已迁往 CoSec 仓的包

CoSec 认证已迁到 CoSec 仓库，版本跟随 CoSec，依赖上面这些 fetcher 包：

| 原来                          | 现在                       |
| ----------------------------- | -------------------------- |
| `@ahoo-wang/fetcher-cosec`    | `@ahoo-wang/cosec-fetcher` |
| `fetcher-react` 里的安全 Hook | `@ahoo-wang/cosec-react`   |

Fetcher 8 不含任何 CoSec 包：配合 fetcher 8 使用 `@ahoo-wang/cosec-fetcher` 与 `@ahoo-wang/cosec-react` 8.0.0 及以上版本，它们同时接受 fetcher 6.1.x 与 8。服务端仍运行 CoSec 7.x 的应用留在 fetcher 6.x（`6.x` 分支，npm dist-tag `latest-6`），其中的 `@ahoo-wang/fetcher-cosec` 继续可用。迁移见 [CoSec 迁移指南](https://fetcher.ahoo.me/zh/guides/integrations/cosec)；新旧对照见 [cosec.ahoo.me](https://cosec.ahoo.me/integration/clients)。

## 学习与构建

- [五分钟开始](https://fetcher.ahoo.me/zh/start/first-request)
- [理解请求生命周期](https://fetcher.ahoo.me/zh/architecture/request-lifecycle)
- [使用开发者实战指南](https://fetcher.ahoo.me/zh/guides/services/declarative-client)
- [使用理解包边界的 Agent Skills](https://fetcher.ahoo.me/zh/skills/)
- [查询包 API](https://fetcher.ahoo.me/zh/reference/)
- [体验交互工作流](https://fetcher.ahoo.me/storybook/)

## 参与贡献

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm test:unit
pnpm lint
```

聚焦包、集成、Wiki 和 Storybook 检查请参阅[贡献指南](https://fetcher.ahoo.me/zh/contributing/)。

## 许可证

[Apache License 2.0](./LICENSE)
