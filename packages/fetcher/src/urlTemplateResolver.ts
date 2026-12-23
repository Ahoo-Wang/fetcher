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

import { isDate } from './realm.js';

/**
 * Enumeration of URL template path styles.
 *
 * This enum defines the supported URL template path styles for parameter resolution.
 * Each style has its own pattern for defining path parameters in URL templates.
 */
export enum UrlTemplateStyle {
  /**
   * URI Template style following RFC 6570 specification.
   * Uses curly braces to define parameters, e.g., /users/{id}/posts/{postId}
   *
   * @see https://www.rfc-editor.org/rfc/rfc6570.html
   *
   * @see {@link UriTemplateResolver}
   */
  UriTemplate,

  /**
   * Express.js style for defining route parameters.
   * Uses colons to define parameters, e.g., /users/:id/posts/:postId
   *
   * @see {@link ExpressUrlTemplateResolver}
   */
  Express,
}

/**
 * Gets the appropriate URL template resolver based on the specified style.
 *
 * This factory function returns a URL template resolver instance based on the requested style.
 * If no style is specified or if the UriTemplate style is requested, it returns the default
 * URI template resolver. If Express style is requested, it returns the Express-style resolver.
 *
 * @param style - The URL template path style to use (optional).
 *                If not provided, defaults to UriTemplate style.
 * @returns A UrlTemplateResolver instance corresponding to the requested style
 *
 * @example
 * ```typescript
 * // Get default URI template resolver
 * const resolver = getUrlTemplateResolver();
 *
 * // Get URI template resolver explicitly
 * const uriResolver = getUrlTemplateResolver(UrlTemplatePathStyle.UriTemplate);
 *
 * // Get Express-style resolver
 * const expressResolver = getUrlTemplateResolver(UrlTemplatePathStyle.Express);
 * ```
 */
export function getUrlTemplateResolver(
  style?: UrlTemplateStyle,
): UrlTemplateResolver {
  if (style === UrlTemplateStyle.Express) {
    return expressUrlTemplateResolver;
  }
  return uriTemplateResolver;
}

/**
 * Interface for resolving URL templates by extracting path parameters and replacing placeholders.
 *
 * This interface provides methods to work with URL templates that contain parameter placeholders.
 * It supports extracting parameter names from templates and replacing placeholders with actual values.
 *
 * @example
 * ```typescript
 * // Example usage of UrlTemplateResolver
 * const resolver: UrlTemplateResolver = new UriTemplateResolver();
 *
 * // Extract path parameters
 * const params = resolver.extractPathParams('/users/{id}/posts/{postId}');
 * // params = ['id', 'postId']
 *
 * // Resolve URL template with parameters
 * const url = resolver.resolve('/users/{id}/posts/{postId}', { id: 123, postId: 456 });
 * // url = '/users/123/posts/456'
 * ```
 */
export interface UrlTemplateResolver {
  /**
   * Extracts path parameters from the URL.
   * @param urlTemplate - The URL template string containing parameter placeholders
   * @returns An array of parameter names extracted from the URL template
   *
   * @example
   * ```typescript
   * const resolver: UrlTemplateResolver = uriTemplateResolver;
   * const params = resolver.extractPathParams('/users/{id}/posts/{postId}');
   * // params = ['id', 'postId']
   *
   * const noParams = resolver.extractPathParams('/users/profile');
   * // noParams = []
   * ```
   */
  extractPathParams(urlTemplate: string): string[];

  /**
   * Replaces placeholders in the URL with path parameters.
   * @param urlTemplate - The URL template string containing parameter placeholders
   * @param pathParams - Object containing parameter values to replace placeholders
   * @returns The URL with placeholders replaced by actual values
   *
   * @example
   * ```typescript
   * const resolver: UrlTemplateResolver = uriTemplateResolver;
   * const url = resolver.resolve('/users/{id}/posts/{postId}', { id: 123, postId: 456 });
   * // url = '/users/123/posts/456'
   *
   * // With Express-style resolver
   * const expressResolver: UrlTemplateResolver = new ExpressUrlTemplateResolver();
   * const expressUrl = expressResolver.resolve('/users/:id/posts/:postId', { id: 123, postId: 456 });
   * // expressUrl = '/users/123/posts/456'
   * ```
   *
   * @throws Error when required path parameters are missing
   * @example
   * ```typescript
   * const resolver: UrlTemplateResolver = uriTemplateResolver;
   * try {
   *   resolver.resolve('/users/{id}', { name: 'John' });
   * } catch (error) {
   *   console.error(error.message); // "Missing required path parameter: id"
   * }
   * ```
   */
  resolve(urlTemplate: string, pathParams?: Record<string, any> | null): string;
}

