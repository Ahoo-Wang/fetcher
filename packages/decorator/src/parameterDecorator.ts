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

import { getParameterName } from './reflection.js';
import 'reflect-metadata';
import { type PathCapable } from './endpointDecorator.js';
import type { RequestBodyType } from '@ahoo-wang/fetcher';
import { type FetchRequestInit } from '@ahoo-wang/fetcher';

/**
 * Parameter types for decorator parameters.
 *
 * Defines the different types of parameters that can be used
 * in API method decorators to specify how arguments should be handled
 * in the HTTP request.
 *
 * PATH, QUERY, and HEADER parameter types support plain objects (Record) which will be expanded
 * into multiple parameters with the object's key-value pairs.
 *
 * ATTRIBUTE parameter type supports primitive types, plain objects (Record), and Map objects.
 */
export enum ParameterType {
  /**
   * Path parameter that will be inserted into the URL path.
   *
   * Path parameters are used to specify dynamic parts of the URL path.
   * They are defined using curly braces in the endpoint path.
   *
   * Supports both primitive values and plain objects. When a plain object is passed,
   * its key-value pairs will be expanded into multiple path parameters.
   *
   * @example
   * ```typescript
   * @get('/users/{id}')
   * getUser(@path('id') userId: string): Promise<Response>
   *
   * // With object expansion
   * @get('/users/{id}/posts/{postId}')
   * getUserPost(@path() params: { id: string, postId: string }): Promise<Response>
   * ```
   */
  PATH = 'path',

  /**
   * Query parameter that will be appended to the URL query string.
   *
   * Query parameters are used to pass non-hierarchical data to the server.
   * They appear after the '?' in the URL.
   *
   * Supports both primitive values and plain objects. When a plain object is passed,
   * its key-value pairs will be expanded into multiple query parameters.
   *
   * @example
   * ```typescript
   * @get('/users')
   * getUsers(@query('limit') limit: number): Promise<Response>
   *
   * // With object expansion
   * @get('/users')
   * getUsers(@query() filters: { limit: number, offset: number, sort: string }): Promise<Response>
   * ```
   */
  QUERY = 'query',

  /**
   * Header parameter that will be added to the request headers.
   *
   * Header parameters are used to pass metadata about the request,
   * such as authentication tokens or content type information.
   *
   * Supports both primitive values and plain objects. When a plain object is passed,
   * its key-value pairs will be expanded into multiple header parameters.
   *
   * @example
   * ```typescript
   * @get('/users')
   * getUsers(@header('Authorization') token: string): Promise<Response>
   *
   * // With object expansion
   * @get('/users')
   * getUsers(@header() headers: { 'X-API-Key': string, 'X-Version': string }): Promise<Response>
   * ```
   */
  HEADER = 'header',

  /**
   * Body parameter that will be sent as the request body.
   *
   * The body parameter represents the main data payload of the request.
   * It is typically used with POST, PUT, and PATCH requests.
   *
   * @example
   * ```typescript
   * @post('/users')
   * createUser(@body() user: User): Promise<Response>
   * ```
   */
  BODY = 'body',

  /**
   * Request parameter that will be used as the request object.
   */
  REQUEST = 'request',

  /**
   * Attribute parameter that will be used as a single attribute in the request attributes.
   *
   * The attribute parameter allows passing a single key-value pair that will be added
   * to the request attributes object. This is useful for passing specific contextual
   * information that can be accessed by interceptors.
   *
   * Supports primitive types, plain objects (Record), and Map objects.
   * When a plain object is passed, its key-value pairs will be expanded into multiple attributes.
   * When a Map is passed, its entries will be added to the attributes.
   *
   * @example
   * ```typescript
   * @get('/users/{id}')
   * getUser(@path('id') id: string, @attribute('userId') userId: string): Promise<Response>
   *
   * // With object expansion
   * @get('/users/{id}')
   * getUser(@path('id') id: string, @attribute() metadata: { userId: string, timestamp: number }): Promise<Response>
   *
   * // With Map
   * @get('/users/{id}')
   * getUser(@path('id') id: string, @attribute() attributes: Map<string, any>): Promise<Response>
   * ```
   */
  ATTRIBUTE = 'attribute',
}

/**
 * Metadata for method parameters.
 *
 * Defines the metadata stored for each parameter
 * decorated with @path, @query, @header, or @body decorators.
 */
export interface ParameterMetadata {
  /**
   * Type of parameter (path, query, header, body).
   *
   * Specifies how this parameter should be handled in the HTTP request.
   */
  type: ParameterType;

