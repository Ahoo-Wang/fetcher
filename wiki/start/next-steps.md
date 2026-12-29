---
next: false
title: Choose your next task
description: Extend your first successful request with one concrete application capability.
---

# Choose your next task

After the first example succeeds, choose the change your application needs next. Each guide states its backend and resource requirements.

| Next outcome                                    | Guide                                                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Reuse one origin, headers, and timeout policy   | [Shared HTTP client](../guides/http/shared-client.md)                                                        |
| Send parameters or JSON and select a result     | [Construct requests](../guides/http/requests.md) → [read results](../guides/http/results.md)                 |
| Show useful failures and stop abandoned work    | [Handle failures](../guides/http/failures.md) → [cancel requests](../guides/http/cancellation.md)            |
| Give repeated endpoints named methods           | [Declarative service clients](../guides/services/declarative-client.md)                                      |
| Display events or completion text incrementally | [Streaming](../guides/streaming/index.md)                                                                    |
| Drive requests from React inputs                | [React queries](../guides/react/queries.md) → [debounce](../guides/react/debounce.md)                        |
| Persist values and sync events across tabs      | [Storage and events](../guides/integrations/storage-and-events.md)                                           |
| Connect Wow or CoSec ecosystem packages         | [Wow integration](../guides/integrations/wow.md) and [CoSec authentication](../guides/integrations/cosec.md) |

Use [architecture and selection](../architecture/index.md) to decide who owns state, cancellation, and persistence. Use [API reference](../reference/index.md) when you know the operation and need its exact contract; the [complete examples](../examples/index.md) remain the executable baseline.