/**
 * The text a path or query parameter value stands for in a URL: a `Date` as
 * its ISO 8601 form, anything else as `String(value)`.
 *
 * Absent values (`undefined`, `null`) have no text; callers decide what an
 * absent value means (a missing path parameter, an omitted query parameter).
 */
export function formatUrlParam(value: unknown): string {
  return isDate(value) ? value.toISOString() : String(value);
}

/**
 * A path parameter's value. A name the record only inherits from
 * `Object.prototype` (`constructor`, `toString`, `__proto__`...) is not a
 * value the caller gave, so it reads as absent.
 */
function readPathParam(
  pathParams: Record<string, any> | null | undefined,
  key: string,
): unknown {
  if (pathParams === undefined || pathParams === null) return undefined;
  if (
    !Object.prototype.hasOwnProperty.call(pathParams, key) &&
    key in Object.prototype
  ) {
    return undefined;
  }
  return pathParams[key];
}

/**
 * Splits a URL template into its path portion and any trailing query/fragment
 * (`?...` or `#...`), so path placeholder extraction and replacement never
 * touch query parameters or fragments.
 */
function splitUrlPathAndSuffix(urlTemplate: string): [string, string] {
  const queryIndex = urlTemplate.indexOf('?');
  const fragmentIndex = urlTemplate.indexOf('#');
  let suffixIndex = -1;
  if (queryIndex >= 0 && fragmentIndex >= 0) {
    suffixIndex = Math.min(queryIndex, fragmentIndex);
  } else if (queryIndex >= 0) {
    suffixIndex = queryIndex;
  } else if (fragmentIndex >= 0) {
    suffixIndex = fragmentIndex;
  }
  if (suffixIndex < 0) {
    return [urlTemplate, ''];
  }
  return [urlTemplate.slice(0, suffixIndex), urlTemplate.slice(suffixIndex)];
}

/** A path segment a URL parser drops, and for two dots its parent as well. */
const DOT_SEGMENT = /^(?:\.|%2e){1,2}$/i;

/** A start whose last slash makes what follows the host. */
const HOST_START = /^(?:[a-z][a-z\d+\-.]*:)?\/{2,}$/i;

/**
 * The text as a URL parser reads it: without tabs and newlines, with
 * backslashes as slashes.
 */
function asParsed(text: string): string {
  return text.replace(/[\t\n\r]/g, '').replace(/\\/g, '/');
}

/**
 * Rejects a value that would send the request somewhere the template does not
 * say, though its own characters are encoded: one that completes a dot segment,
 * or an empty one whose slashes then meet at the start, where they make the
 * next segment the host.
 */