  /**
   * Name of the parameter (used for path, query, and header parameters).
   *
   * For path and query parameters, this corresponds to the key in the URL.
   * For header parameters, this corresponds to the header name.
   * For body parameters, this is not used.
   */
  name?: string;

  /**
   * Index of the parameter in the method signature.
   *
   * This is used to map the runtime argument values to the correct parameter metadata.
   */
  index: number;

  /**
   * Whether `name` was given to the decorator (`@attribute('user')`), as
   * opposed to inferred from the method's source. An explicitly named
   * attribute stores its value under that name even when it is an object.
   */
  explicit?: boolean;
}

/**
 * Registered (`Symbol.for`), so the ES module and CommonJS builds of this
 * package, loaded side by side, read each other's metadata.
 */
export const PARAMETER_METADATA_KEY = Symbol.for(
  '@ahoo-wang/fetcher-decorator:parameter',
);

/**
 * Decorator factory for method parameters.
 *
 * Creates a decorator that can be used to specify how a method parameter
 * should be handled in the HTTP request. It stores metadata about the parameter
 * that will be used during request execution.
 * The name is optional - if not provided, it will be automatically extracted
 * from the method parameter name using reflection.
 *
 * Different parameter types support different value types:
 * - PATH, QUERY, HEADER: Support primitive types and plain objects (Record).
 *   Plain objects will be expanded into multiple parameters.
 * - BODY: Accepts any value to be sent as the request body.
 * - ATTRIBUTE: Supports primitive types, plain objects (Record), and Map objects.
 *   Plain objects will be expanded into multiple attributes, and Map objects will
 *   have their entries added to the attributes collection.
 *
 * @param type - The type of parameter (PATH, QUERY, HEADER, BODY, REQUEST, ATTRIBUTE)
 * @param name - The name of the parameter (used for path, query, and header parameters, optional - auto-extracted if not provided)
 * @returns A parameter decorator function
 *
 * @example
 * ```typescript
 * // With explicit name
 * @get('/users/{id}')
 * getUser(@parameter(ParameterType.PATH, 'id') userId: string): Promise<Response>
 *
 * // With auto-extracted name
 * @get('/users/{userId}')
 * getUser(@parameter(ParameterType.PATH) userId: string): Promise<Response>
 *
 * // With object expansion for PATH parameters
 * @get('/users/{id}/posts/{postId}')
 * getUserPost(@parameter(ParameterType.PATH) params: { id: string, postId: string }): Promise<Response>
 * ```
 */
export function parameter(type: ParameterType, name: string = '') {
  return function (
    target: object,
    propertyKey: string | symbol,
    parameterIndex: number,
  ) {
    const paramName = getParameterName(
      target,
      propertyKey as string,
      parameterIndex,
      name,
    );

    // Copy-on-write: Reflect.getMetadata walks the prototype chain and may
    // return a PARENT class's Map. Mutating it in place would silently
    // corrupt the parent's metadata when a subclass re-decorates an
    // inherited method, so only mutate an own Map; otherwise start from a
    // copy of the inherited one.
    const inheritedParameters: Map<number, ParameterMetadata> | undefined =
      Reflect.getMetadata(PARAMETER_METADATA_KEY, target, propertyKey);
    const existingParameters: Map<number, ParameterMetadata> =
      Reflect.getOwnMetadata(PARAMETER_METADATA_KEY, target, propertyKey) ??
      new Map(inheritedParameters ?? []);
    const parameterMetadata: ParameterMetadata = {
      type: type,
      name: paramName,
      index: parameterIndex,
      explicit: name !== '',
    };
    existingParameters.set(parameterIndex, parameterMetadata);
    Reflect.defineMetadata(
      PARAMETER_METADATA_KEY,
      existingParameters,
      target,
      propertyKey,
    );
  };
}

/**
 * Path parameter decorator.
 *
 * Defines a path parameter that will be inserted into the URL path.
 * The name is optional - if not provided, it will be automatically extracted
 * from the method parameter name using reflection.
 *
 * Supports both primitive values and plain objects. When a plain object is passed,
 * its key-value pairs will be expanded into multiple path parameters.
 *
 * @param name - The name of the path parameter (optional, auto-extracted if not provided)
 * @returns A parameter decorator function
 *
 * @example
 * ```typescript
 * // With explicit name
 * @get('/users/{id}')
 * getUser(@path('id') userId: string): Promise<Response>
 *
 * // With auto-extracted name
 * @get('/users/{userId}')
 * getUser(@path() userId: string): Promise<Response>
 *
 * // With object expansion
 * @get('/users/{id}/posts/{postId}')
 * getUserPost(@path() params: { id: string, postId: string }): Promise<Response>
 * ```
 */
export function path(name: string = '') {
  return parameter(ParameterType.PATH, name);
}

