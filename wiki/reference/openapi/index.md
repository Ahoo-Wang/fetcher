---
prev: false
title: 'Openapi reference'
description: 'Openapi reference — Fetcher 8.1.0'
---

# Openapi reference

Static OpenAPI document types for authoring 3.0 and 3.1 specifications and tooling inputs. They describe 3.0 and 3.1 documents as a superset: `Schema` keeps 3.0 `nullable` alongside 3.1 type arrays and `const`, and 3.1 additions are optional fields. No runtime parser, validator, client, or reference resolver is included.

## Install

```bash
pnpm add @ahoo-wang/fetcher-openapi
```

Version **8.1.0** declares Node **>=18.20.8** for consumers. Repository development requires Node **>=22.12.0** and pnpm **10.34.9**.

## Minimal example

```ts
import type { OpenAPI } from '@ahoo-wang/fetcher-openapi';
const document: OpenAPI = {
  openapi: '3.0.3',
  info: { title: 'Example', version: '1' },
  paths: {},
};
console.log(document.openapi);
```

## Choose an entry point

Import `OpenAPI` to author a whole document, `Schema`/`Reference` for reusable payload contracts, and security types for document metadata. These are types only: there is no parser, HTTP client or validator to call. For executable HTTP clients, use [`@ahoo-wang/fetcher`](../fetcher/index.md) or declarative [`@ahoo-wang/fetcher-decorator`](../decorator/index.md).

## Topics

- [Documents and operations](documents-and-operations)
- [Schemas and references](schemas-and-references)
- [Security and extensions](security-and-extensions)

[Complete public symbol index](./symbols.md)
