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

import { UrlResolveInterceptor } from './urlResolveInterceptor.js';
import { RequestBodyInterceptor } from './requestBodyInterceptor.js';
import { FetchInterceptor } from './fetchInterceptor.js';
import type { FetchImplementation } from './timeout.js';
import type { FetchExchange } from './fetchExchange.js';
import { ExchangeError, FetcherError } from './fetcherError.js';
import { InterceptorRegistry } from './interceptor.js';
import {
  ValidateStatusInterceptor,
  type ValidateStatus,
  type ValidateStatusOptions,
} from './validateStatusInterceptor.js';

/**
 * The error an exchange records for a failure. A rejection reason of
 * `undefined` or `null` is still a failure, but on `exchange.error` it would
 * read as "no error" (and so as recovered); it is recorded as a
 * {@link FetcherError} saying what was thrown. Any other reason is kept as is.
 */
function toExchangeFailure(reason: unknown): unknown {
  return reason === undefined || reason === null
    ? new FetcherError(`Rejected with ${reason}`)
    : reason;
}

/**
 * Collection of interceptor managers for the Fetcher client.
 *
 * Manages three types of interceptors:
 * 1. Request interceptors - Process requests before sending HTTP requests
 * 2. Response interceptors - Process responses after receiving HTTP responses
 * 3. Error interceptors - Handle errors when they occur during the request process
 *
 * Each type of interceptor is managed by an InterceptorRegistry instance, supporting
 * adding, removing, and executing interceptors.
 *
 * @example
 * // Create a custom interceptor
 * const customRequestInterceptor: Interceptor = {
 *   name: 'CustomRequestInterceptor',
 *   order: 100,
 *   async intercept(exchange: FetchExchange): Promise<void> {
 *     // Modify request headers
 *     exchange.request.headers = {
 *       ...exchange.request.headers,
 *       'X-Custom-Header': 'custom-value'
 *     };
 *   }
 * };
 *
 * // Add interceptor to Fetcher
 * const fetcher = new Fetcher();
 * fetcher.interceptors.request.use(customRequestInterceptor);
 *
 * @remarks
 * By default, the request interceptor registry has three built-in interceptors registered
 * (in ascending execution order):
 * 1. RequestBodyInterceptor - Automatically converts object-type request bodies to JSON strings
 * 2. UrlResolveInterceptor - Resolves the final URL with parameters
 * 3. FetchInterceptor - Executes actual HTTP requests and handles timeouts
 */
export class InterceptorManager {
  /**
   * Registry for request-phase interceptors.
   *
   * Executed before HTTP requests are sent. Contains three built-in interceptors by default:
   * RequestBodyInterceptor, UrlResolveInterceptor, and FetchInterceptor.
   *
   * @remarks
   * Request interceptors are executed in ascending order of their order values, with smaller
   * values having higher priority. The default interceptors are:
   * 1. RequestBodyInterceptor (order: Number.MIN_SAFE_INTEGER + BUILT_IN_INTERCEPTOR_ORDER_STEP) - Converts object bodies to JSON
   * 2. UrlResolveInterceptor (order: FETCH_INTERCEPTOR_ORDER - BUILT_IN_INTERCEPTOR_ORDER_STEP) - Resolves the final URL
   * 3. FetchInterceptor (order: Number.MAX_SAFE_INTEGER - BUILT_IN_INTERCEPTOR_ORDER_STEP) - Executes the actual HTTP request
   */
  readonly request: InterceptorRegistry;

  /**
   * Manager for response-phase interceptors.
   *
   * Executed after HTTP responses are received. Contains ValidateStatusInterceptor by default
   * which validates HTTP status codes and throws errors for invalid statuses.
   *
   * @remarks
   * Response interceptors are executed in ascending order of their order values, with smaller
   * values having higher priority.
   *
   * By default, the response interceptor registry has one built-in interceptor registered:
   * 1. ValidateStatusInterceptor - Validates HTTP status codes and throws HttpStatusValidationError for invalid statuses
   *
   */
  readonly response: InterceptorRegistry;

  /**
   * @param validateStatus - Decides which statuses are successful; 2xx by default.
   * @param fetchImplementation - The `fetch` the FetchInterceptor sends with;
   *   the global `fetch` by default.
   * @param validateStatusOptions - Options of the ValidateStatusInterceptor,
   *   such as whether to read problem details.
   */
  constructor(
    validateStatus?: ValidateStatus,
    fetchImplementation?: FetchImplementation,
    validateStatusOptions?: ValidateStatusOptions,
  ) {
    this.request = new InterceptorRegistry([
      new RequestBodyInterceptor(),
      new UrlResolveInterceptor(),
      new FetchInterceptor(fetchImplementation),
    ]);
    this.response = new InterceptorRegistry([
      new ValidateStatusInterceptor(validateStatus, validateStatusOptions),
    ]);
  }

  /**
   * Manager for error-handling phase interceptors.
   *
   * Executed when errors occur during HTTP requests. Empty by default, custom error handling
   * logic can be added as needed.
   *
   * @remarks
   * Error interceptors are executed in ascending order of their order values, with smaller
   * values having higher priority. Error interceptors can transform errors into normal responses,
   * avoiding thrown exceptions.
   */
  readonly error: InterceptorRegistry = new InterceptorRegistry();

