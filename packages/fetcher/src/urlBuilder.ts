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

import { combineURLs } from './urls.js';
import type { BaseURLCapable, FetchRequest } from './fetchRequest.js';
import type { UrlTemplateStyle } from './urlTemplateResolver.js';
import {
  formatUrlParam,
  getUrlTemplateResolver,
  type UrlTemplateResolver,
} from './urlTemplateResolver.js';
import { isURLSearchParams } from './realm.js';

/**
 * Container for URL parameters including path and query parameters.
 *
 * Used to define dynamic parts of a URL including path placeholders and query string parameters.
 */
export interface UrlParams {
  /**
   * Path parameter object used to replace placeholders in the URL (e.g., {id}).
   *
   * These parameters are used to substitute named placeholders in the URL path.
   *
   * @example
   * ```typescript
   * // For URL template '/users/{id}/posts/{postId}'
   * const path = { id: 123, postId: 456 };
   * ```
   */
  path?: Record<string, any>;

  /**
   * Query parameter object to be added to the URL query string.
   *
   * These parameters are appended to the URL as a query string:
   * - `undefined` and `null` values are omitted,
   * - an array becomes one parameter per item (`ids=1&ids=2`),
   * - a `Date` becomes its ISO 8601 form,
   * - anything else becomes `String(value)`.
   *
   * A `URLSearchParams` is taken as is, repeated keys included.
   *
   * @example
   * ```typescript
   * const query = { filter: 'active', page: 1, tag: ['a', 'b'], q: undefined };
   * // Results in query string: ?filter=active&page=1&tag=a&tag=b
   * ```
   */
  query?: Record<string, any> | URLSearchParams;
}

function appendSearchParam(
  params: URLSearchParams,
  name: string,
  value: unknown,
): void {
  if (value === undefined || value === null) return;
  if (Array.isArray(value)) {
    for (const item of value) appendSearchParam(params, name, item);
    return;
  }
  params.append(name, formatUrlParam(value));
}

/**
 * Serializes query parameters as {@link UrlParams.query} describes. A
 * `URLSearchParams` is taken as is.
 */
export function toSearchParams(
  query: Record<string, unknown> | URLSearchParams,
): URLSearchParams {
  if (isURLSearchParams(query)) return new URLSearchParams(query);
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    appendSearchParam(params, name, value);
  }
  return params;
}

/**
 * A copy of query parameters, of the same kind: a `URLSearchParams` stays one
 * (spreading it would leave an empty object), a record is copied shallowly.
 */
export function copyQuery<Q extends Record<string, any> | URLSearchParams>(
  query: Q,
): Q {
  return (
    isURLSearchParams(query) ? new URLSearchParams(query) : { ...query }
  ) as Q;
}

/**
 * Merges two sets of query parameters; a name in `second` replaces every
 * value of that name in `first`. When either is a `URLSearchParams` the
 * result is one, so repeated keys survive; two records merge as records.
 */
export function mergeQuery(
  first?: Record<string, any> | URLSearchParams,
  second?: Record<string, any> | URLSearchParams,
): Record<string, any> | URLSearchParams | undefined {
  if (first === undefined) return second;
  if (second === undefined) return first;
  if (!isURLSearchParams(first) && !isURLSearchParams(second)) {
    return { ...first, ...second };
  }
  const merged = toSearchParams(first);
  const overrides = toSearchParams(second);
  const keysToReplace = isURLSearchParams(second)
    ? new Set(overrides.keys())
    : Object.keys(second);
  for (const name of keysToReplace) {
    merged.delete(name);
  }
  for (const [name, value] of overrides) {
    merged.append(name, value);
  }
  return merged;
}

/**
 * Utility class for constructing complete URLs with path parameters and query parameters.
 *
 * Handles URL composition, path parameter interpolation, and query string generation.
 * Combines a base URL with a path, replaces path placeholders with actual values, and appends
 * query parameters to create a complete URL.
 *
 * @example
 * ```typescript
 * const urlBuilder = new UrlBuilder('https://api.example.com');
 * const url = urlBuilder.build('/users/{id}', {
 *   path: { id: 123 },
 *   query: { filter: 'active' }
 * });
 * // Result: https://api.example.com/users/123?filter=active
 * ```
 */
