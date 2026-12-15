import { describe, it, expect } from 'vitest';
import {
  expressUrlTemplateResolver,
  getUrlTemplateResolver,
  uriTemplateResolver,
  UrlTemplateStyle,
} from '../src';

describe('getUrlTemplateResolver', () => {
  it('should return uriTemplateResolver when no style is provided', () => {
    const resolver = getUrlTemplateResolver();
    expect(resolver).toBe(uriTemplateResolver);
  });

  it('should return uriTemplateResolver when UriTemplate style is provided', () => {
    const resolver = getUrlTemplateResolver(UrlTemplateStyle.UriTemplate);
    expect(resolver).toBe(uriTemplateResolver);
  });

  it('should return expressUrlTemplateResolver when Express style is provided', () => {
    const resolver = getUrlTemplateResolver(UrlTemplateStyle.Express);
    expect(resolver).toBe(expressUrlTemplateResolver);
  });
});

describe('UrlTemplateStyle', () => {
  it('should define UriTemplate enum value', () => {
    expect(UrlTemplateStyle.UriTemplate).toBe(0);
  });

  it('should define Express enum value', () => {
    expect(UrlTemplateStyle.Express).toBe(1);
  });

  it('should have correct enum length', () => {
    expect(Object.keys(UrlTemplateStyle).length).toBe(4); // 2 values + 2 reverse mappings
  });
});

describe('UriTemplateResolver', () => {
  describe('extractPathParams', () => {
    it('should extract single path parameter from URL template', () => {
      const result = uriTemplateResolver.extractPathParams('/users/{id}');
      expect(result).toEqual(['id']);
    });

    it('should extract multiple path parameters from URL template', () => {
      const result = uriTemplateResolver.extractPathParams(
        '/users/{id}/posts/{postId}',
      );
      expect(result).toEqual(['id', 'postId']);
    });

    it('should return empty array when no path parameters exist', () => {
      const result = uriTemplateResolver.extractPathParams('/users/profile');
      expect(result).toEqual([]);
    });

    it('should extract path parameters with special characters', () => {
      const result = uriTemplateResolver.extractPathParams(
        '/{category-name}/{sub_category}',
      );
      expect(result).toEqual(['category-name', 'sub_category']);
    });

    it('should extract path parameters from full URLs', () => {
      const result = uriTemplateResolver.extractPathParams(
        'https://api.example.com/{resource}/{id}',
      );
      expect(result).toEqual(['resource', 'id']);
    });

    it('should ignore braces in query strings and fragments', () => {
      expect(
        uriTemplateResolver.extractPathParams(
          '/search?filter={"status":"open"}',
        ),
      ).toEqual([]);
      expect(uriTemplateResolver.extractPathParams('/docs#{section}')).toEqual(
        [],
      );
      expect(
        uriTemplateResolver.extractPathParams(
          '/users/{id}?filter={"a":1}#{section}',
        ),
      ).toEqual(['id']);
      expect(
        uriTemplateResolver.extractPathParams(
          '/users/{id}#section?q={ignored}',
        ),
      ).toEqual(['id']);
    });
  });

  describe('resolve', () => {
    it('should replace path parameters with values', () => {
      const result = uriTemplateResolver.resolve('/users/{id}/posts/{postId}', {
        id: 123,
        postId: 456,
      });
      expect(result).toBe('/users/123/posts/456');
    });

    it('should handle string parameter values', () => {
      const result = uriTemplateResolver.resolve('/users/{username}', {
        username: 'john_doe',
      });
      expect(result).toBe('/users/john_doe');
    });

    it('should URL encode parameter values', () => {
      const result = uriTemplateResolver.resolve('/search/{query}', {
        query: 'hello world',
      });
      expect(result).toBe('/search/hello%20world');
    });

    it.each([null, undefined])(
      'should throw when a placeholder has no params at all: %s',
      pathParams => {
        expect(() =>
          uriTemplateResolver.resolve('/users/{id}', pathParams),
        ).toThrow('Missing required path parameter: id');
      },
    );

    it('should return a template without placeholders unchanged when there are no params', () => {
      expect(uriTemplateResolver.resolve('/users', undefined)).toBe('/users');
    });

    it('should treat a null value as missing', () => {
      expect(() =>
        uriTemplateResolver.resolve('/users/{id}', { id: null }),
      ).toThrow('Missing required path parameter: id');
    });

    it('should format a Date value as ISO 8601', () => {
      expect(
        uriTemplateResolver.resolve('/days/{day}', {
          day: new Date(Date.UTC(2026, 0, 2)),
        }),
      ).toBe('/days/2026-01-02T00%3A00%3A00.000Z');
    });

    it('should throw error when required path parameter is missing', () => {
      expect(() => {
        uriTemplateResolver.resolve('/users/{id}', { name: 'john' });
      }).toThrow('Missing required path parameter: id');
    });

    it('should handle parameter value of 0', () => {
      const result = uriTemplateResolver.resolve('/users/{id}', { id: 0 });
      expect(result).toBe('/users/0');
    });

    it('should handle parameter value of empty string', () => {
      const result = uriTemplateResolver.resolve('/users/{id}', { id: '' });
      expect(result).toBe('/users/');
    });

    it('should throw error when pathParams is empty object but URL has parameters', () => {
      expect(() => {
        uriTemplateResolver.resolve('/users/{id}', {});
      }).toThrow('Missing required path parameter: id');
    });

    it('should preserve braces in query strings and fragments untouched', () => {
      expect(
        uriTemplateResolver.resolve('/search?filter={"status":"open"}'),
      ).toBe('/search?filter={"status":"open"}');
      expect(uriTemplateResolver.resolve('/docs#{section}')).toBe(
        '/docs#{section}',
      );
      expect(
        uriTemplateResolver.resolve('/users/{id}?filter={"a":1}#{section}', {
          id: 42,
        }),
      ).toBe('/users/42?filter={"a":1}#{section}');
      expect(
        uriTemplateResolver.resolve('/users/{id}#section?q={ignored}', {
          id: 42,
          ignored: 'should-not-replace',
        }),
      ).toBe('/users/42#section?q={ignored}');
    });
  });
});

