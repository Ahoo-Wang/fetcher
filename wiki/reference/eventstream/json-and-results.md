---
title: 'JSON events, Response helpers, and extractors'
description: 'JSON events, Response helpers, and extractors — @ahoo-wang/fetcher-eventstream 8.1.0'
---

# JSON events, Response helpers, and extractors

Importing the root package installs Response helpers when Response exists, and installs a ReadableStream async-iterator fallback only if needed. Existing own properties/methods are not overwritten. Loading the package in a runtime without those globals does not install a later polyfill automatically.

## JSON conversion {#json}

`toJsonServerSentEventStream<DATA>(stream: ServerSentEventStream, terminateDetector?): JsonServerSentEventStream<DATA>` pipes SSE objects through `JsonServerSentEventTransformStream<DATA>`. That class wraps `JsonServerSentEventTransform<DATA>`, a `SafeTransformer`. Both constructors accept optional `TerminateDetector = (event: ServerSentEvent) => boolean`.

The detector runs before JSON.parse. True terminates without emitting that frame; otherwise data is parsed and event/id/retry are preserved in `JsonServerSentEvent<DATA>`. The generic does not validate JSON shape. With no detector, `[DONE]` is invalid JSON, not a built-in terminator. Invalid JSON or a throwing detector errors the stream, so the consumer's `read`/iteration rejects. With a detector, input that ends without the terminating event (a lost connection or a server that stopped early) errors the stream with `EventStreamIncompleteError`, which extends FetcherError; without a detector the stream ends normally at EOF. Termination closes the readable side and cancels/errors upstream through Web Streams propagation; it is not a reconnect operation.

## Response extensions {#response}

| Member                                     | Result and failure                                                                                       |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `contentType`                              | Header string or null.                                                                                   |
| `isEventStream`                            | Case-insensitive, trimmed media type equals `text/event-stream`; parameters such as charset are allowed. |
| `eventStream()`                            | SSE stream or null on non-SSE content type; null body still throws.                                      |
| `requiredEventStream()`                    | SSE stream; wrong type or null body throws `EventStreamConvertError`.                                    |
| `jsonEventStream<DATA>(detector?)`         | JSON event stream or null on wrong type.                                                                 |
| `requiredJsonEventStream<DATA>(detector?)` | JSON event stream or conversion error.                                                                   |

These methods do not check HTTP status, clone responses, or cache conversions. Consume the body only once. `EventStreamConvertError` extends `FetcherError` and stores the original `response` as a non-enumerable property (readable via `error.response`, while omitted from `JSON.stringify()`, object spreads, and structured loggers so response URLs and headers do not leak credentials); its constructor also accepts optional message and cause. Later parsing errors are stream failures, not necessarily this error type.

## Fetcher integration {#extractors}

`EventStreamResultExtractor` returns the SSE stream of `exchange.requiredResponse`, with the checks and errors of `requiredEventStream()`. `JsonEventStreamResultExtractor` returns its JSON event stream, as `requiredJsonEventStream()` does, with **no termination detector** and any data type. For `[DONE]` or typed application protocols, use `jsonEventStreamResultExtractor<DATA>(detector)`, which builds the same extractor as `requiredJsonEventStream<DATA>(detector)`: the terminating event is neither parsed nor yielded, and a stream that ends without it errors with `EventStreamIncompleteError`.

The extractors read only the response's standard `headers` and `body`, not the Response helpers above. A custom `fetch` may therefore return a Response from another realm (an iframe's `fetch`) or another implementation (a separately installed `undici`, a polyfill), whose prototype this package never patched. Calling the helpers directly still needs a Response from the global constructor.

Fetcher status validation finishes before extraction; malformed body/content errors at extraction or iteration must be caught by the caller. Request completion returning a stream does not mean the stream has finished.

## Complete example {#example}

```ts
import '@ahoo-wang/fetcher-eventstream';
import type { ResultExtractor } from '@ahoo-wang/fetcher';
import type { JsonServerSentEventStream } from '@ahoo-wang/fetcher-eventstream';

type Delta = { text: string };
const extractor: ResultExtractor<JsonServerSentEventStream<Delta>> = exchange =>
  exchange.requiredResponse.requiredJsonEventStream<Delta>(
    event => event.data === '[DONE]',
  );
void extractor;
const response = new Response('data: {"text":"hello"}\n\ndata: [DONE]\n\n', {
  headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
});
const chunks: string[] = [];
for await (const event of response.requiredJsonEventStream<Delta>(
  event => event.data === '[DONE]',
)) {
  chunks.push(event.data.text);
}
console.assert(chunks.join('') === 'hello');
```

## Public symbols and source {#symbols}

| Symbol                                                                              | Implementation                                                                                                                                                  |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <a id="eventstreamconverterror"></a>`EventStreamConvertError`                       | [eventStreamConverter.ts:54](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/eventStreamConverter.ts#L54)                               |
| <a id="eventstreamresultextractor"></a>`EventStreamResultExtractor`                 | [eventStreamResultExtractor.ts:49](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/eventStreamResultExtractor.ts#L49)                   |
| <a id="jsoneventstreamresultextractor"></a>`JsonEventStreamResultExtractor`         | [eventStreamResultExtractor.ts:77](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/eventStreamResultExtractor.ts#L77)                   |
| <a id="jsoneventstreamresultextractor-factory"></a>`jsonEventStreamResultExtractor` | [eventStreamResultExtractor.ts:99](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/eventStreamResultExtractor.ts#L99)                   |
| <a id="eventstreamincompleteerror"></a>`EventStreamIncompleteError`                 | [jsonServerSentEventTransformStream.ts:46](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/jsonServerSentEventTransformStream.ts#L46)   |
| <a id="terminatedetector"></a>`TerminateDetector`                                   | [jsonServerSentEventTransformStream.ts:25](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/jsonServerSentEventTransformStream.ts#L25)   |
| <a id="jsonserversentevent"></a>`JsonServerSentEvent`                               | [jsonServerSentEventTransformStream.ts:32](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/jsonServerSentEventTransformStream.ts#L32)   |
| <a id="jsonserversenteventtransform"></a>`JsonServerSentEventTransform`             | [jsonServerSentEventTransformStream.ts:61](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/jsonServerSentEventTransformStream.ts#L61)   |
| <a id="jsonserversenteventtransformstream"></a>`JsonServerSentEventTransformStream` | [jsonServerSentEventTransformStream.ts:106](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/jsonServerSentEventTransformStream.ts#L106) |
| <a id="jsonserversenteventstream"></a>`JsonServerSentEventStream`                   | [jsonServerSentEventTransformStream.ts:120](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/jsonServerSentEventTransformStream.ts#L120) |
| <a id="tojsonserversenteventstream"></a>`toJsonServerSentEventStream`               | [jsonServerSentEventTransformStream.ts:132](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/jsonServerSentEventTransformStream.ts#L132) |

[Package index](./index.md)
