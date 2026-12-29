---
next: false
title: Integration decisions
description: Compare client styles and service integrations by the contracts and maintenance they require.
---

# Integration decisions

Use the least elaborate layer that matches the service you actually have. Move up when it removes repeated work you already maintain, and include its configuration and backend contract in the decision.

## Direct or declarative clients

| Choice            | Use when                                                 | What you own                                           | Poor fit                                                        |
| ----------------- | -------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------- |
| Direct `Fetcher`  | A few calls or endpoint-specific behavior                | Paths, request options, result selection, validation   | Many repeated endpoint declarations that drift independently    |
| Decorator service | Stable methods benefit from a shared service declaration | Metadata/compiler setup, parameter annotations, routes | You do not want decorator configuration or endpoints are ad hoc |

Both share the same runtime request boundary: core implements request and extraction ([packages/fetcher/src/fetcher.ts:258](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/fetcher/src/fetcher.ts#L258)), and decorator adds a metadata runtime dependency ([packages/decorator/package.json:65](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/decorator/package.json#L65)). `@ahoo-wang/fetcher-openapi` exports OpenAPI 3 type definitions ([packages/openapi/src/index.ts:21](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/openapi/src/index.ts#L21)) for tooling that reads specifications; if you want generated TypeScript clients from an OpenAPI document, use `@ahoo-wang/wow-generator` in the [Wow repository](https://github.com/Ahoo-Wang/Wow/tree/main/typescript) ([Wow integration guide](../guides/integrations/wow.md)). Neither annotations nor generated types validate response data at runtime or invent missing server semantics.

Start with [HTTP requests](../guides/http/requests.md), then adopt [declarative clients](../guides/services/declarative-client.md) when endpoints repeat. Configuration details live in the [decorator reference](../reference/decorator/index.md) and [OpenAPI reference](../reference/openapi/index.md). Check the [peer graph](./package-boundaries.md) separately from the code you expect to execute.

## Data views

Fetcher ships no table or data-view component. For tables and filtered views, compose [React request state](../guides/react/index.md) with the UI table component your application already uses, and keep filtering, sorting, and pagination in your data service. If you are migrating from the deprecated 5.x `@ahoo-wang/fetcher-viewer` or adopting the Wow view engine (`@ahoo-wang/wow-view-engine`), see the [Wow integration guide](../guides/integrations/wow.md).

## Service-specific and ecosystem integrations

| Integration            | Where it lives   | Required contract                                 | Responsibility retained by the service/application                 |
| ---------------------- | ---------------- | ------------------------------------------------- | ------------------------------------------------------------------ |
| SSE / OpenAI streaming | This repository  | Compatible event stream and payload format        | Partial-result UX, cancellation, reconnect policy if required      |
| Wow CQRS & queries     | Wow repository   | Command results/stages and supported query DSL    | Authorization, tenant isolation, idempotency, projection freshness |
| CoSec authentication   | CoSec repository | CoSec 8 token/refresh protocol and route policies | Token storage scope, server authorization, replay safety           |

SSE extraction requires a readable body ([packages/eventstream/src/eventStreamResultExtractor.ts:49](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventstream/src/eventStreamResultExtractor.ts#L49)). Continue with [streaming](../guides/streaming/index.md), [Wow integration](../guides/integrations/wow.md), or [CoSec migration](../guides/integrations/cosec.md). Before sharing clients or storage across identities, read [runtime support](./runtime-support.md); before adding retries, read the [failure model](./failure-model.md).
