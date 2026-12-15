---
title: Failure model
description: Handle transport, HTTP, extraction, Hook, and stream failures at the boundary where they occur.
---

# Failure model

Handle failures where the operation completes. Receiving an HTTP response, decoding JSON, and consuming an event stream are separate operations; a successful earlier stage does not guarantee the next one.

| Failure                         | Where it appears                                                                                                    | Application decision                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Network rejection               | Request interceptor pipeline, normally wrapped in `ExchangeError`                                                   | Inspect the underlying cause and decide whether replay is safe                              |
| Non-2xx HTTP status             | Default status validation rejects with `HttpStatusValidationError` itself, an `ExchangeError` carrying the exchange | Handle the service's error response and status; HTTP 2xx still needs business-result checks |
| JSON or custom extraction       | After the exchange pipeline; rejects directly to `request()` caller                                                 | Catch around result consumption and validate the fields you use                             |
| Error interceptor itself throws | Stops the error phase; replaces `exchange.error` and rejects as `ExchangeError` (thrown value on `cause`)           | Inspect `error.cause` when catching errors thrown by error interceptors or callbacks        |
| SSE read/transform failure      | During asynchronous stream iteration                                                                                | Handle partial output and dispose the reader                                                |

Default status validation: [packages/fetcher/src/validateStatusInterceptor.ts:208](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/validateStatusInterceptor.ts#L208). Wrapping, rethrow and recovery: [packages/fetcher/src/interceptorManager.ts:240](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/interceptorManager.ts#L240). Extraction: [packages/fetcher/src/fetcher.ts:258](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/fetcher.ts#L258) and [packages/fetcher/src/resultExtractor.ts:71](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/resultExtractor.ts#L71). A status failure matches `instanceof HttpStatusValidationError` directly. A timeout or network failure is wrapped, so an outer `instanceof FetchTimeoutError` check misses it; inspect the `ExchangeError` cause as shown in the [failure guide](../guides/http/failures.md) and [error reference](../reference/fetcher/errors-and-cancellation.md).

## Timeout and cancellation are different controls

| Request options                                         | Transport behavior                                                             | Deadline owner                                                                               |
| ------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `signal` or `abortController` supplied, timeout enabled | Library combines them with its timer; whichever fires first aborts the Fetch   | Library clears its timer after Fetch settles; the timer never aborts the caller's controller |
| Neither supplied, timeout enabled                       | Library aborts the Fetch with its own timer                                    | Library clears its timer; nothing is written to the request                                  |
| Timeout disabled                                        | Native Fetch, aborted by the supplied `signal` or `abortController` if present | Caller                                                                                       |

The combination is implemented in [packages/fetcher/src/timeout.ts:205](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/timeout.ts#L205). The timer ends when the Fetch race settles, not when subsequent `response.json()` or the whole SSE stream finishes. A timeout rejects with `FetchTimeoutError`; a caller abort rejects with the caller's abort reason. For a whole-operation deadline, own the signal and the full consumption lifecycle. Follow [cancellation guidance](../guides/http/cancellation.md).

Cancellation does not roll back a write already received by the server. Before retrying after a timeout or lost response, use the endpoint's idempotency and result-reconciliation contract.

## Hooks change how errors reach components

`useExecutePromise` stores errors in state, and `execute()` never rejects: it resolves to the state the execution ended in (`success`, `error`, or `idle` when cancelled), so a caller branches on `status` instead of catching. An error named `AbortError`, such as one from a signal of your own, returns to idle. `onSuccess`/`onError` run only for the current execution; a throwing callback is reported with `console.error` and does not change state. A new execution, `abort()`, `reset()` and unmount abort the execution's controller, but a generic Promise must cooperate with that controller. `useFetcher` additionally exposes the failed request's `exchange` from an `ExchangeError`, for example to read a 404 status. See [packages/react/src/core/useExecutePromise.ts:122](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/core/useExecutePromise.ts#L122) and [React request guide](../guides/react/requests.md).

## Streams and authentication have specific recovery contracts

SSE JSON transformation calls `JSON.parse`; unhandled transformer errors become stream errors. Read failures surface during iteration. Early return or `break` cancels the reader and releases its lock; normal completion also releases the lock. The initial exchange succeeding says nothing about the remaining stream. There is no automatic reconnect, deduplication, or exactly-once delivery guarantee. See [packages/eventstream/src/jsonServerSentEventTransformStream.ts:79](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/jsonServerSentEventTransformStream.ts#L79), [packages/eventstream/src/safeTransformer.ts:61](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/safeTransformer.ts#L61), [packages/eventstream/src/readableStreamAsyncIterable.ts:151](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/readableStreamAsyncIterable.ts#L151), and [SSE consumption reference](../reference/eventstream/consumption-and-cancellation.md).

The core default pipeline does not provide a general retry policy. An interceptor that refreshes credentials and replays a request owns that protocol; it is not arbitrary-error retry. Request-body replayability, write idempotency, and server outcomes remain application concerns. CoSec authentication moved to the CoSec repository: use `@ahoo-wang/cosec-fetcher` (was `@ahoo-wang/fetcher-cosec`) and `@ahoo-wang/cosec-react` (was the security hooks in `@ahoo-wang/fetcher-react`). See the [CoSec migration guide](../guides/integrations/cosec.md) and [cosec.ahoo.me](https://cosec.ahoo.me/integration/clients).
