---
title: 'Storage and event subscriptions'
description: 'Storage and event subscriptions — @ahoo-wang/fetcher-react 8.1.0'
---

# Storage and event subscriptions

These hooks adapt shared external resources to a component. Keep `KeyStorage` and bus instances stable, and let their creator own destruction. Component unmount unsubscribes listeners; it does not destroy shared storage or the bus.

| API                                          | Input / return / default                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useKeyStorage(storage)`                     | Returns `[T \| null, set(T), remove()]`; missing storage is null.                                                                                                                                                                                                                                                                                        |
| `useKeyStorage(storage, defaultValue)`       | Returns `[T, set(T), remove()]`; fallback is read when stored value is null and is not automatically persisted. A default that may be `null` or `undefined` returns `T \| null`, as at runtime.                                                                                                                                                          |
| `useImmerKeyStorage(storage, defaultValue?)` | Same tuple, but setter accepts an Immer draft updater; returning null removes the key. The updater receives `Draft<T>` (`Draft<T> \| null` without a non-nullish default), so readonly state is mutable in it.                                                                                                                                           |
| `useEventSubscription({ bus, handler })`     | Automatically subscribes under `handler.name`; returns boolean-valued subscribe/unsubscribe functions. Cleanup, `unsubscribe()` included, removes only the hook's own subscription (also one registered by `subscribe()`, for example from a layout effect), never a newer one that reused the name after a `once` handler ran or after `unsubscribe()`. |

Storage uses `useSyncExternalStore` and resubscribes when the storage instance changes. The server snapshot is `defaultValue ?? null`, so the server render does not read storage: on the server and during hydration `useKeyStorage` (and `useImmerKeyStorage`) renders the default, then the stored value. Client-only rendering reads storage from the first render. A stored value is the snapshot as `KeyStorage.get()` returns it, never compared by content, so values a custom serializer restores (class instances with private fields, cyclic structures) update the hook. Only the default fallback is compared deeply, so an inline default object stays one reference across renders. Serialization/storage exceptions propagate; these hooks do not convert them into a Promise error state. The Immer updater reads the current stored value when invoked, so successive updates do not rely on a render's stale snapshot. Retained callbacks continue to target the storage they captured. The value can drive a controlled text field: during `input`, `change`, or `compositionend` events on a `<textarea>` or text-entry `<input>` element (including inside shadow trees), the first write through `useKeyStorage` or `useImmerKeyStorage` that changes a `KeyStorage` notifies its mounted hooks synchronously, preserving caret position and IME composition instead of letting React undo the edit first. On the default serial bus that runs before listeners added with `addListener`, and an effect of that render writing to another storage during the same event is handled the same way. Every other write, such as one from a button, a checkbox, or a timer, reaches the hooks through the event bus so listeners ordered before the hook still run first (asynchronously in handler order on a serial bus, while a `ParallelTypedEventBus` starts all handlers before the setter returns).

Event handlers have names; use a distinct name per subscriber. Duplicate names can reject registration, which logs a warning; cleanup then leaves the name alone, so the other subscriber's handler stays registered. The hook subscribes once per `bus` and handler `name`/`order`/`once`, and each event calls the latest `handle`, so an inline handler object does not resubscribe on every render; changing the bus, name, order or once does. The bus controls handler failure propagation and delivery order; this hook neither changes those policies nor awaits delivery on behalf of publishers.

## Complete example

```tsx
import { KeyStorage, InMemoryStorage } from '@ahoo-wang/fetcher-storage';
import { useImmerKeyStorage } from '@ahoo-wang/fetcher-react';
const preferences = new KeyStorage<{ count: number }>({
  key: 'preferences',
  storage: new InMemoryStorage(),
});
export function Counter() {
  const [value, update, remove] = useImmerKeyStorage(preferences, { count: 0 });
  return (
    <section>
      <button
        onClick={() =>
          update(draft => {
            draft.count += 1;
          })
        }
      >
        {value.count}
      </button>
      <button onClick={remove}>Reset stored value</button>
    </section>
  );
}
```

## Public signatures and types

These signatures follow declarations reachable from the current root entry. `?` marks optional input; generics/interfaces only constrain compile-time types. Locate inherited and related types through the [symbol index](./symbols). Runtime defaults and failure behavior are described above.

### useKeyStorage {#api-useKeyStorage}

```ts
export function useKeyStorage<T>(
  keyStorage: KeyStorage<T>,
): [T | null, (value: T) => void, () => void];
```

[packages/react/src/storage/useKeyStorage.ts:92](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/storage/useKeyStorage.ts#L92)

```ts
export function useKeyStorage<T>(
  keyStorage: KeyStorage<T>,
  defaultValue: NonNullable<T>,
): [T, (value: T) => void, () => void];
```

[packages/react/src/storage/useKeyStorage.ts:96](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/storage/useKeyStorage.ts#L96)

```ts
export function useKeyStorage<T>(
  keyStorage: KeyStorage<T>,
  defaultValue: T | null | undefined,
): [T | null, (value: T) => void, () => void];
```

[packages/react/src/storage/useKeyStorage.ts:102](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/storage/useKeyStorage.ts#L102)

### useImmerKeyStorage {#api-useImmerKeyStorage}

```ts
export function useImmerKeyStorage<T>(
  keyStorage: KeyStorage<T>,
): [
  T | null,
  (updater: (draft: Draft<T> | null) => T | null | void) => void,
  () => void,
];
```

[packages/react/src/storage/useImmerKeyStorage.ts:24](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/storage/useImmerKeyStorage.ts#L24)

```ts
export function useImmerKeyStorage<T>(
  keyStorage: KeyStorage<T>,
  defaultValue: NonNullable<T>,
): [T, (updater: (draft: Draft<T>) => T | null | void) => void, () => void];
```

[packages/react/src/storage/useImmerKeyStorage.ts:32](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/storage/useImmerKeyStorage.ts#L32)

```ts
export function useImmerKeyStorage<T>(
  keyStorage: KeyStorage<T>,
  defaultValue: T | null | undefined,
): [
  T | null,
  (updater: (draft: Draft<T> | null) => T | null | void) => void,
  () => void,
];
```

[packages/react/src/storage/useImmerKeyStorage.ts:38](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/storage/useImmerKeyStorage.ts#L38)

### useEventSubscription {#api-useEventSubscription}

```ts
export function useEventSubscription<EVENT = unknown>(
  options: UseEventSubscriptionOptions<EVENT>,
): UseEventSubscriptionReturn;
```

[packages/react/src/eventbus/useEventSubscription.ts:98](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/eventbus/useEventSubscription.ts#L98)

### UseEventSubscriptionOptions {#api-UseEventSubscriptionOptions}

```ts
export interface UseEventSubscriptionOptions<EVENT> {
  bus: TypedEventBus<EVENT>;
  handler: EventHandler<EVENT>;
}
```

[packages/react/src/eventbus/useEventSubscription.ts:22](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/eventbus/useEventSubscription.ts#L22)

### UseEventSubscriptionReturn {#api-UseEventSubscriptionReturn}

```ts
export interface UseEventSubscriptionReturn {
  subscribe: () => boolean;
  unsubscribe: () => boolean;
}
```

[packages/react/src/eventbus/useEventSubscription.ts:36](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/react/src/eventbus/useEventSubscription.ts#L36)

## Related topics

[Fetcher hooks](./fetcher-hooks) · [Promise and query state](./promise-and-query-state) · [API hook factories](./api-hooks) · [Debounced execution](./debounce) · [Latest and stable values](./utilities)
