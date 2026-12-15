---
title: 'Metadata and execution lifecycle'
description: 'Metadata and execution lifecycle — @ahoo-wang/fetcher-decorator 8.0.0'
---

# Metadata and execution lifecycle

Decorated methods build a fresh `RequestExecutor` and resolve a fresh exchange for each call (no executor caching). Hooks run on the service instance, so avoid storing mutable per-request state on that instance when calls can overlap.

Choose `beforeExecute` to add per-call exchange attributes or select an extractor; choose `afterExecute` to inspect a validated response without consuming its body. Both are optional and have no default action. Call `RequestExecutor` or manipulate `FunctionMetadata` only when building a runtime extension; regular services need neither.

## RequestExecutor lifecycle {#lifecycle}

`new RequestExecutor(target: any, metadata: FunctionMetadata)` and `execute(args: any[]): Promise<any>` implement this sequence:

1. Resolve the Fetcher once and merge arguments into request/attributes. Steps 3 and 5 mirror `Fetcher.exchange`, with the hooks in between.
2. Store the target and metadata under `DECORATOR_TARGET_ATTRIBUTE_KEY = '__decorator_target__'` and `DECORATOR_METADATA_ATTRIBUTE_KEY = '__decorator_metadata__'`.
3. Call `fetcher.resolveExchange` with the selected result extractor.
4. Await optional `ExecuteLifeCycle.beforeExecute(exchange)`.
5. Await `fetcher.interceptors.exchange(exchange)`.
6. Await optional `ExecuteLifeCycle.afterExecute(exchange)`.
7. Return exchange for EXCHANGE mode, otherwise await `exchange.extractResult()`.

Both hooks return `void | Promise<void>`. Before runs before body/URL interceptors; after runs after response validation but before extraction. Neither is a finally hook. A before rejection prevents I/O; a pipeline rejection skips after; an after rejection prevents extraction. Hook and extractor failures occur outside the manager's error-interceptor catch. Add caller `try/finally` for unconditional cleanup.

`EndpointReturnType.EXCHANGE = 'Exchange'` returns the exchange without extraction. `RESULT = 'Result'` is the default. `EndpointReturnTypeCapable.returnType?` exposes this option; return mode does not infer from a method's return annotation.

## FunctionMetadata {#metadata}

`new FunctionMetadata(name, api, endpoint, parameters: Map<number, ParameterMetadata>)` retains these public fields. Its methods expose the same resolution used by decorated calls:

| Member                        | Return / precedence                                                                                                                                        |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fetcher`                     | Required Fetcher resolved from endpoint, API, global registry. Missing registration throws.                                                                |
| `resolvePath(parameterPath?)` | Combine endpoint/API basePath and parameter/endpoint path using nullish (`??`) fallback. Absolute endpoint paths override the base.                        |
| `resolveTimeout()`            | Endpoint defined timeout, then API; client fallback is applied later.                                                                                      |
| `resolveResultExtractor()`    | Endpoint, API, JSON default.                                                                                                                               |
| `resolveAttributes()`         | New Map; API then endpoint entries.                                                                                                                        |
| `resolveEndpointReturnType()` | Endpoint, API, RESULT default.                                                                                                                             |
| `resolveExchangeInit(args)`   | Required request and attributes fields only, with binding/request merge applied (a request `path` selects the URL and is not carried); does not send HTTP. |

## Reflection and caching {#reflection}

`API_METADATA_KEY` stores class metadata on the constructor. `ENDPOINT_METADATA_KEY` and `PARAMETER_METADATA_KEY` store method and parameter metadata on prototype/property. These are exported registered Symbols (`Symbol.for('@ahoo-wang/fetcher-decorator:api' | ':endpoint' | ':parameter')`), so the ES module and CommonJS builds of the package, loaded side by side, read each other's metadata: an ESM subclass of a service decorated through `require` binds to its own `@api` and keeps the inherited parameter bindings. Read them through the exports rather than spelling the keys.

`buildRequestExecutor(target, defaultFunctionMetadata): RequestExecutor` builds a fresh executor for each call, adds no field to the instance, and shallow-merges the instance's `apiMetadata` over the class metadata, so replacing or mutating `target.apiMetadata` takes effect on the next call. Nothing is cached, so an overriding endpoint and the parent endpoint it reaches through `super.method()` each send their own request. It is public for generators/extensions; normal users call decorated methods. `api` walks the prototype chain and binds the closest function once per name (string or symbol), preserving inherited metadata lookup while installing executors on the decorated class. For each name the nearest implementation up the chain decides: one declared with an endpoint decorator is bound with the decorated class's metadata, an executor a parent's `@api` installed is looked past, and any other function is a hand-written method that is kept, even several levels below the class that declared the endpoint (`Base` declares it, `Custom extends Base` overrides it by hand, `@api` on `Final extends Custom` keeps `Custom`'s method). Calling a bound method without its instance (`const { list } = service; list()`) throws a `TypeError` that names the class and method; bind it or call it on the service.

The following example records resolved calls without a server by replacing the network interceptor on an isolated client. This is a test arrangement, not a production retry mechanism.

## Complete example {#example}

```ts
import {
  Fetcher,
  FETCH_INTERCEPTOR_NAME,
  FETCH_INTERCEPTOR_ORDER,
  type FetchExchange,
} from '@ahoo-wang/fetcher';
import {
  api,
  get,
  autoGeneratedError,
  type ExecuteLifeCycle,
} from '@ahoo-wang/fetcher-decorator';

