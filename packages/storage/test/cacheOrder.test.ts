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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BroadcastTypedEventBus,
  ParallelTypedEventBus,
  SerialTypedEventBus,
  type TypedEventBus,
} from '@ahoo-wang/fetcher-eventbus';
import { InMemoryStorage, KeyStorage, type StorageEvent } from '../src';

// The buses here stand for browser tabs; a server has none.
beforeEach(() => {
  vi.stubGlobal('document', {});
});

const cleanup: (() => void)[] = [];
afterEach(() => {
  for (const close of cleanup.splice(0).reverse()) close();
  vi.restoreAllMocks();
});

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

async function until(predicate: () => boolean) {
  for (let attempt = 0; attempt < 200; attempt++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  throw new Error('Timed out waiting for broadcast');
}

function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => {
    release = resolve;
  });
  return { promise, release };
}

function storage<T>(
  backend: Storage,
  eventBus: TypedEventBus<StorageEvent<T>>,
): KeyStorage<T> {
  const instance = new KeyStorage<T>({
    key: 'value',
    storage: backend,
    eventBus,
  });
  cleanup.push(() => instance.destroy());
  return instance;
}

function broadcastBus<T>(channel: string) {
  const bus = new BroadcastTypedEventBus<StorageEvent<T>>({
    delegate: new SerialTypedEventBus(channel),
  });
  cleanup.push(() => bus.destroy());
  return bus;
}

