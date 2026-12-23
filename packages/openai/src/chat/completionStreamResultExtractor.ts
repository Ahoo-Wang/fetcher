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

import type { ResultExtractor } from '@ahoo-wang/fetcher';
import { jsonEventStreamResultExtractor } from '@ahoo-wang/fetcher-eventstream';
import type {
  JsonServerSentEvent,
  JsonServerSentEventStream,
  ServerSentEvent,
  TerminateDetector,
} from '@ahoo-wang/fetcher-eventstream';
import { ChatStreamError } from './chatStreamError';
import type { ChatResponse } from './types';

/**
 * A termination detector for OpenAI chat completion streams.
 *
 * This detector identifies when a chat completion stream has finished by checking
 * if the server-sent event data equals '[DONE]'. This is the standard completion
 * signal used by OpenAI's API for streaming chat completions.
 *
 * @param event - The server-sent event to evaluate for termination
 * @returns true if the event indicates stream completion, false otherwise
 *
 * @example
 * ```typescript
 * const event: ServerSentEvent = { data: '[DONE]', event: 'done' };
 * const isDone = DoneDetector(event); // returns true
 * ```
 */
export const DoneDetector: TerminateDetector = (event: ServerSentEvent) => {
  return event.data === '[DONE]';
};

const extractJsonEventStream =
  jsonEventStreamResultExtractor<ChatResponse>(DoneDetector);

/**
 * Errors the stream at an event with a top-level `error`, or one named
 * `error`, whose data is then the error itself. The rest of the event is not
 * consulted: some gateways send the error inside an otherwise ordinary chunk,
 * which would read as the end of a complete answer.
 */
function rejectErrorEvents() {
  return new TransformStream<
    JsonServerSentEvent<ChatResponse>,
    JsonServerSentEvent<ChatResponse>
  >({
    transform(event, controller) {
      const { data } = event;
      const error = data?.error || (event.event === 'error' && (data || {}));
      if (error) throw new ChatStreamError(error);
      controller.enqueue(event);
    },
  });
}

/**
 * Result extractor for OpenAI chat completion streaming responses.
 *
 * This extractor processes HTTP responses from OpenAI's chat completion API endpoints
 * that return streaming responses. It converts the response into a JSON server-sent
 * event stream that automatically terminates when the completion is finished.
 *
 * The extractor uses the DoneDetector to identify completion signals and ensures
 * the response is properly formatted as a server-sent event stream with JSON data.
 *
 * @param exchange - The fetch exchange containing the HTTP response from OpenAI's API
 * @returns A JSON server-sent event stream of ChatResponse objects that terminates on completion
 * @throws {EventStreamConvertError} If the response is not a valid event stream or has incorrect content type.
 *   The stream itself errors with EventStreamIncompleteError when it ends before `data: [DONE]`,
 *   and with {@link ChatStreamError} at an event that reports an error.
 *
 * @example
 * ```typescript
 * import { fetcher } from '@ahoo-wang/fetcher';
 * import { CompletionStreamResultExtractor } from '@ahoo-wang/fetcher-openai';
 *
 * const stream = await fetcher.post(
 *   '/chat/completions',
 *   { body: { model: 'gpt-4o-mini', messages, stream: true } },
 *   { resultExtractor: CompletionStreamResultExtractor },
 * );
 *
 * for await (const event of stream) {
 *   console.log('Received:', event.data);
 *   // Ends at 'data: [DONE]'
 * }
 * ```
 */
export const CompletionStreamResultExtractor: ResultExtractor<
  JsonServerSentEventStream<ChatResponse>
> = exchange => {
  // The extractor is synchronous; only the ResultExtractor type allows a promise.
  const stream = extractJsonEventStream(
    exchange,
  ) as JsonServerSentEventStream<ChatResponse>;
  return stream.pipeThrough(rejectErrorEvents());
};
