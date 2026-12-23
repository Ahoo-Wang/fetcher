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

import { afterEach, describe, expect, it } from 'vitest';
import {
  BroadcastTypedEventBus,
  SerialTypedEventBus,
} from '@ahoo-wang/fetcher-eventbus';
import { KeyStorage, type StorageEvent } from '../src';

const cleanup: (() => void)[] = [];
afterEach(() => {
  for (const close of cleanup.splice(0)) close();
});

/** What a browser would create once per page, created for one request. */
function requestStorage() {
  const eventBus = new BroadcastTypedEventBus<StorageEvent<string>>({
    delegate: new SerialTypedEventBus('token'),
  });
  const storage = new KeyStorage<string>({ key: 'token', eventBus });
  const heard: unknown[] = [];
  storage.addListener({
    name: 'observe',
    handle: event => {
      heard.push(event.newValue);
    },
  });
  cleanup.push(() => {
    storage.destroy();
    eventBus.destroy();
  });
  return { storage, heard };
}

const delivered = () => new Promise(resolve => setTimeout(resolve, 30));

describe('KeyStorage with a broadcast bus on a server', () => {
  it('runs where a native BroadcastChannel connects the whole process', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof BroadcastChannel).toBe('function');
  });

  it('keeps the values of one request from another', async () => {
    const anonymous = requestStorage();
    const alice = requestStorage();
    const bob = requestStorage();
    bob.storage.set('bob');
    alice.storage.set('alice');
    await delivered();
    alice.storage.remove();
    await delivered();

    expect(anonymous.storage.get()).toBeNull();
    expect(anonymous.heard).toEqual([]);
    expect(bob.storage.get()).toBe('bob');
    expect(bob.heard).toEqual(['bob']);
    expect(alice.heard).toEqual(['alice', null]);
  });
});
