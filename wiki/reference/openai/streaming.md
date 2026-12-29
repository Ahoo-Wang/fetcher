---
title: 'Streaming chat completions'
description: 'Streaming chat completions — Fetcher 8.1.0'
---

# Streaming chat completions

Request `stream: true` to receive `JsonServerSentEventStream<ChatResponse>`. Each value is a JSON SSE event: read `event.data.choices`, not `event.choices`. Deltas are incremental, not the final accumulated message.

## Extraction and termination

| Export                                          | Contract                                                                                                                                                                                                                |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DoneDetector(event: ServerSentEvent): boolean` | True only when raw event.data equals `[DONE]` exactly; no trimming/case folding                                                                                                                                         |
| `CompletionStreamResultExtractor(exchange)`     | Requires an SSE response with a readable body, from any Response implementation; returns the JSON event stream ending at DoneDetector, or erroring with `ChatStreamError` at an event that reports an error             |
| `ChatStreamError`                               | A `FetcherError` with `readonly error: ChatErrorDetail \| string` holding what the server sent (not validated); uses the server's text message when present, otherwise `'The chat completion stream reported an error'` |
| `ChatErrorDetail`                               | Extensible shape for server-reported stream errors: optional `message?: string`, `type?: string \| null`, `code?: string \| number \| null`, `param?: string \| null`, plus arbitrary properties                        |

The terminal marker is recognized before JSON parsing and is not emitted as a ChatResponse. Other malformed JSON fails stream consumption. A stream that ends before `data: [DONE]` (a lost connection or a server that stopped early) errors during iteration with `EventStreamIncompleteError` from `@ahoo-wang/fetcher-eventstream`, so a partial answer is not mistaken for a complete one. For the same reason an event with a top-level `error` errors the stream with `ChatStreamError`: a server or gateway that fails after answering 200 reports it there, sometimes inside an otherwise ordinary chunk with `choices`. So does an event named `error` (`event: error`), whose data is then the error itself. An `error` of `null` is an ordinary chunk. A successful request Promise means a stream was obtained; errors can still occur later while reading. The extractor does not assemble choices, execute tool calls, estimate usage, or reconnect.

## Complete streaming function

`chat.completions(request, signal)` takes a per-call signal. Without ChatClient, use the underlying Fetcher request API with CompletionStreamResultExtractor, as below. An AbortController can stop the pending request; cancel the acquired reader when finishing early, and always release its lock.

```ts
import { Fetcher } from '@ahoo-wang/fetcher';
import {
  CompletionStreamResultExtractor,
  type ChatResponse,
} from '@ahoo-wang/fetcher-openai';
import type { JsonServerSentEventStream } from '@ahoo-wang/fetcher-eventstream';

export async function readAnswer(
  baseURL: string,
  model: string,
  signal: AbortSignal,
) {
  const fetcher = new Fetcher({ baseURL });
  const stream = await fetcher.post<JsonServerSentEventStream<ChatResponse>>(
    '/chat/completions',
    {
      signal,
      body: {
        model,
        messages: [{ role: 'user', content: 'Say hello.' }],
        stream: true,
      },
    },
    { resultExtractor: CompletionStreamResultExtractor },
  );
  const reader = stream.getReader();
  let answer = '';
  let finished = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        finished = true;
        break;
      }
      answer += value.data.choices[0]?.delta?.content ?? '';
    }
    return answer;
  } finally {
    try {
      if (!finished) await reader.cancel();
    } finally {
      reader.releaseLock();
    }
  }
}
```

The example expects an authenticated same-application proxy or a server-side configured transport. It does not call an external provider during documentation checks. See [EventStream cancellation](../eventstream/consumption-and-cancellation) for iteration alternatives.

<span id="donedetector"></span>

**`DoneDetector`** — [packages/openai/src/chat/completionStreamResultExtractor.ts:41](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/openai/src/chat/completionStreamResultExtractor.ts#L41)

<span id="completionstreamresultextractor"></span>

**`CompletionStreamResultExtractor`** — [packages/openai/src/chat/completionStreamResultExtractor.ts:101](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/openai/src/chat/completionStreamResultExtractor.ts#L101)

<span id="chatstreamerror"></span>

**`ChatStreamError`** — [packages/openai/src/chat/chatStreamError.ts:46](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/openai/src/chat/chatStreamError.ts#L46)

<span id="chaterrordetail"></span>

**`ChatErrorDetail`** — [packages/openai/src/chat/chatStreamError.ts:20](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/openai/src/chat/chatStreamError.ts#L20)
