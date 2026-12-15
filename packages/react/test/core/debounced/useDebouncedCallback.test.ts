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

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDebouncedCallback } from '../../../src';

describe('useDebouncedCallback', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('should debounce the callback with default trailing behavior', () => {
    const mockCallback = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedCallback(mockCallback, { delay: 100 }),
    );

    act(() => {
      result.current.run();
    });
    expect(result.current.isPending()).toBe(true);
    expect(mockCallback).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(result.current.isPending()).toBe(false);
    expect(mockCallback).toHaveBeenCalledTimes(1);
  });

  it('should pass arguments to the callback', () => {
    const mockCallback = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedCallback(mockCallback, { delay: 100 }),
    );

    act(() => {
      result.current.run('arg1', 'arg2', 123);
    });

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(mockCallback).toHaveBeenCalledWith('arg1', 'arg2', 123);
  });

  it('should reset the timer on subsequent calls', () => {
    const mockCallback = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedCallback(mockCallback, { delay: 100 }),
    );

    act(() => {
      result.current.run();
    });

    act(() => {
      vi.advanceTimersByTime(50);
    });

    act(() => {
      result.current.run();
    });

    act(() => {
      vi.advanceTimersByTime(50);
    });

    expect(mockCallback).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(50);
    });

    expect(mockCallback).toHaveBeenCalledTimes(1);
  });

  it('should execute immediately with leading option', () => {
    const mockCallback = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedCallback(mockCallback, { delay: 100, leading: true }),
    );

    act(() => {
      result.current.run();
    });

    expect(mockCallback).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(mockCallback).toHaveBeenCalledTimes(1);
  });

  it('should execute on trailing edge when leading is true and called again', () => {
    const mockCallback = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedCallback(mockCallback, {
        delay: 100,
        leading: true,
        trailing: true,
      }),
    );

    act(() => {
      result.current.run();
    });

    expect(mockCallback).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(result.current.isPending()).toBe(false);
    act(() => {
      result.current.run();
    });

    expect(mockCallback).toHaveBeenCalledTimes(2);

    act(() => {
      vi.advanceTimersByTime(50);
    });
    act(() => {
      result.current.run();
    });
    expect(mockCallback).toHaveBeenCalledTimes(2);
  });

  it('should not execute on trailing edge when trailing is false', () => {
    const mockCallback = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedCallback(mockCallback, { delay: 100, trailing: false }),
    );

    act(() => {
      result.current.run();
    });

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(mockCallback).not.toHaveBeenCalled();
  });

  it('should cancel pending execution', () => {
    const mockCallback = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedCallback(mockCallback, { delay: 100 }),
    );

    act(() => {
      result.current.run();
    });

    act(() => {
      vi.advanceTimersByTime(50);
    });

    act(() => {
      result.current.cancel();
    });

    act(() => {
      vi.advanceTimersByTime(50);
    });

    expect(mockCallback).not.toHaveBeenCalled();
  });

  it('should use the latest callback when updated', () => {
    const mockCallback1 = vi.fn();
    const mockCallback2 = vi.fn();

    const { result, rerender } = renderHook(
      ({ callback }) => useDebouncedCallback(callback, { delay: 100 }),
      { initialProps: { callback: mockCallback1 } },
    );

    act(() => {
      result.current.run();
    });

    rerender({ callback: mockCallback2 });

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(mockCallback1).not.toHaveBeenCalled();
    expect(mockCallback2).toHaveBeenCalledTimes(1);
  });

  it('should use the latest delay when updated', () => {
    const mockCallback = vi.fn();

    const { result, rerender } = renderHook(
      ({ delay }) => useDebouncedCallback(mockCallback, { delay }),
      { initialProps: { delay: 200 } },
    );

    act(() => {
      result.current.run();
    });

    rerender({ delay: 100 });

    act(() => {
      result.current.run();
    });

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(mockCallback).toHaveBeenCalledTimes(1);
  });

  it('should use the latest options when updated', () => {
    const mockCallback = vi.fn();

    const { result, rerender } = renderHook(
      ({ options }) =>
        useDebouncedCallback(mockCallback, { delay: 100, ...options }),
      { initialProps: { options: { leading: false } } },
    );

    act(() => {
      result.current.run();
    });

    rerender({ options: { leading: true } });

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(mockCallback).toHaveBeenCalledTimes(1);

    // The burst is over; the new options make the next call a leading one.
    act(() => {
      result.current.run();
    });

    expect(mockCallback).toHaveBeenCalledTimes(2);
  });

  it('should clean up timeout on unmount', () => {
    const mockCallback = vi.fn();
    const { result, unmount } = renderHook(() =>
      useDebouncedCallback(mockCallback, { delay: 100 }),
    );

    act(() => {
      result.current.run();
    });

    unmount();

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(mockCallback).not.toHaveBeenCalled();
  });

  it('should handle multiple rapid calls correctly', () => {
    const mockCallback = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedCallback(mockCallback, { delay: 100 }),
    );

    act(() => {
      result.current.run();
      result.current.run();
      result.current.run();
    });

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(mockCallback).toHaveBeenCalledTimes(1);
  });

  it('should work with zero delay', () => {
    const mockCallback = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedCallback(mockCallback, { delay: 0 }),
    );

    act(() => {
      result.current.run();
    });

    act(() => {
      vi.runOnlyPendingTimers();
    });

    expect(mockCallback).toHaveBeenCalledTimes(1);
  });

  it.each([0, -50])(
    'groups same-tick calls into one burst when leading is true and delay is %d',
    delay => {
      const callback = vi.fn();
      const { result } = renderHook(() =>
        useDebouncedCallback(callback, {
          delay,
          leading: true,
          trailing: true,
        }),
      );

      act(() => {
        result.current.run('first');
        result.current.run('second');
        result.current.run('third');
      });

      expect(callback.mock.calls).toEqual([['first']]);
      expect(result.current.isPending()).toBe(true);

      act(() => {
        vi.advanceTimersByTime(0);
      });

      expect(callback.mock.calls).toEqual([['first'], ['third']]);
      expect(result.current.isPending()).toBe(false);

      act(() => {
        result.current.run('next');
      });

      expect(callback.mock.calls).toEqual([['first'], ['third'], ['next']]);
    },
  );

  it.each([0, -50])(
    'suppresses duplicate leading calls in the same burst when trailing is false and delay is %d',
    delay => {
      const callback = vi.fn();
      const { result } = renderHook(() =>
        useDebouncedCallback(callback, {
          delay,
          leading: true,
          trailing: false,
        }),
      );

      act(() => {
        result.current.run('first');
        result.current.run('second');
        result.current.run('third');
      });

      expect(callback.mock.calls).toEqual([['first']]);
      expect(result.current.isPending()).toBe(false);

      act(() => {
        vi.advanceTimersByTime(0);
      });

      expect(callback.mock.calls).toEqual([['first']]);

      act(() => {
        result.current.run('next');
      });

      expect(callback.mock.calls).toEqual([['first'], ['next']]);
    },
  );

  it('normalizes negative delay to 0 for trailing-only calls', () => {
    const callback = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedCallback(callback, { delay: -100 }),
    );

    act(() => {
      result.current.run('a');
      result.current.run('b');
    });

    expect(callback).not.toHaveBeenCalled();
    expect(result.current.isPending()).toBe(true);

    act(() => {
      vi.advanceTimersByTime(0);
    });

    expect(callback.mock.calls).toEqual([['b']]);
    expect(result.current.isPending()).toBe(false);
  });

  it('keeps the burst window independent of wall-clock jumps', () => {
    vi.setSystemTime(10_000);
    const callback = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedCallback(callback, {
        delay: 100,
        leading: true,
        trailing: false,
      }),
    );

    act(() => {
      result.current.run('first');
    });
    expect(callback.mock.calls).toEqual([['first']]);

    // Wall clock jumps far forward, but only 50ms of the burst timer elapsed.
    vi.setSystemTime(99_999);
    act(() => {
      vi.advanceTimersByTime(50);
      result.current.run('still-in-burst');
    });
    expect(callback.mock.calls).toEqual([['first']]);

    // Wall clock jumps backwards; once the 100ms quiet timer elapses, a new burst starts.
    vi.setSystemTime(1_000);
    act(() => {
      vi.advanceTimersByTime(100);
      result.current.run('second-burst');
    });
    expect(callback.mock.calls).toEqual([['first'], ['second-burst']]);
  });

  it('should execute immediately with leading and not on trailing when trailing is false', () => {
    const mockCallback = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedCallback(mockCallback, {
        delay: 100,
        leading: true,
        trailing: false,
      }),
    );

    act(() => {
      result.current.run();
    });

    expect(mockCallback).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(mockCallback).toHaveBeenCalledTimes(1);
  });

  it('should throw error when both leading and trailing are false', () => {
    const mockCallback = vi.fn();

    expect(() => {
      renderHook(() =>
        useDebouncedCallback(mockCallback, {
          delay: 100,
          leading: false,
          trailing: false,
        }),
      );
    }).toThrow(
      'useDebouncedCallback: at least one of leading or trailing must be true',
    );
  });
  it.each([false, true])(
    'keeps the leading window across explicit cancel and rerender (trailing: %s)',
    trailing => {
      vi.setSystemTime(1000);
      const callback = vi.fn();
      const { result, rerender } = renderHook(() =>
        useDebouncedCallback(callback, { delay: 100, leading: true, trailing }),
      );
      act(() => result.current.run('first'));
      act(() => result.current.cancel());
      rerender();
      act(() => result.current.run('second'));
      expect(callback).toHaveBeenCalledExactlyOnceWith('first');
      expect(result.current.isPending()).toBe(trailing);
      act(() => vi.advanceTimersByTime(100));
      expect(callback).toHaveBeenCalledTimes(trailing ? 2 : 1);
      expect(result.current.isPending()).toBe(false);
    },
  );
});

it.each([true, 'event'] as const)(
  'preserves the public cancel cooldown when used as a callback receiving %s',
  argument => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    const callback = vi.fn();
    const { result, unmount } = renderHook(() =>
      useDebouncedCallback(callback, {
        delay: 100,
        leading: true,
        trailing: false,
      }),
    );
    try {
      const cancelHandler: (value: unknown) => void = result.current.cancel;
      act(() => {
        result.current.run('first');
        cancelHandler(argument === true ? true : new Event('click'));
        result.current.run('second');
      });
      expect(callback).toHaveBeenCalledExactlyOnceWith('first');
    } finally {
      unmount();
      vi.useRealTimers();
    }
  },
);
