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

import { BroadcastChannelMessenger } from './broadcastChannelMessenger.js';
import { StorageMessenger } from './storageMessenger.js';

export type CrossTabMessageHandler = (message: any) => void;

/**
 * Interface for cross-tab communication messengers
 *
 * Provides a unified API for different cross-tab communication mechanisms
 * like BroadcastChannel, StorageEvent, SharedWorker, etc.
 *
 * A message never reaches the messenger that posted it, but implementations
 * differ for other messengers on the same channel in the same tab:
 * BroadcastChannelMessenger delivers to them too (BroadcastChannel reaches
 * every other channel object, same document included), while StorageMessenger
 * does not (a `storage` event never fires in the document that wrote the
 * value), so it only reaches other tabs and windows.
 */
export interface CrossTabMessenger {
  /**
   * Send a message to other tabs/windows
   *
   * @param message - The data to send
   */
  postMessage(message: any): void;

  /**
   * Set the message handler for incoming messages
   *
   * @param handler - Function to handle incoming messages
   */
  get onmessage(): CrossTabMessageHandler | null | undefined;
  set onmessage(handler: CrossTabMessageHandler);

  /**
   * Close the messenger and clean up resources
   */
  close(): void;
}

export function isBroadcastChannelSupported(): boolean {
  return (
    typeof BroadcastChannel !== 'undefined' &&
    typeof BroadcastChannel.prototype?.postMessage === 'function'
  );
}

export function isStorageEventSupported(): boolean {
  try {
    return (
      typeof StorageEvent !== 'undefined' &&
      typeof window !== 'undefined' &&
      typeof window.addEventListener === 'function' &&
      typeof localStorage !== 'undefined' &&
      localStorage !== null
    );
  } catch {
    return false;
  }
}

export function createCrossTabMessenger(
  channelName: string,
): CrossTabMessenger | undefined {
  if (isBroadcastChannelSupported()) {
    return new BroadcastChannelMessenger(channelName);
  }

  if (isStorageEventSupported()) {
    return new StorageMessenger({ channelName });
  }

  return undefined;
}