  /**
   * Processes a FetchExchange through the interceptor pipeline.
   *
   * This method is the core of the Fetcher's interceptor system. It executes the three
   * phases of interceptors in sequence:
   * 1. Request interceptors - Process the request before sending
   * 2. Response interceptors - Process the response after receiving
   * 3. Error interceptors - Handle any errors that occurred during the process
   *
   * The interceptor pipeline follows the Chain of Responsibility pattern, where each
   * interceptor can modify the exchange object and decide whether to continue or
   * terminate the chain.
   *
   * @param fetchExchange - The exchange object containing request, response, and error information
   * @returns Promise that resolves to the processed FetchExchange
   * @throws ExchangeError if an unhandled error occurs during processing
   *
   * @remarks
   * The method handles three distinct phases:
   *
   * 1. Request Phase: Executes request interceptors which can modify headers, URL, body, etc.
   *    Built-in interceptors handle body serialization, URL resolution, and actual HTTP execution.
   *
   * 2. Response Phase: Executes response interceptors which can transform or validate responses.
   *    These interceptors only run if the request phase completed without throwing.
   *
   * 3. Error Phase: Executes error interceptors when any phase throws an error. Error interceptors
   *    can handle errors by clearing the error property. If error interceptors clear the error,
   *    the exchange is returned successfully.
   *
   * Error Handling:
   * - If any interceptor throws an error, the error phase is triggered
   * - Error interceptors can "fix" errors by clearing the error property on the exchange
   * - If errors remain after error interceptors run, the rejection is an ExchangeError:
   *   an ExchangeError raised for this same exchange (such as
   *   HttpStatusValidationError) is rethrown as is, so `instanceof` on its own
   *   class works; any other error is wrapped, with the original as `cause`
   * - An error interceptor that throws stops the error phase; what it threw
   *   becomes the exchange's error and is wrapped the same way
   *
   * Order of Execution:
   * 1. Request interceptors (sorted by order property, ascending)
   * 2. Response interceptors (sorted by order property, ascending) - only if no error in request phase
   * 3. Error interceptors (sorted by order property, ascending) - only if an error occurred
   *
   * @example
   * ```typescript
   * // Create a fetcher with custom interceptors
   * const fetcher = new Fetcher();
   *
   * // Add a request interceptor
   * fetcher.interceptors.request.use({
   *   name: 'AuthInterceptor',
   *   order: 100,
   *   async intercept(exchange: FetchExchange) {
   *     exchange.request.headers = {
   *       ...exchange.request.headers,
   *       'Authorization': 'Bearer ' + getToken()
   *     };
   *   }
   * });
   *
   * // Add a response interceptor
   * fetcher.interceptors.response.use({
   *   name: 'ResponseLogger',
   *   order: 100,
   *   async intercept(exchange: FetchExchange) {
   *     console.log(`Response status: ${exchange.response?.status}`);
   *   }
   * });
   *
   * // Add an error interceptor
   * fetcher.interceptors.error.use({
   *   name: 'ErrorLogger',
   *   order: 100,
   *   async intercept(exchange: FetchExchange) {
   *     console.error(`Request to ${exchange.request.url} failed:`, exchange.error);
   *     // Clear the error to indicate it's been handled
   *     exchange.error = undefined;
   *   }
   * });
   *
   * // Create and process an exchange
   * const request: FetchRequest = {
   *   url: '/api/users',
   *   method: HttpMethod.GET
   * };
   * const exchange = fetcher.resolveExchange(request);
   * const result = await fetcher.interceptors.exchange(exchange);
   * ```
   */
  async exchange(fetchExchange: FetchExchange): Promise<FetchExchange> {
    try {
      // Apply request interceptors
      await this.request.intercept(fetchExchange);
      // Apply response interceptors
      await this.response.intercept(fetchExchange);
      return fetchExchange;
    } catch (error: any) {
      // Apply error interceptors
      fetchExchange.error = toExchangeFailure(error);
      try {
        await this.error.intercept(fetchExchange);
      } catch (interceptorError) {
        // A failing error interceptor (or a callback it runs) replaces the
        // error; the rejection is still an ExchangeError, as documented.
        fetchExchange.error = toExchangeFailure(interceptorError);
      }

      // If error interceptors cleared the error, the exchange is considered
      // recovered and returned as-is. The response phase is NOT re-run:
      // replaying the whole response chain would invoke earlier response
      // interceptors a second time, which can corrupt or reject otherwise
      // recovered responses (e.g. body-reading interceptors fail on an
      // already-consumed body). A recovered response is trusted by contract.
      if (!fetchExchange.hasError()) {
        return fetchExchange;
      }

      // An ExchangeError already describing this exchange is the answer;
      // wrapping it again would hide its class behind `cause`.
      const remaining = fetchExchange.error;
      if (
        remaining instanceof ExchangeError &&
        remaining.exchange === fetchExchange
      ) {
        throw remaining;
      }
      throw new ExchangeError(fetchExchange);
    }
  }
}
