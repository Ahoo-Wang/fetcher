---
prev: false
title: Service clients
description: Choose a concrete task for declarative service clients.
---

# Service clients

Use direct Fetcher calls for a few endpoints. When stable endpoints repeat across an application, declare typed service classes with `@ahoo-wang/fetcher-decorator` (requiring a TypeScript compiler with `experimentalDecorators: true`). Neither creates backend routes.

- [Declare service methods](./declarative-client.md)

For OpenAPI 3 TypeScript type definitions, see the [OpenAPI reference](../../reference/openapi/index.md). If you want to generate TypeScript clients from an OpenAPI document, use `@ahoo-wang/wow-generator` in the [Wow ecosystem](../integrations/wow.md).

[All guides](../index.md) · [Integration decisions](../../architecture/integration-decisions.md)
