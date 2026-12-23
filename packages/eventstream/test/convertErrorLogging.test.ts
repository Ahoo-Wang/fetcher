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
import { expect, it } from 'vitest';
import { FetcherError } from '@ahoo-wang/fetcher';
import { EventStreamConvertError } from '../src';

it('keeps the response out of what logs show of a conversion error', () => {
  const response = new Response('{}', {
    headers: { 'X-Session': 'HEADER-SECRET' },
  });
  Object.defineProperty(response, 'url', {
    value: 'https://api.test/chat?key=QUERY-SECRET',
    enumerable: true,
  });
  const error = new EventStreamConvertError(response, 'Not an event stream');

  for (const text of [
    inspect(error, { depth: 9 }),
    inspect({ ...error }, { depth: 9 }),
    JSON.stringify(error),
  ]) {
    expect(text).not.toContain('SECRET');
  }
  expect(error).toBeInstanceOf(FetcherError);
  expect(error.response).toBe(response);
  expect('response' in error).toBe(true);
});
