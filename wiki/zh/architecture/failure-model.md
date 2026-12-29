---
title: 失败模型
description: 在失败实际发生的边界处理传输、HTTP、提取、Hook 和流错误。
---

# 失败模型

在操作完成的边界处理失败。收到 HTTP 响应、解码 JSON 和消费事件流是不同操作；前一阶段成功不保证下一阶段成功。

| 失败               | 出现位置                                                                                  | 应用决策                                               |
| ------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 非法路径参数       | 请求发送前的 URL 模板解析阶段（拒绝 `.`、`..`、`%2e` 或会导致主机劫持的空首段）           | 在调用客户端前校验不可信的路由参数                     |
| 网络拒绝           | 请求拦截管线，通常包装为 `ExchangeError`                                                  | 检查底层原因，决定重放是否安全                         |
| 非 2xx HTTP 状态   | 默认状态验证以 `HttpStatusValidationError` 本身拒绝，它是携带 exchange 的 `ExchangeError` | 处理服务错误响应和状态；HTTP 2xx 仍需业务结果检查      |
| JSON 或自定义提取  | exchange 管线之后，直接拒绝给 `request()` 调用方                                          | 在消费结果处捕获，并验证使用的字段                     |
| 错误拦截器自身抛错 | 中止错误阶段；替换 `exchange.error` 并仍以 `ExchangeError` 拒绝（抛出值在 `cause`）       | 捕获错误拦截器或回调抛出的异常时检查 `error.cause`     |
| SSE 读取/转换失败  | 异步迭代流期间（含 OpenAI `200` 错误帧触发的 `ChatStreamError`）                          | 处理部分输出、按需捕获 `ChatStreamError` 并释放 reader |

