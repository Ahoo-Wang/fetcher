---
prev: false
next: false
title: 按任务查阅 API
description: 按任务查阅 API
pageClass: reference-index-page
---

# 按任务查阅 API

每个包提供入口页和专题目录。先选择职责，再进入需要的 API 家族；复杂包拆分更细，简单包保持紧凑。

| 包                                    | 职责             | 专题数 |
| ------------------------------------- | ---------------- | ------ |
| [fetcher](./fetcher/index.md)         | HTTP 请求        | 6      |
| [decorator](./decorator/index.md)     | 声明式服务       | 3      |
| [eventbus](./eventbus/index.md)       | 事件投递         | 2      |
| [eventstream](./eventstream/index.md) | SSE 消费         | 3      |
| [storage](./storage/index.md)         | 值存储           | 2      |
| [openapi](./openapi/index.md)         | OpenAPI 类型契约 | 3      |
| [openai](./openai/index.md)           | 对话与 token 流  | 2      |
| [react](./react/index.md)             | 组件请求状态     | 7      |

基于 Fetcher 构建的外部集成包在各自仓库维护：Wow 客户端、OpenAPI 客户端生成器与数据视图引擎位于 [Wow 仓库](https://github.com/Ahoo-Wang/Wow/tree/main/typescript)（[Wow 集成指南](../guides/integrations/wow.md)），CoSec 认证位于 [CoSec 仓库](https://github.com/Ahoo-Wang/CoSec)（[CoSec 迁移指南](../guides/integrations/cosec.md)）。

## 如何使用参考

入口页说明用途、前提与专题选择；每个包末尾提供完整符号索引。专题页说明参数、默认值、返回值、失败与生命周期。完整业务流程见 [Guides](../guides/index.md)，首次接入从[入门](../start/index.md)开始。

参考以当前包公开导出和实现为依据；内部源码存在并不意味着可以从包入口导入。
