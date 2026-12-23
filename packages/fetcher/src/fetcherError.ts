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
  defineHidden,
  describeError,
  publicMessage,
  publicUrl,
  withStack,
} from './errorDetails.js';
import type { FetchExchange } from './fetchExchange.js';

/**
 * Base error class for all Fetcher-related errors.
 *
 * This class extends the native Error class and provides a foundation for
 * all custom errors thrown by the Fetcher library. It includes support for
 * error chaining through the cause property.
 *
 * The library targets ES2020, where classes extend `Error` natively, so
 * subclasses need no `Object.setPrototypeOf` for `instanceof` to hold.
 *
 * @example
 * ```typescript
 * try {
 *   await fetcher.get('/api/users');
 * } catch (error) {
 *   if (error instanceof FetcherError) {
 *     console.log('Fetcher error:', error.message);
 *     if (error.cause) {
 *       console.log('Caused by:', error.cause);
 *     }
 *   }
 * }
 * ```
 */
export class FetcherError extends Error {
  /**
   * Creates a new FetcherError instance.
   *
   * @param errorMsg - Optional error message. If not provided, will use the cause's message or a default message.
   * @param cause - Optional underlying error that caused this error.
   */
  constructor(
    errorMsg?: string,
    public readonly cause?: Error | unknown,
  ) {
    const causeMessage = cause instanceof Error ? cause.message : undefined;
    const errorMessage =
      errorMsg || causeMessage || 'An error occurred in the fetcher';
    super(errorMessage);
    // Keeps its own stack: where the failure surfaced. The original failure
    // and its stack stay on `cause`, which runtimes print after this one.
    this.name = 'FetcherError';
  }

  /**
   * What `JSON.stringify()` writes: the error's own enumerable fields with its
   * message, and the name and message of its cause. An `Error` alone
   * serializes to `{}`. The stack is not written; log `error.stack` for it.
   */
  toJSON(): object {
    const { cause } = this;
    const json = {
      ...this,
      message: this.message,
      cause: cause instanceof Error ? describeError(cause) : cause,
    };
    return withStack(json, this);
  }
}

/**
 * Custom error class for FetchExchange related errors.
 *
 * This error is thrown when there are issues with the HTTP exchange process,
 * such as when a request fails and no response is generated. It provides
 * comprehensive information about the failed request through the exchange object.
 *
 * The exchange holds the request's headers and body, credentials included, so
 * logging the error does not show it: `exchange` is not enumerable, and
 * `toJSON()` names only the request's method and URL and the response's status.
 * There and in the message, a URL comes without its query, fragment and
 * credentials, and a header value the platform quotes is hidden. The `cause` is
 * the platform's own error, unchanged: printing it, as `console.error()` does,
 * may still show the URL a request could not be sent to.
 *
 * @example
 * ```typescript
 * try {
 *   await fetcher.get('/api/users');
 * } catch (error) {
 *   if (error instanceof ExchangeError) {
 *     console.log('Request URL:', error.exchange.request.url);
 *     console.log('Request method:', error.exchange.request.method);
 *     if (error.exchange.error) {
 *       console.log('Underlying error:', error.exchange.error);
 *     }
 *   }
 * }
 * ```
 */
export class ExchangeError extends FetcherError {
  /** The failed exchange. Not enumerable: it may hold credentials. */
  declare readonly exchange: FetchExchange;

  /**
   * Creates a new ExchangeError instance.
   *
   * @param exchange - The FetchExchange object containing request/response/error information.
   * @param errorMsg - An optional error message.
   */
  constructor(exchange: FetchExchange, errorMsg?: string) {
    const { error, request } = exchange;
    const errorMessage =
      errorMsg ||
      (error?.message && publicMessage(error.message, request)) ||
      exchange.response?.statusText ||
      `Request to ${publicUrl(request?.url)} failed during exchange`;
    super(errorMessage, error);
    this.name = 'ExchangeError';
    defineHidden(this, 'exchange', exchange);
  }

  override toJSON(): object {
    // A subclass may have declared `exchange` again, as an enumerable field.
    const { exchange, ...fields } = super.toJSON() as Partial<this>;
    const { request, response } = exchange ?? this.exchange ?? {};
    const { cause } = this;
    const json = {
      method: request?.method,
      url: request?.url && publicUrl(request.url),
      status: response?.status,
      // Last: a subclass may have fields of these names.
      ...fields,
      ...(cause instanceof Error && {
        cause: describeError(cause, publicMessage(cause.message, request)),
      }),
    };
    return withStack(json, this);
  }
}
