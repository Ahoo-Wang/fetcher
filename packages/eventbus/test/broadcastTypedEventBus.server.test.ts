// @vitest-environment node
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

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BroadcastChannelMessenger,
  BroadcastTypedEventBus,
  type BroadcastTypedEventBusOptions,
  SerialTypedEventBus,
} from '../src';

const cleanup: (() => void)[] = [];
afterEach(() => {
  for (const close of cleanup.splice(0)) close();
  vi.unstubAllGlobals();
});

function bus(messenger?: BroadcastTypedEventBusOptions<string>['messenger']) {
  const heard: string[] = [];
  const instance = new BroadcastTypedEventBus<string>({
    delegate: new SerialTypedEventBus('session'),
    messenger,
  });
  instance.on({
    name: 'observe',
    handle: event => {
      heard.push(event);
    },
  });
  cleanup.push(() => instance.destroy());
  return { instance, heard };
}

const delivered = () => new Promise(resolve => setTimeout(resolve, 30));

describe('BroadcastTypedEventBus on a server', () => {
  it('runs where a native BroadcastChannel connects the whole process', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof BroadcastChannel).toBe('function');
  });

  it('keeps an event to the bus it was emitted on', async () => {
    // One bus per request, as in server rendering.
    const first = bus();
    const second = bus();
    await first.instance.emit('first');
    await delivered();
    expect(first.heard).toEqual(['first']);
    expect(second.heard).toEqual([]);
  });

  it.each([
    ['an empty object', {}],
    ['the global object', globalThis],
  ])('is not taken for a page because window is %s', async (_, value) => {
    // Servers define it for libraries that expect a browser.
    vi.stubGlobal('window', value);
    const first = bus();
    const second = bus();
    await first.instance.emit('first');
    await delivered();
    expect(second.heard).toEqual([]);
  });

  it('opens no channel, even if it is never destroyed', () => {
    const opened = vi.fn();
    vi.stubGlobal('BroadcastChannel', opened);
    bus();
    expect(opened).not.toHaveBeenCalled();
  });

  it('works without a BroadcastChannel', async () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const { instance, heard } = bus();
    await instance.emit('local');
    instance.destroy();
    expect(heard).toEqual(['local']);
  });

  it('reaches others through a messenger it is given', async () => {
    const messengers = [0, 1].map(
      () => new BroadcastChannelMessenger('session'),
    );
    cleanup.push(() => messengers.forEach(messenger => messenger.close()));
    const [first, second] = messengers.map(messenger => bus(messenger));
    await first.instance.emit('shared');
    await vi.waitFor(() => expect(second.heard).toEqual(['shared']));
  });

  it.each([
    ['a page', { document: {} }],
    ['a worker', { WorkerGlobalScope: class {} }],
  ])('still connects the buses of %s', async (_, globals) => {
    for (const [name, value] of Object.entries(globals)) {
      vi.stubGlobal(name, value);
    }
    const first = bus();
    const second = bus();
    await first.instance.emit('tab');
    await vi.waitFor(() => expect(second.heard).toEqual(['tab']));
  });
});
