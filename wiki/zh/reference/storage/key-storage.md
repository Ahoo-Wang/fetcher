---
title: 'KeyStorage 与变更监听'
description: 'KeyStorage 与变更监听 — @ahoo-wang/fetcher-storage 8.1.0'
---

# KeyStorage 与变更监听

`KeyStorage<T>` 把一个类型化值绑定到一个字符串键。读写同步执行，通知通过事件总线异步投递。它不会自动监听原生浏览器 storage 事件。

后端与事件总线需要分别选择：共享后端不会共享缓存值或订阅。两个实例即使使用同一个 key 和后端，若各用默认总线，在调用 `reload()` 前仍可能保留不同的缓存值。需要两个实例都观察到通过 KeyStorage 进行的写入时，还需共享总线。

## 选项 {#options}

`new KeyStorage<T>(options: KeyStorageOptions<T>)`：

| 选项                                        | 默认值                                          | 含义                                                                    |
| ------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------- |
| `key: string`                               | 必填                                            | 后端存储键。                                                            |
| `storage?: Storage`                         | `getStorage()`                                  | 浏览器 localStorage，非浏览器新建内存存储。                             |
| `serializer?: Serializer<string, T>`        | `jsonSerializer`                                | 读写及自动广播快照使用的字符串编解码器。                                |
| `eventBus?: TypedEventBus<StorageEvent<T>>` | 新建 `SerialTypedEventBus('KeyStorage:' + key)` | 仅名称相同不会共享实例。新建的总线由 `destroy()` 关闭，传入的总线不会。 |
| `defaultValue?: T`                          | `null`                                          | 后端缺值时返回，不会自动持久化。                                        |

## 读写与生命周期 {#operations}

