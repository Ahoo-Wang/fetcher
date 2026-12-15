import { describe, it, expect, vi } from 'vitest';
import {
  Fetcher,
  UrlTemplateStyle,
  HttpMethod,
  JsonResultExtractor,
  ExchangeResultExtractor,
  fetcher,
  NamedFetcher,
  ResultExtractors,
} from '@ahoo-wang/fetcher';
import { FunctionMetadata } from '../src';
import { ParameterType, type ParameterMetadata } from '../src';

// Mock classes for testing
class MockFetcher extends NamedFetcher {
  constructor() {
    super('mock-fetcher');
  }
}

describe('FunctionMetadata', () => {
  const mockApiMetadata = {
    basePath: '/api/v1',
    headers: { 'X-API-Default': 'api-value' },
    timeout: 5000,
    resultExtractor: JsonResultExtractor,
    fetcher: 'default-fetcher',
  };

  const mockEndpointMetadata = {
    method: HttpMethod.GET,
    path: '/users/{id}',
    headers: { 'X-Endpoint-Default': 'endpoint-value' },
    timeout: 3000,
    resultExtractor: ExchangeResultExtractor,
  };

  const mockParameterMetadata = new Map<number, ParameterMetadata>([
    [0, { type: ParameterType.PATH, name: 'id', index: 0 }],
    [1, { type: ParameterType.QUERY, name: 'filter', index: 1 }],
    [2, { type: ParameterType.HEADER, name: 'Authorization', index: 2 }],
    [3, { type: ParameterType.BODY, index: 3 }],
  ]);

  describe('constructor', () => {
    it('should create FunctionMetadata instance with all properties', () => {
      const functionMetadata = new FunctionMetadata(
        'getUser',
        mockApiMetadata,
        mockEndpointMetadata,
        mockParameterMetadata,
      );

      expect(functionMetadata.name).toBe('getUser');
      expect(functionMetadata.api).toBe(mockApiMetadata);
      expect(functionMetadata.endpoint).toBe(mockEndpointMetadata);
      expect(functionMetadata.parameters).toBe(mockParameterMetadata);
    });
  });

  describe('fetcher', () => {
    it('should return endpoint fetcher when defined', () => {
      const endpointFetcher = new MockFetcher();
      const apiFetcher = new MockFetcher();

      const functionMetadata = new FunctionMetadata(
        'test',
        { ...mockApiMetadata, fetcher: apiFetcher },
        { ...mockEndpointMetadata, fetcher: endpointFetcher },
        mockParameterMetadata,
      );

      expect(functionMetadata.fetcher).toBe(endpointFetcher);
    });

    it('should return api fetcher when endpoint fetcher is not defined', () => {
      const apiFetcher = new MockFetcher();

      const functionMetadata = new FunctionMetadata(
        'test',
        { ...mockApiMetadata, fetcher: apiFetcher },
        { ...mockEndpointMetadata, fetcher: undefined },
        mockParameterMetadata,
      );

      expect(functionMetadata.fetcher).toBe(apiFetcher);
    });

    it('should return default fetcher when neither endpoint nor api fetcher is defined', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { ...mockApiMetadata, fetcher: undefined },
        { ...mockEndpointMetadata, fetcher: undefined },
        mockParameterMetadata,
      );

      expect(functionMetadata.fetcher).toBe(fetcher);
    });
  });

  describe('resolvePath', () => {
    it('should combine base path and endpoint path', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { basePath: '/api/v1' },
        { path: '/users' },
        new Map(),
      );

      const path = functionMetadata.resolvePath();
      expect(path).toBe('/api/v1/users');
    });

    it('should use parameter path when provided', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { basePath: '/api/v1' },
        { path: '/users' },
        new Map(),
      );

      const path = functionMetadata.resolvePath('/custom/path');
      expect(path).toBe('/api/v1/custom/path');
    });

    it('should handle empty paths', () => {
      const functionMetadata = new FunctionMetadata('test', {}, {}, new Map());

      const path = functionMetadata.resolvePath();
      expect(path).toBe('');
    });

    it('should prioritize endpoint base path over api base path', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { basePath: '/api/v1' },
        { basePath: '/api/v2', path: '/users' },
        new Map(),
      );

      const path = functionMetadata.resolvePath();
      expect(path).toBe('/api/v2/users');
    });

    it('should allow empty endpoint basePath to clear api basePath', () => {
      const functionMetadata = new FunctionMetadata(
        'health',
        { basePath: '/api/v1' },
        { basePath: '', path: '/health' },
        new Map(),
      );

      expect(functionMetadata.resolvePath()).toBe('/health');
    });

    it('should allow empty parameterPath to override endpoint path', () => {
      const functionMetadata = new FunctionMetadata(
        'root',
        { basePath: '/api/v1' },
        { path: '/users' },
        new Map(),
      );

      expect(functionMetadata.resolvePath('')).toBe('/api/v1');
    });
  });

  describe('resolveTimeout', () => {
    it('should return endpoint timeout when defined', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { timeout: 5000 },
        { timeout: 3000 },
        new Map(),
      );

      const timeout = functionMetadata.resolveTimeout();
      expect(timeout).toBe(3000);
    });

    it('should return api timeout when endpoint timeout is not defined', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { timeout: 5000 },
        { timeout: undefined },
        new Map(),
      );

      const timeout = functionMetadata.resolveTimeout();
      expect(timeout).toBe(5000);
    });

    it('should return endpoint timeout when it is zero', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { timeout: 5000 },
        { timeout: 0 },
        new Map(),
      );

      const timeout = functionMetadata.resolveTimeout();
      expect(timeout).toBe(0);
    });

    it('should return undefined when neither endpoint nor api timeout is defined', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { timeout: undefined },
        { timeout: undefined },
        new Map(),
      );

      const timeout = functionMetadata.resolveTimeout();
      expect(timeout).toBeUndefined();
    });
  });

  describe('resolveResultExtractor', () => {
    it('should return endpoint result extractor when defined', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { resultExtractor: JsonResultExtractor },
        { resultExtractor: ExchangeResultExtractor },
        new Map(),
      );

      const extractor = functionMetadata.resolveResultExtractor();
      expect(extractor).toBe(ExchangeResultExtractor);
    });

    it('should return api result extractor when endpoint result extractor is not defined', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { resultExtractor: JsonResultExtractor },
        { resultExtractor: undefined },
        new Map(),
      );

      const extractor = functionMetadata.resolveResultExtractor();
      expect(extractor).toBe(JsonResultExtractor);
    });

    it('should return default result extractor when neither endpoint nor api result extractor is defined', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { resultExtractor: undefined },
        { resultExtractor: undefined },
        new Map(),
      );

      const extractor = functionMetadata.resolveResultExtractor();
      expect(extractor).toBe(ResultExtractors.Json);
    });
  });

  describe('resolveAttributes', () => {
    it('should merge api and endpoint attributes', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { attributes: { apiAttr: 'api-value', shared: 'api' } },
        { attributes: { endpointAttr: 'endpoint-value', shared: 'endpoint' } },
        new Map(),
      );

      const attributes = functionMetadata.resolveAttributes();
      expect(attributes.get('apiAttr')).toEqual('api-value');
      expect(attributes.get('endpointAttr')).toEqual('endpoint-value');
    });

    it('should handle missing attributes', () => {
      const functionMetadata = new FunctionMetadata('test', {}, {}, new Map());

      const attributes = functionMetadata.resolveAttributes();
      expect(attributes.size).toEqual(0);
    });

    it('should handle partial attributes', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { attributes: { apiAttr: 'api-value' } },
        {},
        new Map(),
      );

      const attributes = functionMetadata.resolveAttributes();
      expect(attributes.get('apiAttr')).toEqual('api-value');
    });
  });

  describe('resolveExchangeInit', () => {
    it('should process path parameters correctly', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        {},
        { method: HttpMethod.GET },
        new Map([[0, { type: ParameterType.PATH, name: 'id', index: 0 }]]),
      );

      const result = functionMetadata.resolveExchangeInit(['123']);
      expect(result.request.urlParams?.path).toEqual({ id: '123' });
    });

    it('should process query parameters correctly', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        {},
        { method: HttpMethod.GET },
        new Map([[0, { type: ParameterType.QUERY, name: 'filter', index: 0 }]]),
      );

      const result = functionMetadata.resolveExchangeInit(['active']);
      expect(result.request.urlParams?.query).toEqual({ filter: 'active' });
    });

    it('should merge URLSearchParams query parameter with repeated keys and other @query params', () => {
      const functionMetadata = new FunctionMetadata(
        'search',
        {},
        { method: HttpMethod.GET, path: '/items' },
        new Map([
          [0, { type: ParameterType.QUERY, name: 'page', index: 0 }],
          [1, { type: ParameterType.QUERY, name: 'params', index: 1 }],
          [2, { type: ParameterType.QUERY, name: 'sort', index: 2 }],
        ]),
      );

      const searchParams = new URLSearchParams([
        ['tag', 'a'],
        ['tag', 'b'],
        ['page', '2'],
      ]);
      const result = functionMetadata.resolveExchangeInit([
        1,
        searchParams,
        'asc',
      ]);
      expect(result.request.urlParams?.query).toBeInstanceOf(URLSearchParams);
      expect(String(result.request.urlParams?.query)).toBe(
        'tag=a&tag=b&page=2&sort=asc',
      );
      // Caller's URLSearchParams is never mutated.
      expect(String(searchParams)).toBe('tag=a&tag=b&page=2');
    });

    it('should process header parameters correctly', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        {},
        { method: HttpMethod.GET },
        new Map([
          [0, { type: ParameterType.HEADER, name: 'Authorization', index: 0 }],
        ]),
      );

      const result = functionMetadata.resolveExchangeInit(['Bearer token']);
      expect(result.request.headers).toEqual({ Authorization: 'Bearer token' });
    });

    it('should process body parameter correctly', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        {},
        { method: HttpMethod.POST },
        new Map([[0, { type: ParameterType.BODY, index: 0 }]]),
      );

      const bodyData = { name: 'test' };
      const result = functionMetadata.resolveExchangeInit([bodyData]);
      expect(result.request.body).toBe(bodyData);
    });

    it('should process request parameter correctly', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        {},
        { method: HttpMethod.POST },
        new Map([[0, { type: ParameterType.REQUEST, index: 0 }]]),
      );

      const requestData = {
        headers: { 'X-Custom': 'value' },
        timeout: 1000,
      };

      const result = functionMetadata.resolveExchangeInit([requestData]);
      expect(result.request.headers).toEqual({ 'X-Custom': 'value' });
      expect(result.request.timeout).toBe(1000);
    });

    it('should process attribute parameter correctly', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        {},
        { method: HttpMethod.GET },
        new Map([
          [0, { type: ParameterType.ATTRIBUTE, name: 'userId', index: 0 }],
        ]),
      );

      const result = functionMetadata.resolveExchangeInit(['user123']);
      expect(result.attributes?.get('userId')).toEqual('user123');
    });

    it('should process attributes parameter correctly', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        {},
        { method: HttpMethod.GET },
        new Map([[0, { type: ParameterType.ATTRIBUTE, index: 0 }]]),
      );

      const attrs = { attr1: 'value1', attr2: 'value2' };
      const result = functionMetadata.resolveExchangeInit([attrs]);
      expect(result.attributes?.get('attr1')).toEqual('value1');
      expect(result.attributes?.get('attr2')).toEqual('value2');
    });

    it('should handle AbortSignal parameter', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        {},
        { method: HttpMethod.GET },
        new Map(),
      );

      // Create an AbortSignal using AbortController
      const abortController = new AbortController();
      const abortSignal = abortController.signal;

      const result = functionMetadata.resolveExchangeInit([abortSignal]);
      expect(result.request.signal).toBe(abortSignal);
    });

    it('should handle AbortController parameter', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        {},
        { method: HttpMethod.GET },
        new Map(),
      );

      const abortController = new AbortController();
      const result = functionMetadata.resolveExchangeInit([abortController]);
      expect(result.request.abortController).toBe(abortController);
    });

    it('should merge api and endpoint headers', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { headers: { 'X-API': 'api-value' } },
        { method: HttpMethod.GET, headers: { 'X-Endpoint': 'endpoint-value' } },
        new Map(),
      );

      const result = functionMetadata.resolveExchangeInit([]);
      expect(result.request.headers).toEqual({
        'X-API': 'api-value',
        'X-Endpoint': 'endpoint-value',
      });
    });

    it('should resolve timeout from metadata', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { timeout: 5000 },
        { method: HttpMethod.GET },
        new Map(),
      );

      const result = functionMetadata.resolveExchangeInit([]);
      expect(result.request.timeout).toBe(5000);
    });

    it('should resolve zero timeout from endpoint metadata', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { timeout: 5000 },
        { method: HttpMethod.GET, timeout: 0 },
        new Map(),
      );

      const result = functionMetadata.resolveExchangeInit([]);
      expect(result.request.timeout).toBe(0);
    });

    it('should resolve complete URL', () => {
      const functionMetadata = new FunctionMetadata(
        'test',
        { basePath: '/api/v1' },
        { method: HttpMethod.GET, path: '/users' },
        new Map(),
      );

      const result = functionMetadata.resolveExchangeInit([]);
      expect(result.request.url).toBe('/api/v1/users');
    });
  });

  // processHttpParam is a private implementation detail invoked from
  // resolveExchangeInit for PATH/QUERY/HEADER parameters. The previous tests
  // reached in via @ts-expect-error, locking the private signature. These now
  // exercise the same branches through the public resolveExchangeInit entry
  // point, asserting the observable request instead of the internal call.
  describe('http param processing (via resolveExchangeInit)', () => {
    function metadataWithParam(
      param: Partial<ParameterMetadata> & { index: number },
    ): FunctionMetadata {
      return new FunctionMetadata(
        'test',
        { basePath: '' },
        { method: HttpMethod.GET, path: '/' },
        new Map([[param.index, { type: ParameterType.PATH, ...param }]]),
      );
    }

    it('should not add a param when the argument is undefined', () => {
      const fm = metadataWithParam({ name: 'id', index: 0 });
      const { request } = fm.resolveExchangeInit([undefined]);
      // pathParams should be empty (undefined value skipped).
      expect(request.urlParams?.path).toEqual({});
    });

    it('should expand a plain object argument into multiple path params', () => {
      const fm = metadataWithParam({ name: 'filter', index: 0 });
      const { request } = fm.resolveExchangeInit([{ a: 1, b: 2 }]);
      expect(request.urlParams?.path).toEqual({ a: 1, b: 2 });
    });

    it('should bind a primitive argument to the declared param name', () => {
      const fm = metadataWithParam({ name: 'userId', index: 0 });
      const { request } = fm.resolveExchangeInit(['abc']);
      expect(request.urlParams?.path).toEqual({ userId: 'abc' });
    });

    it('should fall back to param<index> when no name is resolvable', () => {
      const fm = metadataWithParam({ name: undefined, index: 0 });
      const { request } = fm.resolveExchangeInit([42]);
      expect(request.urlParams?.path).toEqual({ param0: 42 });
    });

    it('should bind an array argument to the parameter name', () => {
      // fetcher's UrlBuilder serializes it (repeated query keys).
      const fm = metadataWithParam({ name: 'tags', index: 0 });
      const { request } = fm.resolveExchangeInit([['x', 'y']]);
      expect(request.urlParams?.path).toEqual({ tags: ['x', 'y'] });
    });
  });

  it('should handle parameter without metadata', () => {
    const apiMetadata = { basePath: '/api' };
    const endpointMetadata = { method: HttpMethod.GET, path: '/users' };
    const parameterMetadata = new Map<number, any>([
      // Index 0 has no metadata in the map
      [1, { type: ParameterType.PATH, name: 'id', index: 1 }],
    ]);

    const functionMetadata = new FunctionMetadata(
      'getUsers',
      apiMetadata,
      endpointMetadata,
      parameterMetadata,
    );

    // Should handle args with missing parameter metadata
    const result = functionMetadata.resolveExchangeInit(['arg0', 'arg1']);
    expect(result.request.urlParams?.path).toEqual({ id: 'arg1' });
  });

  it('should handle falsy parameter request values', () => {
    const apiMetadata = { basePath: '/api' };
    const endpointMetadata = { method: HttpMethod.GET, path: '/users' };
    const parameterMetadata = new Map<number, any>([
      [0, { type: ParameterType.REQUEST, index: 0 }],
    ]);

    const functionMetadata = new FunctionMetadata(
      'getUsers',
      apiMetadata,
      endpointMetadata,
      parameterMetadata,
    );

    // Should handle falsy request parameter values
    const result1 = functionMetadata.resolveExchangeInit([null]);
    expect(result1.request).toBeDefined();

    const result2 = functionMetadata.resolveExchangeInit([undefined]);
    expect(result2.request).toBeDefined();

    const result3 = functionMetadata.resolveExchangeInit([false]);
    expect(result3.request).toBeDefined();
  });

  // BUG (minify): in production builds, terser/esbuild/swc rename method
  // parameters (`userId` → `e`). The decorator's runtime reflection extracts
  // the minified name, which does NOT match the path template `{userId}`.
  // The resolved request carries the LITERAL `{userId}` placeholder in the
  // URL and is sent silently — a production-only failure with no observable
  // signal. The fix must surface this mismatch (e.g. a warning) so the
  // failure is detectable.
  it('should surface a warning when a path template placeholder has no matching path parameter (minified-name mismatch)', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // Simulate a minified reflection result: name is 'e', template expects
    // {userId}.
    const functionMetadata = new FunctionMetadata(
      'getUser',
      {},
      { method: HttpMethod.GET, path: '/users/{userId}' },
      new Map([[0, { type: ParameterType.PATH, name: 'e', index: 0 }]]),
    );

    functionMetadata.resolveExchangeInit(['123']);

    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('should warn for Express-style :name placeholders when the fetcher uses that style', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const functionMetadata = new FunctionMetadata(
      'getUser',
      { fetcher: new Fetcher({ urlTemplateStyle: UrlTemplateStyle.Express }) },
      { method: HttpMethod.GET, path: '/users/:userId' },
      new Map([[0, { type: ParameterType.PATH, name: 'e', index: 0 }]]),
    );

    functionMetadata.resolveExchangeInit(['123']);

    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('should not warn for :name under the default URI template style, where it is literal', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    new FunctionMetadata(
      'getUser',
      {},
      { method: HttpMethod.GET, path: '/users/:userId' },
      new Map(),
    ).resolveExchangeInit([]);

    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('should not warn about placeholders an interceptor fills when every @path() is named explicitly', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // The Wow + cosec shape: {tenantId}/{ownerId} come from an interceptor.
    new FunctionMetadata(
      'load',
      {},
      { method: HttpMethod.GET, path: '/t/{tenantId}/o/{ownerId}/x/{id}' },
      new Map([
        [0, { type: ParameterType.PATH, name: 'id', index: 0, explicit: true }],
      ]),
    ).resolveExchangeInit(['1']);

    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('should not warn when an inferred @path() name matches a placeholder', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    new FunctionMetadata(
      'load',
      {},
      { method: HttpMethod.GET, path: '/t/{tenantId}/x/{id}' },
      new Map([[0, { type: ParameterType.PATH, name: 'id', index: 0 }]]),
    ).resolveExchangeInit(['1']);

    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('should not warn when an unnamed @path() receives a plain object spread into its keys', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    new FunctionMetadata(
      'load',
      {},
      { method: HttpMethod.GET, path: '/x/{id}' },
      new Map([[0, { type: ParameterType.PATH, name: 'params', index: 0 }]]),
    ).resolveExchangeInit([{ id: '1' }]);

    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('should warn about a minified @path() name only once per endpoint', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const endpoint = { method: HttpMethod.GET, path: '/users/{userId}' };
    const parameters = new Map([
      [0, { type: ParameterType.PATH, name: 'e', index: 0 }],
    ]);

    // Per-instance copies share the endpoint metadata.
    new FunctionMetadata(
      'getUser',
      {},
      endpoint,
      parameters,
    ).resolveExchangeInit(['1']);
    new FunctionMetadata(
      'getUser',
      {},
      endpoint,
      parameters,
    ).resolveExchangeInit(['2']);

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0][0]).toContain('"e"');
    warnSpy.mockRestore();
  });

  it('should not warn when @request supplies the path parameter', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const { request } = new FunctionMetadata(
      'getUser',
      {},
      { method: HttpMethod.GET, path: '/users/{id}' },
      new Map([[0, { type: ParameterType.REQUEST, index: 0 }]]),
    ).resolveExchangeInit([{ urlParams: { path: { id: 1 } } }]);

    expect(warnSpy).not.toHaveBeenCalled();
    expect(request).not.toHaveProperty('path');
    warnSpy.mockRestore();
  });

  it('should not warn when inferred @path() matches a placeholder in class basePath', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    new FunctionMetadata(
      'getUser',
      { basePath: '/tenants/{tenantId}/users' },
      { method: HttpMethod.GET, path: '/{id}' },
      new Map([
        [0, { type: ParameterType.PATH, name: 'tenantId', index: 0 }],
        [1, { type: ParameterType.PATH, name: 'id', index: 1 }],
      ]),
    ).resolveExchangeInit(['t-1', 'u-1']);

    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('should warn when endpoint path is empty and inferred @path() mismatches class basePath placeholder', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    new FunctionMetadata(
      'getTenant',
      { basePath: '/tenants/{tenantId}' },
      { method: HttpMethod.GET, path: '' },
      new Map([[0, { type: ParameterType.PATH, name: 'e', index: 0 }]]),
    ).resolveExchangeInit(['t-1']);

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0][0]).toContain('/tenants/{tenantId}');
    warnSpy.mockRestore();
  });
});

it('overrides differently cased headers across API, endpoint and parameters', () => {
  const metadata = new FunctionMetadata(
    'headers',
    { headers: { Authorization: 'api', 'X-Mode': 'api' } },
    { headers: { authorization: 'endpoint', 'x-mode': 'endpoint' } },
    new Map([
      [0, { type: ParameterType.HEADER, name: 'AUTHORIZATION', index: 0 }],
    ]),
  );
  const { request } = metadata.resolveExchangeInit(['argument']);
  const headers = new Headers(request.headers as Record<string, string>);
  expect(headers.get('authorization')).toBe('argument');
  expect(headers.get('x-mode')).toBe('endpoint');
});