describe('remote caches behind a slow sender listener (#1994)', () => {
  function tabs() {
    const backend = new InMemoryStorage();
    const channel = `storage-order-${crypto.randomUUID()}`;
    const sender = storage<string>(backend, broadcastBus(channel));
    const receiver = storage<string>(backend, broadcastBus(channel));
    const received: (string | null | undefined)[] = [];
    receiver.addListener({
      name: 'observe',
      handle: event => {
        received.push(event.newValue);
      },
    });
    return { backend, channel, sender, receiver, received };
  }

  it('keeps the newer value when an older change arrives last', async () => {
    const { backend, sender, receiver, received } = tabs();
    const slow = gate();
    sender.addListener({
      name: 'async-work',
      handle: event => (event.newValue === 'older' ? slow.promise : undefined),
    });

    sender.set('older');
    sender.set('newer');
    await until(() => received.includes('newer'));
    slow.release();
    await until(() => received.includes('older'));

    expect(received).toEqual(['newer', 'older']);
    expect(backend.getItem('value')).toBe('"newer"');
    expect(sender.get()).toBe('newer');
    expect(receiver.get()).toBe('newer');
  });

  it('keeps the removal when an older set arrives after it', async () => {
    const { backend, sender, receiver, received } = tabs();
    const slow = gate();
    sender.addListener({
      name: 'async-work',
      handle: event => (event.newValue === 'older' ? slow.promise : undefined),
    });

    sender.set('older');
    sender.remove();
    await until(() => received.includes(null));
    slow.release();
    await until(() => received.includes('older'));

    expect(backend.getItem('value')).toBeNull();
    expect(receiver.get()).toBeNull();
  });

  it('keeps the value a listener set while re-entering', async () => {
    const { backend, sender, receiver, received } = tabs();
    const slow = gate();
    sender.addListener({
      name: 'normalize',
      handle: event => {
        if (event.newValue === 'draft') {
          sender.set('final');
          return slow.promise;
        }
      },
    });

    sender.set('draft');
    await until(() => received.includes('final'));
    slow.release();
    await until(() => received.includes('draft'));

    expect(received).toEqual(['final', 'draft']);
    expect(backend.getItem('value')).toBe('"final"');
    expect(sender.get()).toBe('final');
    expect(receiver.get()).toBe('final');
  });

  it('converges on the last write when several writers interleave', async () => {
    const { backend, channel, sender, receiver, received } = tabs();
    const other = storage<string>(backend, broadcastBus(channel));
    const slow = gate();
    sender.addListener({
      name: 'async-work',
      handle: event => (event.newValue === 'a1' ? slow.promise : undefined),
    });
    const otherSlow = gate();
    other.addListener({
      name: 'async-work',
      handle: event =>
        event.newValue === 'b1' ? otherSlow.promise : undefined,
    });

    sender.set('a1');
    other.set('b1');
    sender.set('a2');
    other.set('b2');
    await until(() => received.includes('a2') && received.includes('b2'));
    slow.release();
    otherSlow.release();
    await until(() => received.includes('a1') && received.includes('b1'));
    await flush();

    expect(backend.getItem('value')).toBe('"b2"');
    expect(receiver.get()).toBe('b2');
    expect(sender.get()).toBe('b2');
    expect(other.get()).toBe('b2');
  });

  it('keeps a slow remote change from overwriting a later write by another tab', async () => {
    const { backend, channel, sender, receiver, received } = tabs();
    const other = storage<string>(backend, broadcastBus(channel));
    const slow = gate();
    sender.addListener({
      name: 'async-work',
      handle: event => (event.newValue === 'first' ? slow.promise : undefined),
    });

    sender.set('first');
    await flush();
    other.set('second');
    await until(() => received.includes('second'));
    slow.release();
    await until(() => received.includes('first'));
    await flush();

    expect(backend.getItem('value')).toBe('"second"');
    expect(receiver.get()).toBe('second');
    expect(other.get()).toBe('second');
  });

  it('keeps the value observed by reload() when an older broadcast arrives later', async () => {
    const { backend, sender, receiver, received } = tabs();
    const slow = gate();
    sender.addListener({
      name: 'async-work',
      handle: event => (event.newValue === 'older' ? slow.promise : undefined),
    });

    sender.set('older');
    backend.setItem('value', '"newer"');
    expect(receiver.reload()).toBe('newer');

    slow.release();
    await until(() => received.includes('older'));
    await flush();

    expect(receiver.get()).toBe('newer');
    expect(backend.getItem('value')).toBe('"newer"');

    // Changes emitted after reload() are still accepted.
    sender.set('newest');
    await until(() => received.includes('newest'));
    expect(receiver.get()).toBe('newest');
  });

  it('keeps removal observed by reload() when an older broadcast arrives later', async () => {
    const { backend, sender, receiver, received } = tabs();
    const slow = gate();
    sender.addListener({
      name: 'async-work',
      handle: event => (event.newValue === 'older' ? slow.promise : undefined),
    });

    sender.set('older');
    backend.removeItem('value');
    expect(receiver.reload()).toBeNull();

    slow.release();
    await until(() => received.includes('older'));
    await flush();

    expect(receiver.get()).toBeNull();
    expect(backend.getItem('value')).toBeNull();
  });

  it('keeps an unchanged cached value verified by reload() when an older broadcast arrives later', async () => {
    const { backend, sender, receiver, received } = tabs();
    const slow = gate();
    sender.addListener({
      name: 'async-work',
      handle: event => (event.newValue === 'older' ? slow.promise : undefined),
    });

    sender.set('older');
    backend.setItem('value', '"current"');
    // Initial get() caches "current" without setting cacheStamp; reload() confirms it.
    expect(receiver.get()).toBe('current');
    expect(receiver.reload()).toBe('current');

    slow.release();
    await until(() => received.includes('older'));
    await flush();

    expect(receiver.get()).toBe('current');
  });
});

