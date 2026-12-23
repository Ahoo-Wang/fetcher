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
import { FetcherError } from '@ahoo-wang/fetcher';
import { ChatStreamError, OpenAI } from '../src';

const encoder = new TextEncoder();

/** One `data:` frame; a string is sent as is. */
function frame(data: unknown, event?: string): string {
  const name = event === undefined ? '' : `event: ${event}\n`;
  return `${name}data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`;
}

function delta(content: string, extra: Record<string, unknown> = {}) {
  return {
    id: 'c',
    object: 'chat.completion.chunk',
    created: 1,
    choices: [{ index: 0, delta: { content }, finish_reason: null }],
    ...extra,
  };
}

/** Reads a completion streamed as `frames`, the way the README does. */
async function read(frames: string[], close = true) {
  let cancelled = false;
  const client = new OpenAI({
    baseURL: 'https://example.test',
    apiKey: 'local-test',
    fetch: async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            for (const text of frames) controller.enqueue(encoder.encode(text));
            if (close) controller.close();
          },
          cancel() {
            cancelled = true;
          },
        }),
        { headers: { 'Content-Type': 'text/event-stream' } },
      ),
  });
  const stream = await client.chat.completions({
    model: 'local-fixture',
    messages: [],
    stream: true,
  });
  let text = '';
  let error: unknown;
  try {
    for await (const event of stream) {
      text += event.data.choices[0]?.delta?.content ?? '';
    }
  } catch (cause) {
    error = cause;
  }
  return { text, error, cancelled: () => cancelled };
}

describe('an error event inside a completion stream', () => {
  const payload = {
    message: 'The server is overloaded',
    type: 'server_error',
    code: 'overloaded',
    param: null,
  };

  it('fails with the reported error after the text already streamed', async () => {
    const { text, error } = await read([
      frame(delta('Hel')),
      frame({ error: payload }),
      frame('[DONE]'),
    ]);

    expect(text).toBe('Hel');
    expect(error).toBeInstanceOf(ChatStreamError);
    expect(error).toBeInstanceOf(FetcherError);
    expect(error).toMatchObject({
      name: 'ChatStreamError',
      message: 'The server is overloaded',
      error: payload,
    });
  });

  it('does not end like a full answer when the error event carries choices', async () => {
    // OpenRouter's shape: a normal chunk with a top-level error.
    const { text, error } = await read([
      frame(delta('Hel')),
      frame({
        ...delta('', { error: { code: 502, message: 'Provider down' } }),
        choices: [{ index: 0, delta: { content: '' }, finish_reason: 'error' }],
      }),
      frame('[DONE]'),
    ]);

    expect(text).toBe('Hel');
    expect(error).toMatchObject({
      name: 'ChatStreamError',
      message: 'Provider down',
      error: { code: 502 },
    });
  });

  it.each([
    ['a string', 'overloaded', 'overloaded'],
    [
      'an object without a message',
      { code: 1 },
      'The chat completion stream reported an error',
    ],
    [
      'an object whose message is not text',
      { message: { detail: 'nested' } },
      'The chat completion stream reported an error',
    ],
  ])('reports %s', async (_, reported, message) => {
    const { error } = await read([frame({ error: reported })]);
    expect(error).toMatchObject({
      name: 'ChatStreamError',
      message,
      error: reported,
    });
  });

  it.each([
    ['its data', { code: 503, message: 'overloaded' }, 'overloaded'],
    [
      'its data, even when it could pass for a chunk',
      { choices: [], message: 'overloaded' },
      'overloaded',
    ],
    ['nothing', null, 'The chat completion stream reported an error'],
  ])('reports an event named error with %s', async (_, data, message) => {
    const { text, error } = await read([
      frame(delta('Hel')),
      frame(data, 'error'),
      frame('[DONE]'),
    ]);
    expect(text).toBe('Hel');
    expect(error).toMatchObject({
      name: 'ChatStreamError',
      message,
      error: data ?? {},
    });
  });

  it('releases the connection of a stream the server keeps open', async () => {
    const { error, cancelled } = await read([frame({ error: payload })], false);
    expect(error).toBeInstanceOf(ChatStreamError);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(cancelled()).toBe(true);
  });

  it('reads chunks whose error is null as ordinary chunks', async () => {
    const { text, error } = await read([
      frame(delta('Hel', { error: null })),
      frame(delta('lo', { error: null })),
      frame('[DONE]'),
    ]);
    expect(error).toBeUndefined();
    expect(text).toBe('Hello');
  });
});