function assertPathParam(
  url: string,
  key: string,
  start: number,
  end: number,
): void {
  // A parser also trims both ends of the URL.
  const before = asParsed(url.slice(0, start)).trimStart();
  const after = asParsed(url.slice(end)).trimEnd();
  const segment =
    before.slice(before.lastIndexOf('/') + 1) +
    url.slice(start, end) +
    after.split('/', 1)[0];
  if (DOT_SEGMENT.test(segment)) {
    throw new Error(
      `Invalid path parameter: ${key} (it makes the path segment "${segment}")`,
    );
  }
  const slashes = /^\/*/.exec(after)?.[0] ?? '';
  if (
    start === end &&
    (slashes || !after) &&
    HOST_START.test(before + slashes)
  ) {
    throw new Error(
      `Invalid path parameter: ${key} (without it the next path segment is the host)`,
    );
  }
}

/**
 * Replaces placeholders in a URL template with actual parameter values.
 *
 * Every placeholder must have a value: a template sent with its placeholder
 * still in it is never what the caller meant. Values are encoded, so a value
 * stays within its path segment. Two kinds of values would still lead out of
 * it, and are rejected: `.` and `..` as a whole segment, which a URL parser
 * resolves, and an empty value that turns the segment after it into the host
 * (`/{org}/{repo}` with an empty `org`).
 *
 * @param urlTemplate - The URL template string containing parameter placeholders
 * @param pathParamRegex - Regular expression to match parameter placeholders
 * @param pathParams - Object containing parameter values to replace placeholders
 * @returns The URL with placeholders replaced by actual values
 * @throws Error when a placeholder has no value (`undefined` or `null`, or no `pathParams` at all),
 *   or one that would change which resource or host the URL names
 */
export function urlTemplateRegexResolve(
  urlTemplate: string,
  pathParamRegex: RegExp,
  pathParams?: Record<string, any> | null,
) {
  const [pathPart, suffix] = splitUrlPathAndSuffix(urlTemplate);
  const filled: { key: string; start: number; end: number }[] = [];
  let shift = 0;
  const resolvedPath = pathPart.replace(
    pathParamRegex,
    (placeholder, key, ...rest) => {
      const value = readPathParam(pathParams, key);
      if (value === undefined || value === null) {
        throw new Error(`Missing required path parameter: ${key}`);
      }
      const text = encodeURIComponent(formatUrlParam(value));
      // After any further groups comes the offset, the only number.
      const offset = rest.find(
        argument => typeof argument === 'number',
      ) as number;
      const start = offset + shift;
      shift += text.length - placeholder.length;
      filled.push({ key, start, end: start + text.length });
      return text;
    },
  );
  // Only now: a segment may take more than one value.
  for (const { key, start, end } of filled) {
    assertPathParam(resolvedPath, key, start, end);
  }
  return resolvedPath + suffix;
}

/**
 * Extracts parameter names from a URL template using a regular expression.
 *
 * @param urlTemplate - The URL template string containing parameter placeholders
 * @param pathParamRegex - Regular expression to match parameter placeholders
 * @returns An array of parameter names extracted from the URL template
 */
export function urlTemplateRegexExtract(
  urlTemplate: string,
  pathParamRegex: RegExp,
): string[] {
  const [pathPart] = splitUrlPathAndSuffix(urlTemplate);
  // matchAll iterates a copy of the regex, so the shared global regexes keep
  // no `lastIndex` state between calls.
  return Array.from(pathPart.matchAll(pathParamRegex), match => match[1]);
}

/**
 * https://www.rfc-editor.org/rfc/rfc6570.html
 *
 * Implementation of URI Template resolution following RFC 6570 specification.
 * Handles URI templates with parameters enclosed in curly braces like {paramName}.
 *
 * @example
 * ```typescript
 * const resolver = uriTemplateResolver;
 *
 * // Extract path parameters
 * const params = resolver.extractPathParams('/users/{id}/posts/{postId}');
 * // params = ['id', 'postId']
 *
 * // Resolve URL template with parameters
 * const url = resolver.resolve('/users/{id}/posts/{postId}', { id: 123, postId: 456 });
 * // url = '/users/123/posts/456'
 * ```
 */
export class UriTemplateResolver implements UrlTemplateResolver {
  /**
   * Regular expression pattern to match path parameters in the format {paramName}
   *
   * This regex is used to identify and extract path parameters from URL patterns.
   * It matches any text enclosed in curly braces {} and captures the content inside.
   *
   * Example matches:
   * - {id} -> captures "id"
   * - {userId} -> captures "userId"
   * - {category-name} -> captures "category-name"
   */
  private static PATH_PARAM_REGEX = /{([^}]+)}/g;

  /**
   * Extracts path parameters from a URL string.
   *
   * @param urlTemplate - The URL string to extract path parameters from
   * @returns An array of path parameter names without the curly braces, or an empty array if no matches found
   *
   * @example
   * ```typescript
   * const resolver = uriTemplateResolver;
   *
   * // Extract multiple parameters
   * const params = resolver.extractPathParams('/users/{id}/posts/{postId}');
   * // params = ['id', 'postId']
   *
   * // Extract parameters from full URLs
   * const urlParams = resolver.extractPathParams('https://api.example.com/{resource}/{id}');
   * // urlParams = ['resource', 'id']
   *
   * // No parameters
   * const noParams = resolver.extractPathParams('/users/profile');
   * // noParams = []
   * ```
   */
  extractPathParams(urlTemplate: string): string[] {
    return urlTemplateRegexExtract(
      urlTemplate,
      UriTemplateResolver.PATH_PARAM_REGEX,
    );
  }

  /**
   * Replaces placeholders in the URL with path parameters.
   *
   * @param urlTemplate - Path string containing placeholders, e.g., "http://localhost/users/{id}/posts/{postId}"
   * @param pathParams - Path parameter object used to replace placeholders in the URL
   * @returns Path string with placeholders replaced
   * @throws Error when required path parameters are missing
   *
   * @example
   * ```typescript
   * const resolver = uriTemplateResolver;
   *
   * // Replace parameters
   * const url = resolver.resolve('/users/{id}/posts/{postId}', { id: 123, postId: 456 });
   * // url = '/users/123/posts/456'
   *
   * // Handle string parameter values
   * const stringUrl = resolver.resolve('/users/{username}', { username: 'john_doe' });
   * // stringUrl = '/users/john_doe'
   *
   * // URL encode parameter values
   * const encodedUrl = resolver.resolve('/search/{query}', { query: 'hello world' });
   * // encodedUrl = '/search/hello%20world'
   * ```
   *
   * @example
   * ```typescript
   * // Missing required parameter throws an error
   * const resolver = uriTemplateResolver;
   * try {
   *   resolver.resolve('/users/{id}', { name: 'John' });
   * } catch (error) {
   *   console.error(error.message); // "Missing required path parameter: id"
   * }
   * ```
   */
  resolve(
    urlTemplate: string,
    pathParams?: Record<string, any> | null,
  ): string {
    return urlTemplateRegexResolve(
      urlTemplate,
      UriTemplateResolver.PATH_PARAM_REGEX,
      pathParams,
    );
  }
}

