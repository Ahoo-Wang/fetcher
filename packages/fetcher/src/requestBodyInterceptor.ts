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
  BUILT_IN_INTERCEPTOR_ORDER_STEP,
  type RequestInterceptor,
} from './interceptor.js';
import type { FetchExchange } from './fetchExchange.js';
import { CONTENT_TYPE_HEADER, ContentTypeValues } from './fetchRequest.js';
import { deleteHeader, getHeader, setHeader } from './requestHeaders.js';
import {
  isArrayBuffer,
  isBlob,
  isFormData,
  isReadableStream,
  isURLSearchParams,
} from './realm.js';

/**
 * The name of the RequestBodyInterceptor.
 */
export const REQUEST_BODY_INTERCEPTOR_NAME = 'RequestBodyInterceptor';

/**
 * The order of the RequestBodyInterceptor.
 */
export const REQUEST_BODY_INTERCEPTOR_ORDER =
  Number.MIN_SAFE_INTEGER + BUILT_IN_INTERCEPTOR_ORDER_STEP;

/**
 * Interceptor responsible for converting plain objects to JSON strings for HTTP request bodies.
 *
 * This interceptor ensures that object request bodies are properly serialized and that
 * the appropriate Content-Type header is set. It runs early in the request processing chain
 * to ensure request bodies are properly formatted before other interceptors process them.
 *
 * @remarks
 * This interceptor runs first among the built-in request interceptors, before
 * URL resolution (UrlResolveInterceptor) and the actual HTTP request
 * (FetchInterceptor). The order is set to REQUEST_BODY_INTERCEPTOR_ORDER
 * (`Number.MIN_SAFE_INTEGER + BUILT_IN_INTERCEPTOR_ORDER_STEP`) so that request
 * bodies are serialized and Content-Type headers are normalized early, while
 * still allowing custom interceptors to run either before it or between body
 * processing and URL resolution.
 */
export class RequestBodyInterceptor implements RequestInterceptor {
  /**
   * Interceptor name, used for identification and management.
   */
  readonly name = REQUEST_BODY_INTERCEPTOR_NAME;

  /**
   * Interceptor execution order, set to run first among built-in request
   * interceptors (before UrlResolveInterceptor and FetchInterceptor).
   *
   * The order is set to REQUEST_BODY_INTERCEPTOR_ORDER
   * (`Number.MIN_SAFE_INTEGER + BUILT_IN_INTERCEPTOR_ORDER_STEP`), ensuring
   * request bodies are formatted early in the pipeline while allowing custom
   * interceptors to run before it or after it prior to URL resolution and
   * network execution.
   */
  readonly order = REQUEST_BODY_INTERCEPTOR_ORDER;

  /**
   * Checks if the provided body is of a supported complex type that doesn't require JSON serialization.
   *
   * @param body - The request body to check
   * @returns True if the body is an ArrayBuffer, TypedArray, DataView or ReadableStream, false otherwise
   *
   * @internal
   */
  isSupportedComplexBodyType(body: any): boolean {
    return (
      isArrayBuffer(body) || ArrayBuffer.isView(body) || isReadableStream(body)
    );
  }

  /**
   * Checks if the provided body is of a type that automatically appends Content-Type header.
   *
   * @param body - The request body to check
   * @returns True if the body is a Blob, File, FormData or URLSearchParams, false otherwise
   *
   * @internal
   */
  isAutoAppendContentType(body: any): boolean {
    return isBlob(body) || isFormData(body) || isURLSearchParams(body);
  }

  /**
   * Attempts to convert request body to a valid fetch API body type.
   *
   * This method follows a specific processing order to handle different types of request bodies:
   * 1. Check if the body is null or undefined and return early if so
   * 2. For string bodies, keep the body as is and default Content-Type to application/json if unset
   * 3. For any other non-object type, return early and leave it to fetch
   * 4. Check if the body is a type that automatically appends Content-Type header and remove any explicit Content-Type
   * 5. Check if the body is a supported complex type that doesn't require JSON serialization (setting `duplex: 'half'` for ReadableStream)
   * 6. For plain objects, convert to JSON string and set Content-Type header to application/json if unset
   *
   * @see {@link https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch#setting_a_body}
   *
   * Supported types:
   *   - a string
   *   - ArrayBuffer
   *   - TypedArray
   *   - DataView
   *   - Blob
   *   - File
   *   - URLSearchParams
   *   - FormData
   *   - ReadableStream
   *
   * For unsupported object types (like plain objects), they will be automatically
   * converted to JSON strings.
   *
   * The Content-Type follows the body; one the caller set is kept (an empty
   * value included), except for the types fetch labels itself:
   *   - a plain object: serialized as JSON, `application/json`;
   *   - a string: sent as is, `application/json`;
   *   - Blob, File, FormData, URLSearchParams (from any realm, such as a
   *     same-origin iframe): any Content-Type is removed so
   *     fetch sets the right one (the multipart boundary, the blob's type);
   *   - ArrayBuffer, typed arrays, DataView, ReadableStream: no Content-Type
   *     is added.
   *
   * @param exchange - The exchange object containing the request to process
   *
   * @example
   * // Plain object body will be converted to JSON
   * const exchange = new FetchExchange({
   *   fetcher: new Fetcher(),
   *   request: { url: '/users', body: { name: 'John', age: 30 } },
   * });
   * interceptor.intercept(exchange);
   * // exchange.request.body will be '{"name":"John","age":30}'
   * // exchange.request.headers will include 'Content-Type: application/json'
   */
  intercept(exchange: FetchExchange) {
    const request = exchange.request;
    // If there's no request body, return unchanged
    if (request.body === undefined || request.body === null) {
      return;
    }

    // A string is sent as is. Without a Content-Type fetch would label it
    // text/plain; a pre-serialized JSON string is the common case.
    if (typeof request.body === 'string') {
      const headers = exchange.ensureRequestHeaders();
      if (getHeader(headers, CONTENT_TYPE_HEADER) === undefined) {
        setHeader(
          headers,
          CONTENT_TYPE_HEADER,
          ContentTypeValues.APPLICATION_JSON,
        );
      }
      return;
    }

    // Any other non-object body is left to fetch
    if (typeof request.body !== 'object') {
      return;
    }
    const headers = exchange.ensureRequestHeaders();
    if (this.isAutoAppendContentType(request.body)) {
      deleteHeader(headers, CONTENT_TYPE_HEADER);
      return;
    }
    // Check if it's a supported type
    if (this.isSupportedComplexBodyType(request.body)) {
      if (isReadableStream(request.body)) {
        request.duplex ??= 'half';
      }
      return;
    }

    // For plain objects, convert to JSON string
    // Also ensure Content-Type header is set to application/json
    exchange.request.body = JSON.stringify(request.body);

    if (getHeader(headers, CONTENT_TYPE_HEADER) === undefined) {
      setHeader(
        headers,
        CONTENT_TYPE_HEADER,
        ContentTypeValues.APPLICATION_JSON,
      );
    }
  }
}