/**
 * Query parameter decorator.
 *
 * Defines a query parameter that will be appended to the URL query string.
 * The name is optional - if not provided, it will be automatically extracted
 * from the method parameter name using reflection.
 *
 * Supports both primitive values and plain objects. When a plain object is passed,
 * its key-value pairs will be expanded into multiple query parameters.
 *
 * @param name - The name of the query parameter (optional, auto-extracted if not provided)
 * @returns A parameter decorator function
 *
 * @example
 * ```typescript
 * // With explicit name
 * @get('/users')
 * getUsers(@query('limit') limit: number): Promise<Response>
 *
 * // With auto-extracted name
 * @get('/users')
 * getUsers(@query() limit: number): Promise<Response>
 *
 * // With object expansion
 * @get('/users')
 * getUsers(@query() filters: { limit: number, offset: number, sort: string }): Promise<Response>
 * ```
 */
export function query(name: string = '') {
  return parameter(ParameterType.QUERY, name);
}

/**
 * Header parameter decorator.
 *
 * Defines a header parameter that will be added to the request headers.
 * The name is optional - if not provided, it will be automatically extracted
 * from the method parameter name using reflection.
 *
 * Supports both primitive values and plain objects. When a plain object is passed,
 * its key-value pairs will be expanded into multiple header parameters.
 *
 * @param name - The name of the header parameter (optional, auto-extracted if not provided)
 * @returns A parameter decorator function
 *
 * @example
 * ```typescript
 * // With explicit name
 * @get('/users')
 * getUsers(@header('Authorization') token: string): Promise<Response>
 *
 * // With auto-extracted name
 * @get('/users')
 * getUsers(@header() authorization: string): Promise<Response>
 *
 * // With object expansion
 * @get('/users')
 * getUsers(@header() headers: { 'X-API-Key': string, 'X-Version': string }): Promise<Response>
 * ```
 */
export function header(name: string = '') {
  return parameter(ParameterType.HEADER, name);
}

/**
 * Body parameter decorator.
 *
 * Defines a body parameter that will be sent as the request body.
 * Note that body parameters don't have names since there's only one body per request.
 *
 * @returns A parameter decorator function
 *
 * @example
 * ```typescript
 * @post('/users')
 * createUser(@body() user: User): Promise<Response>
 * ```
 */
export function body() {
  return parameter(ParameterType.BODY);
}

/**
 * Interface for request parameter objects.
 *
 * Combines FetchRequestInit and PathCapable interfaces to provide
 * a complete request configuration object that can be used with
 * the @request() decorator. This allows full customization of
 * the HTTP request including method, headers, body, and URL parameters.
 */
export interface ParameterRequest<
  BODY extends RequestBodyType = RequestBodyType,
>
  extends FetchRequestInit<BODY>, PathCapable {}

/**
 * Request parameter decorator.
 *
 * Defines a request parameter that will be used as the base request object.
 * This allows you to pass a complete ParameterRequest object to customize
 * the request configuration.
 *
 * @returns A parameter decorator function
 *
 * @example
 * ```typescript
 * @post('/users')
 * createUsers(@request() request: ParameterRequest): Promise<Response>
 * ```
 */
export function request() {
  return parameter(ParameterType.REQUEST);
}

/**
 * Parameter decorator for adding a single attribute to the request attributes.
 *
 * This decorator allows you to pass a key-value pair as an attribute that can be accessed
 * by interceptors during the request lifecycle. If no name is provided, the parameter's
 * property name will be used as the attribute key.
 *
 * Supports primitive types, plain objects (Record), and Map objects.
 * When a plain object is passed, its key-value pairs will be expanded into multiple attributes.
 * When a Map is passed, its entries will be added to the attributes collection.
 *
 * @param name - Optional name for the attribute. If not provided, the parameter's property name will be used.
 * @returns A parameter decorator function
 *
 * @example
 * ```typescript
 * @get('/users/{id}')
 * getUser(@path('id') id: string, @attribute('userId') userId: string): Promise<Response>
 *
 * // Using property name as attribute key
 * @get('/users/{id}')
 * getUser(@path('id') id: string, @attribute() userId: string): Promise<Response>
 *
 * // With object expansion
 * @get('/users/{id}')
 * getUser(@path('id') id: string, @attribute() metadata: { userId: string, timestamp: number }): Promise<Response>
 *
 * // With Map
 * @get('/users/{id}')
 * getUser(@path('id') id: string, @attribute() attributes: Map<string, any>): Promise<Response>
 * ```
 */
export function attribute(name: string = '') {
  return parameter(ParameterType.ATTRIBUTE, name);
}
