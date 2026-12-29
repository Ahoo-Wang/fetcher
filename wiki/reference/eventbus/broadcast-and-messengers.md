---
title: 'Broadcast buses and messengers'
description: 'Broadcast buses and messengers — @ahoo-wang/fetcher-eventbus 8.1.0'
---

# Broadcast buses and messengers

`BroadcastTypedEventBus<EVENT>` decorates a local `TypedEventBus<EVENT>` with cross-context delivery. The transport is notification-only: there is no acknowledgment, remote completion wait, replay, or delivery guarantee.

Keep the delegate when constructing a broadcast bus so its handlers can be cleaned up separately. `destroy()` closes only a messenger the bus created. A messenger passed in `options.messenger` belongs to the caller: `destroy()` detaches the bus from it (its `onmessage` is replaced by a no-op) and leaves it open, so close it yourself once nothing else uses it. Because a messenger has one `onmessage`, still give each independently owned broadcast bus its own messenger.

## Broadcast options and flow {#broadcast}

`new BroadcastTypedEventBus(options: BroadcastTypedEventBusOptions<EVENT>)` requires `delegate`. Its `type` and `handlers` come from the delegate; `on`/`off` forward to it. Default messenger is `createCrossTabMessenger('_broadcast_:' + delegate.type)`; construction throws `Error('Messenger setup failed')` if none is available. On a server (neither `document` nor a worker scope) there are no other tabs, so a bus without a `messenger` stays local: Node's own BroadcastChannel would connect every bus of the same type in the process, across the requests they belong to. To reach other Node threads on purpose, pass `new BroadcastChannelMessenger(name)`, and give each identity its own channel. A server that emulates `document` counts as a page; use a `SerialTypedEventBus` for request-scoped state there. An edge runtime with a worker scope but no BroadcastChannel, such as Cloudflare Workers, still throws; pass a `messenger`. A test that lets buses in Node stand for tabs must define `document` or pass messengers.

| Option/member                             | Default                    | Contract                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `messenger?: CrossTabMessenger`           | Runtime-selected transport | Inject to control environment/channel ownership.                                                                                                                                                                                                                                                         |
| `messageTransformer.serialize(event)`     | No transformer             | Convert outbound event into wire data.                                                                                                                                                                                                                                                                   |
| `messageTransformer.deserialize(message)` | No transformer             | Decode incoming wire data into EVENT.                                                                                                                                                                                                                                                                    |
| `serializeBeforeDispatch?`                | false                      | True snapshots before local handlers; false serializes after local delivery.                                                                                                                                                                                                                             |
| `fallbackSerialize?(message, error)`      | None                       | On a postMessage throw, transform once and retry postMessage once.                                                                                                                                                                                                                                       |
| `destroy()`                               | —                          | Closes the messenger it created, or only detaches a supplied one (left open for its owner); does not destroy delegate or remove its handlers. Later emits run local handlers and post nothing. A repeated call does nothing, so it never detaches a supplied messenger again after it went to a new bus. |

`emit` awaits the local delegate first, then posts the message (with optional pre-serialization when `serializeBeforeDispatch: true`). Outbound serialization/post failures reject `emit` after local delivery completes. A post that throws (DataCloneError for a non-cloneable event on a BroadcastChannel, say) rejects unless `fallbackSerialize` is set and its retry succeeds. After `destroy()`, `emit` skips serialization and posting and resolves once local delivery completes. A pre-serialization throw is captured before dispatch, still allows local delivery to run, and rejects `emit` afterward (unless `destroy()` closed the bus in the meantime). Incoming messages deserialize and emit only on the delegate, so they are not rebroadcast; decode/delegate rejections are caught and warned. The mutable `messageTransformer` affects later operations.

## CrossTabMessenger {#messengers}

The contract is `postMessage(message: any): void`, `onmessage` getter (`CrossTabMessageHandler | null | undefined`) and setter (`CrossTabMessageHandler`), and `close(): void`; handler type is `(message: any) => void`. Setting `onmessage` replaces the callback. A messenger never receives its own posts, but other messengers on the same channel in the same tab differ by transport: `BroadcastChannelMessenger` delivers to them (BroadcastChannel reaches every other channel object, same document included), while `StorageMessenger` does not, because a `storage` event never fires in the document that wrote it. With the storage fallback, two buses in one tab do not hear each other.