| 方法                   | 返回值                               | 行为                                                                                                                                                                                                                   |
| ---------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get()`                | `T \| null`                          | 返回非空缓存；否则读取并反序列化后端，缺失时返回默认值。无法反序列化的值会被删除并告警，按缺失处理。                                                                                                                   |
| `reload()`             | `T \| null`                          | 绕过缓存重新读取后端（用于另一个标签页可能已写入、但其事件尚未到达的值）。存储文本仍表示同一个值时保留缓存对象（格式差异或序列化器仍能读取的旧格式不会替换它），调用方修改过的缓存对象则被替换；键不存在时返回默认值。 |
| `set(value: T)`        | `void`                               | 读取旧值、序列化/快照、写后端、更新缓存、投递 `{oldValue, newValue}`。`set(undefined)` 等同 `remove()`。                                                                                                               |
| `remove()`             | `void`                               | 读取旧值、删除后端键、清空缓存、投递 `newValue: null`；随后 get 可能返回默认值。                                                                                                                                       |
| `addListener(handler)` | `RemoveStorageListener = () => void` | 注册具名 `EventHandler<StorageEvent<T>>`；返回函数只移除这一次注册：不会移除同名的其他处理器，也不会移除之后通过 `addListener` 再次注册的同一处理器对象。                                                              |
| `destroy()`            | `void`                               | 移除此实例的内部缓存监听器，并关闭此实例创建的总线（默认总线，或子类用`ownEventBus()`（公开但标记为 `@internal`，供子类使用）标记的总线）。不删除键，也不关闭通过 `eventBus` 传入的总线。                              |

`StorageEvent<T>` 包含可选 `newValue`、`oldValue`，均允许 null。`StorageListenable<T>` 提供 `addListener`。请使用唯一处理器名称：底层总线拒绝同名注册，此时返回的移除函数不做任何事，绝不会移除占用该名称的监听器。`set()`/`remove()` 投递的每个变更都按顺序带有时间戳，实例缓存会忽略比当前所持变更更旧的带戳变更，因此慢监听器、忽略 `order` 的 `ParallelTypedEventBus` 以及乱序到达的广播都不会把缓存回退到旧值。`reload()` 之后的时间戳只表示读取后端的时刻，因此时间戳更早的变更不会被直接忽略：它可能来自时钟落后的标签页，或者其写入在本标签页尚不可见。在 `reload()` 后收到更早的带戳变更时——或者 `reload()` 自身替换了缓存中来自事件的变更时——缓存会立即并在一秒内再短暂重读后端几次；重读期间遇到无法反序列化的后端值会保持原样且不告警；如果晚到的写入随后出现，本标签页的监听器会收到携带该值的事件，且不会经总线再次广播给其他标签页。`reload()` 以本标签页自己的后端为准：标签页之间不共享后端时（`sessionStorage` 或内存回退），它会丢掉仅由其他标签页的事件写入缓存的值。经总线收到的移除对 `get()` 具有权威性，即使本标签页的后端仍能读到被移除的值（移除在本标签页尚不可见，或标签页之间不共享后端）：`get()` 返回默认值，直到有更新的变更到达或后端出现别的值；持久化存储的 `null` 值不会被误判为移除。直接在总线上投递的事件没有时间戳，按到达顺序应用。内部缓存监听器使用总线上无其他处理器占用的名称，因此包的两份副本（ES 模块与 CommonJS 构建）可以共享总线，`destroy()` 也只移除该监听器。销毁拥有的总线前自行解绑外部监听器。

后端读写、JSON 解析、序列化失败同步传出；通知失败后不会回滚写入。emit 拒绝会被捕获并 `console.warn`，普通串行处理器失败则已由总线隔离。非空缓存不会因直接修改后端而刷新；调用 `reload()` 重新读取。`get()` 返回对象引用，修改引用不会自动持久化。

## 共享与广播 {#broadcast}

显式传入同一个本地总线以协调多个实例。跨上下文通知使用 [BroadcastTypedEventBus](../eventbus/broadcast-and-messengers.md)。若广播总线尚无 wire transformer，`KeyStorage` 会安装基于序列化器的转换器，在本地处理器修改对象前快照序列化新值，接收方恢复自定义类型，并在 DataCloneError 时回退到字符串快照。无效旧快照会被视为不可用，不丢弃有效新值。自动转换器还携带变更的顺序时间戳（基于设备时间的混合逻辑时钟），即使发送方的慢监听器推迟了较旧的广播，接收方也保留最新变更；调用方配置的转换器不携带时间戳。`deserializeLegacy` 可解码旧结构化消息。

共享广播总线在整个生命周期必须使用相同存储键；使用自动转换时还必须使用相同序列化器实例（默认 JSON 实例会统一）。违反约束会在构造时抛错。已有自定义转换器仍由调用者负责。接收到事件只更新内存缓存，不写入接收方后端。销毁 KeyStorage 保留共享总线所有权。

## 完整示例 {#example}

```ts
import { KeyStorage, InMemoryStorage } from '@ahoo-wang/fetcher-storage';

const settings = new KeyStorage<{ theme: string }>({
  key: 'settings',
  storage: new InMemoryStorage(),
  defaultValue: { theme: 'system' },
});
const removeListener = settings.addListener({
  name: 'settings-ui',
  handle: event => {
    console.log(event.newValue);
  },
});
settings.set({ theme: 'dark' });
console.assert(settings.get()?.theme === 'dark');
settings.remove();
console.assert(settings.get()?.theme === 'system');
removeListener();
settings.destroy();
```

## 公开符号与源码 {#symbols}

| 符号                                                      | 实现                                                                                                        |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| <a id="storageevent"></a>`StorageEvent`                   | [keyStorage.ts:70](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/storage/src/keyStorage.ts#L70)   |
| <a id="removestoragelistener"></a>`RemoveStorageListener` | [keyStorage.ts:78](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/storage/src/keyStorage.ts#L78)   |
| <a id="storagelistenable"></a>`StorageListenable`         | [keyStorage.ts:80](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/storage/src/keyStorage.ts#L80)   |
| <a id="keystorageoptions"></a>`KeyStorageOptions`         | [keyStorage.ts:94](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/storage/src/keyStorage.ts#L94)   |
| <a id="keystorage"></a>`KeyStorage`                       | [keyStorage.ts:138](https://github.com/Ahoo-Wang/fetcher/blob/main/packages/storage/src/keyStorage.ts#L138) |

[包索引](./index.md)
