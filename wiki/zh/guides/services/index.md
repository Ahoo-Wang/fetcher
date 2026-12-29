---
prev: false
title: 服务客户端
description: 按前提选择声明式服务客户端任务。
---

# 服务客户端

少量端点可以直接调用 Fetcher。当稳定端点在应用中反复出现时，可以使用 `@ahoo-wang/fetcher-decorator` 声明类型化服务类（需要支持 `experimentalDecorators: true` 的 TypeScript 编译器）。两者都不会创建后端路由。

- [声明服务方法](./declarative-client.md)

OpenAPI 3 的 TypeScript 类型定义见 [OpenAPI 参考](../../reference/openapi/index.md)。若需要从 OpenAPI 文档生成 TypeScript 客户端，请使用 [Wow 生态](../integrations/wow.md)中的 `@ahoo-wang/wow-generator`。

[全部指南](../index.md) · [集成决策](../../architecture/integration-decisions.md)