export const uriTemplateResolver = new UriTemplateResolver();

/**
 * Express-style URL template resolver.
 * Handles URI templates with parameters in the format :paramName.
 *
 * @example
 * ```typescript
 * const resolver = expressUrlTemplateResolver;
 *
 * // Extract path parameters
 * const params = resolver.extractPathParams('/users/:id/posts/:postId');
 * // params = ['id', 'postId']
 *
 * // Resolve URL template with parameters
 * const url = resolver.resolve('/users/:id/posts/:postId', { id: 123, postId: 456 });
 * // url = '/users/123/posts/456'
 * ```
 */
export class ExpressUrlTemplateResolver implements UrlTemplateResolver {
  /**
   * Regular expression pattern to match Express-style path parameters in the format :paramName
   *
   * The lookbehind restricts matches to parameter placeholders that start a
   * path segment (at the beginning of the template or right after `/`), so
   * colons belonging to the URL itself — the scheme (`http:`) or an authority
   * port (`host:8080`) — are never mistaken for parameters. A name is an
   * identifier, as in Express, so `/files/:name.json` and `/users/:id?x=1`
   * keep their suffix.
   */
  private static PATH_PARAM_REGEX = /(?<=^|\/):([A-Za-z_$][\w$]*)/g;

  /**
   * Extracts path parameters from an Express-style URL string.
   *
   * @param urlTemplate - The URL string with Express-style parameter placeholders
   * @returns An array of parameter names extracted from the URL template
   *
   * @example
   * ```typescript
   * const resolver = new expressUrlTemplateResolver;
   *
   * // Extract multiple parameters
   * const params = resolver.extractPathParams('/users/:id/posts/:postId');
   * // params = ['id', 'postId']
   *
   * // No parameters
   * const noParams = resolver.extractPathParams('/users/profile');
   * // noParams = []
   * ```
   */
  extractPathParams(urlTemplate: string): string[] {
    return urlTemplateRegexExtract(
      urlTemplate,
      ExpressUrlTemplateResolver.PATH_PARAM_REGEX,
    );
  }

  /**
   * Replaces Express-style placeholders in the URL with path parameters.
   *
   * @param urlTemplate - Path string containing Express-style placeholders
   * @param pathParams - Object containing parameter values to replace placeholders
   * @returns Path string with placeholders replaced
   * @throws Error when required path parameters are missing
   *
   * @example
   * ```typescript
   * const resolver = expressUrlTemplateResolver;
   *
   * // Replace parameters
   * const url = resolver.resolve('/users/:id/posts/:postId', { id: 123, postId: 456 });
   * // url = '/users/123/posts/456'
   *
   * // Handle string parameter values
   * const stringUrl = resolver.resolve('/users/:username', { username: 'john_doe' });
   * // stringUrl = '/users/john_doe'
   * ```
   *
   * @example
   * ```typescript
   * // Missing required parameter throws an error
   * const resolver = expressUrlTemplateResolver;
   * try {
   *   resolver.resolve('/users/:id', { name: 'John' });
   * } catch (error) {
   *   console.error(error.message); // "Missing required path parameter: id"
   * }
   * ```
   */
  resolve(
    urlTemplate: string,
    pathParams?: Record<string, any> | null,
  ): string {
    return urlTemplateRegexResolve(
      urlTemplate,
      ExpressUrlTemplateResolver.PATH_PARAM_REGEX,
      pathParams,
    );
  }
}

export const expressUrlTemplateResolver = new ExpressUrlTemplateResolver();
