# Fetcher

[![npm version](https://img.shields.io/npm/v/@ahoo-wang/fetcher.svg)](https://www.npmjs.com/package/@ahoo-wang/fetcher)
[![Build Status](https://github.com/Ahoo-Wang/fetcher/actions/workflows/ci.yml/badge.svg)](https://github.com/Ahoo-Wang/fetcher/actions)
[![codecov](https://codecov.io/gh/Ahoo-Wang/fetcher/graph/badge.svg?token=JGiWZ52CvJ)](https://codecov.io/gh/Ahoo-Wang/fetcher)
[![License](https://img.shields.io/npm/l/@ahoo-wang/fetcher.svg)](https://github.com/Ahoo-Wang/fetcher/blob/main/LICENSE)
[![npm downloads](https://img.shields.io/npm/dm/@ahoo-wang/fetcher.svg)](https://www.npmjs.com/package/@ahoo-wang/fetcher)
[![npm bundle size](https://img.shields.io/bundlephobia/minzip/%40ahoo-wang%2Ffetcher)](https://www.npmjs.com/package/@ahoo-wang/fetcher)
[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/Ahoo-Wang/fetcher)
[![Storybook](https://img.shields.io/badge/Storybook-Interactive%20Docs-FF4785)](https://fetcher.ahoo.me/storybook/)

[中文](./README.zh-CN.md) · [Documentation](https://fetcher.ahoo.me/) ·
[Skills](https://fetcher.ahoo.me/skills/) ·
[Storybook](https://fetcher.ahoo.me/storybook/) ·
[npm](https://www.npmjs.com/package/@ahoo-wang/fetcher)

Fetcher is a TypeScript HTTP-client ecosystem built around the platform
`fetch` API. Start with typed requests, interceptors, timeouts, and streaming;
add React, OpenAPI types, or storage packages only when the
application needs them.

## Install

```bash
pnpm add @ahoo-wang/fetcher
```

Node.js 18.20.8 or newer is required (developing in this repository requires Node.js `>=22.12.0`).

## Your first request

```ts
import { Fetcher, FetcherError } from '@ahoo-wang/fetcher';

interface User {
  id: string;
  name: string;
}

const api = new Fetcher({
  baseURL: 'https://api.example.com',
  timeout: 10_000,
});

try {
  const response = await api.get('/users/{id}', {
    urlParams: {
      path: { id: 'u-42' },
      query: { include: 'team' },
    },
  });
  const user: User = await response.json();
  console.log(user.name);
} catch (error) {
  if (error instanceof FetcherError) {
    console.error(error.message);
  }
}
```

## Choose packages by job

| Job                          | Package                          |
| ---------------------------- | -------------------------------- |
| HTTP client and interceptors | `@ahoo-wang/fetcher`             |
| Declarative service classes  | `@ahoo-wang/fetcher-decorator`   |
| Typed events                 | `@ahoo-wang/fetcher-eventbus`    |
| Server-Sent Events           | `@ahoo-wang/fetcher-eventstream` |
| OpenAI Chat Completions      | `@ahoo-wang/fetcher-openai`      |
| OpenAPI TypeScript types     | `@ahoo-wang/fetcher-openapi`     |
| React hooks                  | `@ahoo-wang/fetcher-react`       |
| Typed storage                | `@ahoo-wang/fetcher-storage`     |

[Choose packages](https://fetcher.ahoo.me/architecture/package-boundaries) explains peer
dependencies and the smallest useful combination.

### Moved to the Wow repository

The packages coupled to Wow now live in the
[Wow repository](https://github.com/Ahoo-Wang/Wow/tree/main/typescript), are
versioned with Wow, and depend on the fetcher packages above:

| Was                                      | Now                                                                                                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ahoo-wang/fetcher-wow`                 | `@ahoo-wang/wow-client`                                                                                                                     |
| Wow query hooks in `fetcher-react`       | `@ahoo-wang/wow-react`                                                                                                                      |
| `@ahoo-wang/fetcher-generator`           | `@ahoo-wang/wow-generator` (command `wow-generator`)                                                                                        |
| `@ahoo-wang/fetcher-view-engine`         | `@ahoo-wang/wow-view-engine`                                                                                                                |
| `@ahoo-wang/fetcher-viewer` (deprecated) | Not moved: frozen on the [`5.x` branch](https://github.com/Ahoo-Wang/fetcher/tree/5.x); replaced by `@ahoo-wang/wow-view-engine` (Wow 9.2+) |

The new packages, `@ahoo-wang/wow-view-engine` included, are on npm from Wow 9.2.0, Wow's first stable release; from Wow 9.2.1 they accept fetcher 6 (peer range `^5.1.5 || ^6.0.0`). To upgrade a 5.x application, switch to the Wow packages (9.2.1 or later) first, then upgrade fetcher; before moving an application that uses them to fetcher 8, check that their fetcher peer range includes 8. Migration: [Wow integration guide](https://fetcher.ahoo.me/guides/integrations/wow); documentation: [wow.ahoo.me](https://wow.ahoo.me).
The fetcher 5.x line keeps receiving fixes from the `5.x` branch.

### Moved to the CoSec repository

CoSec authentication now lives in the CoSec repository, is versioned with CoSec, and depends on the fetcher packages above:

| Was                               | Now                        |
| --------------------------------- | -------------------------- |
| `@ahoo-wang/fetcher-cosec`        | `@ahoo-wang/cosec-fetcher` |
| Security hooks in `fetcher-react` | `@ahoo-wang/cosec-react`   |

Fetcher 8 ships no CoSec package: with fetcher 8, use `@ahoo-wang/cosec-fetcher` and `@ahoo-wang/cosec-react` 8.0.0 or later, which accept fetcher 6.1.x and 8. Applications whose server still runs CoSec 7.x stay on fetcher 6.x (`6.x` branch, npm dist-tag `latest-6`), where `@ahoo-wang/fetcher-cosec` keeps working. Migration: [CoSec migration guide](https://fetcher.ahoo.me/guides/integrations/cosec); old-to-new mapping: [cosec.ahoo.me](https://cosec.ahoo.me/integration/clients).

## Learn and build

- [Start in five minutes](https://fetcher.ahoo.me/start/first-request)
- [Understand the request lifecycle](https://fetcher.ahoo.me/architecture/request-lifecycle)
- [Follow developer recipes](https://fetcher.ahoo.me/guides/services/declarative-client)
- [Use package-aware agent Skills](https://fetcher.ahoo.me/skills/)
- [Look up package APIs](https://fetcher.ahoo.me/reference/)
- [Try interactive workflows](https://fetcher.ahoo.me/storybook/)

## Contribute

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm test:unit
pnpm lint
```

See the [contributor guide](https://fetcher.ahoo.me/contributing/) for focused
package, integration, Wiki, and Storybook checks.

## License

[Apache License 2.0](./LICENSE)
