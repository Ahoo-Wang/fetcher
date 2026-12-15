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

import { afterEach, describe, it, expect, vi } from 'vitest';

describe('readableStreams', () => {
  const originalAsyncIteratorDescriptor = Object.getOwnPropertyDescriptor(
    ReadableStream.prototype,
    Symbol.asyncIterator,
  );

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalAsyncIteratorDescriptor) {
      Object.defineProperty(
        ReadableStream.prototype,
        Symbol.asyncIterator,
        originalAsyncIteratorDescriptor,
      );
    } else {
      Reflect.deleteProperty(ReadableStream.prototype, Symbol.asyncIterator);
    }
    vi.resetModules();
  });
  it('should export isReadableStreamAsyncIterableSupported as boolean', async () => {
    // @ts-expect-error - TypeScript complains about deleting non-optional properties
    delete ReadableStream.prototype[Symbol.asyncIterator];

    // 清除模块缓存并重新导入
    vi.resetModules();
    const module = await import('../src/readableStreams');
    const { isReadableStreamAsyncIterableSupported } = module;

    expect(typeof isReadableStreamAsyncIterableSupported).toBe('boolean');
    expect(isReadableStreamAsyncIterableSupported).toBe(false);
  });

  it('should add [Symbol.asyncIterator] to ReadableStream when not implemented', async () => {
    // @ts-expect-error - TypeScript complains about deleting non-optional properties
    delete ReadableStream.prototype[Symbol.asyncIterator];

    // 清除模块缓存并重新导入
    vi.resetModules();
    await import('../src/readableStreams');

    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue('test1');
        controller.enqueue('test2');
        controller.close();
      },
    });

    // 验证 [Symbol.asyncIterator] 已被添加
    expect(typeof stream[Symbol.asyncIterator]).toBe('function');
  });

  it('should be able to iterate over stream when polyfill is added', async () => {
    // @ts-expect-error - TypeScript complains about deleting non-optional properties
    delete ReadableStream.prototype[Symbol.asyncIterator];

    // 清除模块缓存并重新导入
    vi.resetModules();
    await import('../src/readableStreams');

    const testData = ['chunk1', 'chunk2', 'chunk3'];
    const stream = new ReadableStream({
      start(controller) {
        testData.forEach(chunk => controller.enqueue(chunk));
        controller.close();
      },
    });

    const results: string[] = [];
    for await (const chunk of stream) {
      results.push(chunk);
    }

    expect(results).toEqual(testData);
  });

  it('should not override [Symbol.asyncIterator] when already implemented', async () => {
    // 创建一个自定义的 [Symbol.asyncIterator] 实现
    const customSymbol = Symbol('customAsyncIterator');
    // @ts-expect-error - TypeScript complains about deleting non-optional properties
    ReadableStream.prototype[Symbol.asyncIterator] = function () {
      return {
        [customSymbol]: true,
        next: () => Promise.resolve({ done: true, value: undefined }),
      };
    };

    // 清除模块缓存并重新导入
    vi.resetModules();
    await import('../src/readableStreams');

    const stream = new ReadableStream();
    const iterator = stream[Symbol.asyncIterator]();

    // 验证原始实现没有被覆盖
    expect((iterator as any)[customSymbol]).toBe(true);
  });

  describe('polyfill preventCancel', () => {
    function twoValueStream() {
      const source = { cancelled: 0 };
      const stream = new ReadableStream<string>({
        start(controller) {
          controller.enqueue('first');
          controller.enqueue('second');
        },
        cancel() {
          source.cancelled++;
        },
      });
      return { source, stream };
    }

    async function withPolyfill(run: () => Promise<void>) {
      const descriptor = Object.getOwnPropertyDescriptor(
        ReadableStream.prototype,
        Symbol.asyncIterator,
      );
      Reflect.deleteProperty(ReadableStream.prototype, Symbol.asyncIterator);
      try {
        vi.resetModules();
        const module = await import('../src/readableStreams');
        expect(module.isReadableStreamAsyncIterableSupported).toBe(false);
        await run();
      } finally {
        if (descriptor) {
          Object.defineProperty(
            ReadableStream.prototype,
            Symbol.asyncIterator,
            descriptor,
          );
        } else {
          Reflect.deleteProperty(
            ReadableStream.prototype,
            Symbol.asyncIterator,
          );
        }
      }
    }

    it('keeps the stream readable when return() ends it early', async () => {
      await withPolyfill(async () => {
        const { source, stream } = twoValueStream();
        const iterator = stream[Symbol.asyncIterator]({ preventCancel: true });
        expect(await iterator.next()).toEqual({ done: false, value: 'first' });
        await iterator.return?.();
        expect(source.cancelled).toBe(0);
        expect(stream.locked).toBe(false);
        const reader = stream.getReader();
        expect(await reader.read()).toEqual({ done: false, value: 'second' });
        reader.releaseLock();
      });
    });

    it('keeps the stream readable when a for-await loop breaks', async () => {
      await withPolyfill(async () => {
        const { source, stream } = twoValueStream();
        const values: string[] = [];
        for await (const value of {
          [Symbol.asyncIterator]: () =>
            stream[Symbol.asyncIterator]({ preventCancel: true }),
        }) {
          values.push(value);
          break;
        }
        expect(values).toEqual(['first']);
        expect(source.cancelled).toBe(0);
        const reader = stream.getReader();
        expect(await reader.read()).toEqual({ done: false, value: 'second' });
        reader.releaseLock();
      });
    });

    it.each([[undefined], [{}], [{ preventCancel: false }]])(
      'cancels the stream when return() ends it early with options %j',
      async options => {
        await withPolyfill(async () => {
          const { source, stream } = twoValueStream();
          const iterator = stream[Symbol.asyncIterator](options);
          await iterator.next();
          await iterator.return?.();
          expect(source.cancelled).toBe(1);
          expect(stream.locked).toBe(false);
          const reader = stream.getReader();
          expect(await reader.read()).toEqual({
            done: true,
            value: undefined,
          });
          reader.releaseLock();
        });
      },
    );
  });

  // BUG: when the runtime has no ReadableStream global at all (legacy SSR /
  // non-stream environments), `isReadableStreamAsyncIterableSupported` is
  // false, so the polyfill branch is entered and references the non-existent
  // `ReadableStream` global — the module import itself throws ReferenceError.
  it('should not throw on import when ReadableStream is unavailable in the environment', async () => {
    vi.stubGlobal('ReadableStream', undefined);
    vi.resetModules();

    await expect(import('../src/readableStreams')).resolves.toBeDefined();

    const module = await import('../src/readableStreams');
    expect(module.isReadableStreamAsyncIterableSupported).toBe(false);
  });
});
