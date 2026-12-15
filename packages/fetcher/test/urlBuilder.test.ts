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

import { describe, expect, it } from 'vitest';
import { mergeQuery, UrlBuilder, UrlTemplateStyle } from '../src';

describe('UrlBuilder', () => {
  describe('constructor', () => {
    it('should create UrlBuilder with baseURL', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      expect(urlBuilder.baseURL).toBe('https://api.example.com');
    });

    it('should default baseURL to empty string when omitted', () => {
      const urlBuilder = new UrlBuilder();
      expect(urlBuilder.baseURL).toBe('');
      expect(urlBuilder.build('/users/{id}', { path: { id: 1 } })).toBe(
        '/users/1',
      );
    });

    it('should fall back to empty string when baseURL is nullish at runtime', () => {
      const urlBuilder = new UrlBuilder(undefined as any);
      expect(urlBuilder.baseURL).toBe('');
      expect(urlBuilder.build('/users')).toBe('/users');
    });
  });

  describe('build', () => {
    it('should build URL with base URL only', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('');
      expect(url).toBe('https://api.example.com');
    });

    it('should build URL with path', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/users');
      expect(url).toBe('https://api.example.com/users');
    });

    it('should build URL with path parameters', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/users/{id}', { path: { id: 123 } });
      expect(url).toBe('https://api.example.com/users/123');
    });

    it('should build URL with query parameters', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/users', {
        query: { filter: 'active', page: '1' },
      });
      expect(url).toBe('https://api.example.com/users?filter=active&page=1');
    });

    it.each([
      ['/search?pattern=?', 'https://api.example.com/search?pattern=?&page=2'],
      [
        '/search?pattern=?#details',
        'https://api.example.com/search?pattern=?&page=2#details',
      ],
      ['/search??#details', 'https://api.example.com/search??&page=2#details'],
      [
        '/search?pattern=why?now',
        'https://api.example.com/search?pattern=why?now&page=2',
      ],
      ['/search?', 'https://api.example.com/search?page=2'],
      ['/search?#details', 'https://api.example.com/search?page=2#details'],
      [
        '/search?pattern=ok&#details',
        'https://api.example.com/search?pattern=ok&page=2#details',
      ],
      ['/search#details?', 'https://api.example.com/search?page=2#details?'],
    ])(
      'preserves the existing query when appending parameters: %s',
      (input, expected) => {
        const urlBuilder = new UrlBuilder('https://api.example.com');
        const url = urlBuilder.build(input, { query: { page: 2 } });
        expect(url).toBe(expected);
        expect(new URL(url).searchParams.get('page')).toBe('2');
      },
    );

    it('should build URL with path parameters and query parameters', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/users/{id}', {
        path: { id: 123 },
        query: { filter: 'active' },
      });
      expect(url).toBe('https://api.example.com/users/123?filter=active');
    });

    it('should throw error when missing required path parameter', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      expect(() => urlBuilder.build('/users/{id}', { path: {} })).toThrow(
        'Missing required path parameter: id',
      );
    });

    it('should handle absolute URLs correctly', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('http://other.com/users');
      expect(url).toBe('http://other.com/users');
    });

    it('should handle URL with multiple path parameters', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/users/{userId}/posts/{postId}', {
        path: { userId: 123, postId: 456 },
      });
      expect(url).toBe('https://api.example.com/users/123/posts/456');
    });

    it('should handle URL with array query parameters', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/users', {
        query: { tags: ['important', 'urgent'], status: 'active' },
      });
      // One parameter per item, as servers read repeated keys as a list.
      expect(url).toBe(
        'https://api.example.com/users?tags=important&tags=urgent&status=active',
      );
    });

    it('should skip absent array items and format dates', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/users', {
        query: {
          ids: [1, null, 2, undefined],
          since: new Date(Date.UTC(2026, 0, 2)),
          empty: [],
        },
      });
      expect(url).toBe(
        'https://api.example.com/users?ids=1&ids=2&since=2026-01-02T00%3A00%3A00.000Z',
      );
    });

    it('should take a URLSearchParams query as is', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const query = new URLSearchParams([
        ['a', '1'],
        ['a', '2'],
      ]);
      const url = urlBuilder.build('/users', { query });
      expect(url).toBe('https://api.example.com/users?a=1&a=2');
    });

    it('should preserve JSON braces and Express :word in query and fragment when building URLs', () => {
      const uriBuilder = new UrlBuilder('https://api.example.com');
      expect(
        uriBuilder.build('/search?filter={"status":"open"}#{section}', {
          query: { page: 2 },
        }),
      ).toBe(
        'https://api.example.com/search?filter={"status":"open"}&page=2#{section}',
      );

      const expressBuilder = new UrlBuilder(
        'https://api.example.com',
        UrlTemplateStyle.Express,
      );
      expect(
        expressBuilder.build('/auth/:id?redirect=https://a.com/:next#/:frag', {
          path: { id: 9 },
          query: { state: 'ok' },
        }),
      ).toBe(
        'https://api.example.com/auth/9?redirect=https://a.com/:next&state=ok#/:frag',
      );
    });

    it('should handle URL with numeric query parameters', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/users', {
        query: { page: 1, limit: 10 },
      });
      expect(url).toBe('https://api.example.com/users?page=1&limit=10');
    });

    it('should handle URL with boolean query parameters', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/users', {
        query: { active: true, deleted: false },
      });
      expect(url).toBe(
        'https://api.example.com/users?active=true&deleted=false',
      );
    });

    it('should handle URL with null/undefined query parameters', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/users', {
        query: { name: null, status: undefined, active: 'yes' },
      });
      // Absent values are omitted, not sent as the text "null"/"undefined".
      expect(url).toBe('https://api.example.com/users?active=yes');
    });

    it('should handle URL with empty query parameters object', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/users', {
        query: {},
      });
      expect(url).toBe('https://api.example.com/users');
    });

    it('should handle URL with empty path parameters object', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/users', {
        path: {},
      });
      expect(url).toBe('https://api.example.com/users');
    });

    it('should handle URL without any parameters', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/users');
      expect(url).toBe('https://api.example.com/users');
    });

    it('should handle URL with special characters in path parameters', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/users/{id}', {
        path: { id: 'user@domain.com' },
      });
      expect(url).toBe('https://api.example.com/users/user%40domain.com');
    });

    it('should handle URL with special characters in query parameters', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const url = urlBuilder.build('/search', {
        query: { q: 'hello world & more' },
      });
      expect(url).toBe('https://api.example.com/search?q=hello+world+%26+more');
    });
  });

  describe('resolveRequestUrl', () => {
    it('should resolve request URL with urlParams', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const request: any = {
        url: '/users/{id}',
        urlParams: {
          path: { id: 123 },
          query: { filter: 'active' },
        },
      };
      const url = urlBuilder.resolveRequestUrl(request);
      expect(url).toBe('https://api.example.com/users/123?filter=active');
    });

    it('should resolve request URL without urlParams', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const request: any = {
        url: '/users',
      };
      const url = urlBuilder.resolveRequestUrl(request);
      expect(url).toBe('https://api.example.com/users');
    });

    it('should resolve request URL with only path parameters', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const request: any = {
        url: '/users/{id}',
        urlParams: {
          path: { id: 123 },
        },
      };
      const url = urlBuilder.resolveRequestUrl(request);
      expect(url).toBe('https://api.example.com/users/123');
    });

    it('should resolve request URL with only query parameters', () => {
      const urlBuilder = new UrlBuilder('https://api.example.com');
      const request: any = {
        url: '/users',
        urlParams: {
          query: { filter: 'active' },
        },
      };
      const url = urlBuilder.resolveRequestUrl(request);
      expect(url).toBe('https://api.example.com/users?filter=active');
    });
  });
});

