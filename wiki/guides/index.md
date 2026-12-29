---
prev: false
next: false
title: Build your application
description: Choose HTTP, service, stream, React, or integration tasks.
---

# Build your application

Choose the task you need to complete. New to Fetcher? [Start with a runnable result](../start/index.md) first.

- [HTTP requests](./http/index.md): A Fetch-capable runtime and the core package. Run the local HTTP example before connecting an application API.
- [Service clients](./services/index.md): Use direct Fetcher calls for a few endpoints, or declare typed service methods with TypeScript decorators. OpenAPI client generation lives in the [Wow ecosystem](./integrations/wow.md).
- [Streaming data](./streaming/index.md): Your runtime needs Fetch, Response bodies, and ReadableStream. The server must emit SSE frames; a normal JSON response is not an event stream. Keep a caller-owned cancellation signal for long-lived reads.
- [React data flow](./react/index.md): Start in an existing React application with the declared peer dependencies. The runnable React example supplies a deterministic backend fixture; production routes remain application-owned.
- [Platform integrations](./integrations/index.md): Combine local storage and typed event buses without a platform server, or integrate external [Wow](./integrations/wow.md) and [CoSec](./integrations/cosec.md) packages built on Fetcher. Confirm the chosen package peers before installing.

For a working baseline use [complete examples](../examples/index.md). For ownership and adoption tradeoffs use [architecture](../architecture/index.md).
