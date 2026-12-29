---
title: 状态与资源所有权
description: 明确请求状态、旧结果、订阅和资源清理由谁负责。
---

# 状态与资源所有权

把组件连到请求 Hook 前，先确定每个值归谁管理。Hook 能够防止旧结果覆盖自身状态，并不意味着它拥有你的数据源或能撤销服务端工作。

## 应用、Hook 与服务

下图箭头表示传入的数据或请求的动作，是所有权交互图，不是包依赖图。

```mermaid
flowchart LR
  App[应用] -->|创建执行器并处理错误| Hook[React Hook]
  Hook -->|带取消信号运行执行器| Server[应用服务]
  Server -->|结果或失败| Hook
  Hook -->|loading result error| UI[应用界面]
  App -->|查询输入与数据整理| UI
  classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
```

| 状态或资源                         | 所有者与更新路径                                                                       | 清理或限制                                                                                                                                                  |
| ---------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hook `loading/result/error/status` | `useExecutePromise` 持有一个状态值；只有 `AbortController` 为当前的执行可以写入        | 新执行、`abort()`、`reset()` 和卸载会中止 controller；执行器必须使用它停止实际工作                                                                          |
| Hook exchange                      | `useFetcher` 从 `result` 或 `ExchangeError` 派生，选择显式或注册客户端                 | 共享客户端状态有独立生命周期                                                                                                                                |
| 查询输入                           | 应用状态；内容变化时 `useQuery` / `useFetcherQuery` 重新执行（`undefined` 表示未就绪） | Hook 不在组件之间缓存响应；共享数据请通过自己的状态或服务                                                                                                   |
| 防抖定时器                         | 防抖 Hook 管理自己的定时器；防抖查询防抖的是查询值（`pending`、`flush()`）             | 在 `useDebouncedExecutePromise`/`useDebouncedFetcher` 上，`abort()`/`reset()` 会同时取消定时器；在防抖查询上，等待中的查询变化与活动请求 `abort()` 相互独立 |
| 行数据、总数与视图偏好             | 应用及其服务                                                                           | 筛选、排序、分页和持久化由应用决定                                                                                                                          |

Hook 行为见 [packages/react/src/core/useExecutePromise.ts:122](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/core/useExecutePromise.ts#L122)、[packages/react/src/core/useQuery.ts:58](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/core/useQuery.ts#L58) 和 [packages/react/src/fetcher/useFetcher.ts:63](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/fetcher/useFetcher.ts#L63)。`abort()` 和 `reset()` 都会取消在途执行；`abort()` 保留已完成的结果，`reset()` 清除它。

旧结果保护只防止旧响应覆盖更新的 UI 状态；它不负责授权，不会撤销已发送的命令，也不保证随后的读取能看到之前的写入。这些应与服务一起决定。

## 身份变化与资源释放

租户或用户变化时，重新挂载持有请求状态的子树，避免 Hook 结果跨身份残留。存储键和事件总线也按同一身份划分。

| 资源                   | 释放做什么                                                                                                                           | 创建者仍需管理什么                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| React 事件订阅         | effect 清理移除它自己建立的订阅，不会移除同名的其他订阅者处理器                                                                      | 共享总线生命周期                                                               |
| KeyStorage             | `destroy()` 移除自身事件处理器并关闭自己创建的总线；`reload()` 从底层存储刷新且不丢弃晚到的跨标签写入，跨标签删除对 `get()` 保持权威 | 持久化数据及通过 `eventBus` 传入的总线；默认串行总线是本地事件，不是跨标签同步 |
| BroadcastTypedEventBus | `destroy()` 关闭自己创建的 messenger；通过 `options.messenger` 传入的只分离                                                          | 通过 `options.messenger` 传入的 messenger：总线销毁后自行关闭                  |

见 [packages/react/src/eventbus/useEventSubscription.ts:98](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/eventbus/useEventSubscription.ts#L98)、[packages/storage/src/keyStorage.ts:232](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/storage/src/keyStorage.ts#L232)、[packages/storage/src/keyStorage.ts:388](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/storage/src/keyStorage.ts#L388)、[packages/storage/src/keyStorage.ts:657](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/storage/src/keyStorage.ts#L657) 和 [packages/eventbus/src/broadcastTypedEventBus.ts:299](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventbus/src/broadcastTypedEventBus.ts#L299)。继续阅读 [React 清理](../guides/react/cleanup.md)、[存储与事件](../guides/integrations/storage-and-events.md)及 [SSR 作用域](./runtime-support.md)。
