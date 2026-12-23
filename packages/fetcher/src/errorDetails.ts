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

import type { FetchRequest } from './fetchRequest.js';

/**
 * What an error may show of the request it is about. Errors end up in logs, so
 * they must not carry credentials there; a handler finds everything on the
 * error's `exchange` or `request`. Internal; not exported from the package.
 */

/**
 * A URL without what may hold credentials or user data: the query, the
 * fragment, and the user and password before the host. An error must not fail
 * on a URL that is no string, which JavaScript may pass.
 */
export function publicUrl(url: string): string {
  return String(url)
    .split(/[?#]/, 1)[0]
    .replace(/^([a-z][a-z\d+\-.]*:)?\/\/[^/]*@/i, '$1//');
}

/**
 * A message the platform's `fetch` wrote, without the full URL and the header
 * values it may quote when it refuses to send the request.
 */
export function publicMessage(
  message: string,
  request: Partial<FetchRequest> | undefined,
): string {
  const { url, headers } = request ?? {};
  let text = message;
  if (url) {
    // Some print the URL as it was given, some as it was parsed.
    for (const written of [String(url), parsedUrl(String(url))]) {
      if (written) text = text.split(written).join(publicUrl(written));
    }
  }
  for (const value of Object.values(headers ?? {})) {
    if (value) text = text.split(`"${value}"`).join('"[hidden]"');
  }
  return text;
}

function parsedUrl(url: string): string | undefined {
  try {
    return new URL(url).href;
  } catch {
    return undefined;
  }
}

/**
 * Defines a property that is read as usual but not enumerable, so what copies
 * or prints an object's own keys leaves it out.
 */
export function defineHidden<T extends object, K extends keyof T>(
  target: T,
  name: K,
  value: T[K],
): void {
  Object.defineProperty(target, name, {
    value,
    enumerable: false,
    writable: true,
    configurable: true,
  });
}

/** What an error writes of another one: its name and message. */
export function describeError(
  error: Error,
  message: string = error.message,
): object {
  return withStack({ name: error.name, message }, error);
}

/**
 * Keeps the stack out of `JSON.stringify()`, as for any error, yet there for a
 * logger that asks for it by name.
 */
export function withStack<T extends object>(json: T, { stack }: Error): T {
  defineHidden(json as { stack?: string }, 'stack', stack);
  return json;
}
