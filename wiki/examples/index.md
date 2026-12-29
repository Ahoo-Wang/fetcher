---
prev: false
title: Run complete examples
description: Run deterministic HTTP and React examples with clear consumer and repository instructions.
---

# Run complete examples

Each example includes maintained source, prerequisites, run commands, expected results, and cleanup. The repository fixtures require no external backend.

| Example             | Run it to observe                                             | Use it in your application                                                     |
| ------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [HTTP](./http.md)   | A local server returns Ada; a missing route produces HTTP 404 | Copy the server and client into the independent ESM setup                      |
| [React](./react.md) | Load, fail, start a delayed request, then cancel it           | Mount the component in an existing React app and provide the documented routes |

The React fixture's slow route takes 2000 ms so cancellation is visible. These checks prove the example behavior, not authentication, server consistency, or production persistence.

After running a baseline, choose a [development task](../guides/index.md) or inspect [resource ownership](../architecture/state-and-resources.md).