describe('changes from another tab after reload()', () => {
  /** Posts a change the way another tab does, whose clock runs `lag` behind. */
  function otherTab(channel: string, backend: Storage, lag: number) {
    const peer = new BroadcastChannel(`_broadcast_:${channel}`);
    cleanup.push(() => peer.close());
    return (value: string | null) => {
      const serialized = value === null ? null : JSON.stringify(value);
      if (serialized === null) backend.removeItem('value');
      else backend.setItem('value', serialized);
      peer.postMessage({
        __fetcher_storage_snapshot__: { newValue: serialized },
        __fetcher_storage_stamp__: {
          time: performance.timeOrigin + performance.now() - lag,
          counter: 0,
          source: 'other-tab',
        },
      });
    };
  }

  function observe(receiver: KeyStorage<string>) {
    const seen: { event: unknown; get: unknown }[] = [];
    receiver.addListener({
      name: 'observe',
      handle: event => {
        seen.push({ event: event.newValue, get: receiver.get() });
      },
    });
    return seen;
  }

  it.each([
    ['a write', 'new'],
    ['a removal', null],
  ])('follows %s of a tab whose clock is behind', async (_, change) => {
    // performance.now() stands still while most systems sleep, so a tab opened
    // before that stamps its changes hours in the past.
    const backend = new InMemoryStorage();
    backend.setItem('value', '"old"');
    const channel = `storage-lag-${crypto.randomUUID()}`;
    const receiver = storage<string>(backend, broadcastBus(channel));
    const write = otherTab(channel, backend, 3_600_000);
    const seen = observe(receiver);

    expect(receiver.reload()).toBe('old');
    write(change);
    await until(() => seen.length === 1);

    expect(seen).toEqual([{ event: change, get: change }]);
    expect(receiver.get()).toBe(change);

    // Every later change is as far behind.
    write('later');
    await until(() => seen.length === 2);
    expect(receiver.get()).toBe('later');
  });

  it('follows a write that reload() was too early to see', async () => {
    // Browsers show another process's write to localStorage only between
    // tasks: a reload() in the same task as that write still reads the old
    // text, and is stamped after the write.
    const backend = new InMemoryStorage();
    backend.setItem('value', '"old"');
    const channel = `storage-snapshot-${crypto.randomUUID()}`;
    let task: string | null | undefined = '"old"';
    const view = Object.assign(Object.create(backend) as Storage, {
      getItem: (key: string) =>
        task === undefined ? backend.getItem(key) : task,
    });
    const sender = storage<string>(backend, broadcastBus(channel));
    const receiver = storage<string>(view, broadcastBus(channel));
    const seen = observe(receiver);

    sender.set('new');
    expect(receiver.reload()).toBe('old');
    task = undefined;
    await until(() => seen.length === 1);

    expect(seen).toEqual([{ event: 'new', get: 'new' }]);
  });

  /**
   * The localStorage of another process: a write shows up here only when
   * `show()` is called, whether its broadcast arrived before that or not.
   */
  function delayedView(backend: Storage) {
    let shown = backend.getItem('value');
    const view = Object.assign(Object.create(backend) as Storage, {
      getItem: () => shown,
    });
    return {
      view,
      show: (text = backend.getItem('value')) => {
        shown = text;
      },
    };
  }

  it('follows a write whose broadcast arrives before the write shows up', async () => {
    const backend = new InMemoryStorage();
    backend.setItem('value', '"old"');
    const channel = `storage-late-${crypto.randomUUID()}`;
    const { view, show } = delayedView(backend);
    const sender = storage<string>(backend, broadcastBus(channel));
    const receiver = storage<string>(view, broadcastBus(channel));
    const seen = observe(receiver);

    sender.set('new');
    expect(receiver.reload()).toBe('old');
    await until(() => seen.length === 1);
    expect(seen).toEqual([{ event: 'new', get: 'old' }]);
    const posted: unknown[] = [];
    const peer = new BroadcastChannel(`_broadcast_:${channel}`);
    cleanup.push(() => peer.close());
    peer.onmessage = message => posted.push(message.data);
    show();
    await until(() => seen.length === 2);

    // The listeners hear of the value now, in this tab only.
    expect(seen[1]).toEqual({ event: 'new', get: 'new' });
    expect(receiver.get()).toBe('new');
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(posted).toEqual([]);
  });

  it('keeps following when the writes show up one by one', async () => {
    const backend = new InMemoryStorage();
    backend.setItem('value', '"old"');
    const channel = `storage-steps-${crypto.randomUUID()}`;
    const { view, show } = delayedView(backend);
    const sender = storage<string>(backend, broadcastBus(channel));
    const receiver = storage<string>(view, broadcastBus(channel));
    const seen = observe(receiver);

    sender.set('first');
    sender.set('second');
    expect(receiver.reload()).toBe('old');
    await until(() => seen.length === 2);
    show('"first"');
    await until(() => seen.length === 3);
    show();
    await until(() => seen.length === 4);

    expect(seen.map(({ get }) => get)).toEqual([
      'old',
      'old',
      'first',
      'second',
    ]);
    expect(receiver.get()).toBe('second');
  });

  it('recovers when reload() reads the backend before a change it already heard of shows up', async () => {
    const backend = new InMemoryStorage();
    backend.setItem('value', '"old"');
    const channel = `storage-early-${crypto.randomUUID()}`;
    const { view, show } = delayedView(backend);
    const sender = storage<string>(backend, broadcastBus(channel));
    const receiver = storage<string>(view, broadcastBus(channel));
    const seen = observe(receiver);

    sender.set('new');
    await until(() => seen.length === 1);
    expect(receiver.get()).toBe('new');
    expect(receiver.reload()).toBe('old');
    show();
    await until(() => seen.length === 2);

    expect(seen[1]).toEqual({ event: 'new', get: 'new' });
    expect(receiver.get()).toBe('new');
  });

  it('never goes back once it read a later write', async () => {
    const backend = new InMemoryStorage();
    const channel = `storage-forward-${crypto.randomUUID()}`;
    const sender = storage<string>(backend, broadcastBus(channel));
    const receiver = storage<string>(backend, broadcastBus(channel));
    const slow = gate();
    sender.addListener({ name: 'async-work', handle: () => slow.promise });
    const seen = observe(receiver);

    sender.set('first');
    expect(receiver.reload()).toBe('first');
    await flush();
    sender.set('second');
    sender.set('third');
    slow.release();
    await until(() => seen.length === 3);

    expect(seen.map(({ get }) => get)).toEqual(['third', 'third', 'third']);
  });

  it('leaves a value it cannot read in the backend', async () => {
    // Written by another version of the application.
    const backend = new InMemoryStorage();
    backend.setItem('value', '"old"');
    const channel = `storage-unreadable-${crypto.randomUUID()}`;
    const receiver = storage<string>(backend, broadcastBus(channel));
    const write = otherTab(channel, backend, 3_600_000);
    const seen = observe(receiver);

    receiver.reload();
    write('older');
    backend.setItem('value', 'v2:{}');
    await until(() => seen.length === 1);

    expect(receiver.get()).toBe('old');
    expect(backend.getItem('value')).toBe('v2:{}');
  });

  it('follows a tab whose clock is behind after a change without a stamp', async () => {
    const backend = new InMemoryStorage();
    const channel = `storage-unstamped-${crypto.randomUUID()}`;
    const bus = broadcastBus<string>(channel);
    const receiver = storage<string>(backend, bus);
    const seen = observe(receiver);

    receiver.reload();
    await bus.delegate.emit({ newValue: 'unstamped' });
    expect(receiver.get()).toBe('unstamped');
    otherTab(channel, backend, 3_600_000)('new');
    await until(() => seen.length === 2);

    expect(receiver.get()).toBe('new');
  });

  it.each([
    ['get()', (receiver: KeyStorage<{ id: number }>) => receiver.get()],
    ['reload()', (receiver: KeyStorage<{ id: number }>) => receiver.reload()],
  ])(
    'still tells the listeners when %s finds the late value first',
    async (_, read) => {
      const backend = new InMemoryStorage();
      const channel = `storage-read-first-${crypto.randomUUID()}`;
      const { view, show } = delayedView(backend);
      const sender = storage<{ id: number }>(backend, broadcastBus(channel));
      const receiver = storage<{ id: number }>(view, broadcastBus(channel));
      const seen: unknown[] = [];
      receiver.addListener({
        name: 'observe',
        handle: () => {
          seen.push(receiver.get());
        },
      });

      sender.set({ id: 1 });
      expect(receiver.reload()).toBeNull();
      await until(() => seen.length === 1);
      expect(seen).toEqual([null]);
      show();
      const found = read(receiver);
      expect(found).toEqual({ id: 1 });
      await until(() => seen.length === 2);

      expect(seen[1]).toBe(found);
      expect(receiver.get()).toBe(found);
    },
  );

  it('tells only the listeners on this tab, and no other cache', async () => {
    // A bus of the caller's own that posts whatever is emitted on it.
    const backend = new InMemoryStorage();
    backend.setItem('value', '"old"');
    const channel = `storage-own-bus-${crypto.randomUUID()}`;
    const broadcast = broadcastBus<string>(channel);
    const emitted: StorageEvent<string>[] = [];
    const bus: TypedEventBus<StorageEvent<string>> = {
      type: broadcast.type,
      get handlers() {
        return broadcast.handlers;
      },
      on: handler => broadcast.on(handler),
      off: name => broadcast.off(name),
      destroy: () => broadcast.destroy(),
      emit: event => {
        emitted.push(event);
        return broadcast.emit(event);
      },
    };
    const { view, show } = delayedView(backend);
    const receiver = storage<string>(view, bus);
    const sibling = storage<string>(new InMemoryStorage(), bus);
    receiver.set('own');
    await flush();
    emitted.length = 0;
    const seen = observe(receiver);
    let heardOnce = 0;
    receiver.addListener({
      name: 'once',
      once: true,
      handle: () => {
        heardOnce++;
        throw new Error('listener failed');
      },
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(receiver.reload()).toBe('old');
    show();
    await until(() => seen.length === 1);
    await new Promise(resolve => setTimeout(resolve, 40));

    expect(seen).toEqual([{ event: 'own', get: 'own' }]);
    expect(heardOnce).toBe(1);
    expect(bus.handlers.some(({ name }) => name === 'once')).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(emitted).toEqual([]);
    expect(sibling.backendText).toBeUndefined();
    expect(sibling.get()).toBe('own');
  });

  it('recovers from an early reload() though changes carry no stamp', async () => {
    const backend = new InMemoryStorage();
    backend.setItem('value', '"old"');
    const channel = `storage-codec-${crypto.randomUUID()}`;
    const { view, show } = delayedView(backend);
    const receiver = storage<string>(view, broadcastBus(channel));
    const peer = new BroadcastChannel(`_broadcast_:${channel}`);
    cleanup.push(() => peer.close());
    const seen = observe(receiver);

    backend.setItem('value', '"new"');
    peer.postMessage({ newValue: 'new', oldValue: 'old' });
    await until(() => seen.length === 1);
    expect(receiver.reload()).toBe('old');
    show();
    await until(() => seen.length === 2);
    expect(receiver.get()).toBe('new');
  });

  it('keeps a change without a stamp when an older one arrives after it', async () => {
    const backend = new InMemoryStorage();
    const channel = `storage-late-stamped-${crypto.randomUUID()}`;
    const bus = broadcastBus<string>(channel);
    const receiver = storage<string>(backend, bus);
    const write = otherTab(channel, backend, 0);
    const seen = observe(receiver);

    write('first');
    receiver.reload();
    backend.setItem('value', '"direct"');
    await bus.delegate.emit({ newValue: 'direct' });
    await until(() => seen.length === 2);
    expect(receiver.get()).toBe('direct');
  });

  it('gives up on a backend that keeps failing', async () => {
    const backend = new InMemoryStorage();
    backend.setItem('value', '"old"');
    const channel = `storage-failing-${crypto.randomUUID()}`;
    const { view } = delayedView(backend);
    const receiver = storage<string>(view, broadcastBus(channel));
    const write = otherTab(channel, backend, 3_600_000);
    const seen = observe(receiver);
    receiver.reload();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const getItem = vi.spyOn(view, 'getItem').mockImplementation(() => {
      throw new DOMException('Denied', 'SecurityError');
    });

    vi.useFakeTimers();
    try {
      write('new');
      await vi.waitFor(() => expect(seen).toHaveLength(1));
      await vi.advanceTimersByTimeAsync(10_000);
    } finally {
      vi.useRealTimers();
    }
    expect(getItem).toHaveBeenCalledTimes(5);
    expect(warn).not.toHaveBeenCalled();
    expect(receiver.get()).toBe('old');
  });

  it.each(['serial', 'parallel'])(
    'stops reading once destroyed, even by a listener it tells (%s bus)',
    async kind => {
      const backend = new InMemoryStorage();
      backend.setItem('value', '"old"');
      const bus =
        kind === 'serial'
          ? new SerialTypedEventBus<StorageEvent<string>>('value')
          : new ParallelTypedEventBus<StorageEvent<string>>('value');
      const { view, show } = delayedView(backend);
      const receiver = storage<string>(view, bus);
      receiver.set('own');
      await flush();
      receiver.addListener({
        name: 'close',
        handle: () => receiver.destroy(),
      });
      const destroy = vi.spyOn(receiver, 'destroy');
      expect(receiver.reload()).toBe('old');
      show();
      await until(() => destroy.mock.calls.length > 0);
      const getItem = vi.spyOn(view, 'getItem');
      await new Promise(resolve => setTimeout(resolve, 150));
      expect(getItem).not.toHaveBeenCalled();
    },
  );

  it('keeps the object reload() returned when an older change arrives', async () => {
    const backend = new InMemoryStorage();
    const channel = `storage-identity-${crypto.randomUUID()}`;
    const sender = storage<{ id: number }>(backend, broadcastBus(channel));
    const receiver = storage<{ id: number }>(backend, broadcastBus(channel));
    const slow = gate();
    sender.addListener({ name: 'async-work', handle: () => slow.promise });
    let arrived = false;
    receiver.addListener({
      name: 'observe',
      handle: () => {
        arrived = true;
      },
    });

    sender.set({ id: 1 });
    backend.setItem('value', '{"id":2}');
    const reloaded = receiver.reload();
    expect(reloaded).toEqual({ id: 2 });
    slow.release();
    await until(() => arrived);

    expect(receiver.get()).toBe(reloaded);
  });

  it('still ignores an older change once a newer one replaced the reloaded value', async () => {
    // Backends that tabs do not share hold no other tab's value: only the
    // cache does, so an older change must not make it read the backend.
    const channel = `storage-own-backend-${crypto.randomUUID()}`;
    const own = new InMemoryStorage();
    const receiver = storage<string>(own, broadcastBus(channel));
    const seen = observe(receiver);
    const scratch = new InMemoryStorage();
    receiver.reload();

    otherTab(channel, scratch, -1_000)('newer');
    await until(() => seen.length === 1);
    own.setItem('value', '"local"');
    otherTab(channel, scratch, 3_600_000)('older');
    await until(() => seen.length === 2);

    expect(receiver.get()).toBe('newer');
  });
});

describe('a removal by another tab', () => {
  /** Two tabs, where the other tab's writes show up here only on `show()`. */
  function tabs({
    reads = true,
    ...options
  }: { defaultValue?: string; reads?: boolean } = {}) {
    const backend = new InMemoryStorage();
    backend.setItem('value', '"old"');
    const channel = `storage-removal-${crypto.randomUUID()}`;
    let shown = backend.getItem('value');
    const view = Object.assign(Object.create(backend) as Storage, {
      getItem: () => shown,
      setItem: (_: string, value: string) => {
        shown = value;
        backend.setItem('value', value);
      },
    });
    const sender = storage<string>(backend, broadcastBus(channel));
    const receiver = new KeyStorage<string>({
      key: 'value',
      storage: view,
      eventBus: broadcastBus(channel),
      ...options,
    });
    cleanup.push(() => receiver.destroy());
    const seen: { event: unknown; get: unknown }[] = [];
    receiver.addListener({
      name: 'observe',
      handle: event => {
        seen.push({
          event: event.newValue,
          get: reads ? receiver.get() : undefined,
        });
      },
    });
    return {
      sender,
      receiver,
      seen,
      show: (text: string | null = backend.getItem('value')) => {
        shown = text;
      },
    };
  }

  it('is final though the removed value is still in the backend', async () => {
    const { sender, receiver, seen, show } = tabs();
    expect(receiver.get()).toBe('old');

    // The broadcast may arrive before the removal shows up in localStorage.
    sender.remove();
    await until(() => seen.length === 1);
    expect(seen).toEqual([{ event: null, get: null }]);
    expect(receiver.get()).toBeNull();

    show();
    expect(receiver.get()).toBeNull();
  });

  it('leaves the default value, also for a tab that never read the value', async () => {
    const { sender, receiver, seen, show } = tabs({ defaultValue: 'default' });
    sender.remove();
    await until(() => seen.length === 1);
    expect(seen).toEqual([{ event: null, get: 'default' }]);
    show();
    expect(receiver.get()).toBe('default');
  });

  it('is final though earlier writes show up one by one before it', async () => {
    const { sender, receiver, seen, show } = tabs();
    receiver.get();
    sender.set('refreshed');
    sender.remove();
    await until(() => seen.length === 2);
    expect(receiver.get()).toBeNull();
    show('"refreshed"');
    expect(receiver.get()).toBeNull();
    show();
    expect(receiver.get()).toBeNull();
  });

  it('leaves alone a removed value this tab cannot read', async () => {
    // Written by another version of the application.
    const { sender, receiver, seen, show } = tabs({ defaultValue: 'default' });
    show('v2:{}');
    const removeItem = vi.spyOn(receiver.storage, 'removeItem');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    sender.remove();
    await until(() => seen.length === 1);
    expect(seen).toEqual([{ event: null, get: 'default' }]);
    expect(removeItem).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('holds where tabs do not share a backend', async () => {
    const channel = `storage-removal-${crypto.randomUUID()}`;
    const sender = storage<string>(
      new InMemoryStorage(),
      broadcastBus(channel),
    );
    const own = new InMemoryStorage();
    own.setItem('value', '"old"');
    const receiver = storage<string>(own, broadcastBus(channel));
    let removed = false;
    receiver.addListener({
      name: 'observe',
      handle: event => {
        removed = event.newValue === null;
      },
    });
    expect(receiver.get()).toBe('old');
    sender.remove();
    await until(() => removed);
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 60_000);

    expect(receiver.get()).toBeNull();
    // It asks for what this tab's own backend holds.
    expect(receiver.reload()).toBe('old');
  });

  it.each([
    ['set() here', 'here'],
    ['set() in the other tab', 'there'],
  ])('gives way to a later %s', async (_, value) => {
    const { sender, receiver, seen } = tabs();
    receiver.get();
    sender.remove();
    await until(() => seen.length === 1);
    (value === 'here' ? receiver : sender).set(value);
    await until(() => seen.length === 2);
    expect(receiver.get()).toBe(value);
  });

  it('gives way to another value written straight to the backend later', async () => {
    const { sender, receiver, seen, show } = tabs();
    receiver.get();
    sender.remove();
    await until(() => seen.length === 1);
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 60_000);
    show('"direct"');
    expect(receiver.get()).toBe('direct');
  });

  it.each([
    ['set() here', 'here'],
    ['set() in the other tab', 'there'],
  ])('is over after a %s, even if nothing read since', async (_, value) => {
    const { sender, receiver, seen, show } = tabs({ reads: false });
    sender.remove();
    await until(() => seen.length === 1);
    const writer = value === 'here' ? receiver : sender;
    writer.set(value);
    await until(() => seen.length === 2);
    show(null);
    writer.remove();
    await until(() => seen.length === 3);
    // Written straight to the backend, the same as the first removed value.
    show('"old"');
    expect(receiver.get()).toBe('old');
  });

  it('is not undone by an older change that makes the cache read the backend', async () => {
    const backend = new InMemoryStorage();
    backend.setItem('value', '"old"');
    const channel = `storage-removal-${crypto.randomUUID()}`;
    const bus = broadcastBus<string>(channel);
    const receiver = storage<string>(backend, bus);
    let heard = 0;
    receiver.addListener({
      name: 'observe',
      handle: () => {
        heard++;
      },
    });
    receiver.reload();
    await bus.delegate.emit({ newValue: null });
    expect(receiver.get()).toBeNull();

    const peer = new BroadcastChannel(`_broadcast_:${channel}`);
    cleanup.push(() => peer.close());
    peer.postMessage({
      __fetcher_storage_snapshot__: { newValue: '"old"' },
      __fetcher_storage_stamp__: { time: 1, counter: 0, source: 'other-tab' },
    });
    await until(() => heard === 2);
    expect(receiver.get()).toBeNull();
  });

  it.each([true, false])(
    'is not what a stored null is (shows up before its broadcast: %s)',
    async early => {
      const { sender, receiver, seen, show } = tabs({
        defaultValue: 'default',
      });
      receiver.get();
      sender.set(null as unknown as string);
      if (early) show();
      await until(() => seen.length === 1);
      show();
      expect(receiver.get()).toBeNull();
    },
  );

  it('gives way to the same value written again once it showed up', async () => {
    const { sender, receiver, seen, show } = tabs();
    receiver.get();
    sender.remove();
    await until(() => seen.length === 1);
    show();
    expect(receiver.get()).toBeNull();
    show('"old"');
    expect(receiver.get()).toBe('old');
  });
});

describe('caches sharing a bus whose handlers ignore order (#2029)', () => {
  type Kind = 'serial' | 'parallel';
  function bus(kind: Kind) {
    return kind === 'parallel'
      ? new ParallelTypedEventBus<StorageEvent<number>>('count')
      : new SerialTypedEventBus<StorageEvent<number>>('count');
  }

  it.each([
    ['serial', true],
    ['parallel', true],
    ['serial', false],
    ['parallel', false],
  ] as [Kind, boolean][])(
    'agrees after a listener re-enters set (%s bus, listener before second instance: %s)',
    async (kind, listenerBeforeSecond) => {
      const backend = new InMemoryStorage();
      const eventBus = bus(kind);
      const first = storage<number>(backend, eventBus);
      const subscribe = () =>
        first.addListener({
          name: 'clamp-to-zero',
          handle: event => {
            if (typeof event.newValue === 'number' && event.newValue < 0) {
              first.set(0);
            }
          },
        });
      if (listenerBeforeSecond) subscribe();
      const second = storage<number>(backend, eventBus);
      if (!listenerBeforeSecond) subscribe();

      first.set(-1);
      await flush();

      expect(backend.getItem('value')).toBe('0');
      expect(first.get()).toBe(0);
      expect(second.get()).toBe(0);
    },
  );

  it('agrees after a listener re-enters remove on a parallel bus', async () => {
    const backend = new InMemoryStorage();
    const eventBus = bus('parallel');
    const first = storage<number>(backend, eventBus);
    first.addListener({
      name: 'drop-negative',
      handle: event => {
        if (typeof event.newValue === 'number' && event.newValue < 0) {
          first.remove();
        }
      },
    });
    const second = storage<number>(backend, eventBus);

    first.set(-1);
    await flush();

    expect(backend.getItem('value')).toBeNull();
    expect(first.get()).toBeNull();
    expect(second.get()).toBeNull();
  });

  it('agrees across three instances when the second one re-enters', async () => {
    const backend = new InMemoryStorage();
    const eventBus = bus('parallel');
    const first = storage<number>(backend, eventBus);
    const second = storage<number>(backend, eventBus);
    second.addListener({
      name: 'clamp-to-zero',
      handle: event => {
        if (typeof event.newValue === 'number' && event.newValue < 0) {
          second.set(0);
        }
      },
    });
    const third = storage<number>(backend, eventBus);

    first.set(-1);
    await flush();

    expect([first.get(), second.get(), third.get()]).toEqual([0, 0, 0]);
  });

  it('still applies events emitted straight to the bus', async () => {
    const backend = new InMemoryStorage();
    const eventBus = bus('serial');
    const first = storage<number>(backend, eventBus);
    first.set(1);
    await eventBus.emit({ newValue: 2, oldValue: 1 });
    expect(first.get()).toBe(2);
  });

  it('does not advance cacheStamp when storage.setItem throws QuotaExceededError', async () => {
    const backend = new InMemoryStorage();
    backend.setItem('value', '"initial"');
    const channel = `storage-quota-${crypto.randomUUID()}`;
    const writer = storage<string>(backend, broadcastBus(channel));
    const failed = storage<string>(backend, broadcastBus(channel));
    expect(failed.get()).toBe('initial');

    const slow = gate();
    writer.addListener({
      name: 'delay-broadcast',
      handle: () => slow.promise,
    });

    // Writer commits first, but its broadcast to `failed` is delayed.
    writer.set('from-other-tab');
    const previousStamp = failed.cacheStamp;

    const originalSetItem = backend.setItem.bind(backend);
    backend.setItem = () => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    };
    try {
      expect(() => failed.set('too-large')).toThrow('Quota exceeded');
    } finally {
      backend.setItem = originalSetItem;
    }

    // Failed write must not advance cacheStamp or mutate cacheValue.
    expect(failed.cacheStamp).toBe(previousStamp);
    expect(failed.cacheValue).toBe('initial');

    // The earlier cross-tab event must still be accepted when it arrives.
    slow.release();
    await until(() => failed.get() === 'from-other-tab');
    expect(failed.get()).toBe('from-other-tab');
  });

  it('does not advance cacheStamp when storage.removeItem throws', () => {
    const backend = new InMemoryStorage();
    const eventBus = bus('serial');
    const instance = storage<string>(backend, eventBus);
    instance.set('initial');
    const stampAfterSet = instance.cacheStamp;

    const originalRemoveItem = backend.removeItem.bind(backend);
    backend.removeItem = () => {
      throw new DOMException('Storage locked', 'SecurityError');
    };
    try {
      expect(() => instance.remove()).toThrow('Storage locked');
    } finally {
      backend.removeItem = originalRemoveItem;
    }

    expect(instance.cacheStamp).toBe(stampAfterSet);
    expect(instance.get()).toBe('initial');
  });
});
