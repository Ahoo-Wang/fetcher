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

import type {
  CrossTabMessenger,
  CrossTabMessageHandler,
} from './crossTabMessenger.js';

export interface StorageMessengerOptions {
  channelName: string;
  /** Storage instance to use. Defaults to localStorage */
  storage?: Storage;
  ttl?: number;
  cleanupInterval?: number;
}

export interface StorageMessage {
  data: any;
  timestamp: number;
}

const DEFAULT_TTL = 1000;
const DEFAULT_CLEANUP_INTERVAL = 60000;

function resolveDefaultStorage(): Storage | undefined {
  try {
    if (typeof localStorage !== 'undefined' && localStorage !== null) {
      return localStorage;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export class StorageMessenger implements CrossTabMessenger {
  /** @internal */
  readonly channelName: string;
  /** @internal */
  readonly storage: Storage;
  /** @internal */
  messageHandler?: CrossTabMessageHandler;
  /** @internal */
  readonly messageKeyPrefix: string;
  /** @internal */
  readonly ttl: number;
  /** @internal */
  readonly cleanupInterval: number;
  /** @internal */
  cleanupTimer?: number;
  /** @internal */
  closed = false;
  /** @internal */
  pendingTimeouts = new Map<string, number>();
  /** @internal */
  readonly storageEventHandler = (event: StorageEvent) => {
    if (
      this.closed ||
      event.storageArea !== this.storage ||
      !this.matchesMessageKey(event.key) ||
      !event.newValue
    ) {
      return;
    }
    let storageMessage: StorageMessage;
    try {
      storageMessage = JSON.parse(event.newValue) as StorageMessage;
    } catch (error) {
      console.warn('Failed to parse storage message:', error);
      return;
    }
    if (typeof storageMessage !== 'object' || storageMessage === null) {
      return;
    }
    this.messageHandler?.(storageMessage.data);
  };

  constructor(options: StorageMessengerOptions) {
    if (typeof window === 'undefined') {
      throw new Error(
        'StorageMessenger requires a browser environment with window and localStorage support.',
      );
    }
    const storage = options.storage ?? resolveDefaultStorage();
    if (!storage) {
      throw new Error(
        'StorageMessenger requires a browser environment with window and localStorage support.',
      );
    }
    this.channelName = options.channelName;
    this.storage = storage;
    this.messageKeyPrefix = `_storage_msg_${this.channelName}`;
    this.ttl = options.ttl ?? DEFAULT_TTL;
    this.cleanupInterval = options.cleanupInterval ?? DEFAULT_CLEANUP_INTERVAL;
    this.cleanupTimer = window.setInterval(
      () => this.cleanup(),
      this.cleanupInterval,
    );
    window.addEventListener('storage', this.storageEventHandler);
  }

  /** @internal */
  generateMessageKey(): string {
    return `${this.messageKeyPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
  }

  /** @internal */
  matchesMessageKey(key: string | null): boolean {
    return (
      key !== null &&
      key.startsWith(this.messageKeyPrefix) &&
      /^_-?\d+_[a-z0-9]*$/.test(key.slice(this.messageKeyPrefix.length))
    );
  }

  /**
   * Send a message to other tabs/windows via localStorage
   */
  postMessage(message: any): void {
    if (this.closed) {
      return;
    }
    const key = this.generateMessageKey();
    const storageMessage: StorageMessage = {
      data: message,
      timestamp: Date.now(),
    };
    this.storage.setItem(key, JSON.stringify(storageMessage));
    const timeoutId = window.setTimeout(() => {
      this.storage.removeItem(key);
      this.pendingTimeouts.delete(key);
    }, this.ttl);
    this.pendingTimeouts.set(key, timeoutId);
  }

  /**
   * Set the message handler for incoming messages
   */
  set onmessage(handler: CrossTabMessageHandler) {
    if (this.closed) {
      return;
    }
    this.messageHandler = handler;
  }

  /**
   * Clean up expired messages from storage
   *
   * @internal
   */
  cleanup(): void {
    const now = Date.now();
    const keysToRemove: string[] = [];
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (key !== null && this.matchesMessageKey(key)) {
        try {
          const value = this.storage.getItem(key);
          if (!value) {
            keysToRemove.push(key);
            continue;
          }
          const message = JSON.parse(value) as Partial<StorageMessage> | null;
          if (
            typeof message !== 'object' ||
            message === null ||
            typeof message.timestamp !== 'number' ||
            !Number.isFinite(message.timestamp) ||
            now > message.timestamp + this.ttl
          ) {
            keysToRemove.push(key);
          }
        } catch {
          // Invalid data, remove it
          keysToRemove.push(key);
        }
      }
    }
    keysToRemove.forEach(key => this.storage.removeItem(key));
  }

  /**
   * Close the messenger and clean up resources
   */
  close(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    if (this.cleanupTimer !== undefined) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = undefined;
    }
    // The messages this messenger wrote are removed now, since their timers
    // no longer will.
    for (const [key, timeoutId] of this.pendingTimeouts) {
      clearTimeout(timeoutId);
      this.storage.removeItem(key);
    }
    this.pendingTimeouts.clear();
    this.messageHandler = undefined;
    window.removeEventListener('storage', this.storageEventHandler);
  }
}
