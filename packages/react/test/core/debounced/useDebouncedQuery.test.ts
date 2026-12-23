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

import { startTransition, useEffect, useState } from 'react';
import { act, renderHook } from '@testing-library/react';
import { useDebouncedQuery, useDebouncedValue } from '../../../src';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useDebouncedValue', () => {
  it('follows the value once it stops changing', () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebouncedValue(value, { delay: 100 }),
      { initialProps: { value: 'a' } },
    );
    expect(result.current).toMatchObject({ value: 'a', pending: false });
    rerender({ value: 'b' });
    act(() => vi.advanceTimersByTime(50));
    rerender({ value: 'c' });
    expect(result.current).toMatchObject({ value: 'a', pending: true });
    act(() => vi.advanceTimersByTime(99));
    expect(result.current.value).toBe('a');
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toMatchObject({ value: 'c', pending: false });
  });

  it('ignores a change back to the current value', () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebouncedValue(value, { delay: 100 }),
      { initialProps: { value: { a: 1 } } },
    );
    const first = result.current.value;
    rerender({ value: { a: 2 } });
    rerender({ value: { a: 1 } });
    expect(result.current.pending).toBe(false);
    act(() => vi.advanceTimersByTime(100));
    expect(result.current.value).toBe(first);
  });

  it('applies the latest value at once on flush', () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebouncedValue(value, { delay: 100 }),
      { initialProps: { value: 'a' } },
    );
    rerender({ value: 'b' });
    act(() => result.current.flush());
    expect(result.current).toMatchObject({ value: 'b', pending: false });
  });

  it('applies the first change of a burst at once with leading', () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebouncedValue(value, { delay: 100, leading: true }),
      { initialProps: { value: 'a' } },
    );
    rerender({ value: 'b' });
    expect(result.current.value).toBe('b');
    rerender({ value: 'c' });
    expect(result.current.value).toBe('b');
    act(() => vi.advanceTimersByTime(100));
    expect(result.current.value).toBe('c');
  });

  it('does not leave pending stuck at true with leading: true and trailing: false', () => {
    vi.setSystemTime(0);
    const { result, rerender } = renderHook(
      ({ value }) =>
        useDebouncedValue(value, {
          delay: 100,
          leading: true,
          trailing: false,
        }),
      { initialProps: { value: 'a' } },
    );
    expect(result.current).toMatchObject({ value: 'a', pending: false });

    rerender({ value: 'b' });
    expect(result.current).toMatchObject({ value: 'b', pending: false });

    act(() => vi.advanceTimersByTime(50));
    rerender({ value: 'c' });
    expect(result.current).toMatchObject({ value: 'b', pending: false });

    act(() => vi.advanceTimersByTime(100));
    expect(result.current).toMatchObject({ value: 'b', pending: false });

    // A change after the quiet period starts a new leading burst.
    rerender({ value: 'd' });
    expect(result.current).toMatchObject({ value: 'd', pending: false });
  });

  it('cancels a scheduled trailing update if trailing switches to false', () => {
    const { result, rerender } = renderHook(
      ({ value, trailing }: { value: string; trailing: boolean }) =>
        useDebouncedValue(value, {
          delay: 100,
          leading: !trailing,
          trailing,
        }),
      { initialProps: { value: 'a', trailing: true } },
    );
    rerender({ value: 'b', trailing: true });
    expect(result.current).toMatchObject({ value: 'a', pending: true });

    rerender({ value: 'b', trailing: false });
    expect(result.current).toMatchObject({ value: 'a', pending: false });

    act(() => vi.advanceTimersByTime(100));
    expect(result.current).toMatchObject({ value: 'a', pending: false });
  });
});

