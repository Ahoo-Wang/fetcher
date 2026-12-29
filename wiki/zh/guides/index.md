---
prev: false
next: false
title: 完成应用开发任务
description: 选择 HTTP、服务、流、React 或平台集成任务。
---

# 完成应用开发任务

按需要完成的任务选择指南。初次接入 Fetcher，先[得到一个可运行结果](../start/index.md)。

- [HTTP 请求](./http/index.md)：支持 Fetch 的运行环境与核心包。连接业务 API 前先运行本地 HTTP 示例。
- [服务客户端](./services/index.md)：少量端点可以直接调用 Fetcher，或使用 TypeScript 装饰器声明类型化服务方法。OpenAPI 客户端代码生成位于 [Wow 生态](./integrations/wow.md)。
- [流式消费](./streaming/index.md)：运行环境需要 Fetch、Response body 和 ReadableStream。服务端必须输出 SSE 帧；普通 JSON 响应不是事件流。长时间读取需要由调用者持有取消信号。
- [React 数据流](./react/index.md)：从已具备声明 peer 依赖的 React 应用开始。可运行 React 示例提供确定性后端夹具；生产路由仍归应用负责。
- [平台集成](./integrations/index.md)：无需平台服务端即可组合存储与类型化事件总线，或接入基于 Fetcher 构建的外部 [Wow](./integrations/wow.md) 与 [CoSec](./integrations/cosec.md) 包。安装前核对所选包的 peer 依赖。

使用[完整示例](../examples/index.md)获得可执行基线；通过[架构与选型](../architecture/index.md)理解资源归属与采用代价。