describe('ExpressUrlTemplateResolver', () => {
  describe('extractPathParams', () => {
    it('should extract single path parameter from Express-style URL template', () => {
      const result = expressUrlTemplateResolver.extractPathParams('/users/:id');
      expect(result).toEqual(['id']);
    });

    it('should extract multiple path parameters from Express-style URL template', () => {
      const result = expressUrlTemplateResolver.extractPathParams(
        '/users/:id/posts/:postId',
      );
      expect(result).toEqual(['id', 'postId']);
    });

    it('should return empty array when no path parameters exist', () => {
      const result =
        expressUrlTemplateResolver.extractPathParams('/users/profile');
      expect(result).toEqual([]);
    });

    it('should ignore :param patterns in query strings and fragments', () => {
      expect(
        expressUrlTemplateResolver.extractPathParams(
          '/auth?redirect=https://a.com/:next',
        ),
      ).toEqual([]);
      expect(
        expressUrlTemplateResolver.extractPathParams('/docs#/:section'),
      ).toEqual([]);
      expect(
        expressUrlTemplateResolver.extractPathParams(
          '/auth/:id?redirect=https://a.com/:next#/:section',
        ),
      ).toEqual(['id']);
      expect(
        expressUrlTemplateResolver.extractPathParams(
          '/auth/:id#/:section?next=/:other',
        ),
      ).toEqual(['id']);
    });
  });

  describe('resolve', () => {
    it('should end a parameter name at the first non-identifier character', () => {
      expect(
        expressUrlTemplateResolver.resolve('/files/:name.json', {
          name: 'report',
        }),
      ).toBe('/files/report.json');
      expect(
        expressUrlTemplateResolver.resolve('/users/:id?x=1', { id: 7 }),
      ).toBe('/users/7?x=1');
    });

    it('should replace path parameters with values in Express-style templates', () => {
      const result = expressUrlTemplateResolver.resolve(
        '/users/:id/posts/:postId',
        { id: 123, postId: 456 },
      );
      expect(result).toBe('/users/123/posts/456');
    });

    it('should throw error when required path parameter is missing in Express-style template', () => {
      expect(() => {
        expressUrlTemplateResolver.resolve('/users/:id', { name: 'john' });
      }).toThrow('Missing required path parameter: id');
    });

    // BUG: the pattern /:([^/]+)/ matches any colon followed by non-slash
    // chars, so the port of an absolute baseURL (e.g. http://localhost:8080)
    // is mistaken for a path parameter and resolution throws
    // "Missing required path parameter: 8080".
    it('should not treat the port of an absolute URL as a path parameter', () => {
      const result = expressUrlTemplateResolver.resolve(
        'http://localhost:8080/users/:id',
        { id: 1 },
      );
      expect(result).toBe('http://localhost:8080/users/1');
    });

    it('should not extract the port of an absolute URL as a path parameter', () => {
      const result = expressUrlTemplateResolver.extractPathParams(
        'https://api.example.com:8443/users/:id/posts/:postId',
      );
      expect(result).toEqual(['id', 'postId']);
    });

    it('should not replace the port even when pathParams contains a numeric-matching key', () => {
      const result = expressUrlTemplateResolver.resolve(
        'http://localhost:8080/users/:id',
        { id: 1, '8080': 'HACKED' },
      );
      expect(result).toBe('http://localhost:8080/users/1');
    });

    it('should preserve :param patterns in query strings and fragments untouched', () => {
      expect(
        expressUrlTemplateResolver.resolve(
          '/auth?redirect=https://a.com/:next',
        ),
      ).toBe('/auth?redirect=https://a.com/:next');
      expect(expressUrlTemplateResolver.resolve('/docs#/:section')).toBe(
        '/docs#/:section',
      );
      expect(
        expressUrlTemplateResolver.resolve(
          '/auth/:id?redirect=https://a.com/:next#/:section',
          { id: 7, next: 'WRONG', section: 'WRONG' },
        ),
      ).toBe('/auth/7?redirect=https://a.com/:next#/:section');
    });
  });
});
