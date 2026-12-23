/*
 * Copyright [2021-present] [ahoo wang <ahoowang@qq.com> (https://github.com/Ahoo-Wang)].
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *      http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import type { Serializer } from './serializer.js';
import { jsonSerializer } from './serializer.js';
import type { EventHandler, TypedEventBus } from '@ahoo-wang/fetcher-eventbus';
import {
  nameGenerator,
  SerialTypedEventBus,
} from '@ahoo-wang/fetcher-eventbus';
import { getStorage } from './env.js';
import type { StorageEventSnapshots } from './storageEventCodec.js';
import {
  bindStorageEventCodec,
  snapshotStorageEvent,
} from './storageEventCodec.js';
import type { StorageEventStamp } from './storageEventOrder.js';
import {
  compareStamps,
  nextStorageStamp,
  now,
  stampStorageEvent,
  storageEventStamp,
} from './storageEventOrder.js';
import { sharedState } from './sharedState.js';

/**
 * The latest addListener() registration of each handler object, per bus: a
 * remover removes the handler only while its own registration is the latest,
 * so it never removes a later registration of the same object.
 */
const listenerRegistrations = sharedState(
  'listener-registrations',
  () => new WeakMap<object, WeakMap<object, object>>(),
);

/**
 * The events that only tell this tab's listeners what a cache read from its
 * backend. They are no change, so the caches on the bus ignore them.
 */
const backendNotices = sharedState(
  'backend-notices',
  () => new WeakSet<object>(),
);

/**
 * When to read the backend again after a change that reload() may have been
 * too early to see, in milliseconds from the previous read. A browser delivers
 * a broadcast and the localStorage write behind it on separate paths, so
 * either may arrive first; they are normally a few milliseconds apart.
 */
const REREAD_DELAYS = [0, 20, 100, 500];

/**
 * How long after hearing of a removal, in milliseconds, any stored value is
 * taken for one written before it that is still on its way out.
 */
const REMOVAL_GRACE = 1_000;

export interface StorageEvent<Deserialized> {
  newValue?: Deserialized | null;
  oldValue?: Deserialized | null;
}

/**
 * A function that removes a storage listener when called.
 */
export type RemoveStorageListener = () => void;

export interface StorageListenable<Deserialized> {
  /**
   * Adds a listener for storage changes.
   * @param listener - The listener function to be called when storage changes
   * @returns A function that can be called to remove the listener
   */
  addListener(
    listener: EventHandler<StorageEvent<Deserialized>>,
  ): RemoveStorageListener;
}

/**
 * Options for configuring KeyStorage
 */
export interface KeyStorageOptions<Deserialized> {
  /**
   * The key used to store and retrieve values from storage
   */
  key: string;

  /**
   * Optional serializer for converting values to and from storage format
   * Defaults to jsonSerializer if not provided
   */
  serializer?: Serializer<string, Deserialized>;

  /**
   * Optional storage instance. Defaults to localStorage in a browser, or a new
   * InMemoryStorage when `window` is undefined (see getStorage())
   */
  storage?: Storage;

  /**
   * Optional event bus for change events. Defaults to a SerialTypedEventBus,
   * which notifies this tab only; pass a BroadcastTypedEventBus to hear other
   * tabs too.
   * A shared bus must represent one storage key. An automatic broadcast codec is
   * bound to the same serializer instance for the bus lifetime, including after destroy().
   * Caller-configured or replaced codecs remain the caller's responsibility.
   */
  eventBus?: TypedEventBus<StorageEvent<Deserialized>>;

  /**
   * Optional default value to return when no value exists in storage
   */
  defaultValue?: Deserialized;
}

/**
 * A storage wrapper that manages a single value associated with a specific key.
 *
 * Values are cached. The cache follows the changes its event bus carries:
 * writes through this instance, through another instance sharing the bus, and
 * — with a BroadcastTypedEventBus — from other tabs. A write by an instance on
 * a different bus, or straight to the backend, is not seen until `reload()`;
 * share a bus between instances that must agree.
 * @template Deserialized The type of the value being stored
 */
export class KeyStorage<
  Deserialized,
