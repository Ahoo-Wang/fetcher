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

import { describe, expect, it, vi } from 'vitest';
import { ReadableStreamAsyncIterable } from '../src';

describe('ReadableStreamAsyncIterable', () => {
  it('should create an instance with a ReadableStream', () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue('test');
        controller.close();
      },
    });

    const iterable = new ReadableStreamAsyncIterable(stream);
    expect(iterable).toBeInstanceOf(ReadableStreamAsyncIterable);
  });

  it('should be able to iterate over stream values', async () => {
    const testData = ['value1', 'value2', 'value3'];
    const stream = new ReadableStream({
      start(controller) {
        testData.forEach(data => controller.enqueue(data));
        controller.close();
      },
    });

    const iterable = new ReadableStreamAsyncIterable(stream);
    const results: string[] = [];

    for await (const value of iterable) {
      results.push(value);
    }

    expect(results).toEqual(testData);
  });

  it('should handle empty stream', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.close();
      },
    });

    const iterable = new ReadableStreamAsyncIterable(stream);
    const results: any[] = [];

    for await (const value of iterable) {
      results.push(value);
    }

    expect(results).toEqual([]);
  });

  it('should release lock after iteration', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue('test');
        controller.close();
      },
    });

    const iterable = new ReadableStreamAsyncIterable(stream);

    // Consume the stream
    const results: string[] = [];
    for await (const value of iterable) {
      results.push(value);
    }

    // Try to get another reader (should work if lock was released)
    expect(() => stream.getReader()).not.toThrow();
    expect(results).toEqual(['test']);
  });

  it('should handle stream errors', async () => {
    const testError = new Error('Test error');
    const stream = new ReadableStream({
      start(controller) {
        controller.error(testError);
      },
    });

    const iterable = new ReadableStreamAsyncIterable(stream);

    await expect(async () => {
      for await (const value of iterable) {
        // This should not be reached
      }
    }).rejects.toThrow(testError);
  });

  it('should handle manual return call', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue('test');
      },
    });

    const iterable = new ReadableStreamAsyncIterable(stream);
    const iterator = iterable[Symbol.asyncIterator]();

    const result = await iterator.return!();
    expect(result).toEqual({ done: true, value: undefined });
  });

  it('should handle throw method', async () => {
    let cancelReason: unknown;
    const cancellable = new ReadableStream({
      start(controller) {
        controller.enqueue('test');
      },
      cancel(reason) {
        cancelReason = reason;
      },
    });

    const iterable = new ReadableStreamAsyncIterable(cancellable);
    const iterator = iterable[Symbol.asyncIterator]();
    const error = new Error('Test error');

    // Rethrows, after cancelling the source with the error as the reason.
    await expect(iterator.throw!(error)).rejects.toBe(error);
    expect(cancelReason).toBe(error);
    expect(iterable.locked).toBe(false);
    await expect(iterator.next()).resolves.toEqual({
      done: true,
      value: undefined,
    });
  });

  it('should cancel the source when a for-await loop breaks', async () => {
    let cancelled = false;
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue('a');
        controller.enqueue('b');
      },
      cancel() {
        cancelled = true;
      },
    });

    for await (const value of new ReadableStreamAsyncIterable(stream)) {
      void value;
      break;
    }

    expect(cancelled).toBe(true);
  });

  it('should release lock when calling releaseLock method', () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue('test');
      },
    });

    const iterable = new ReadableStreamAsyncIterable(stream);

    // Should not throw when releasing lock
    expect(() => iterable.releaseLock()).not.toThrow();

    // Calling again should not throw either
    expect(() => iterable.releaseLock()).not.toThrow();
  });

  it('should handle exceptions when releasing lock', () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue('test');
      },
    });

    const iterable = new ReadableStreamAsyncIterable(stream);

    // Mock the releaseLock method to throw an error
    vi.spyOn(iterable['reader'], 'releaseLock').mockImplementation(() => {
      throw new Error('Release lock error');
    });

    // Should not throw when releasing lock even if an error occurs
    expect(() => iterable.releaseLock()).not.toThrow();

    // The locked state should still be updated
    expect(iterable['locked']).toBe(false);
  });

  it('should handle exceptions when canceling stream reader in return method', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue('test');
      },
    });

    const iterable = new ReadableStreamAsyncIterable(stream);
    const iterator = iterable[Symbol.asyncIterator]();

    // Mock the cancel method to throw an error
    vi.spyOn(iterable['reader'], 'cancel').mockImplementation(() => {
      throw new Error('Cancel error');
    });

    // Should not throw when calling return even if cancel fails
    const result = await iterator.return!();

    // Should still return done result
    expect(result).toEqual({ done: true, value: undefined });

    // Lock should still be released
    expect(iterable['locked']).toBe(false);
  });

  it('should handle calling return method when already unlocked', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue('test');
        controller.close();
      },
    });

    const iterable = new ReadableStreamAsyncIterable(stream);

    // Consume the stream to unlock it

    for await (const value of iterable) {
      // Just consume the value
    }

    // Verify it's unlocked
    expect(iterable['locked']).toBe(false);

    // Calling return should still work
    const iterator = iterable[Symbol.asyncIterator]();
    const result = await iterator.return!();
    expect(result).toEqual({ done: true, value: undefined });
  });

  it('should handle calling throw method when already unlocked', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue('test');
        controller.close();
      },
    });

    const iterable = new ReadableStreamAsyncIterable(stream);

    // Consume the stream to unlock it

    for await (const value of iterable) {
      // Just consume the value
    }

    // Verify it's unlocked
    expect(iterable['locked']).toBe(false);

    // Calling throw still rethrows, with nothing left to cancel
    const iterator = iterable[Symbol.asyncIterator]();
    const error = new Error('Test error');
    await expect(iterator.throw!(error)).rejects.toBe(error);
  });

  it.each(['return', 'throw'] as const)(
    'releases without cancelling on %s() with preventCancel',
    async method => {
      const cancel = vi.fn();
      const stream = new ReadableStream<string>({
        start(controller) {
          controller.enqueue('first');
          controller.enqueue('second');
        },
        cancel,
      });
      const iterable = new ReadableStreamAsyncIterable(stream, {
        preventCancel: true,
      });
      expect(await iterable.next()).toEqual({ done: false, value: 'first' });
      const error = new Error('stop');
      if (method === 'return') {
        await iterable.return();
      } else {
        await expect(iterable.throw(error)).rejects.toBe(error);
      }
      expect(cancel).not.toHaveBeenCalled();
      expect(iterable.locked).toBe(false);
      expect(await iterable.next()).toEqual({ done: true, value: undefined });
      const reader = stream.getReader();
      expect(await reader.read()).toEqual({ done: false, value: 'second' });
      reader.releaseLock();
    },
  );

  it('should return the provided value from return(value)', async () => {
    let cancelReason: unknown;
    const stream = new ReadableStream<string>({
      start(controller) {
        controller.enqueue('test');
      },
      cancel(reason) {
        cancelReason = reason;
      },
    });

    const iterable = new ReadableStreamAsyncIterable(stream);
    const result = await iterable.return('custom-return');

    expect(result).toEqual({ done: true, value: 'custom-return' });
    expect(cancelReason).toBe('custom-return');
    expect(iterable.locked).toBe(false);
    expect(stream.locked).toBe(false);

    // Also returns the provided value when already unlocked
    expect(await iterable.return('after-unlock')).toEqual({
      done: true,
      value: 'after-unlock',
    });
  });

  it('should cancel reader only once on concurrent return() and throw() calls', async () => {
    let resolveCancel!: () => void;
    const cancelSpy = vi.fn(
      () =>
        new Promise<void>(resolve => {
          resolveCancel = resolve;
        }),
    );
    const stream = new ReadableStream<string>({
      start(controller) {
        controller.enqueue('a');
      },
      cancel: cancelSpy,
    });

    const iterable = new ReadableStreamAsyncIterable(stream);
    const readerCancelSpy = vi.spyOn(iterable.reader, 'cancel');

    const error = new Error('concurrent throw');
    const p1 = iterable.return('first');
    const p2 = iterable.return('second');
    const p3 = iterable.throw(error);

    expect(readerCancelSpy).toHaveBeenCalledTimes(1);
    expect(cancelSpy).toHaveBeenCalledTimes(1);

    resolveCancel();

    await expect(p1).resolves.toEqual({ done: true, value: 'first' });
    await expect(p2).resolves.toEqual({ done: true, value: 'second' });
    await expect(p3).rejects.toBe(error);
    expect(readerCancelSpy).toHaveBeenCalledTimes(1);
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(iterable.locked).toBe(false);
    expect(stream.locked).toBe(false);
  });

  it('should handle concurrent return() and next() without reading during cancellation', async () => {
    let resolveCancel!: () => void;
    const stream = new ReadableStream<string>({
      start(controller) {
        controller.enqueue('a');
        controller.enqueue('b');
      },
      cancel() {
        return new Promise<void>(resolve => {
          resolveCancel = resolve;
        });
      },
    });

    const iterable = new ReadableStreamAsyncIterable(stream);
    const readSpy = vi.spyOn(iterable.reader, 'read');

    const returnPromise = iterable.return('done-val');
    const nextPromise = iterable.next();

    expect(readSpy).not.toHaveBeenCalled();

    resolveCancel();

    await expect(returnPromise).resolves.toEqual({
      done: true,
      value: 'done-val',
    });
    await expect(nextPromise).resolves.toEqual({
      done: true,
      value: undefined,
    });
    expect(iterable.locked).toBe(false);
    expect(stream.locked).toBe(false);
  });

  it('should handle return() called while next() is pending a read', async () => {
    let resolveCancel!: () => void;
    const cancelSpy = vi.fn(
      () =>
        new Promise<void>(resolve => {
          resolveCancel = resolve;
        }),
    );
    const stream = new ReadableStream<string>({
      cancel: cancelSpy,
    });

    const iterable = new ReadableStreamAsyncIterable(stream);
    const nextPromise = iterable.next();
    const returnPromise = iterable.return('cancelled');

    resolveCancel();

    await expect(nextPromise).resolves.toEqual({
      done: true,
      value: undefined,
    });
    await expect(returnPromise).resolves.toEqual({
      done: true,
      value: 'cancelled',
    });
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(iterable.locked).toBe(false);
    expect(stream.locked).toBe(false);
  });
});