export class UrlBuilder implements BaseURLCapable {
  /**
   * Base URL that all constructed URLs will be based on.
   *
   * This is typically the root of your API endpoint (e.g., 'https://api.example.com').
   */
  baseURL: string;
  urlTemplateResolver: UrlTemplateResolver;

  /**
   * Initializes a new UrlBuilder instance.
   *
   * @param baseURL - Base URL that all constructed URLs will be based on
   * @param urlTemplateStyle - Optional style configuration for URL template resolution.
   *                           Determines how path parameters are parsed and resolved.
   *                           Defaults to UriTemplate style if not specified.
   *
   * @example
   * ```typescript
   * // Create a URL builder with default URI template style
   * const urlBuilder = new UrlBuilder('https://api.example.com');
   *
   * // Create a URL builder with Express-style template resolution
   * const expressUrlBuilder = new UrlBuilder('https://api.example.com', UrlTemplateStyle.Express);
   * ```
   */
  constructor(baseURL: string = '', urlTemplateStyle?: UrlTemplateStyle) {
    this.baseURL = baseURL ?? '';
    this.urlTemplateResolver = getUrlTemplateResolver(urlTemplateStyle);
  }

  /**
   * Builds a complete URL, including path parameter replacement and query parameter addition.
   *
   * @param url - URL path to build (e.g., '/users/{id}/posts')
   * @param params - URL parameters including path and query parameters
   * @returns Complete URL string with base URL, path parameters interpolated, and query string appended
   * @throws Error when required path parameters are missing
   *
   * @example
   * ```typescript
   * const urlBuilder = new UrlBuilder('https://api.example.com');
   * const url = urlBuilder.build('/users/{id}/posts/{postId}', {
   *   path: { id: 123, postId: 456 },
   *   query: { filter: 'active', limit: 10 }
   * });
   * // Result: https://api.example.com/users/123/posts/456?filter=active&limit=10
   * ```
   */
  build(url: string, params?: UrlParams): string {
    return this.applyParams(combineURLs(this.baseURL, url), params);
  }

  /**
   * Fills path parameters and appends query parameters to a URL that is
   * already combined with the base URL; the base URL is not prefixed again.
   *
   * @param url - URL already combined with the base URL
   * @param params - URL parameters including path and query parameters
   * @returns The URL with path parameters interpolated and the query string appended
   * @throws Error when required path parameters are missing
   */
  applyParams(url: string, params?: UrlParams): string {
    const path = params?.path;
    const query = params?.query;
    let finalUrl = this.urlTemplateResolver.resolve(url, path);
    if (query) {
      const queryString = toSearchParams(query).toString();
      if (queryString) {
        const fragmentIndex = finalUrl.indexOf('#');
        const fragment = fragmentIndex < 0 ? '' : finalUrl.slice(fragmentIndex);
        const beforeFragment =
          fragmentIndex < 0 ? finalUrl : finalUrl.slice(0, fragmentIndex);
        const queryIndex = beforeFragment.indexOf('?');
        const separator =
          queryIndex >= 0
            ? queryIndex === beforeFragment.length - 1 ||
              beforeFragment.endsWith('&')
              ? ''
              : '&'
            : '?';
        finalUrl = beforeFragment + separator + queryString + fragment;
      }
    }
    return finalUrl;
  }

  /**
   * Resolves a complete URL from a FetchRequest.
   *
   * Used internally by the Fetcher to build the final URL for a request
   * by combining the request URL with its URL parameters using this UrlBuilder.
   *
   * @param request - The FetchRequest containing URL and URL parameters
   * @returns Complete resolved URL string
   */
  resolveRequestUrl(request: FetchRequest): string {
    return this.build(request.url, request.urlParams);
  }
}

/**
 * Interface for objects that have a UrlBuilder capability.
 *
 * Indicates that an object has a UrlBuilder instance for URL construction.
 */
export interface UrlBuilderCapable {
  /**
   * The UrlBuilder instance.
   */
  urlBuilder: UrlBuilder;
}
