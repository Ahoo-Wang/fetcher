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

import { inspect } from 'node:util';
import { describe, expect, it } from 'vitest';
import {
  ExchangeError,
  Fetcher,
  FetcherError,
  FetchTimeoutError,
  HttpStatusValidationError,
  type FetchImplementation,
} from '../src';

const SECRETS = ['HEADER-SECRET', 'BODY-SECRET', 'QUERY-SECRET', 'BASE-SECRET'];

async function failure(
  fetch: FetchImplementation,
  timeout?: number,
): Promise<ExchangeError> {
  const fetcher = new Fetcher({
    baseURL: 'https://api.test',
    headers: { Authorization: 'Bearer BASE-SECRET' },
    timeout,
    fetch,
  });
  return await fetcher
    .post('/login?access_token=QUERY-SECRET#QUERY-SECRET', {
      headers: { 'X-Api-Key': 'HEADER-SECRET' },
      body: { password: 'BODY-SECRET' },
    })
    .then(
      () => {
        throw new Error('The request must fail');
      },
      error => error,
    );
}

const failures: [string, () => Promise<ExchangeError>][] = [
  [
    'a network error',
    () =>
      failure(async () => {
        throw new TypeError('fetch failed');
      }),
  ],
  ['a timeout', () => failure(() => new Promise(() => {}), 5)],
  [
    'an HTTP status',
    () => failure(async () => new Response('{}', { status: 401 })),
  ],
  [
    'a problem document',
    () =>
      failure(
        async () =>
          new Response('{"title":"Locked","status":423}', {
            status: 423,
            headers: { 'Content-Type': 'application/problem+json' },
          }),
      ),
  ],
];

/** What loggers do that copy an error's keys rather than call toJSON(). */
function copyKeys(value: unknown, seen = new Set<unknown>()): unknown {
  if (typeof value !== 'object' || value === null) return value;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  const copy: Record<string, unknown> = {};
  if (value instanceof Error) copy.message = value.message;
  for (const key in value) {
    copy[key] = copyKeys((value as Record<string, unknown>)[key], seen);
  }
  return copy;
}

describe.each(failures)('the error of %s', (_, fail) => {
  it.each([
    ['JSON.stringify()', (error: Error) => JSON.stringify({ error })],
    [
      'a logger copying keys',
      (error: Error) => JSON.stringify(copyKeys(error)),
    ],
    ['a spread copy', (error: Error) => inspect({ ...error }, { depth: 9 })],
    ['console.error()', (error: Error) => inspect(error, { depth: 9 })],
    ['String()', (error: Error) => String(error)],
  ])('keeps credentials and the body out of %s', async (__, log) => {
    const text = log(await fail());
    expect(SECRETS.filter(secret => text.includes(secret))).toEqual([]);
  });

  it('still gives the handler the whole exchange', async () => {
    const error = await fail();
    expect(error).toBeInstanceOf(ExchangeError);
    expect('exchange' in error).toBe(true);
    expect(error.exchange.request.url).toBe(
      'https://api.test/login?access_token=QUERY-SECRET#QUERY-SECRET',
    );
    expect(error.exchange.request.headers).toMatchObject({
      'X-Api-Key': 'HEADER-SECRET',
    });
  });
});

