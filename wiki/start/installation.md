---
title: Install Fetcher
description: Create an independent ESM project and install the core HTTP client.
---

# Install Fetcher

The core package supports Node `>=18.20.8`. Create an independent directory so the example does not rely on this repository's workspace links:

```bash
mkdir fetcher-first-request
cd fetcher-first-request
```

Create `package.json` with ESM enabled:

```json
{
  "name": "fetcher-first-request",
  "private": true,
  "type": "module"
}
```

Install the published client and TypeScript:

```bash
pnpm add @ahoo-wang/fetcher
pnpm add -D typescript
```

This is a consumer setup. Contributors to this repository instead need Node `>=22.12.0`, pnpm `10.34.9`, and the commands in [Development](../contributing/development.md).

Continue with [Your first request](./first-request.md).

## React starting point

For an existing React application, follow the [React example peer installation and mounting steps](../examples/react.md). UI hooks require React peer dependencies beyond the core HTTP installation; [choose your starting point](./index.md) first.

## Ecosystem packages outside this repository

Wow clients, OpenAPI client generation, and the data-view engine live in the [Wow repository](https://github.com/Ahoo-Wang/Wow/tree/main/typescript) (`@ahoo-wang/wow-client`, `@ahoo-wang/wow-react`, `@ahoo-wang/wow-generator`, `@ahoo-wang/wow-view-engine`); see the [Wow integration guide](../guides/integrations/wow.md). CoSec authentication lives in the [CoSec repository](https://github.com/Ahoo-Wang/CoSec) (`@ahoo-wang/cosec-fetcher`, `@ahoo-wang/cosec-react`); see the [CoSec migration guide](../guides/integrations/cosec.md).