`isBroadcastChannelSupported()` checks the global `BroadcastChannel` and `BroadcastChannel.prototype?.postMessage`. `isStorageEventSupported()` checks `StorageEvent`, `window`, `window.addEventListener`, and accessible non-null `localStorage` inside a `try`/`catch` (returning `false` if reading `localStorage` throws). These are feature probes, not write-permission tests. `createCrossTabMessenger(channelName)` prefers `BroadcastChannelMessenger`, then `StorageMessenger`, otherwise returns undefined. Construction errors are not silently converted to fallback.

`new BroadcastChannelMessenger(channelName)` wraps native BroadcastChannel, forwards `MessageEvent.data`, and uses structured cloning; unsupported data can throw DataCloneError. Where the channel has `unref()` (Node), it is unrefed, so an open messenger does not keep the process alive. `close()` closes its channel.

## StorageMessenger {#storage}

`new StorageMessenger(options: StorageMessengerOptions)` requires a browser `window` (for timers and the `storage` event listener); when `options.storage` is omitted, it also requires accessible `localStorage`. Options are required `channelName`, optional `storage` (default `localStorage`), `ttl` (1000 ms), and `cleanupInterval` (60000 ms).

Each post JSON-encodes `StorageMessage {data: any, timestamp: number}` under a unique channel-prefixed storage key, then schedules key deletion after ttl. Periodic cleanup removes expired/invalid messages matching that channel. Receiving filters by storageArea and key format; invalid JSON warns. TTL controls cleanup, not reliable replay or a receive-age filter. Native storage events do not notify their originating document.

`close()` removes the storage listener, clears the interval and pending deletion timers, and removes the message keys this messenger wrote that were still waiting for deletion. JSON stringify, quota, or access failures can throw on posting. A sessionStorage backend has that platform's restricted sharing scope. The sender's local delegate still handles local delivery independently.

## Complete example {#example}

```ts
import {
  BroadcastTypedEventBus,
  SerialTypedEventBus,
  createCrossTabMessenger,
} from '@ahoo-wang/fetcher-eventbus';

const messenger = createCrossTabMessenger('settings-demo');
if (messenger) {
  const delegate = new SerialTypedEventBus<{ theme: string }>('settings');
  const bus = new BroadcastTypedEventBus({ delegate, messenger });
  bus.on({
    name: 'ui',
    handle: event => {
      console.log(event.theme);
    },
  });
  try {
    await bus.emit({ theme: 'dark' });
  } finally {
    bus.destroy();
    delegate.destroy();
    messenger.close();
  }
}
```

## Public symbols and source {#symbols}

| Symbol                                                                    | Implementation                                                                                                                                      |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| <a id="broadcasttypedeventbusoptions"></a>`BroadcastTypedEventBusOptions` | [broadcastTypedEventBus.ts:48](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventbus/src/broadcastTypedEventBus.ts#L48)                  |
| <a id="broadcasttypedeventbus"></a>`BroadcastTypedEventBus`               | [broadcastTypedEventBus.ts:147](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventbus/src/broadcastTypedEventBus.ts#L147)                |
| <a id="broadcastchannelmessenger"></a>`BroadcastChannelMessenger`         | [broadcastChannelMessenger.ts:19](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventbus/src/messengers/broadcastChannelMessenger.ts#L19) |
| <a id="crosstabmessagehandler"></a>`CrossTabMessageHandler`               | [crossTabMessenger.ts:17](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventbus/src/messengers/crossTabMessenger.ts#L17)                 |
| <a id="crosstabmessenger"></a>`CrossTabMessenger`                         | [crossTabMessenger.ts:32](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventbus/src/messengers/crossTabMessenger.ts#L32)                 |
| <a id="isbroadcastchannelsupported"></a>`isBroadcastChannelSupported`     | [crossTabMessenger.ts:54](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventbus/src/messengers/crossTabMessenger.ts#L54)                 |
| <a id="isstorageeventsupported"></a>`isStorageEventSupported`             | [crossTabMessenger.ts:61](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventbus/src/messengers/crossTabMessenger.ts#L61)                 |
| <a id="createcrosstabmessenger"></a>`createCrossTabMessenger`             | [crossTabMessenger.ts:75](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventbus/src/messengers/crossTabMessenger.ts#L75)                 |
| <a id="storagemessengeroptions"></a>`StorageMessengerOptions`             | [storageMessenger.ts:19](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventbus/src/messengers/storageMessenger.ts#L19)                   |
| <a id="storagemessage"></a>`StorageMessage`                               | [storageMessenger.ts:27](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventbus/src/messengers/storageMessenger.ts#L27)                   |
| <a id="storagemessenger"></a>`StorageMessenger`                           | [storageMessenger.ts:46](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/eventbus/src/messengers/storageMessenger.ts#L46)                   |

[Package index](./index.md)