describe('mergeQuery', () => {
  it('deletes matching keys from URLSearchParams when overridden with undefined, null, or empty array in a record', () => {
    const first = new URLSearchParams([
      ['a', '1'],
      ['a', '2'],
      ['b', '3'],
      ['c', '4'],
      ['keep', 'yes'],
    ]);
    const merged = mergeQuery(first, {
      a: undefined,
      b: null,
      c: [],
      added: 'new',
    });
    expect(merged).toBeInstanceOf(URLSearchParams);
    expect(String(merged)).toBe('keep=yes&added=new');
    // Does not mutate first
    expect(String(first)).toBe('a=1&a=2&b=3&c=4&keep=yes');
  });

  it('replaces repeated keys in URLSearchParams with a record value', () => {
    const first = new URLSearchParams('tag=a&tag=b&page=1');
    const merged = mergeQuery(first, { tag: 'c' });
    expect(merged).toBeInstanceOf(URLSearchParams);
    expect(String(merged)).toBe('page=1&tag=c');
  });

  it('replaces keys in a record with URLSearchParams repeated values', () => {
    const merged = mergeQuery(
      { a: 'old', b: 'keep' },
      new URLSearchParams('a=1&a=2'),
    );
    expect(merged).toBeInstanceOf(URLSearchParams);
    expect(String(merged)).toBe('b=keep&a=1&a=2');
  });
});
