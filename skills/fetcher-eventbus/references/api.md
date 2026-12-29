# Fetcher Eventbus API Reference

## Contents

- [Core Concepts](#core-concepts)
  - [TypedEventBus<EVENT> Interface](#typedeventbusevent-interface)
  - [AbstractTypedEventBus<EVENT>](#abstracttypedeventbusevent)
  - [EventHandler<EVENT>](#eventhandlerevent)
  - [NameGenerator](#namegenerator)
- [Event Bus Implementations](#event-bus-implementations)
  - [1. SerialTypedEventBus](#1-serialtypedeventbus)
  - [2. ParallelTypedEventBus](#2-paralleltypedeventbus)
  - [3. BroadcastTypedEventBus](#3-broadcasttypedeventbus)
  - [Generic EventBus<Events>](#generic-eventbusevents)
- [Cross-Tab Messengers](#cross-tab-messengers)
  - [CrossTabMessenger Interface](#crosstabmessenger-interface)
  - [BroadcastChannelMessenger](#broadcastchannelmessenger)
  - [StorageMessenger](#storagemessenger)
  - [createCrossTabMessenger() Fallback Chain](#createcrosstabmessenger-fallback-chain)
- [API Reference](#api-reference)
- [Ecosystem Usage](#ecosystem-usage)
- [Further Reading](#further-reading)

`@ahoo-wang/fetcher-eventbus` has no dependencies or peers (`pnpm add @ahoo-wang/fetcher-eventbus`); it runs in browsers and Node.

## Core Concepts

### TypedEventBus<EVENT> Interface

The core contract for all typed event bus implementations:

```typescript
type EventType = string;

interface TypedEventBus<EVENT> {
  type: EventType;
  handlers: EventHandler<EVENT>[]; // a copy, in dispatch order
  on(handler: EventHandler<EVENT>): boolean; // false if duplicate name
  off(name: string): boolean;
  emit(event: EVENT): Promise<void>;
  destroy(): void;
}
```

### AbstractTypedEventBus<EVENT>

Abstract base class of `SerialTypedEventBus` and `ParallelTypedEventBus`: an `eventHandlers` array, a `handlers` getter returning a copy, `handleEvent(handler, event)` (both public but `@internal`, for subclasses) (awaits the handler, catches and `console.warn`s its error) and `destroy()` (drops all handlers). Subclasses implement `type`, `on`, `off` and `emit`.

### EventHandler<EVENT>

```typescript
interface EventHandler<EVENT> {
  name: string; // Unique per bus (a duplicate is rejected by on())
  order?: number; // Execution priority (lower = earlier; default 0)
  handle(event: EVENT): void | Promise<void>;
  once?: boolean; // If true, removed before dispatch and invoked at most once
}
```

#### Once Handlers

Handlers with `once: true` are claimed before dispatch, so overlapping or
recursive emissions cannot deliver them twice:

```typescript
bus.on({
  name: 'one-time-handler',
  order: 1,
  once: true,
  handle: event => console.log('This runs only once:', event),
});
```

### NameGenerator

Generates unique handler names via incrementing counter:

```typescript
import {
  nameGenerator,
  DefaultNameGenerator,
} from '@ahoo-wang/fetcher-eventbus';

nameGenerator.generate('handler'); // e.g. "handler_1" (one counter shared module-wide)
nameGenerator.generate('handler'); // the next number, e.g. "handler_2"

// Or create a dedicated instance:
const gen = new DefaultNameGenerator();
gen.generate('listener'); // "listener_1"
```

## Event Bus Implementations

### 1. SerialTypedEventBus

Handlers execute **in priority order** (determined by `order` property). Each handler must complete before the next starts.

```typescript
import { SerialTypedEventBus } from '@ahoo-wang/fetcher-eventbus';

const bus = new SerialTypedEventBus<string>('my-events');

bus.on({
  name: 'logger',
  order: 1,
  handle: event => console.log('Event:', event),
});

bus.on({
  name: 'processor',
  order: 2,
  handle: event => console.log('Processing:', event),
});

await bus.emit('hello'); // Executes in order: logger then processor
```

### 2. ParallelTypedEventBus

Handlers execute **concurrently**; `order` is ignored (`on()` appends without sorting, so `handlers` is in registration order). Use when handlers are independent.

```typescript
import { ParallelTypedEventBus } from '@ahoo-wang/fetcher-eventbus';

const bus = new ParallelTypedEventBus<string>('my-events');

bus.on({
  name: 'handler1',
  order: 1,
  handle: async event => console.log('Handler 1:', event),
});

bus.on({
  name: 'handler2',
  order: 2,
  handle: async event => console.log('Handler 2:', event),
});

await bus.emit('hello'); // Both execute in parallel
```

### 3. BroadcastTypedEventBus

Broadcasts events to **other browser tabs** using a delegate bus. Works locally and cross-tab.

```typescript
import {
  BroadcastTypedEventBus,
  SerialTypedEventBus,
} from '@ahoo-wang/fetcher-eventbus';

const delegate = new SerialTypedEventBus<string>('shared-events');
const bus = new BroadcastTypedEventBus({ delegate });

bus.on({
  name: 'cross-tab-handler',
  order: 1,
  handle: event => console.log('Received from other tab:', event),
});

await bus.emit('broadcast-message'); // Local + cross-tab
```

Default messenger: `createCrossTabMessenger()` on channel `_broadcast_:{type}`, where `type` is the delegate's `type`. On a server (no `document`, no worker scope) the default is none: the bus stays local. Pass a custom `messenger` option to override; a passed messenger belongs to the caller — `destroy()` detaches it (replaces its `onmessage` with a no-op) but does not close it. If no messenger is supplied and neither backend is available, the constructor throws `Error('Messenger setup failed')`.

`emit()` awaits the delegate (local handlers) first, then posts. After `destroy()`, `emit()` still runs the local handlers but posts nothing, and incoming messages are no longer received. Neither backend echoes a message back to the posting context, so local handlers run exactly once per local `emit()`, and a remote message is dispatched only to the delegate (it is not re-broadcast). `on`/`off`/`handlers` all forward to the delegate.

`BroadcastTypedEventBusOptions<EVENT>` also accepts an optional message conversion:

```typescript
messageTransformer?: {
  serialize(event: EVENT): unknown;
  deserialize(message: unknown): EVENT;
  serializeBeforeDispatch?: boolean;
  fallbackSerialize?(message: unknown, error: unknown): unknown;
};
```

It can also be assigned to `bus.messageTransformer` after construction. Local
handlers receive the original event. By default, serialization runs after local
handlers, before posting to the messenger. With `serializeBeforeDispatch: true`,
`serialize` runs at the start of each emission and its result belongs to that
emission, so nested or overlapping emissions cannot overwrite its prepared message.
The messenger post still occurs after local handlers. An early conversion error is
captured before dispatch, local handlers still run, and `emit()` rejects with that
error afterward (unless `destroy()` closed the bus in the meantime). Each `emit()` captures its starting transformer and
this option before awaiting local handlers, so changing or clearing them does not
change an in-flight message's encoding. Incoming messages are deserialized before any delegate handlers
run, including handlers registered before the transformer was configured. Without
a transformer, messages pass through unchanged. Outgoing conversion errors propagate
from `emit()`. When a messenger post throws, `fallbackSerialize`, if provided,
receives that already serialized message and error; its replacement is posted once.
Conversion errors do not invoke the fallback, and fallback errors or a second post
failure still reject `emit()`. Incoming conversion or delegate errors are reported with `console.warn`
and the bus type; an undecodable message is not dispatched, and later messages can
still be received. Messenger callbacks do not leave rejected promises unhandled.

### Generic EventBus<Events>

Manages multiple named event types with lazy-loaded TypedEventBus instances:

```typescript
import {
  EventBus,
  SerialTypedEventBus,
  type TypeEventBusSupplier,
} from '@ahoo-wang/fetcher-eventbus';

type AppEvents = {
  'user:login': { username: string };
  'order:created': { orderId: string };
};

const supplier: TypeEventBusSupplier = type => new SerialTypedEventBus(type);
const appBus = new EventBus<AppEvents>(supplier);

appBus.on('user:login', {
  name: 'login-logger',
  order: 1,
  handle: e => console.log(`Welcome ${e.username}!`),
});

await appBus.emit('user:login', { username: 'john-doe' });
```

`EventBus` is constructed with a `TypeEventBusSupplier` (`(type: EventType) => TypedEventBus<unknown>`). The per-type bus is created on first use — the first `on(type, …)` or `emit(type, …)` — and reused afterwards; emitting a type with no handlers creates its bus and resolves without calling anything. `off(type, name)` returns `false` for an unknown type and never destroys the per-type bus; `destroy()` destroys all of them and clears the map. With a supplier that returns `BroadcastTypedEventBus`, each type gets its own channel.

## Cross-Tab Messengers

### CrossTabMessenger Interface

```typescript
type CrossTabMessageHandler = (message: any) => void;

interface CrossTabMessenger {
  postMessage(message: any): void;
  get onmessage(): CrossTabMessageHandler | null | undefined;
  set onmessage(handler: CrossTabMessageHandler);
  close(): void;
}
```

Implement it to plug in another transport (a `SharedWorker`, a test double) and pass it as `messenger`.

### BroadcastChannelMessenger

Uses the native `BroadcastChannel` API (`new BroadcastChannelMessenger(channelName)`); messages are structured-cloned. In Node the channel is `unref()`ed so it does not keep the process alive.

```typescript
import { BroadcastChannelMessenger } from '@ahoo-wang/fetcher-eventbus';

const messenger = new BroadcastChannelMessenger('my-channel');
messenger.onmessage = message => console.log('Received:', message);
messenger.postMessage('Hello from another tab!');
messenger.close();
```

`onmessage` is a setter only (no getter); assigning it replaces the previous handler.

### StorageMessenger

Uses `localStorage` events as fallback when `BroadcastChannel` is unavailable. It retains the legacy raw channel key format and validates the full timestamp/random suffix to isolate channels, including arbitrary UTF-16 names. Messages are `JSON.stringify`-ed into `{ data, timestamp }` under a per-message key, so payloads must be JSON-safe, and the writing tab does not receive its own messages (native `storage` event semantics). `StorageMessengerOptions` is `{ channelName: string; storage?: Storage /* default localStorage */; ttl?: number /* ms, default 1000 */; cleanupInterval?: number /* ms, default 60000 */ }`; each message is stored as a `StorageMessage` (`{ data, timestamp }`) and removed after `ttl`. The constructor throws outside a browser (no `window`/`localStorage`); probe `isStorageEventSupported()` first if that matters. `close()` stops the cleanup timer, removes this messenger's pending messages and the `storage` listener.

```typescript
import { StorageMessenger } from '@ahoo-wang/fetcher-eventbus';

const messenger = new StorageMessenger({
  channelName: 'my-channel',
  ttl: 5000, // Messages expire after 5 seconds (default: 1000)
  cleanupInterval: 1000, // Clean expired messages every 1 second (default: 60000)
});
messenger.onmessage = message => console.log('Received:', message);
messenger.postMessage('Hello from another tab!');
messenger.close();
```

### Capability Probes

`isBroadcastChannelSupported()` and `isStorageEventSupported()` report which messenger backends the current environment provides.

### createCrossTabMessenger() Fallback Chain

Automatically selects the best available messenger: **BroadcastChannel -> StorageEvent -> undefined**.

```typescript
import { createCrossTabMessenger } from '@ahoo-wang/fetcher-eventbus';

const messenger = createCrossTabMessenger('my-channel');
if (messenger) {
  messenger.onmessage = msg => console.log(msg);
  messenger.postMessage('Hello!');
}
```

## API Reference

| Method        | Returns         | Description                                                                                                                                                                                                                 |
| ------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `on(handler)` | `boolean`       | Register handler; returns `false` if duplicate name                                                                                                                                                                         |
| `off(name)`   | `boolean`       | Remove handler by name; returns `false` if not found                                                                                                                                                                        |
| `emit(event)` | `Promise<void>` | Trigger event to all handlers                                                                                                                                                                                               |
| `destroy()`   | `void`          | Serial/Parallel: removes all handlers. Broadcast: stops posting/receiving and closes the messenger it created (a passed `messenger` is only detached; close it yourself); call `delegate.destroy()` too if handlers must go |

Notes:

- The generic `EventBus` differs slightly: `on(type, handler)` / `off(type, name)` take a leading event-type argument, and `emit` may return `void | Promise<void>`.
- A throwing handler is caught and logged with `console.warn`; it never rejects `emit()` or blocks other handlers.
- `on()` with an already-registered `name` returns `false` silently and keeps the existing handler; it does not replace it.
- `nameGenerator` is one module-level counter shared by every caller (including `KeyStorage`); generated names are unique per module instance, not stable across reloads.

## Ecosystem Usage

- **Storage** (`@ahoo-wang/fetcher-storage`): `KeyStorage` defaults to a local `SerialTypedEventBus`; it syncs across tabs only when given a `BroadcastTypedEventBus`

## Further Reading

- [Package Source](https://github.com/Ahoo-Wang/fetcher/tree/main/packages/eventbus/) - Source code
- [Package Tests](https://github.com/Ahoo-Wang/fetcher/tree/main/packages/eventbus/test/) - Test examples