路径参数校验见 [packages/fetcher/src/urlTemplateResolver.ts:231](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/urlTemplateResolver.ts#L231)；默认状态验证见 [packages/fetcher/src/validateStatusInterceptor.ts:209](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/validateStatusInterceptor.ts#L209)；包装、原样抛出与恢复见 [packages/fetcher/src/interceptorManager.ts:240](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/interceptorManager.ts#L240)；提取见 [packages/fetcher/src/fetcher.ts:258](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/fetcher.ts#L258) 和 [packages/fetcher/src/resultExtractor.ts:71](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/resultExtractor.ts#L71)。状态失败直接满足 `instanceof HttpStatusValidationError`。超时或网络失败会被包装，仅在外层检查 `instanceof FetchTimeoutError` 会遗漏；应检查 `ExchangeError` 的 cause，见[失败指南](../guides/http/failures.md)和[错误参考](../reference/fetcher/errors-and-cancellation.md)。

## 错误序列化默认避免泄露凭据

`ExchangeError.exchange`、`FetchTimeoutError.request` 与 `EventStreamConvertError.response` 在错误处理代码中仍可直接读取（`error.exchange`、`error.request`、`error.response`），但均为不可枚举属性，因此结构化日志器、对象展开和 `JSON.stringify(error)` 不会输出请求头、令牌或请求体。基类 `FetcherError.prototype.toJSON()` 仅序列化可枚举字段、`message` 与 `cause`（不含堆栈），而 `ExchangeError`（含 `HttpStatusValidationError`）与 `FetchTimeoutError` 的 `toJSON()` 重写及错误消息会移除请求 URL 中的查询串、片段与 userinfo 凭据；`ExchangeError` 还会脱敏包装后的平台 `fetch` 错误消息中带引号的请求头值。见 [packages/fetcher/src/fetcherError.ts:72](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/fetcherError.ts#L72)、[packages/fetcher/src/fetcherError.ts:137](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/fetcherError.ts#L137) 与 [packages/eventstream/src/eventStreamConverter.ts:54](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/eventStreamConverter.ts#L54)。

## 超时与取消是不同控制

| 请求选项                                     | 传输行为                                                      | 谁管理截止时间                                              |
| -------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------- |
| 提供 `signal` 或 `abortController`，开启超时 | 库把它们与 timer 组合，先触发者取消 Fetch                     | Fetch 结束后库清理 timer；timer 从不取消调用方的 controller |
| 两者都未提供，开启超时                       | 库用自己的 timer 取消 Fetch                                   | 库清理 timer；不写入请求对象                                |
| 关闭超时                                     | 原生 Fetch，若提供 `signal` 或 `abortController` 则由它们取消 | 调用方                                                      |

组合实现见 [packages/fetcher/src/timeout.ts:213](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/timeout.ts#L213)。timer 在 Fetch 竞争结束时清除，不等待后续 `response.json()` 或整个 SSE 流完成。超时以 `FetchTimeoutError` 拒绝；调用方取消以调用方的 abort reason 拒绝。需要完整操作截止时间时，应自行管理 signal 和完整消费生命周期。步骤见[取消指南](../guides/http/cancellation.md)。

取消不会回滚服务端已接收的写操作。超时或丢失响应后重试前，应依据端点的幂等与结果核对契约。

## Hook 改变错误到达组件的方式

`useExecutePromise` 把错误存入状态，`execute()` 从不拒绝：它解析为执行结束时的状态（`success`、`error`，取消时为 `idle`），因此调用方按 `status` 分支而不是捕获异常。名为 `AbortError` 的错误（例如来自你自己的 signal）回到空闲状态。`onSuccess`/`onError` 只对当前执行调用；回调抛错通过 `console.error` 报告，不改变状态。新执行、`abort()`、`reset()` 和卸载会中止执行的 controller，但普通 Promise 必须配合 controller 才能停止工作。`useFetcher` 还会从 `ExchangeError` 暴露失败请求的 `exchange`，例如用于读取 404 状态。见 [packages/react/src/core/useExecutePromise.ts:122](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/core/useExecutePromise.ts#L122) 与 [React 请求指南](../guides/react/requests.md)。

## 流与认证各有具体恢复契约

SSE JSON 转换调用 `JSON.parse`，未处理的转换错误成为流错误，读取失败在迭代时传播。对于 OpenAI 流式对话补全（`CompletionStreamResultExtractor`），若 `200` SSE 流收到包含顶层 `error` 字段或 `event: error` 的帧，流会以 `ChatStreamError`（`FetcherError` 的子类，暴露 `error: ChatErrorDetail | string`）报错终止，而不会当作正常 `ChatResponse` 产出（[packages/openai/src/chat/completionStreamResultExtractor.ts:101](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/openai/src/chat/completionStreamResultExtractor.ts#L101)）。提前 return 或 `break` 会取消 reader 并释放锁；正常结束也释放锁。初始 exchange 成功不代表剩余流成功；没有自动重连、去重或 exactly-once 投递保证。见 [packages/eventstream/src/jsonServerSentEventTransformStream.ts:79](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/jsonServerSentEventTransformStream.ts#L79)、[packages/eventstream/src/safeTransformer.ts:61](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/safeTransformer.ts#L61)、[packages/eventstream/src/readableStreamAsyncIterable.ts:151](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/readableStreamAsyncIterable.ts#L151) 和 [SSE 消费参考](../reference/eventstream/consumption-and-cancellation.md)。

核心默认管线不提供通用重试策略。刷新凭据并重放请求的拦截器自行负责该协议，这不是任意错误重试。请求体可重放性、写幂等与服务端结果仍由应用负责。CoSec 认证已迁到 CoSec 仓库：改用 `@ahoo-wang/cosec-fetcher`（原 `@ahoo-wang/fetcher-cosec`）与 `@ahoo-wang/cosec-react`（原 `@ahoo-wang/fetcher-react` 中的安全 Hook）。见 [CoSec 迁移指南](../guides/integrations/cosec.md)与 [cosec.ahoo.me](https://cosec.ahoo.me/integration/clients)。
