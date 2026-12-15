/*
 * Copyright [2021-present] [ahoo wang <ahoowang@qq.com> (https://github.com/Ahoo-Wang)].
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *      http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { describe, expect, it } from 'vitest';
import { type ServerSentEvent, toServerSentEventStream } from '../src';

function createByteStreamResponse(chunks: Uint8Array[]): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
      }
      controller.close();
    },
  });
  return new Response(body, {
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
  });
}

async function collectEvents(
  stream: ReadableStream<ServerSentEvent>,
): Promise<ServerSentEvent[]> {
  const events: ServerSentEvent[] = [];
  for await (const event of stream) {
    events.push(event);
  }
  return events;
}

describe('eventStreamConverter.ts', () => {
  it('should throw error when response body is null', () => {
    const response = new Response(null);

    expect(() => toServerSentEventStream(response)).toThrow(
      'Response body is null',
    );
  });

  it('should create ServerSentEventStream when response body is not null', () => {
    const response = new Response('data');

    const stream = toServerSentEventStream(response);

    expect(stream).toBeInstanceOf(ReadableStream);
  });

  it('should decode multi-byte UTF-8 characters (Chinese and Emoji) split across Uint8Array chunk boundaries', async () => {
    const encoder = new TextEncoder();
    const payload = 'event: chat\ndata: 你好世界🚀🎉\n\n';
    const bytes = encoder.encode(payload);

    // Split 1 byte per chunk to force splits inside every 3-byte Chinese and 4-byte Emoji character
    const singleByteChunks = Array.from(bytes, byte => new Uint8Array([byte]));
    const eventsFromSingleBytes = await collectEvents(
      toServerSentEventStream(createByteStreamResponse(singleByteChunks)),
    );
    expect(eventsFromSingleBytes).toEqual([
      {
        event: 'chat',
        data: '你好世界🚀🎉',
        id: '',
        retry: undefined,
      },
    ]);

    // Also test explicit mid-character splits across larger chunks
    const chineseStart = payload.indexOf('你');
    const prefixBytes = encoder.encode(payload.slice(0, chineseStart));
    const split1 = prefixBytes.length + 1; // middle of '你' (3 bytes)
    const split2 = prefixBytes.length + 12 + 2; // middle of '🚀' (4 bytes)
    const targetedChunks = [
      bytes.slice(0, split1),
      bytes.slice(split1, split2),
      bytes.slice(split2),
    ];
    const eventsFromTargetedSplits = await collectEvents(
      toServerSentEventStream(createByteStreamResponse(targetedChunks)),
    );
    expect(eventsFromTargetedSplits).toEqual([
      {
        event: 'chat',
        data: '你好世界🚀🎉',
        id: '',
        retry: undefined,
      },
    ]);
  });

  it('should strip leading UTF-8 BOM without corrupting the first SSE field', async () => {
    const encoder = new TextEncoder();
    const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
    const payload = encoder.encode('data: 你好BOM🚀\n\ndata: second\n\n');

    // Leading BOM in the same chunk as the first field
    const combined = new Uint8Array(bom.length + payload.length);
    combined.set(bom, 0);
    combined.set(payload, bom.length);

    const eventsSingleChunk = await collectEvents(
      toServerSentEventStream(createByteStreamResponse([combined])),
    );
    expect(eventsSingleChunk).toEqual([
      {
        event: 'message',
        data: '你好BOM🚀',
        id: '',
        retry: undefined,
      },
      {
        event: 'message',
        data: 'second',
        id: '',
        retry: undefined,
      },
    ]);

    // Leading BOM split across Uint8Array chunk boundaries
    const eventsSplitBom = await collectEvents(
      toServerSentEventStream(
        createByteStreamResponse([
          new Uint8Array([0xef]),
          new Uint8Array([0xbb, 0xbf]),
          payload,
        ]),
      ),
    );
    expect(eventsSplitBom).toEqual(eventsSingleChunk);
  });
});
