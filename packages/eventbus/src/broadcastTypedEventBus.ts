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

import type { TypedEventBus } from './typedEventBus.js';
import type { EventHandler, EventType } from './types.js';
import type { CrossTabMessenger } from './messengers/index.js';
import { createCrossTabMessenger } from './messengers/index.js';

/**
 * Buses whose destroy() closed the messenger, so emit() no longer posts. Kept
 * outside the instance so a frozen bus can still be destroyed.
 */
const closedBuses = new WeakSet<object>();

/**
 * Whether other tabs can exist: in a page or one of its workers, not on a
 * server. A `window` alone says little: servers define one for libraries that
 * expect a browser.
 */
function hasOtherTabs(): boolean {
  return typeof document !== 'undefined' || 'WorkerGlobalScope' in globalThis;
}

/**
 * The messenger of a bus that has no one to reach. A server's BroadcastChannel
 * is no substitute for tabs: it connects every bus of the same type in the
 * process, whichever request each one was created for.
 */
function localOnlyMessenger(): CrossTabMessenger {
  return { postMessage() {}, onmessage: undefined, close() {} };
}

/**
 * Configuration options for BroadcastTypedEventBus
 *
 * @template EVENT - The event type this bus will handle
 */
export interface BroadcastTypedEventBusOptions<EVENT> {
  /**
   * The underlying event bus that handles local event processing and storage.
   * This bus manages event handlers and local event emission.
   */
  delegate: TypedEventBus<EVENT>;

  /**
   * Optional messenger for cross-tab/window communication.
   * If not provided, a default BroadcastChannel-based messenger will be created
   * using the pattern `_broadcast_:{type}`. On a server (neither `document` nor a
   * worker scope) there are no other tabs, so the default bus stays local;
   * provide a messenger there to reach other threads on purpose. Must be a
   * valid CrossTabMessenger implementation when provided.
   */
  messenger?: CrossTabMessenger;

  /** Converts only messages crossing the messenger boundary; local events stay unchanged. */
  messageTransformer?: {
    serialize(event: EVENT): unknown;
    deserialize(message: unknown): EVENT;
    /** Capture this dispatch's wire message before local handlers; defaults to false. */
    serializeBeforeDispatch?: boolean;
    /** Retries a failed messenger post once using a replacement wire message. */
    fallbackSerialize?(message: unknown, error: unknown): unknown;
  };
}

/**
 * Broadcast event bus that enables cross-tab/window communication
 *
 * This class extends a local TypedEventBus with cross-context broadcasting capabilities.
 * When events are emitted, they are first processed locally by the delegate bus, then
 * broadcasted to other browser contexts (tabs, windows, etc.) through the provided messenger.
 *
 * Incoming broadcast messages from other contexts are automatically forwarded to the
 * local delegate bus for processing by registered event handlers.
 *
 * @template EVENT - The event type this bus handles (must be serializable for cross-context transport)
 *
 * @example Basic usage with default messenger
 * ```typescript
 * import { SerialTypedEventBus } from './serialTypedEventBus';
 * import { BroadcastTypedEventBus } from './broadcastTypedEventBus';
 *
 * // Create local event bus
 * const delegate = new SerialTypedEventBus<string>('user-events');
 *
 * // Create broadcast event bus with default messenger
 * const bus = new BroadcastTypedEventBus({
 *   delegate
 *   // messenger will be auto-created as '_broadcast_:user-events'
 * });
 *
 * // Register event handler
 * bus.on({
 *   name: 'user-login',
 *   order: 1,
 *   handle: (username: string) => console.log(`User ${username} logged in`)
 * });
 *
 * // Emit event (will be processed locally and broadcasted to other tabs)
 * await bus.emit('john-doe');
 * ```
 *
 * @example Using custom messenger
 * ```typescript
 * import { SerialTypedEventBus } from './serialTypedEventBus';
 * import { createCrossTabMessenger } from './messengers';
 * import { BroadcastTypedEventBus } from './broadcastTypedEventBus';
 *
 * // Create local event bus
 * const delegate = new SerialTypedEventBus<string>('user-events');
 *
 * // Create custom cross-tab messenger
 * const messenger = createCrossTabMessenger('my-custom-channel');
 *
 * // Create broadcast event bus
 * const bus = new BroadcastTypedEventBus({
 *   delegate,
 *   messenger
 * });
 *
 * // Register event handler and emit events...
 * ```
 *
 * @example Using custom messenger implementation
 * ```typescript
 * class CustomMessenger implements CrossTabMessenger {
 *   // ... implementation
 * }
 *
 * const customMessenger = new CustomMessenger();
 * const bus = new BroadcastTypedEventBus({
 *   delegate: new SerialTypedEventBus('events'),
 *   messenger: customMessenger
 * });
 * ```
 */
export class BroadcastTypedEventBus<EVENT> implements TypedEventBus<EVENT> {
  public readonly type: EventType;
  /** @internal */
  readonly delegate: TypedEventBus<EVENT>;
  /** @internal */
  messenger: CrossTabMessenger;
  /**
   * Whether this bus created its messenger, and so closes it on destroy.
   *
   * @internal
   */
  readonly ownsMessenger: boolean;
  public messageTransformer?: BroadcastTypedEventBusOptions<EVENT>['messageTransformer'];