const client = new Fetcher({ baseURL: 'https://example.com' });
client.interceptors.request.eject(FETCH_INTERCEPTOR_NAME);
client.interceptors.request.use({
  name: 'local-response',
  order: FETCH_INTERCEPTOR_ORDER,
  intercept(exchange) {
    exchange.response = Response.json({ ok: true });
  },
});
@api('/health', { fetcher: client })
class Health implements ExecuteLifeCycle {
  beforeExecute(exchange: FetchExchange) {
    exchange.attributes.set('started', true);
  }
  afterExecute(exchange: FetchExchange) {
    console.assert(exchange.response?.status === 200);
  }
  @get()
  check(): Promise<{ ok: boolean }> {
    throw autoGeneratedError();
  }
}
console.assert((await new Health().check()).ok);
```

## Public symbols and source {#symbols}

| Symbol                                                                          | Implementation                                                                                                                            |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| <a id="api_metadata_key"></a>`API_METADATA_KEY`                                 | [apiDecorator.ts:98](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/decorator/src/apiDecorator.ts#L98)                           |
| <a id="buildrequestexecutor"></a>`buildRequestExecutor`                         | [apiDecorator.ts:224](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/decorator/src/apiDecorator.ts#L224)                         |
| <a id="endpoint_metadata_key"></a>`ENDPOINT_METADATA_KEY`                       | [endpointDecorator.ts:36](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/decorator/src/endpointDecorator.ts#L36)                 |
| <a id="endpointreturntype"></a>`EndpointReturnType`                             | [endpointReturnTypeCapable.ts:14](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/decorator/src/endpointReturnTypeCapable.ts#L14) |
| <a id="endpointreturntypecapable"></a>`EndpointReturnTypeCapable`               | [endpointReturnTypeCapable.ts:19](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/decorator/src/endpointReturnTypeCapable.ts#L19) |
| <a id="executelifecycle"></a>`ExecuteLifeCycle`                                 | [executeLifeCycle.ts:23](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/decorator/src/executeLifeCycle.ts#L23)                   |
| <a id="functionmetadata"></a>`FunctionMetadata`                                 | [functionMetadata.ts:139](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/decorator/src/functionMetadata.ts#L139)                 |
| <a id="decorator_target_attribute_key"></a>`DECORATOR_TARGET_ATTRIBUTE_KEY`     | [requestExecutor.ts:17](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/decorator/src/requestExecutor.ts#L17)                     |
| <a id="decorator_metadata_attribute_key"></a>`DECORATOR_METADATA_ATTRIBUTE_KEY` | [requestExecutor.ts:18](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/decorator/src/requestExecutor.ts#L18)                     |
| <a id="requestexecutor"></a>`RequestExecutor`                                   | [requestExecutor.ts:61](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/decorator/src/requestExecutor.ts#L61)                     |

[Package index](./index.md)
