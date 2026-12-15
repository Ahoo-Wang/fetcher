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

import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  afterEach,
  beforeEach,
} from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import type { FetchExchange } from '@ahoo-wang/fetcher';
import { EventStreamIncompleteError } from '@ahoo-wang/fetcher-eventstream';
import { OpenAI } from '../src';

const server = setupServer(
  // Mock chat completion endpoint
  http.post(
    'https://api.openai.com/v1/chat/completions',
    async ({ request }) => {
      const body = (await request.json()) as {
        stream?: boolean;
        model?: string;
        messages?: any[];
      };

      if (body.stream) {
        // Return streaming response as SSE
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          start(controller) {
            // Send initial chunk
            const chunk1 = {
              id: 'chatcmpl-test',
              object: 'chat.completion.chunk',
              created: Date.now(),
              model: body.model || 'gpt-3.5-turbo',
              choices: [
                {
                  index: 0,
                  delta: { role: 'assistant', content: 'Hello' },
                  finish_reason: null,
                },
              ],
            };
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(chunk1)}\n\n`),
            );

            // Send content chunk
            const chunk2 = {
              id: 'chatcmpl-test',
              object: 'chat.completion.chunk',
              created: Date.now(),
              model: body.model || 'gpt-3.5-turbo',
              choices: [
                {
                  index: 0,
                  delta: { content: ' there!' },
                  finish_reason: null,
                },
              ],
            };
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(chunk2)}\n\n`),
            );

            // Send final chunk
            const chunk3 = {
              id: 'chatcmpl-test',
              object: 'chat.completion.chunk',
              created: Date.now(),
              model: body.model || 'gpt-3.5-turbo',
              choices: [
                {
                  index: 0,
                  delta: {},
                  finish_reason: 'stop',
                },
              ],
            };
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(chunk3)}\n\n`),
            );

            // Send end marker
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
          },
        });

        return new HttpResponse(stream, {
          headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
          },
        });
      } else {
        // Return regular JSON response
        const response = {
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: body.model || 'gpt-3.5-turbo',
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: 'Hello there! How can I help you today?',
              },
              finish_reason: 'stop',
            },
          ],
          usage: {
            prompt_tokens: 13,
            completion_tokens: 8,
            total_tokens: 21,
          },
        };

        return HttpResponse.json(response);
      }
    },
  ),
);

describe('OpenAI Test', () => {
  beforeAll(() => server.listen());
  afterAll(() => server.close());
  afterEach(() => server.resetHandlers());

  // Fresh instance per test — the previous module-level shared instance
  // violated isolation.
  let openAI: OpenAI;
  beforeEach(() => {
    openAI = new OpenAI({
      baseURL: 'https://api.openai.com/v1',
      apiKey: 'test-api-key',
    });
  });

  it('should stream chat completion', async () => {
    const stream = await openAI.chat.completions({
      model: 'gpt-3.5-turbo',
      messages: [{ role: 'user', content: 'Hello, how are you?' }],
      stream: true,
      max_tokens: 10,
    });
    expect(stream).toBeDefined();

    // Collect events from the stream
    const events: any[] = [];
    for await (const event of stream) {
      events.push(event);
      // Break after receiving a few events to avoid long-running test
      if (events.length >= 3) {
        break;
      }
    }

    expect(events.length).toBeGreaterThan(0);
    expect(events[0].data.choices[0].delta.content).toBe('Hello');
  });

  it('should chat completion', async () => {
    const response = await openAI.chat.completions({
      model: 'gpt-3.5-turbo',
      messages: [{ role: 'user', content: 'Hello, how are you?' }],
      max_tokens: 10,
    });
    expect(response).toBeDefined();
    expect(response.choices).toBeDefined();
    expect(Array.isArray(response.choices)).toBe(true);
    expect(response.choices.length).toBeGreaterThan(0);

    const choice = response.choices[0];
    expect(choice.message).toBeDefined();
    if (choice.message) {
      expect(choice.message.content).toBeDefined();
      expect(typeof choice.message.content).toBe('string');
      expect(choice.message.content).toBe(
        'Hello there! How can I help you today?',
      );
    }
  });

  it('should inject the apiKey as a Bearer Authorization header', async () => {
    let receivedAuth: string | null = null;
    server.use(
      http.post(
        'https://api.openai.com/v1/chat/completions',
        async ({ request }) => {
          receivedAuth = request.headers.get('Authorization');
          return HttpResponse.json({
            id: 'x',
            object: 'chat.completion',
            created: 1,
            model: 'gpt-3.5-turbo',
            choices: [
              {
                index: 0,
                message: { role: 'assistant', content: 'ok' },
                finish_reason: 'stop',
              },
            ],
            usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
          });
        },
      ),
    );

    await openAI.chat.completions({
      model: 'gpt-3.5-turbo',
      messages: [{ role: 'user', content: 'hi' }],
    });

    expect(receivedAuth).toBe('Bearer test-api-key');
  });

  it('should reject with an error on a 4xx response', async () => {
    server.use(
      http.post('https://api.openai.com/v1/chat/completions', () =>
        HttpResponse.json(
          {
            error: {
              message: 'Invalid API key',
              type: 'invalid_request_error',
            },
          },
          { status: 401 },
        ),
      ),
    );

    await expect(
      openAI.chat.completions({
        model: 'gpt-3.5-turbo',
        messages: [{ role: 'user', content: 'hi' }],
      }),
    ).rejects.toThrow();
  });

  it('should consume a streaming response to completion including [DONE]', async () => {
    const stream = (await openAI.chat.completions({
      model: 'gpt-3.5-turbo',
      messages: [{ role: 'user', content: 'Hello' }],
      stream: true,
    })) as any;

    const events: any[] = [];
    for await (const event of stream) {
      events.push(event);
    }

    // All three content chunks arrive; the [DONE] marker terminates the stream
    // (handled by the DoneDetector, not enqueued as data).
    expect(events.length).toBe(3);
    expect(events[0].data.choices[0].delta.content).toBe('Hello');
    expect(events[1].data.choices[0].delta.content).toBe(' there!');
    expect(events[2].data.choices[0].finish_reason).toBe('stop');
  });

  it('should error a stream that ends before data: [DONE]', async () => {
    server.use(
      http.post(
        'https://api.openai.com/v1/chat/completions',
        () =>
          new HttpResponse(
            'data: {"id":"c","object":"chat.completion.chunk","created":1,"choices":[{"index":0,"delta":{"content":"Hel"}}]}\n\n',
            { headers: { 'Content-Type': 'text/event-stream' } },
          ),
      ),
    );
    const stream = await openAI.chat.completions({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'Hello' }],
      stream: true,
    });

    const contents: unknown[] = [];
    await expect(
      (async () => {
        for await (const event of stream) {
          contents.push(event.data.choices[0].delta?.content);
        }
      })(),
    ).rejects.toBeInstanceOf(EventStreamIncompleteError);
    expect(contents).toEqual(['Hel']);
  });

  it('should cancel a completion through its signal', async () => {
    const controller = new AbortController();
    const reason = new Error('user cancelled');
    controller.abort(reason);

    await expect(
      openAI.chat.completions(
        { model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'Hi' }] },
        controller.signal,
      ),
    ).rejects.toMatchObject({ cause: reason });
  });

  it('should handle missing request body in beforeExecute safely', () => {
    const exchange = {
      request: { body: undefined },
      resultExtractor: undefined,
    } as unknown as FetchExchange;
    expect(() => openAI.chat.beforeExecute(exchange)).not.toThrow();
    expect(exchange.resultExtractor).toBeUndefined();

    const nullExchange = {
      request: { body: null },
      resultExtractor: undefined,
    } as unknown as FetchExchange;
    expect(() => openAI.chat.beforeExecute(nullExchange)).not.toThrow();
    expect(nullExchange.resultExtractor).toBeUndefined();
  });

  it('should reject streaming requests on HTTP error responses', async () => {
    server.use(
      http.post('https://api.openai.com/v1/chat/completions', () =>
        HttpResponse.json(
          { error: { message: 'Rate limited', type: 'rate_limit_error' } },
          { status: 429 },
        ),
      ),
    );

    await expect(
      openAI.chat.completions({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: 'Hello' }],
        stream: true,
      }),
    ).rejects.toThrow();
  });

  it('should abort an in-flight streaming response mid-stream', async () => {
    const controller = new AbortController();
    const encoder = new TextEncoder();
    const reason = new Error('stopped by user');
    server.use(
      http.post('https://api.openai.com/v1/chat/completions', ({ request }) => {
        const stream = new ReadableStream({
          start(streamController) {
            streamController.enqueue(
              encoder.encode(
                'data: {"id":"c1","object":"chat.completion.chunk","created":1,"choices":[{"index":0,"delta":{"content":"part1"},"finish_reason":null}]}\n\n',
              ),
            );
            request.signal.addEventListener('abort', () => {
              streamController.error(request.signal.reason ?? reason);
            });
          },
        });
        return new HttpResponse(stream, {
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }),
    );

    const stream = await openAI.chat.completions(
      {
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: 'Long answer' }],
        stream: true,
      },
      controller.signal,
    );

    const received: string[] = [];
    await expect(
      (async () => {
        for await (const chunk of stream) {
          const text = chunk.data.choices[0]?.delta?.content;
          if (text) received.push(text);
          controller.abort(reason);
        }
      })(),
    ).rejects.toThrow();
    expect(received).toEqual(['part1']);
  });

  it('should error when a streaming chunk contains malformed JSON', async () => {
    server.use(
      http.post(
        'https://api.openai.com/v1/chat/completions',
        () =>
          new HttpResponse('data: {not-valid-json\n\ndata: [DONE]\n\n', {
            headers: { 'Content-Type': 'text/event-stream' },
          }),
      ),
    );

    const stream = await openAI.chat.completions({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'Hello' }],
      stream: true,
    });

    await expect(
      (async () => {
        for await (const chunk of stream) {
          void chunk;
        }
      })(),
    ).rejects.toThrow();
  });
});