  /**
   * Creates a new broadcast event bus with cross-context communication
   *
   * @param options - Configuration object containing delegate bus and optional messenger
   * @throws {Error} If messenger creation fails when no messenger is provided
   */
  constructor(options: BroadcastTypedEventBusOptions<EVENT>) {
    this.delegate = options.delegate;
    this.type = this.delegate.type;
    this.messageTransformer = options.messageTransformer;
    const messenger =
      options.messenger ??
      (hasOtherTabs()
        ? createCrossTabMessenger(`_broadcast_:${this.type}`)
        : localOnlyMessenger());
    if (!messenger) {
      throw new Error('Messenger setup failed');
    }
    this.ownsMessenger = !options.messenger;
    this.messenger = messenger;
    this.messenger.onmessage = async (message: unknown) => {
      try {
        const event = this.messageTransformer
          ? this.messageTransformer.deserialize(message)
          : (message as EVENT);
        await this.delegate.emit(event);
      } catch (error) {
        console.warn(`Broadcast message error for ${this.type}:`, error);
      }
    };
  }

  /**
   * Returns a copy of all currently registered event handlers
   *
   * This getter delegates to the underlying event bus and returns the current
   * list of handlers that will process incoming events.
   *
   * @returns Array of event handlers registered with this bus
   */
  get handlers(): EventHandler<EVENT>[] {
    return this.delegate.handlers;
  }

  /**
   * Emits an event locally and broadcasts it to other browser contexts
   *
   * This method first processes the event through the local delegate bus,
   * allowing all registered local handlers to process it, then posts it to
   * other tabs/windows through the messenger.
   *
   * Handler errors do not reach the caller: AbstractTypedEventBus delegates
   * (SerialTypedEventBus, ParallelTypedEventBus) log them and continue.
   *
   * After destroy(), the event is still handled locally but not posted.
   *
   * @param event - The event data to emit and broadcast
   * @returns Promise that resolves when local processing is complete and the
   *   message is posted
   * @throws Rejects, after local handlers have run, when the
   *   messageTransformer fails to serialize the event or the messenger fails
   *   to post it (a non-cloneable event on a BroadcastChannel throws
   *   DataCloneError, say). With `fallbackSerialize`, a failed post is retried
   *   once with its replacement message, and rejects only if that fails too.
   */
  async emit(event: EVENT): Promise<void> {
    const transformer = this.messageTransformer;
    const beforeDispatch = transformer?.serializeBeforeDispatch === true;
    let preparedMessage: unknown;
    let hasSerializationError = false;
    let serializationError: unknown;
    if (transformer && beforeDispatch && !closedBuses.has(this)) {
      try {
        preparedMessage = transformer.serialize(event);
      } catch (error) {
        hasSerializationError = true;
        serializationError = error;
      }
    }
    await this.delegate.emit(event);
    if (closedBuses.has(this)) return;
    if (hasSerializationError) {
      throw serializationError;
    }
    const message = beforeDispatch
      ? preparedMessage
      : transformer
        ? transformer.serialize(event)
        : event;
    try {
      this.messenger.postMessage(message);
    } catch (error) {
      if (!transformer?.fallbackSerialize) throw error;
      this.messenger.postMessage(transformer.fallbackSerialize(message, error));
    }
  }

  /**
   * Removes an event handler by its registered name
   *
   * This method delegates to the underlying event bus to remove the specified
   * handler. The handler will no longer receive events emitted to this bus.
   *
   * @param name - The unique name of the handler to remove
   * @returns true if a handler with the given name was found and removed, false otherwise
   */
  off(name: string): boolean {
    return this.delegate.off(name);
  }

  /**
   * Registers a new event handler with this bus
   *
   * The handler will receive all events emitted to this bus, both locally
   * generated and received from other browser contexts via broadcasting.
   *
   * @param handler - The event handler configuration to register
   * @returns true if the handler was successfully added, false if a handler with the same name already exists
   */
  on(handler: EventHandler<EVENT>): boolean {
    return this.delegate.on(handler);
  }

  /**
   * Cleans up resources and stops cross-context communication
   *
   * Stops cross-tab communication: the bus no longer posts or receives. It
   * closes the messenger it created; a messenger passed in `options` belongs
   * to the caller, so it is only detached and left open. Local event handling
   * continues to work through the delegate bus: a later emit() runs local
   * handlers and posts nothing.
   *
   * Destroying an already destroyed bus does nothing: a messenger passed in
   * `options` is back with its owner after the first destroy() (which may
   * have handed it to a new bus), and one this bus created is closed once.
   *
   * Note: This does not remove event handlers or affect local event processing.
   */
  destroy(): void {
    if (closedBuses.has(this)) return;
    closedBuses.add(this);
    if (this.ownsMessenger) {
      this.messenger.close();
    } else {
      this.messenger.onmessage = () => {};
    }
  }
}