describe('what an error serializes to', () => {
  const parse = (error: Error) => JSON.parse(JSON.stringify(error));

  it('names the request, the status and the problem', async () => {
    expect(parse(await failures[3][1]())).toEqual({
      name: 'HttpStatusValidationError',
      message: 'Request failed with status code 423 for https://api.test/login',
      method: 'POST',
      url: 'https://api.test/login',
      status: 423,
      problem: { type: 'about:blank', title: 'Locked', status: 423 },
    });
  });

  it('names the cause', async () => {
    const error = await failures[1][1]();
    expect(error.cause).toBeInstanceOf(FetchTimeoutError);
    expect((error.cause as FetchTimeoutError).request.timeout).toBe(5);
    expect(parse(error)).toEqual({
      name: 'ExchangeError',
      message:
        'Request timeout of 5ms exceeded for POST https://api.test/login',
      cause: {
        name: 'FetchTimeoutError',
        message:
          'Request timeout of 5ms exceeded for POST https://api.test/login',
      },
      method: 'POST',
      url: 'https://api.test/login',
    });
  });

  it('keeps the fields of a subclass', () => {
    class QuotaError extends FetcherError {
      constructor(readonly limit: number) {
        super('Over quota', { reason: 'plan' });
        this.name = 'QuotaError';
      }
    }
    expect(parse(new QuotaError(3))).toEqual({
      name: 'QuotaError',
      message: 'Over quota',
      cause: { reason: 'plan' },
      limit: 3,
    });
  });

  it('does not change what instanceof and cause say', async () => {
    const status = await failures[2][1]();
    expect(status).toBeInstanceOf(HttpStatusValidationError);
    expect(status.name).toBe('HttpStatusValidationError');
    const thrown = new TypeError('fetch failed');
    const network = await failure(async () => {
      throw thrown;
    });
    expect(network.cause).toBe(thrown);
  });

  it('lets a subclass keep its own fields', async () => {
    class LockedError extends ExchangeError {
      status = 'LOCKED';
      url = 'own-url';
    }
    const { exchange } = await failures[2][1]();
    expect(parse(new LockedError(exchange))).toMatchObject({
      status: 'LOCKED',
      url: 'own-url',
      method: 'POST',
    });
  });

  it.each([
    ['ExchangeError', 'exchange'],
    ['FetchTimeoutError', 'request'],
  ])('leaves out what a subclass of %s declares again', async (type, field) => {
    const { exchange } = await failures[2][1]();
    const error =
      type === 'ExchangeError'
        ? new ExchangeError(exchange)
        : new FetchTimeoutError(exchange.request);
    // What a parameter property compiles to with ES2022 class fields.
    Object.defineProperty(error, field, {
      value: Reflect.get(error, field),
      enumerable: true,
    });
    const text = JSON.stringify(error);
    expect(SECRETS.filter(secret => text.includes(secret))).toEqual([]);
  });

  it('still offers the stack to a logger that names it', async () => {
    const error = await failures[1][1]();
    expect(parse(error)).not.toHaveProperty('stack');
    const named = JSON.parse(
      JSON.stringify(error, [...Object.getOwnPropertyNames(error), 'cause']),
    );
    expect(named.stack).toBe(error.stack);
    expect(named.cause.stack).toBe((error.cause as Error).stack);
  });

  it('copes with an exchange that is not complete', () => {
    // A stub in a test, or a URL object an interceptor written in JavaScript set.
    const url = new URL('https://api.test/x?access_token=QUERY-SECRET');
    expect(new FetchTimeoutError({ url, timeout: 5 } as never).message).toBe(
      'Request timeout of 5ms exceeded for GET https://api.test/x',
    );
    const stub = new HttpStatusValidationError({
      request: {},
      response: { status: 500 },
    } as never);
    expect(parse(stub)).toEqual({
      name: 'HttpStatusValidationError',
      message: 'Request failed with status code 500 for undefined',
      status: 500,
    });
    expect(parse(new ExchangeError({ request: {} } as never))).toMatchObject({
      name: 'ExchangeError',
    });
  });
});

describe('messages the platform writes itself', () => {
  const send = (baseURL: string, headers = {}, fetch?: FetchImplementation) =>
    new Fetcher({ baseURL, fetch })
      .get('/login?access_token=QUERY-SECRET', { headers })
      .then(
        () => {
          throw new Error('The request must fail');
        },
        error => error as ExchangeError,
      );

  it.each([
    ['a relative URL', () => send('')],
    ['a bad port', () => send('https://api.test:99999')],
    [
      'a header value it cannot send',
      () =>
        send('https://api.test', { Authorization: 'Bearer HEADER-SECRET\nx' }),
    ],
    [
      'credentials in the URL',
      () => send('https://user:BASE-SECRET@api.test:99999'),
    ],
    [
      'another implementation',
      () =>
        send('https://user:BASE-SECRET@api.test', {}, async url => {
          throw new Error(`request to ${new URL(url).href} failed`);
        }),
    ],
  ])('do not leak %s', async (_, fail) => {
    const error = await fail();
    for (const text of [error.message, String(error), JSON.stringify(error)]) {
      expect(SECRETS.filter(secret => text.includes(secret))).toEqual([]);
    }
    expect(error.message.length).toBeGreaterThan(10);
  });

  it('do not leak a URL written the way it was parsed', async () => {
    const fetcher = new Fetcher({
      baseURL: 'https://API.test',
      fetch: async url => {
        throw new Error(`request to ${new URL(url).href} failed`);
      },
    });
    const error = await fetcher
      .get('/a b?access_token=QUERY-SECRET')
      .catch(cause => cause as Error);
    expect(error).toMatchObject({
      message: 'request to https://api.test/a%20b failed',
    });
  });

  it('do not leak a fragment alone', async () => {
    const fetcher = new Fetcher({
      baseURL: 'https://api.test',
      fetch: async () => new Response('', { status: 500 }),
    });
    await expect(fetcher.get('/x#QUERY-SECRET')).rejects.toMatchObject({
      message: 'Request failed with status code 500 for https://api.test/x',
    });
  });

  it('keep the rest of the text', async () => {
    expect((await send('')).message).toBe('Failed to parse URL from /login');
  });
});
