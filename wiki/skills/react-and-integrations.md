---
next: false
title: React and integrations
description: React and integrations — Fetcher agent workflows
pageClass: skills-page
---

# React and integrations

Choose a skill from the task’s inputs and outputs. An application can compose packages while keeping each change focused on one responsibility.

| Task                | Skill                                                                                                        | API reference                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| React request state | [`$fetcher-react-hooks`](https://github.com/Ahoo-Wang/fetcher/blob/main/skills/fetcher-react-hooks/SKILL.md) | [react](../reference/react/index.md) |

External ecosystem packages built on Fetcher live in their own repositories: see [Wow integration](../guides/integrations/wow.md) (`@ahoo-wang/wow-client`, `@ahoo-wang/wow-react`, `@ahoo-wang/wow-generator`, `@ahoo-wang/wow-view-engine`) and [CoSec migration](../guides/integrations/cosec.md) (`@ahoo-wang/cosec-fetcher`, `@ahoo-wang/cosec-react`).

## Provide this context

Component-owned state, controlled query triggers, API clients, debounce and cancellation boundaries, storage/event lifetime, authentication/tenant context, and failure UI.

## Review the result

Check public imports, complete examples, failures and cleanup. Run package tests and Storybook checks for the affected behavior; inspect component interactions in a browser. Type-checking does not prove server protocol compatibility.

[Installation and full catalog](./index.md)