describe('useDebouncedQuery', () => {
  it('executes the first query at once and later ones after the delay', async () => {
    const execute = vi.fn(async (query: { keyword: string }) => query.keyword);
    const { result, rerender } = renderHook(
      ({ query }) =>
        useDebouncedQuery({ query, execute, debounce: { delay: 100 } }),
      { initialProps: { query: { keyword: 'a' } } },
    );
    await act(async () => {});
    expect(execute).toHaveBeenCalledTimes(1);
    expect(result.current.result).toBe('a');

    rerender({ query: { keyword: 'ab' } });
    rerender({ query: { keyword: 'abc' } });
    expect(result.current.pending).toBe(true);
    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    expect(execute).toHaveBeenCalledTimes(2);
    expect(execute).toHaveBeenLastCalledWith(
      { keyword: 'abc' },
      expect.any(AbortController),
    );
    expect(result.current).toMatchObject({ result: 'abc', pending: false });
  });

  it('sends the waiting query at once on flush', async () => {
    const execute = vi.fn(async (query: { keyword: string }) => query.keyword);
    const { result, rerender } = renderHook(
      ({ query }) =>
        useDebouncedQuery({ query, execute, debounce: { delay: 100 } }),
      { initialProps: { query: { keyword: 'a' } } },
    );
    await act(async () => {});
    rerender({ query: { keyword: 'b' } });
    await act(async () => {
      result.current.flush();
    });
    expect(result.current.result).toBe('b');
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('cancels the waiting query on unmount', async () => {
    const execute = vi.fn(async () => 'ok');
    const { rerender, unmount } = renderHook(
      ({ query }) =>
        useDebouncedQuery({ query, execute, debounce: { delay: 100 } }),
      { initialProps: { query: 'a' } },
    );
    await act(async () => {});
    rerender({ query: 'b' });
    unmount();
    vi.advanceTimersByTime(100);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('aborts an in-flight query when the debounced query becomes undefined', async () => {
    let controller!: AbortController;
    let resolve!: (value: string) => void;
    const onSuccess = vi.fn();
    const execute = vi.fn(
      (_query: string, abortController: AbortController) => {
        controller = abortController;
        return new Promise<string>(res => {
          resolve = res;
        });
      },
    );

    const { result, rerender } = renderHook(
      ({ query }: { query: string | undefined }) =>
        useDebouncedQuery({
          query,
          execute,
          debounce: { delay: 100 },
          onSuccess,
        }),
      { initialProps: { query: 'a' as string | undefined } },
    );
    await act(async () => {});
    expect(result.current.loading).toBe(true);

    rerender({ query: undefined });
    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    expect(controller.signal.aborted).toBe(true);
    expect(result.current.status).toBe('idle');

    await act(async () => {
      resolve('late');
    });
    expect(result.current.result).toBeUndefined();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});

describe('flush', () => {
  it('applies an update made next to it when called in a transition', () => {
    const { result } = renderHook(() => {
      const [text, setText] = useState('old');
      return { ...useDebouncedValue(text, { delay: 1000 }), setText };
    });
    act(() => {
      result.current.setText('new');
      startTransition(() => result.current.flush());
    });
    expect(result.current).toMatchObject({ value: 'new', pending: false });
  });

  it('renders nothing when no change is waiting', () => {
    let renders = 0;
    const { result } = renderHook(() => {
      renders++;
      return useDebouncedValue({ a: NaN }, { delay: 100 });
    });
    const before = renders;
    act(() => result.current.flush());
    expect(renders).toBe(before);
  });
});

describe('useDebouncedQuery gated by autoExecute', () => {
  it.each([null, NaN, 0, ''])('stays closed for %s, like useQuery', gate => {
    // What `user && user.canSearch` gives in JavaScript.
    const execute = vi.fn(async (query: string) => query);
    const { result } = renderHook(() =>
      useDebouncedQuery({
        query: 'a',
        autoExecute: gate as unknown as boolean,
        execute,
        debounce: { delay: 100 },
      }),
    );
    expect(execute).not.toHaveBeenCalled();
    expect(result.current.status).toBe('idle');
  });

  const delay = 100;
  function gated(
    initialProps: { query: string; autoExecute?: boolean },
    debounce: { delay: number; leading?: boolean; trailing?: boolean } = {
      delay,
    },
  ) {
    const execute = vi.fn(async (query: string) => query);
    const hook = renderHook(
      (props: { query: string; autoExecute?: boolean }) =>
        useDebouncedQuery({ ...props, execute, debounce }),
      { initialProps },
    );
    const executed = () => execute.mock.calls.map(([query]) => query);
    const wait = (ms: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });
    return { ...hook, executed, wait };
  }

  it('never executes the query the gate was closed for', async () => {
    // The usual minimum length: the gate opens with the query it allows.
    const { result, rerender, executed, wait } = gated({
      query: '',
      autoExecute: false,
    });
    rerender({ query: 'a', autoExecute: false });
    rerender({ query: 'ab', autoExecute: true });
    await wait(delay - 1);
    expect(executed()).toEqual([]);
    expect(result.current).toMatchObject({ status: 'idle', pending: true });

    await wait(1);
    expect(executed()).toEqual(['ab']);
    expect(result.current).toMatchObject({ result: 'ab', pending: false });
  });

  it('applies the gate with the waiting query on flush', async () => {
    const { result, rerender, executed } = gated({
      query: '',
      autoExecute: false,
    });
    rerender({ query: 'ab', autoExecute: true });
    await act(async () => result.current.flush());
    expect(executed()).toEqual(['ab']);
  });

  it('does not execute a query that closed the gate', async () => {
    const { rerender, executed, wait } = gated({
      query: 'ab',
      autoExecute: true,
    });
    await wait(0);
    rerender({ query: 'a', autoExecute: false });
    await wait(delay);
    expect(executed()).toEqual(['ab']);
  });

  it('drops a change that returns to the applied query and gate', async () => {
    const { rerender, executed, wait } = gated({
      query: 'ab',
      autoExecute: true,
    });
    await wait(0);
    rerender({ query: 'a', autoExecute: false });
    await wait(delay / 2);
    rerender({ query: 'ab', autoExecute: true });
    await wait(delay);
    expect(executed()).toEqual(['ab']);
  });

  it('executes at once when only the gate opens', async () => {
    const { result, rerender, executed, wait } = gated({
      query: 'ab',
      autoExecute: false,
    });
    await wait(delay);
    expect(executed()).toEqual([]);
    rerender({ query: 'ab', autoExecute: true });
    await wait(0);
    expect(executed()).toEqual(['ab']);
    expect(result.current.pending).toBe(false);
  });

  it.each([true, false])(
    'opens the gate with the first query of a leading burst (trailing: %s)',
    async trailing => {
      const { rerender, executed, wait } = gated(
        { query: '', autoExecute: false },
        { delay, leading: true, trailing },
      );
      rerender({ query: 'ab', autoExecute: true });
      await wait(0);
      expect(executed()).toEqual(['ab']);
      await wait(delay);
      expect(executed()).toEqual(['ab']);
    },
  );

  describe('when the input changes again as a change is applied', () => {
    type Search = { keyword: string; page: number };
    /** A search box: the gate is a minimum length, a new keyword restarts the pages. */
    function search(
      debounce: { delay: number; leading?: boolean; trailing?: boolean },
      resetPage = false,
    ) {
      const execute = vi.fn(async (query: Search) => query);
      const { result } = renderHook(() => {
        const [keyword, setKeyword] = useState('abc');
        const [page, setPage] = useState(1);
        useEffect(() => {
          if (resetPage) setPage(1);
        }, [keyword]);
        const state = useDebouncedQuery({
          query: { keyword, page },
          autoExecute: keyword.length >= 2,
          execute,
          debounce,
        });
        return { ...state, setKeyword, setPage };
      });
      const wait = (ms: number) =>
        act(async () => {
          await vi.advanceTimersByTimeAsync(ms);
        });
      const executed = () =>
        execute.mock.calls.map(([query]) => `${query.keyword}#${query.page}`);
      return { result, wait, executed };
    }

    it('keeps the gate of the flushed query closed', async () => {
      const { result, wait, executed } = search({ delay });
      await act(async () => result.current.setPage(2));
      await wait(delay);
      await act(async () => result.current.setKeyword('x'));
      // Enter restarts the pages and applies the waiting query.
      await act(async () => {
        result.current.setPage(1);
        result.current.flush();
      });
      await wait(delay);
      expect(executed()).toEqual(['abc#1', 'abc#2']);
    });

    it('keeps the gate of the flushed query open', async () => {
      const { result, wait, executed } = search({ delay });
      await act(async () => result.current.setKeyword('x'));
      await act(async () => result.current.setPage(2));
      await wait(delay);
      await act(async () => result.current.setKeyword('xyz'));
      await act(async () => {
        result.current.setPage(1);
        result.current.flush();
      });
      expect(executed()).toEqual(['abc#1', 'xyz#2']);
      await wait(delay);
      expect(executed()).toEqual(['abc#1', 'xyz#2', 'xyz#1']);
    });

    it('does not lend the gate of the next query to the flushed one', async () => {
      const { result, wait, executed } = search({ delay });
      await act(async () => result.current.setKeyword('x'));
      await act(async () => {
        result.current.setKeyword('xyz');
        result.current.flush();
      });
      expect(executed()).toEqual(['abc#1']);
      await wait(delay);
      expect(executed()).toEqual(['abc#1', 'xyz#1']);
    });

    it.each([
      [true, ['abc#1', 'xyz#2', 'xyz#1']],
      [false, ['abc#1', 'xyz#2']],
    ])(
      'executes the leading query though an effect changes the page (trailing: %s)',
      async (trailing, expected) => {
        const { result, wait, executed } = search(
          { delay, leading: true, trailing },
          true,
        );
        await act(async () => result.current.setKeyword('x'));
        await wait(delay);
        await act(async () => result.current.setPage(2));
        await wait(delay);
        await act(async () => result.current.setKeyword('xyz'));
        expect(executed()).toEqual(['abc#1', 'xyz#2']);
        await wait(delay);
        expect(executed()).toEqual(expected);
      },
    );

    it.each([true, false])(
      'does not execute the leading query that closes the gate (trailing: %s)',
      async trailing => {
        const { result, wait, executed } = search(
          { delay, leading: true, trailing },
          true,
        );
        await act(async () => result.current.setPage(2));
        await wait(delay);
        await act(async () => result.current.setKeyword('x'));
        await wait(delay);
        expect(executed()).toEqual(['abc#1', 'abc#2']);
      },
    );
  });
});