> implements StorageListenable<Deserialized> {
  /** @internal */
  readonly key: string;
  /** @internal */
  readonly serializer: Serializer<string, Deserialized>;
  /** @internal */
  readonly storage: Storage;
  public readonly eventBus: TypedEventBus<StorageEvent<Deserialized>>;
  /** @internal */
  readonly defaultValue: Deserialized | null = null;
  /** @internal */
  cacheValue: Deserialized | null = null;
  /** @internal */
  readonly serializedEvents?: StorageEventSnapshots;
  /**
   * Whether this instance created its event bus, and so closes it.
   *
   * @internal
   */
  ownsEventBus: boolean;
  /**
   * The stamp of the latest change the cache followed, or the time of a later
   * read of the backend (see `stampedByRead`).
   *
   * @internal
   */
  cacheStamp?: StorageEventStamp;
  /**
   * Whether `cacheStamp` says when the backend was read, not when a change
   * was made.
   *
   * @internal
   */
  stampedByRead = false;
  /**
   * The backend's text the cache was last filled from, null for a missing key;
   * undefined while the cache holds a change heard of or made since.
   *
   * @internal
   */
  backendText?: string | null = null;
  /**
   * The removal the cache followed while the backend still held a value: that
   * text, and when.
   *
   * @internal
   */
  removal?: { text: string; time: number };
  /** @internal */
  rereadTimer?: ReturnType<typeof setTimeout>;
  /**
   * Whether the bus accepted keyStorageHandler.
   *
   * @internal
   */
  cacheHandlerRegistered = false;
  // Follows the changes on the bus. A bus may deliver them out of order (a
  // ParallelTypedEventBus ignores `order`, and a broadcast is posted after the
  // sender's slow listeners), so a stamped change older than the cached one
  // is ignored rather than moving the cache back.
  // The stamp of a read orders nothing: whether an older change is part of what
  // was read depends on the clock of the tab that made it, and on whether its
  // write was visible here by then. Only the backend can tell.
  /** @internal */
  readonly keyStorageHandler: EventHandler<StorageEvent<Deserialized>> = {
    name: nameGenerator.generate('KeyStorage'),
    order: Number.MIN_SAFE_INTEGER,
    handle: (event: StorageEvent<Deserialized>) => {
      if (backendNotices.has(event)) return;
      const stamp = storageEventStamp(event);
      if (stamp) {
        if (this.cacheStamp && compareStamps(stamp, this.cacheStamp) < 0) {
          if (this.stampedByRead) {
            this.rereadBackend();
            this.scheduleReread();
          }
          return;
        }
        this.cacheStamp = stamp;
        this.stampedByRead = false;
      }
      this.backendText = undefined;
      this.cacheValue = event.newValue ?? null;
      this.removal = undefined;
      if (this.cacheValue === null) this.holdRemoval();
    },
  };

  /**
   * Creates a new KeyStorage instance
   * @param options Configuration options for the storage
   */
  constructor(options: KeyStorageOptions<Deserialized>) {
    this.key = options.key;
    this.serializer = options.serializer ?? jsonSerializer;
    this.storage = options.storage ?? getStorage();
    this.ownsEventBus = options.eventBus === undefined;
    this.eventBus =
      options.eventBus ??
      new SerialTypedEventBus<StorageEvent<Deserialized>>(
        `KeyStorage:${this.key}`,
      );
    const codec = bindStorageEventCodec(
      this.eventBus,
      this.key,
      this.serializer,
      options.serializer === undefined,
    );
    this.serializer = codec.serializer;
    this.serializedEvents = codec.snapshots;
    this.defaultValue = options.defaultValue ?? null;
    this.registerCacheHandler();
  }

  /**
   * Registers the cache handler under a name no other handler on the bus
   * holds: another copy of this package (its CommonJS build next to the ES
   * module, say) counts names separately and may already use this one.
   *
   * @internal
   */
  registerCacheHandler(): void {
    const handler = this.keyStorageHandler;
    while (this.eventBus.on(handler) === false) {
      const handlers = this.eventBus.handlers;
      if (!handlers?.some(other => other.name === handler.name)) {
        console.warn(
          `The event bus of ${this.key} refused the KeyStorage cache listener; the cache will not follow changes made elsewhere.`,
        );
        return;
      }
      handler.name = nameGenerator.generate('KeyStorage');
    }
    this.cacheHandlerRegistered = true;
  }

  /**
   * Adds a listener for storage changes.
   *
   * The listener will be called whenever the storage value changes through
   * this key's event bus: this tab's changes, and other tabs' changes when the
   * bus is a BroadcastTypedEventBus.
   *
   * Names are unique per bus: when another listener already has this name,
   * the listener is not added and the returned function does nothing. The
   * returned function removes only this registration, never one made later
   * under the same name or (through addListener) with the same handler
   * object.
   *
   * @param listener - The event handler to be called when storage changes
   * @returns A function that can be called to remove the listener
   *
   * @example
   * ```typescript
   * const storage = new KeyStorage<string>({ key: 'userName' });
   * const removeListener = storage.addListener({
   *   name: 'userNameChange',
   *   handle: (event) => {
   *     console.log('User name changed:', event.newValue);
   *   }
   * });
   *
   * // Later, to remove the listener
   * removeListener();
   * ```
   */
  addListener(
    listener: EventHandler<StorageEvent<Deserialized>>,
  ): RemoveStorageListener {
    const eventBus = this.eventBus;
    if (!eventBus.on(listener)) {
      // The name is taken by another listener, which this remover must not remove.
      return () => {};
    }
    let registrations = listenerRegistrations.get(eventBus);
    if (!registrations) {
      registrations = new WeakMap();
      listenerRegistrations.set(eventBus, registrations);
    }
    const registration = {};
    registrations.set(listener, registration);
    return () => {
      // A later addListener() of the same object owns its registration now.
      if (registrations.get(listener) !== registration) return;
      registrations.delete(listener);
      if (eventBus.handlers.includes(listener)) {
        eventBus.off(listener.name);
      }
    };
  }

  /**
   * Retrieves the current value from storage.
   *
   * Uses caching to avoid repeated deserialization. If the value is not in cache,
   * it retrieves it from the underlying storage and deserializes it.
   *
   * A stored value that cannot be deserialized (corrupted, or written by
   * another version or program) is removed with a warning and treated as
   * absent, so a bad value never makes every later read, write or removal
   * throw.
   *
   * @returns The deserialized value, or the default value (null unless set) if none is stored
   *
   * @example
   * ```typescript
   * const storage = new KeyStorage<string>({ key: 'userName' });
   * const userName = storage.get();
   * console.log(userName); // 'John Doe' or null
   * ```
   */
  get(): Deserialized | null {
    if (this.cacheValue !== null && this.cacheValue !== undefined) {
      return this.cacheValue;
    }
    const value = this.storage.getItem(this.key);
    if (this.isRemoved(value ?? null)) return this.defaultValue;
    // After a change, what is stored may not be what the change left.
    const reading = this.backendText !== undefined;
    if (reading) this.backendText = value ?? null;
    if (value === null || value === undefined) {
      return this.defaultValue;
    }
    try {
      this.cacheValue = this.serializer.deserialize(value);
    } catch (error) {
      console.warn(
        `Removing the unreadable stored value of ${this.key}:`,
        error,
      );
      this.storage.removeItem(this.key);
      if (reading) this.backendText = null;
      return this.defaultValue;
    }
    return this.cacheValue;
  }

  /**
   * Reads the stored value again, bypassing the cache: for when another tab
   * may have written it and its change event has not arrived yet. The cached
   * object is kept when the stored text still holds the same value (the
   * cache serializes the same as the stored text read back, so formatting
   * or a format the serializer still reads does not count as a change), so
   * identity checks on it still hold. A cached object the caller mutated is
   * replaced.
   *
   * @returns The stored value, or the default value if none is stored
   */
  reload(): Deserialized | null {
    const heldChange = this.backendText === undefined;
    const stored = this.readBackend();
    this.cacheStamp = nextStorageStamp();
    this.stampedByRead = true;
    // What was read may be older than the change it replaced, whose write is
    // not visible here yet: no other event would correct it.
    if (heldChange) this.scheduleReread();
    return stored;
  }

  /**
   * Fills the cache from the backend, keeping the cached object while the
   * stored text still holds the same value (see reload()).
   *
   * @internal
   */
  readBackend(): Deserialized | null {
    const value = this.storage.getItem(this.key);
    this.backendText = value ?? null;
    this.removal = undefined;
    if (value === null || value === undefined) {
      this.cacheValue = null;
      return this.defaultValue;
    }
    const cached = this.cacheValue;
    let cachedText: string | undefined;
    if (cached !== null && cached !== undefined) {
      try {
        cachedText = this.serializer.serialize(cached);
      } catch {
        // Read the stored text below.
      }
      if (cachedText === value) return cached;
    }
    this.cacheValue = null;
    const stored = this.get();
    // get() caches what it read; it caches nothing for an unreadable value.
    const read = this.cacheValue as Deserialized | null;
    if (cachedText !== undefined && read !== null && read !== undefined) {
      try {
        if (this.serializer.serialize(read) === cachedText) {
          this.cacheValue = cached;
          return cached;
        }
      } catch {
        // Keep the value just read.
      }
    }
    return stored;
  }

  /**
   * Reads the backend a few more times, until a change takes over. When a
   * value shows up later than the change that announced it, this tab's
   * listeners heard of that change too early: they are told again.
   *
   * @internal
   */
  scheduleReread(attempt = 0): void {
    clearTimeout(this.rereadTimer);
    if (attempt === REREAD_DELAYS.length) return;
    // What listeners read until then. Anyone may read the backend meanwhile.
    const { backendText, cacheValue: oldValue } = this;
    const timer: unknown = (this.rereadTimer = setTimeout(() => {
      if (this.backendText === undefined) return;
      this.rereadBackend();
      // First, so that a listener may still call it off with destroy().
      this.scheduleReread(attempt + 1);
      if (this.backendText !== backendText) {
        this.notifyListeners({ newValue: this.cacheValue, oldValue });
      }
    }, REREAD_DELAYS[attempt]));
    // Node keeps running for a timer unless told otherwise.
    (timer as { unref?: () => void }).unref?.();
  }

  /**
   * Tells this tab's listeners of a value read from the backend. It is no
   * change to emit on the bus, which may post it: the tab that made it did.
   *
   * @internal
   */
  notifyListeners(notice: StorageEvent<Deserialized>): void {
    backendNotices.add(notice);
    for (const handler of this.eventBus.handlers ?? []) {
      if (handler.once) this.eventBus.off(handler.name);
      void (async () => {
        try {
          await handler.handle(notice);
        } catch (error) {
          console.warn(`Storage event error for ${this.key}:`, error);
        }
      })();
    }
  }

  /**
   * Takes over the backend's value if its text changed since it was last
   * read. Nobody asked for this read, so it neither throws nor removes a
   * value it cannot read, as get() does: the cache stays as it is.
   *
   * @internal
   */
  rereadBackend(): void {
    try {
      const text = this.storage.getItem(this.key) ?? null;
      if (text === this.backendText || this.isRemoved(text)) return;
      this.cacheValue =
        text === null ? null : (this.serializer.deserialize(text) ?? null);
      this.backendText = text;
    } catch {
      return;
    }
    // Changes made before this read are older than what it found.
    this.cacheStamp = nextStorageStamp();
  }

  /**
   * Remembers what the backend still holds when the cache follows a removal.
   * The change may arrive before the removal shows up here, or this tab may
   * have a backend of its own: either way get() must not read the removed
   * value back.
   *
   * @internal
   */
  holdRemoval(): void {
    try {
      const text = this.storage.getItem(this.key) ?? null;
      if (text !== null && !this.isStoredNull(text)) {
        this.removal = { text, time: now() };
      }
    } catch {
      // Nothing to read back either.
    }
  }

  /**
   * Whether a removal the cache followed covers the text the backend holds.
   * It no longer does once the key is gone or holds something written later.
   *
   * @internal
   */
  isRemoved(text: string | null): boolean {
    if (!this.removal) return false;
    if (
      text !== null &&
      (text === this.removal.text ||
        (now() - this.removal.time < REMOVAL_GRACE && !this.isStoredNull(text)))
    ) {
      return true;
    }
    this.removal = undefined;
    return false;
  }

  /**
   * Whether the text stands for null: its change looks like a removal, but
   * the text is what it wrote.
   *
   * @internal
   */
  isStoredNull(text: string): boolean {
    try {
      return (this.serializer.deserialize(text) ?? null) === null;
    } catch {
      return false;
    }
  }

  /**
   * Stores a value in storage and notifies all listeners.
   *
   * Serializes the value, stores it in the underlying storage, updates the cache,
   * and emits a change event to all registered listeners. Storing `undefined`
   * removes the value (see remove()): it has no serialized form.
   *
   * @param value - The value to store (will be serialized before storage)
   *
   * @example
   * ```typescript
   * const storage = new KeyStorage<string>({ key: 'userName' });
   * storage.set('John Doe');
   * ```
   */
  set(value: Deserialized): void {
    if (value === undefined) {
      this.remove();
      return;
    }
    const oldValue = this.get();
    const serialized = this.serializer.serialize(value);
    this.storage.setItem(this.key, serialized);
    this.cacheValue = value;
    const event = this.stampEvent({ newValue: value, oldValue }, serialized);
    this.eventBus.emit(event).catch(error => {
      console.warn(`Storage event error for ${this.key}:`, error);
    });
  }

  /**
   * Removes the value from storage and notifies all listeners.
   *
   * Removes the item from the underlying storage, clears the cache,
   * and emits a change event indicating the value was removed.
   *
   * @example
   * ```typescript
   * const storage = new KeyStorage<string>({ key: 'userName' });
   * storage.remove(); // Removes the stored value
   * ```
   */
  remove(): void {
    const oldValue = this.get();
    this.storage.removeItem(this.key);
    this.cacheValue = null;
    const event = this.stampEvent({ newValue: null, oldValue }, null);
    this.eventBus.emit(event).catch(error => {
      console.warn(`Storage event error for ${this.key}:`, error);
    });
  }

  /**
   * Stamps a change this instance makes, so its cache never takes an older
   * one back, and snapshots it for the wire.
   *
   * @internal
   */
  stampEvent(
    event: StorageEvent<Deserialized>,
    serializedNewValue: string | null,
  ): StorageEvent<Deserialized> {
    this.cacheStamp = stampStorageEvent(event);
    this.stampedByRead = false;
    this.backendText = undefined;
    snapshotStorageEvent(
      this.eventBus,
      this.serializedEvents,
      event,
      this.serializer,
      serializedNewValue,
    );
    return event;
  }

  /**
   * Marks the event bus a subclass created for this instance (and passed in
   * `eventBus`) as owned: destroy() then closes it too.
   *
   * @internal
   */
  ownEventBus(): void {
    this.ownsEventBus = true;
  }

  /**
   * Cleans up resources used by the KeyStorage instance.
   *
   * Removes the internal event handler from the event bus, and closes the
   * bus if this instance created it. Should be called when the KeyStorage instance is no longer needed
   * to prevent memory leaks.
   *
   * @example
   * ```typescript
   * const storage = new KeyStorage<string>({ key: 'userName' });
   * // ... use storage ...
   * storage.destroy(); // Clean up resources
   * ```
   */
  destroy() {
    clearTimeout(this.rereadTimer);
    const handlers = this.eventBus.handlers;
    // Remove only this instance's handler: its name may since belong to
    // another handler (say this instance's registration failed).
    if (
      this.cacheHandlerRegistered &&
      (!Array.isArray(handlers) || handlers.includes(this.keyStorageHandler))
    ) {
      this.cacheHandlerRegistered = false;
      this.eventBus.off(this.keyStorageHandler.name);
    }
    // A bus this instance created (a broadcast channel, say) has no other
    // user: close it rather than leak it.
    if (this.ownsEventBus) {
      this.eventBus.destroy();
    }
  }
}
