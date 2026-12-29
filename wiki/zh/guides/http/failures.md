---
title: 处理 HTTP、传输与解析失败
description: 保留 exchange 上下文，并在应用边界处理结果提取失败。
---

# 处理 HTTP、传输与解析失败

## 前提

启动 [HTTP 示例](../../examples/http.md)中的本地服务；`/missing` 返回 HTTP 404。先用这个确定性失败验证处理方式，再排查外部服务。

## 保留原因与响应

```ts
import {
  ExchangeError,
  Fetcher,
  HttpStatusValidationError,
} from '@ahoo-wang/fetcher';
const api = new Fetcher({ baseURL: 'http://127.0.0.1:8787' });
try {
  await api.get('/missing');
} catch (error) {
  if (error instanceof HttpStatusValidationError) {
    console.error('HTTP', error.exchange.response?.status);
  } else if (error instanceof ExchangeError) {
    console.error('Transport or pipeline failure', error.cause);
  } else {
    throw error;
  }
}
```

将代码保存到首次请求的客户端文件，执行相同编译和运行命令。预期输出 `HTTP 404`。先判断 `HttpStatusValidationError` 再判断 `ExchangeError`：它是子类，且原样抛出，不是另一个错误的 `cause`。默认状态校验接受 200–299；原生 fetch 返回了响应，不代表 Fetcher 将所有状态视为成功。

## 判断失败所属层

| 观察                             | 下一步                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------- |
| `Invalid path parameter: <name>` | 校验不可信的路径输入；`.`、`..`、`%2e` 与会导致主机劫持的空首段会在发送前被拒绝 |
| `HttpStatusValidationError`      | 检查状态与服务契约，区分认证、权限、资源缺失与服务故障                          |
| `ExchangeError` 没有响应         | 检查网络、DNS、TLS、CORS 或取消，查看 `cause`                                   |
| `cause` 是 `FetchTimeoutError`   | 检查请求截止时间与[超时归属](./cancellation.md)                                 |
| JSON 或自定义提取期间拒绝        | 检查实际响应内容与提取逻辑，不一定是 `ExchangeError`                            |
| HTTP 成功但业务结果失败          | 按应用业务结果规则处理                                                          |

复现传输失败时，停止本地服务再请求 `/users/1`；应得到没有 HTTP 响应的拒绝。解析失败需要受控服务返回 HTTP 200 和非法 JSON，再选择 Json；教程夹具没有该路由。围绕提取 await 捕获，因为解析在错误拦截器阶段之外。

## 明确恢复策略并清理

显示应用错误状态，为可安全重复的操作提供手动重试。核心 Fetcher 没有安装通用重试循环。结果不确定的写操作可能已经生效，请求 ID 和幂等规则必须来自服务契约。错误拦截器可以清除 `exchange.error` 恢复，但必须提供有效响应；响应阶段不会自动再次执行。错误拦截器自己抛出异常时会中止错误阶段（后续错误拦截器不再执行）；抛出的值会替换 `exchange.error`，且调用仍以 `ExchangeError` 拒绝（原始异常在 `cause` 上，除非它本身已是该 exchange 的 `ExchangeError`）。

请记录 `error.message` 或 `JSON.stringify(error)`，不要直接记录 `error.exchange`，其中含有 token 和请求体。`ExchangeError.exchange` 与 `FetchTimeoutError.request` 为不可枚举属性；基类 `FetcherError.prototype.toJSON()` 仅序列化自身可枚举字段、`message` 与 `cause`（不含堆栈），而 `ExchangeError`（含 `HttpStatusValidationError`）与 `FetchTimeoutError` 的 `toJSON()` 重写及错误消息会移除请求 URL 中的查询串、片段与 userinfo 凭据（`ExchangeError` 还会脱敏包装后的平台 `fetch` 错误消息中带引号的请求头值）；参见[记录错误会显示什么](../../reference/fetcher/errors-and-cancellation.md)。页面或任务结束时取消活动请求，验证结束后停止本地夹具。

参阅[错误类型](../../reference/fetcher/errors-and-cancellation.md)、[拦截器](./interceptors.md)与[失败边界](../../architecture/failure-model.md)。
