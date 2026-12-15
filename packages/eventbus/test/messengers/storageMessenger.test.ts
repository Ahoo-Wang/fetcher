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

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StorageMessenger } from '../../src';

describe('StorageMessenger', () => {
  let storageMock: Storage;
  let messenger: StorageMessenger;
  let receivedMessages: any[] = [];
  let eventHandler: any;

  beforeEach(() => {
    storageMock = {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
      key: vi.fn(),
    } as any;
    let _length = 0;
    Object.defineProperty(storageMock, 'length', {
      get: () => _length,
      set: value => {
        _length = value;
      },
    });

    vi.useFakeTimers();
    vi.spyOn(global, 'setInterval');
    vi.spyOn(global, 'clearInterval');
    vi.spyOn(global, 'addEventListener').mockImplementation(
      (event, handler) => {
        if (event === 'storage') eventHandler = handler;
      },
    );
    vi.spyOn(global, 'removeEventListener');

    messenger = new StorageMessenger({
      channelName: 'test-channel',
      storage: storageMock,
      ttl: 1000,
      cleanupInterval: 500,
    });

    messenger.onmessage = message => receivedMessages.push(message);
  });

  afterEach(() => {
    messenger.close();
    receivedMessages = [];
    vi.restoreAllMocks();
  });

  it('should generate unique keys', () => {
    messenger.postMessage('msg1');
    messenger.postMessage('msg2');

    expect(storageMock.setItem).toHaveBeenCalledTimes(2);
    const calls = (storageMock.setItem as any).mock.calls;
    const key1 = calls[0][0];
    const key2 = calls[1][0];
    expect(key1).not.toBe(key2);
    expect(key1.startsWith('_storage_msg_test-channel_')).toBe(true);
  });

  it('should clean up expired messages', () => {
    (storageMock as any).length = 1;
    (storageMock.key as any).mockReturnValue(
      '_storage_msg_test-channel_1_expired',
    );
    (storageMock.getItem as any).mockReturnValue(
      JSON.stringify({
        data: 'expired',
        timestamp: Date.now() - 2000,
      }),
    );

    vi.advanceTimersByTime(500);

    expect(storageMock.removeItem).toHaveBeenCalledWith(
      '_storage_msg_test-channel_1_expired',
    );
  });

  it('should close and clean up resources', () => {
    messenger.close();

    expect(global.clearInterval).toHaveBeenCalled();
    expect(global.removeEventListener).toHaveBeenCalledWith(
      'storage',
      expect.any(Function),
    );
  });

  it('should handle storage events correctly', () => {
    const testMessage = 'test';

    // Valid event
    const validEvent = {
      storageArea: storageMock,
      key: '_storage_msg_test-channel_123_abc',
      newValue: JSON.stringify({ data: testMessage, timestamp: Date.now() }),
    };
    eventHandler(validEvent);
    expect(receivedMessages).toContain(testMessage);

    // Invalid storageArea
    const invalidStorageEvent = {
      storageArea: { getItem: vi.fn() },
      key: '_storage_msg_test-channel_123_abc',
      newValue: JSON.stringify({ data: 'invalid', timestamp: Date.now() }),
    };
    eventHandler(invalidStorageEvent);
    expect(receivedMessages).toHaveLength(1); // No new message

    // Key not starting with prefix
    const invalidKeyEvent = {
      storageArea: storageMock,
      key: 'other_key',
      newValue: JSON.stringify({ data: 'invalid', timestamp: Date.now() }),
    };
    eventHandler(invalidKeyEvent);
    expect(receivedMessages).toHaveLength(1);

    // No newValue
    const noNewValueEvent = {
      storageArea: storageMock,
      key: '_storage_msg_test-channel_123_abc',
      newValue: null,
    };
    eventHandler(noNewValueEvent);
    expect(receivedMessages).toHaveLength(1);
  });

  it('should handle invalid JSON in storage event', () => {
    const consoleWarnSpy = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => {});

    const invalidJsonEvent = {
      storageArea: storageMock,
      key: '_storage_msg_test-channel_123_abc',
      newValue: 'invalid json',
    };
    eventHandler(invalidJsonEvent);

    expect(consoleWarnSpy).toHaveBeenCalledWith(
      'Failed to parse storage message:',
      expect.any(SyntaxError),
    );
    consoleWarnSpy.mockRestore();
  });

  it('should handle invalid data in cleanup', () => {
    (storageMock as any).length = 1;
    (storageMock.key as any).mockReturnValue(
      '_storage_msg_test-channel_1_invalid',
    );
    (storageMock.getItem as any).mockReturnValue('invalid json');

    vi.advanceTimersByTime(500);

    expect(storageMock.removeItem).toHaveBeenCalledWith(
      '_storage_msg_test-channel_1_invalid',
    );
  });

  it('should remove empty or non-finite timestamp dirty keys in cleanup', () => {
    const entries: [string, string | null][] = [
      ['_storage_msg_test-channel_1_empty', ''],
      ['_storage_msg_test-channel_2_null', 'null'],
      ['_storage_msg_test-channel_3_missing', JSON.stringify({ data: 'x' })],
      [
        '_storage_msg_test-channel_4_stringts',
        JSON.stringify({ data: 'x', timestamp: 'not-a-number' }),
      ],
      [
        '_storage_msg_test-channel_5_fresh',
        JSON.stringify({ data: 'ok', timestamp: Date.now() }),
      ],
    ];
    (storageMock as any).length = entries.length;
    (storageMock.key as any).mockImplementation(
      (i: number) => entries[i]?.[0] ?? null,
    );
    (storageMock.getItem as any).mockImplementation(
      (k: string) => entries.find(([key]) => key === k)?.[1] ?? null,
    );

    vi.advanceTimersByTime(500);

    expect(storageMock.removeItem).toHaveBeenCalledWith(
      '_storage_msg_test-channel_1_empty',
    );
    expect(storageMock.removeItem).toHaveBeenCalledWith(
      '_storage_msg_test-channel_2_null',
    );
    expect(storageMock.removeItem).toHaveBeenCalledWith(
      '_storage_msg_test-channel_3_missing',
    );
    expect(storageMock.removeItem).toHaveBeenCalledWith(
      '_storage_msg_test-channel_4_stringts',
    );
    expect(storageMock.removeItem).not.toHaveBeenCalledWith(
      '_storage_msg_test-channel_5_fresh',
    );
  });

  it('should not catch synchronous errors thrown by messageHandler as JSON parse errors', () => {
    const consoleWarnSpy = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => {});
    const handlerError = new Error('listener boom');
    messenger.onmessage = () => {
      throw handlerError;
    };

    const validEvent = {
      storageArea: storageMock,
      key: '_storage_msg_test-channel_123_abc',
      newValue: JSON.stringify({ data: 'payload', timestamp: Date.now() }),
    };

    expect(() => eventHandler(validEvent)).toThrow(handlerError);
    expect(consoleWarnSpy).not.toHaveBeenCalled();
    consoleWarnSpy.mockRestore();
  });

  it('should ignore postMessage and release messageHandler after close, including timer ID 0', () => {
    messenger.cleanupTimer = 0;
    messenger.close();

    expect(global.clearInterval).toHaveBeenCalledWith(0);
    expect(messenger.cleanupTimer).toBeUndefined();
    expect(messenger.messageHandler).toBeUndefined();

    (storageMock.setItem as any).mockClear();
    messenger.postMessage('after-close');
    expect(storageMock.setItem).not.toHaveBeenCalled();
    expect(messenger.pendingTimeouts.size).toBe(0);

    // Calling close again should be a no-op
    (global.clearInterval as any).mockClear();
    messenger.close();
    expect(global.clearInterval).not.toHaveBeenCalled();
  });

  it('should use custom options.storage even when global localStorage is unavailable', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      globalThis,
      'localStorage',
    );
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Access denied', 'SecurityError');
      },
    });
    let customMessenger: StorageMessenger | undefined;
    try {
      customMessenger = new StorageMessenger({
        channelName: 'custom-storage-channel',
        storage: storageMock,
      });
      expect(customMessenger.storage).toBe(storageMock);
      expect(
        () => new StorageMessenger({ channelName: 'no-storage-channel' }),
      ).toThrow();
    } finally {
      customMessenger?.close();
      if (originalDescriptor) {
        Object.defineProperty(globalThis, 'localStorage', originalDescriptor);
      } else {
        delete (globalThis as Record<string, unknown>).localStorage;
      }
    }
  });
});
