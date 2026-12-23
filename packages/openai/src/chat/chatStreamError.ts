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

import { FetcherError } from '@ahoo-wang/fetcher';

/**
 * What the server reports when a stream fails. Gateways differ in what they
 * fill in, so every member is optional, and nothing is checked at runtime.
 */
export interface ChatErrorDetail {
  message?: string;
  type?: string | null;
  code?: string | number | null;
  param?: string | null;

  [property: string]: any;
}

/**
 * The server reported a failure inside a completion stream it had already
 * answered with 200: the events read so far are only part of the answer.
 *
 * @example
 * ```typescript
 * try {
 *   for await (const event of stream) {
 *     append(event.data.choices[0]?.delta?.content ?? '');
 *   }
 * } catch (error) {
 *   if (error instanceof ChatStreamError) {
 *     showInterrupted(error.message);
 *   }
 * }
 * ```
 */
export class ChatStreamError extends FetcherError {
  /**
   * @param error - What the server sent: the `error` member of the event, or
   *   the data of an event named `error`. Its message becomes this error's
   *   message when it is text
   */
  constructor(public readonly error: ChatErrorDetail | string) {
    const message: unknown = typeof error === 'string' ? error : error.message;
    super(
      (typeof message === 'string' && message) ||
        'The chat completion stream reported an error',
    );
    this.name = 'ChatStreamError';
  }
}
