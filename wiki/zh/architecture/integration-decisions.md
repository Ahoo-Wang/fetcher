---
next: false
title: 集成决策
description: 按契约与维护责任比较客户端风格和服务集成。
---

# 集成决策

选择符合现有服务的最简单一层。当更高一层能消除已经存在的重复工作时再采用，并将配置成本和后端契约纳入决策。

## 直接调用还是声明式客户端

| 选择           | 适用情况                 | 你负责什么                              | 不适用情况                                  |
| -------------- | ------------------------ | --------------------------------------- | ------------------------------------------- |
| 直接 `Fetcher` | 少量调用或端点特有行为   | 路径、请求选项、结果选择、边界验证      | 大量重复端点声明容易各自漂移                |
| 装饰器服务     | 稳定方法适合集中声明服务 | metadata/编译器配置、参数注解、端点准确 | 不希望引入装饰器配置，或 API 主要是临时调用 |

两者共享同一套运行请求边界：核心实现请求与提取（[packages/fetcher/src/fetcher.ts:258](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/fetcher.ts#L258)），装饰器增加 metadata 运行依赖（[packages/decorator/package.json:65](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/decorator/package.json#L65)）。`@ahoo-wang/fetcher-openapi` 导出 OpenAPI 3 类型定义（[packages/openapi/src/index.ts:21](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/openapi/src/index.ts#L21)）供规范处理工具使用；若需要从 OpenAPI 文档生成 TypeScript 客户端，请使用 [Wow 仓库](https://github.com/Ahoo-Wang/Wow/tree/main/typescript)中的 `@ahoo-wang/wow-generator`（[Wow 集成指南](../guides/integrations/wow.md)）。注解与生成类型都不会在运行时验证响应，也不会补全缺失的服务端语义。

从 [HTTP 请求](../guides/http/requests.md)开始，端点重复时采用[声明式客户端](../guides/services/declarative-client.md)。配置细节见[装饰器参考](../reference/decorator/index.md)与 [OpenAPI 参考](../reference/openapi/index.md)。[peer 图](./package-boundaries.md)应与预期执行代码分别检查。

## 数据视图

Fetcher 不提供表格或数据视图组件。需要表格或筛选视图时，请将 [React 请求状态](../guides/react/index.md)与应用已在使用的 UI 表格组件组合起来，并将筛选、排序和分页留在数据服务中完成。若正在从已弃用的 5.x `@ahoo-wang/fetcher-viewer` 迁移，或准备采用 Wow 视图引擎（`@ahoo-wang/wow-view-engine`），见 [Wow 集成指南](../guides/integrations/wow.md)。

## 服务专用与生态集成

| 集成            | 所在仓库   | 所需契约                        | 服务/应用保留的责任                  |
| --------------- | ---------- | ------------------------------- | ------------------------------------ |
| SSE / OpenAI 流 | 本仓库     | 兼容事件流和载荷格式            | 部分结果 UX、取消及必要时的重连策略  |
| Wow CQRS 与查询 | Wow 仓库   | 命令结果/阶段及支持的查询 DSL   | 授权、租户隔离、幂等、投影新鲜度     |
| CoSec 认证      | CoSec 仓库 | CoSec 8 令牌/刷新协议与路由策略 | 令牌存储作用域、服务端授权、重放安全 |

SSE 提取要求可读响应体（[packages/eventstream/src/eventStreamResultExtractor.ts:49](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/eventStreamResultExtractor.ts#L49)）。继续阅读[流处理](../guides/streaming/index.md)、[Wow 集成](../guides/integrations/wow.md)或 [CoSec 迁移](../guides/integrations/cosec.md)。跨身份共享客户端或存储前阅读[运行环境](./runtime-support.md)；增加重试前阅读[失败模型](./failure-model.md)。
