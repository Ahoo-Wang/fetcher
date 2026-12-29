---
prev: false
title: 选择接入起点
description: 根据现有应用，从 HTTP 客户端或 React 请求开始接入。
---

# 选择接入起点

Fetcher 在原生 Fetch 之上提供可复用的请求配置与结果处理。先选择需要得到的第一个结果；普通 HTTP 应用不需要 UI 框架或平台后端。

| 当前起点                             | 前提                                    | 第一个结果                                                                        |
| ------------------------------------ | --------------------------------------- | --------------------------------------------------------------------------------- |
| TypeScript 或 JavaScript HTTP 客户端 | 支持 Fetch 的运行环境及核心包           | [安装](./installation.md)，然后对配套本地服务执行[第一个请求](./first-request.md) |
| 已有 React 应用                      | 兼容的 React、Fetcher peer 依赖和打包器 | [运行 React 示例](../examples/react.md)，展示加载、数据、错误与取消               |

可运行的 HTTP 和 Storybook 示例使用确定性夹具。移入应用时，必须提供示例中写明的路由与响应 JSON。安装客户端不会创建服务端。

已有 API 契约时，可以使用 TypeScript 装饰器[声明服务方法](../guides/services/declarative-client.md)。接入存储事件或外部平台集成前，先查看[集成指南](../guides/integrations/index.md)——[Wow 客户端、OpenAPI 代码生成与数据视图](../guides/integrations/wow.md)位于 Wow 仓库，[CoSec 认证](../guides/integrations/cosec.md)位于 CoSec 仓库。

继续选择[下一项任务](./next-steps.md)，或先[评估架构](../architecture/index.md)再决定组件。
