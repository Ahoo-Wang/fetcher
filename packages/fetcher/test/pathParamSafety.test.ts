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

import { describe, expect, it, vi } from 'vitest';
import {
  expressUrlTemplateResolver,
  Fetcher,
  uriTemplateResolver,
  urlTemplateRegexResolve,
  UrlTemplateStyle,
} from '../src';

const styles = [
  ['URI template', uriTemplateResolver, (name: string) => `{${name}}`],
  ['Express', expressUrlTemplateResolver, (name: string) => `:${name}`],
] as const;

describe.each(styles)('path parameters in a %s', (_, resolver, param) => {
  it.each(['.', '..'])('may not make a segment that is "%s"', value => {
    // A URL parser drops such a segment, and its parent for "..": the request
    // would go to another resource.
    for (const template of [
      `/users/${param('id')}/posts`,
      `/users/${param('id')}`,
      `https://api.test/v1/${param('id')}/posts?x=1`,
      param('id'),
    ]) {
      expect(() => resolver.resolve(template, { id: value })).toThrow(
        'Invalid path parameter: id',
      );
    }
  });

  it.each(['some-long-org', 'x', ''])(
    'are each checked, wherever the ones before them end ("%s")',
    org => {
      const template = `/orgs/${param('org')}/repos/${param('id')}/keys`;
      for (const id of ['.', '..']) {
        expect(() => resolver.resolve(template, { org, id })).toThrow(
          'Invalid path parameter: id',
        );
      }
      expect(resolver.resolve(template, { org, id: 'r' })).toBe(
        `/orgs/${org}/repos/r/keys`,
      );
    },
  );

  it.each([
    // A URL parser removes tabs and newlines, trims the ends, and reads a
    // backslash as a slash.
    ['a newline at the end', `/users/${param('id')}\n`],
    ['a space at the end', `/users/${param('id')} `],
    ['a tab', `/users/${param('id')}\t/posts`],
    ['backslashes', `/users\\${param('id')}\\posts`],
  ])('are checked the way a URL is parsed, past %s', (__, template) => {
    if (resolver === expressUrlTemplateResolver && template.includes('\\')) {
      return; // Express parameters start after a slash only.
    }
    expect(() => resolver.resolve(template, { id: '..' })).toThrow(
      'Invalid path parameter: id',
    );
  });

  it.each(['a..b', '...', '.env', '..x', ' ..', '../x', '%2e%2e', '..\\'])(
    'may contain dots, as in "%s"',
    value => {
      const url = resolver.resolve(`/files/${param('name')}/raw`, {
        name: value,
      });
      expect(url).toBe(`/files/${encodeURIComponent(value)}/raw`);
      expect(new URL(url, 'https://api.test').pathname).toBe(url);
    },
  );

  it.each([
    ['the root', `/${param('org')}/${param('repo')}/issues`],
    ['a protocol-relative host', `//${param('org')}/${param('repo')}`],
    ['an absolute host', `https://${param('org')}/${param('repo')}`],
    ['nothing before it', `${param('org')}//${param('repo')}/issues`],
  ])('may not be empty where the next one would be the host: %s', (__, url) => {
    expect(() =>
      resolver.resolve(url, { org: '', repo: 'other.example' }),
    ).toThrow('Invalid path parameter: org');
  });

  it('may be empty elsewhere', () => {
    const { resolve } = resolver;
    const at = (template: string) =>
      resolve.call(resolver, template, { id: '' });
    expect(at(`/users/${param('id')}`)).toBe('/users/');
    expect(at(`/users/${param('id')}/posts`)).toBe('/users//posts');
    expect(at(`/${param('id')}`)).toBe('/');
    expect(at(`https://api.test/${param('id')}/x`)).toBe('https://api.test//x');
  });

  it('leaves the segments of the template alone', () => {
    expect(resolver.resolve(`/a/../b/./${param('id')}`, { id: 1 })).toBe(
      '/a/../b/./1',
    );
    expect(resolver.resolve(`//cdn.test/${param('id')}`, { id: 1 })).toBe(
      '//cdn.test/1',
    );
  });
});

describe('a host hidden behind what a URL parser ignores', () => {
  it.each(['/{org}\n/{repo}', '/{org}\\{repo}', ' /{org}/{repo}'])(
    'is found in %j',
    template => {
      expect(() =>
        uriTemplateResolver.resolve(template, { org: '', repo: 'x.y' }),
      ).toThrow('Invalid path parameter: org');
    },
  );
});

describe('path parameters of a custom template', () => {
  it.each(['/x/<id:int>/y', '/x/<id>/y'])(
    'are checked with more than one group: %s',
    template => {
      const regex = /<(?<name>\w+)(:\w+)?>/g;
      expect(urlTemplateRegexResolve(template, regex, { id: 'long-id' })).toBe(
        '/x/long-id/y',
      );
      expect(() =>
        urlTemplateRegexResolve(template, regex, { id: '..' }),
      ).toThrow('Invalid path parameter: id');
    },
  );
});

describe('path parameters that share a segment', () => {
  it.each([
    ['/x/{a}{b}/y', { a: '.', b: '.' }],
    ['/x/%2e{b}/y', { b: '.' }],
    ['/x/.{b}/y', { b: '.' }],
    ['/x/{a}{b}/y', { a: '', b: '..' }],
  ])('may not make a dot segment together: %s', (template, params) => {
    expect(() => uriTemplateResolver.resolve(template, params)).toThrow(
      'Invalid path parameter',
    );
  });

  it('may complete a name with dots', () => {
    expect(uriTemplateResolver.resolve('/{name}.json', { name: '.' })).toBe(
      '/..json',
    );
  });

  it('may be an empty part of the host', () => {
    expect(
      uriTemplateResolver.resolve('https://{stage}api.test/x', { stage: '' }),
    ).toBe('https://api.test/x');
  });

  it('may supply the scheme and host', () => {
    expect(
      uriTemplateResolver.resolve('{scheme}://{host}/x', {
        scheme: 'https',
        host: 'api.test',
      }),
    ).toBe('https://api.test/x');
  });
});

describe('a request with an unsafe path parameter', () => {
  it.each([
    [UrlTemplateStyle.UriTemplate, '/users/{id}/posts', { id: '..' }],
    [UrlTemplateStyle.Express, '/users/:id/posts', { id: '..' }],
    [UrlTemplateStyle.UriTemplate, '/{org}/{repo}', { org: '', repo: 'x.y' }],
  ])('is rejected before it is sent', async (urlTemplateStyle, url, path) => {
    const fetch = vi.fn(async () => new Response('{}'));
    const fetcher = new Fetcher({
      baseURL: '',
      urlTemplateStyle,
      headers: { Authorization: 'Bearer secret' },
      fetch,
    });
    await expect(
      fetcher.delete(url, { urlParams: { path } }),
    ).rejects.toMatchObject({
      name: 'ExchangeError',
      message: expect.stringContaining('Invalid path parameter'),
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});
