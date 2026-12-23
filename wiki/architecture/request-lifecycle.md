---
title: Request lifecycle
description: Place interception and extraction at the correct stage of a Fetcher request.
---

# Request lifecycle

A request has two distinct completion boundaries: the exchange pipeline can accept a response before the caller finishes reading its body. Put transport policy in interceptors and handle result decoding at the caller's await boundary.

## The successful path

```mermaid
sequenceDiagram
autonumber

  participant Caller
  participant Fetcher
  participant Request as Request interceptors
  participant Native as Native Fetch
  participant Response as Response interceptors
  participant Extractor
  Caller->>Fetcher: request(options)
  Fetcher->>Fetcher: Merge defaults and create exchange
  Fetcher->>Request: Run in ascending order
  Request->>Native: Prepare body and URL then send
  Native-->>Request: Response (body may remain unread)
  Request-->>Fetcher: Request phase complete
  Fetcher->>Response: Run in ascending order
  Response-->>Fetcher: Exchange accepted
  Fetcher->>Extractor: extractResult()
  Extractor-->>Caller: Selected value or Promise rejection
```

The diagram shows the successful path of `request()`. The default request registry contains body preparation, URL resolution, and Fetch itself; native transport is inside the request phase. Each registry executes sequentially in ascending `order`. `exchange()` runs request then response registries and returns the exchange; `request()` then calls `extractResult()`. See [packages/fetcher/src/interceptorManager.ts:119](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/interceptorManager.ts#L119), [packages/fetcher/src/interceptor.ts:296](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/interceptor.ts#L296), and [packages/fetcher/src/fetcher.ts:232](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/fetcher.ts#L232).

| Entry point                                      | Default returned value      | Choose it for                                                 |
| ------------------------------------------------ | --------------------------- | ------------------------------------------------------------- |
| `exchange()`                                     | Exchange after interception | Working directly with pipeline context                        |
| `request()`                                      | `FetchExchange`             | Request/response/error context                                |
| `fetch()`, `get()`, `post()`, other HTTP helpers | `Response`                  | Status, headers, or native body readers                       |
| Request with explicit JSON extractor             | Parsed value                | Data-returning service functions, with application validation |

Defaults follow [packages/fetcher/src/requestOptions.ts:25](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/requestOptions.ts#L25), [packages/fetcher/src/fetcher.ts:258](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/fetcher.ts#L258), and [packages/fetcher/src/fetcher.ts:284](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/fetcher.ts#L284). JSON extraction calls `response.json()`; a generic type argument adds no runtime validation. See [packages/fetcher/src/resultExtractor.ts:71](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/resultExtractor.ts#L71) and [choosing results](../guides/http/results.md).

## Recovery does not replay validation

If a request or response interceptor throws, the manager stores the error on the exchange and runs error interceptors. If they clear it, the exchange returns immediately; response interceptors do not run again. A recovery interceptor therefore owns the validity of any replacement response. A remaining error rejects as an `ExchangeError`: one already raised for this exchange, such as `HttpStatusValidationError`, is rethrown as is, any other is wrapped with the original as `cause`. An error thrown by an error interceptor itself stops the error chain, replaces `exchange.error`, and is wrapped the same way. See [packages/fetcher/src/interceptorManager.ts:240](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/interceptorManager.ts#L240).

Extraction happens afterward. JSON decoding or a custom extractor can fail without returning to that error registry. Keep decoding handling next to the code consuming the result, as described in the [failure model](./failure-model.md).

## Extraction caching belongs to one exchange

An exchange caches its extracted value or Promise, and replacing its response clears that cache. A rejected extraction Promise stays cached; a synchronous throw does not populate the cache. This avoids repeated extraction on that exchange, but does not cache HTTP responses across requests or deduplicate queries. Data freshness remains an application decision. See [packages/fetcher/src/fetchExchange.ts:230](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/fetchExchange.ts#L230) and [packages/fetcher/src/fetchExchange.ts:284](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/fetchExchange.ts#L284).

For implementation, use [interceptor guidance](../guides/http/interceptors.md), [interceptor reference](../reference/fetcher/interceptors.md), and [result reference](../reference/fetcher/results.md). The [failure model](./failure-model.md) explains why a transport timeout is not a deadline for the full body or stream.
