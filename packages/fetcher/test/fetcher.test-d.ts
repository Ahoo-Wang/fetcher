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
import { describe, expectTypeOf, it } from 'vitest';
import {
  type BaseURLCapable,
  Fetcher,
  type FetcherOptions,
  UrlBuilder,
  type UrlParams,
  UrlTemplateStyle,
} from '../src';

describe('FetcherOptions and UrlParams types', () => {
  it('allows omitting baseURL in FetcherOptions while preserving BaseURLCapable', () => {
    expectTypeOf<BaseURLCapable['baseURL']>().toEqualTypeOf<string>();
    expectTypeOf<FetcherOptions['baseURL']>().toEqualTypeOf<
      string | undefined
    >();
    expectTypeOf(new Fetcher()).toEqualTypeOf<Fetcher>();
    expectTypeOf(new Fetcher({})).toEqualTypeOf<Fetcher>();
    expectTypeOf(
      new Fetcher({ urlTemplateStyle: UrlTemplateStyle.Express }),
    ).toEqualTypeOf<Fetcher>();
    expectTypeOf(
      new Fetcher({ baseURL: 'https://api.example.com', timeout: 1000 }),
    ).toEqualTypeOf<Fetcher>();
    expectTypeOf(new UrlBuilder()).toEqualTypeOf<UrlBuilder>();
  });

  it('accepts both plain records and URLSearchParams in UrlParams.query', () => {
    expectTypeOf<UrlParams['query']>().toEqualTypeOf<
      Record<string, any> | URLSearchParams | undefined
    >();
    const paramsWithSearchParams: UrlParams = {
      query: new URLSearchParams('a=1&a=2'),
    };
    const paramsWithRecord: UrlParams = {
      query: { a: 1 },
    };
    expectTypeOf(paramsWithSearchParams).toExtend<UrlParams>();
    expectTypeOf(paramsWithRecord).toExtend<UrlParams>();
  });
});
