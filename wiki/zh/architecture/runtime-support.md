---
title: 运行环境与 SSR
description: 检查平台能力，并在共享客户端前界定可变身份状态的作用域。
---

# 运行环境与 SSR

先确定运行环境，再决定共享哪些客户端对象。核心将传输委托给原生 Fetch，或委托给运行时、框架通过客户端 `fetch` 选项提供的 `fetch`（Tauri、埋点、测试）；存储和 React 层还引入平台与生命周期前提。

| 环境        | 前提                                                                 | 应用责任                                                                                                                      |
| ----------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 浏览器 HTTP | Fetch 及端点所用的原生请求/响应 API                                  | 与服务端一起配置来源、CORS、Cookie 和响应验证                                                                                 |
| 浏览器 SSE  | 可读响应体及管线所用的流 API                                         | 管理流消费与取消                                                                                                              |
| Node 消费者 | 库清单声明 Node `>=18.20.8`                                          | 检查所选包及实际依赖链；CI 在 Node 20.19.0 与 22.12.0 上用 `require()` 与 `import()` 加载每个打包入口，并非每个工具的实测矩阵 |
| 仓库开发    | Node `>=22.12.0`、pnpm `10.34.9`                                     | 使用仓库工具链构建和测试                                                                                                      |
| React       | peer 为 React `^19.0.0`；仓库开发与测试使用 React/ReactDOM `^19.3.1` | 验证框架的 SSR 导入/渲染/水合路径；不能据此推断支持 React 18                                                                  |

要求来源为 [packages/fetcher/package.json:31](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/package.json#L31)、[package.json:41](https://github.com/Ahoo-Wang/fetcher/blob/main/package.json#L41)、[pnpm-workspace.yaml:39](https://github.com/Ahoo-Wang/fetcher/blob/main/pnpm-workspace.yaml#L39) 及[包清单](./package-boundaries.md)。流提取检查响应体的实现见 [packages/eventstream/src/eventStreamResultExtractor.ts:49](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/eventStreamResultExtractor.ts#L49)。

## 只在预期身份作用域内共享配置

客户端可以复用稳定的服务默认配置，但 `headers`、`timeout` 和 `urlBuilder` 都可变，registrar 是保存在 `globalThis` 上的进程级单例，第二份包副本也共享它。SSR 为每个入站用户请求修改共享客户端授权头，可能使请求使用另一个请求的身份。使用请求作用域客户端，或通过请求选项传入身份而不修改共享默认值；相关 token/存储状态也要限定作用域。见 [packages/fetcher/src/fetcher.ts:143](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/fetcher.ts#L143) 和 [packages/fetcher/src/fetcherRegistrar.ts:172](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/fetcherRegistrar.ts#L172)。

`getStorage()` 在存在 `window` 且 `localStorage` 可访问时使用浏览器 localStorage，否则每次创建新的内存实现（包括在受限环境中访问 `localStorage` 抛错时回退）。这种回退不会建立服务端请求作用域，也不会跨进程持久化。涉及这些约束时，应明确选择存储实现和生命周期。请求级存储请使用默认总线，或传入 `SerialTypedEventBus`。未显式传入 `messenger` 时，只要运行环境中既没有 `document` 也没有 `WorkerGlobalScope`，`BroadcastTypedEventBus` 默认使用仅本地投递的 messenger（[packages/eventbus/src/broadcastTypedEventBus.ts:31](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventbus/src/broadcastTypedEventBus.ts#L31)），避免服务端不同请求通过进程级 `BroadcastChannel` 相互串扰；若需要跨线程广播，显式传入 `BroadcastChannelMessenger` 即可。见 [packages/storage/src/env.ts:42](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/storage/src/env.ts#L42) 与[存储运行环境参考](../reference/storage/serialization-and-runtime.md)。

## 按用户隔离 React 状态

React Hook 把状态保存在挂载的组件内部，不在组件或请求之间缓存响应。在服务端渲染时，Hook 仍使用传给它的客户端与存储，因此上面的身份规则同样适用于你传入的客户端。`useKeyStorage`（以及基于它的 `useImmerKeyStorage`）在服务端不读取存储：服务端与水合期间渲染默认值，随后渲染存储值，因此水合结果与服务端 HTML 一致。租户或用户变化时重新挂载子树，可以分隔 UI 状态；服务端仍须实施访问控制。具体 SSR 框架仍需要导入、渲染和水合验证，本章不代表所有框架已通过认证。

继续阅读[共享客户端](../guides/http/shared-client.md)、[存储与事件](../guides/integrations/storage-and-events.md)和[状态所有权](./state-and-resources.md)。
