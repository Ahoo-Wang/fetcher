---
title: '流式聊天补全'
description: '流式聊天补全 — Fetcher 8.1.0'
---

# 流式聊天补全

请求 `stream: true` 得到 `JsonServerSentEventStream<ChatResponse>`。每个值是 JSON SSE 事件：读取 `event.data.choices`，不是 `event.choices`。delta 是增量，不是已经拼接好的完整消息。

## 提取与终止

| 导出                                            | 契约                                                                                                                                                                                                 |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DoneDetector(event: ServerSentEvent): boolean` | 原始 event.data 精确等于 `[DONE]` 才为 true，不 trim、不忽略大小写                                                                                                                                   |
| `CompletionStreamResultExtractor(exchange)`     | 要求带可读 body 的 SSE 响应，接受任意 Response 实现；返回以 DoneDetector 结束的 JSON 事件流；遇到报告错误的事件时以 `ChatStreamError` 失败                                                           |
| `ChatStreamError`                               | 一种 `FetcherError`，通过 `readonly error: ChatErrorDetail \| string` 保存服务端发送的内容（不做校验）；服务端提供文本 message 时直接采用，否则使用 `'The chat completion stream reported an error'` |
| `ChatErrorDetail`                               | 服务端流式错误的可扩展结构：可选 `message?: string`、`type?: string \| null`、`code?: string \| number \| null`、`param?: string \| null` 及任意附加属性                                             |

终止标记在 JSON 解析前识别，不作为 ChatResponse 发出。其他无效 JSON 会使流消费失败。在 `data: [DONE]` 之前结束的流（连接中断或服务端提前停止）会在迭代时以 `@ahoo-wang/fetcher-eventstream` 的 `EventStreamIncompleteError` 失败，不会把不完整的回答当成完整回答。出于同样原因，带顶层 `error` 的事件会使流以 `ChatStreamError` 失败：服务端或网关在返回 200 之后失败时就在这里报告，有时夹在仍带 `choices` 的普通分片中。名为 `error` 的事件（`event: error`）也一样，此时其 data 就是错误本身。`error` 为 `null` 时按普通分片处理。请求 Promise 成功只表示拿到了流，读取时仍可能失败。提取器不拼接 choices、不执行工具调用、不估计 usage，也不重连。

## 完整流式函数

`chat.completions(request, signal)` 接受单次调用 signal。不使用 ChatClient 时，按下例使用底层 Fetcher 请求 API 并指定 CompletionStreamResultExtractor。AbortController 可终止未完成的请求；提前结束时取消已获得的 reader，并始终释放锁。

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

示例要求已鉴权的同应用代理或服务端配置的传输。文档检查不调用外部供应商。其他遍历方式见 [EventStream 取消](../eventstream/consumption-and-cancellation)。

<span id="donedetector"></span>

**`DoneDetector`** — [packages/openai/src/chat/completionStreamResultExtractor.ts:41](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/openai/src/chat/completionStreamResultExtractor.ts#L41)

<span id="completionstreamresultextractor"></span>

**`CompletionStreamResultExtractor`** — [packages/openai/src/chat/completionStreamResultExtractor.ts:101](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/openai/src/chat/completionStreamResultExtractor.ts#L101)

<span id="chatstreamerror"></span>

**`ChatStreamError`** — [packages/openai/src/chat/chatStreamError.ts:46](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/openai/src/chat/chatStreamError.ts#L46)

<span id="chaterrordetail"></span>

**`ChatErrorDetail`** — [packages/openai/src/chat/chatStreamError.ts:20](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/openai/src/chat/chatStreamError.ts#L20)
