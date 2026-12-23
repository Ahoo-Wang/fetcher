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

import { act, renderHook } from '@testing-library/react';
import { Fetcher } from '@ahoo-wang/fetcher';
import { useDebouncedFetcherQuery } from '../../../src';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const fetcher = new Fetcher({ baseURL: 'https://query.test' });

function respondWithUrlAndEcho() {
  fetchMock.mockImplementation(async (url, init) =>
    Response.json({
      url: String(url),
      echo: JSON.parse(String(init?.body)),
    }),
  );
}

describe('useDebouncedFetcherQuery url changes', () => {
  it('debounces rapid url changes with an unchanged query and sends only the last url', async () => {
    respondWithUrlAndEcho();
    const query = { id: 1 };
    const { result, rerender } = renderHook(
      ({ url }) =>
        useDebouncedFetcherQuery<
          { id: number },
          { url: string; echo: { id: number } }
        >({
          fetcher,
          url,
          query,
          debounce: { delay: 100 },
        }),
      { initialProps: { url: '/tenants/1/search' } },
    );

    await act(async () => {});
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.result).toEqual({
      url: 'https://query.test/tenants/1/search',
      echo: { id: 1 },
    });

    rerender({ url: '/tenants/2/search' });
    act(() => vi.advanceTimersByTime(50));
    rerender({ url: '/tenants/3/search' });
    expect(result.current.pending).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.pending).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe(
      'https://query.test/tenants/3/search',
    );
    expect(result.current.result).toEqual({
      url: 'https://query.test/tenants/3/search',
      echo: { id: 1 },
    });
  });

  it('coalesces interleaved url and query changes atomically into one request', async () => {
    respondWithUrlAndEcho();
    const { result, rerender } = renderHook(
      ({ url, query }) =>
        useDebouncedFetcherQuery<
          { keyword: string },
          { url: string; echo: { keyword: string } }
        >({
          fetcher,
          url,
          query,
          debounce: { delay: 100 },
        }),
      {
        initialProps: {
          url: '/tenants/1/search',
          query: { keyword: 'a' },
        },
      },
    );

    await act(async () => {});
    expect(fetchMock).toHaveBeenCalledTimes(1);

    rerender({ url: '/tenants/2/search', query: { keyword: 'a' } });
    act(() => vi.advanceTimersByTime(60));
    rerender({ url: '/tenants/2/search', query: { keyword: 'b' } });
    expect(result.current.pending).toBe(true);

    // At +60ms from second change (120ms from first), nothing should fire yet.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(40);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.pending).toBe(false);
    expect(result.current.result).toEqual({
      url: 'https://query.test/tenants/2/search',
      echo: { keyword: 'b' },
    });
  });

  it('cancels a pending url change when url reverts before the delay', async () => {
    respondWithUrlAndEcho();
    const { result, rerender } = renderHook(
      ({ url }) =>
        useDebouncedFetcherQuery<
          { id: number },
          { url: string; echo: { id: number } }
        >({
          fetcher,
          url,
          query: { id: 1 },
          debounce: { delay: 100 },
        }),
      { initialProps: { url: '/tenants/1/search' } },
    );

    await act(async () => {});
    expect(fetchMock).toHaveBeenCalledTimes(1);

    rerender({ url: '/tenants/2/search' });
    expect(result.current.pending).toBe(true);
    rerender({ url: '/tenants/1/search' });
    expect(result.current.pending).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('applies a pending url change immediately on flush', async () => {
    respondWithUrlAndEcho();
    const { result, rerender } = renderHook(
      ({ url }) =>
        useDebouncedFetcherQuery<
          { id: number },
          { url: string; echo: { id: number } }
        >({
          fetcher,
          url,
          query: { id: 1 },
          debounce: { delay: 100 },
        }),
      { initialProps: { url: '/tenants/1/search' } },
    );

    await act(async () => {});
    rerender({ url: '/tenants/2/search' });
    expect(result.current.pending).toBe(true);

    await act(async () => {
      result.current.flush();
    });
    expect(result.current.pending).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.result).toEqual({
      url: 'https://query.test/tenants/2/search',
      echo: { id: 1 },
    });
  });

  it('aborts an in-flight request when a debounced url change fires and ignores stale responses', async () => {
    const requests: {
      url: string;
      signal: AbortSignal;
      resolve: (response: Response) => void;
    }[] = [];
    const onSuccess = vi.fn();
    const onAbort = vi.fn();

    fetchMock.mockImplementation(
      (url, init) =>
        new Promise<Response>(resolve => {
          requests.push({
            url: String(url),
            signal: init!.signal!,
            resolve,
          });
        }),
    );

    const { result, rerender } = renderHook(
      ({ url }) =>
        useDebouncedFetcherQuery<{ id: number }, { tenant: string }>({
          fetcher,
          url,
          query: { id: 1 },
          debounce: { delay: 100 },
          onSuccess,
          onAbort,
        }),
      { initialProps: { url: '/tenants/1/search' } },
    );

    await act(async () => {});
    expect(requests).toHaveLength(1);

    rerender({ url: '/tenants/2/search' });
    rerender({ url: '/tenants/3/search' });
    expect(requests[0].signal.aborted).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(requests).toHaveLength(2);
    expect(requests[0].signal.aborted).toBe(true);
    expect(requests[1].url).toBe('https://query.test/tenants/3/search');
    expect(onAbort).toHaveBeenCalledTimes(1);

    await act(async () => {
      requests[0].resolve(Response.json({ tenant: 'stale-1' }));
    });
    expect(result.current.result).toBeUndefined();
    expect(onSuccess).not.toHaveBeenCalled();

    await act(async () => {
      requests[1].resolve(Response.json({ tenant: '3' }));
    });
    expect(result.current.status).toBe('success');
    expect(result.current.result).toEqual({ tenant: '3' });
    expect(onSuccess).toHaveBeenCalledExactlyOnceWith({ tenant: '3' });
  });

  it('does not auto-execute when url changes with autoExecute false', async () => {
    respondWithUrlAndEcho();
    const { result, rerender } = renderHook(
      ({ url }) =>
        useDebouncedFetcherQuery<
          { id: number },
          { url: string; echo: { id: number } }
        >({
          fetcher,
          url,
          query: { id: 1 },
          autoExecute: false,
          debounce: { delay: 100 },
        }),
      { initialProps: { url: '/tenants/1/search' } },
    );

    await act(async () => {});
    rerender({ url: '/tenants/2/search' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.status).toBe('idle');

    await act(async () => {
      await result.current.execute();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.result).toEqual({
      url: 'https://query.test/tenants/2/search',
      echo: { id: 1 },
    });
  });

  it('does not execute when url changes while query is undefined', async () => {
    respondWithUrlAndEcho();
    const { result, rerender } = renderHook(
      ({ url }) =>
        useDebouncedFetcherQuery<{ id: number }, unknown>({
          fetcher,
          url,
          query: undefined,
          debounce: { delay: 100 },
        }),
      { initialProps: { url: '/tenants/1/search' } },
    );

    await act(async () => {});
    rerender({ url: '/tenants/2/search' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.status).toBe('idle');
    expect(result.current.pending).toBe(false);
  });

  it('does not re-execute when rerendered with the same url and query', async () => {
    respondWithUrlAndEcho();
    const options = {
      fetcher,
      url: '/tenants/1/search',
      query: { id: 1 },
      debounce: { delay: 100 },
    };
    const { result, rerender } = renderHook(() =>
      useDebouncedFetcherQuery<
        { id: number },
        { url: string; echo: { id: number } }
      >(options),
    );

    await act(async () => {});
    expect(fetchMock).toHaveBeenCalledTimes(1);

    rerender();
    expect(result.current.pending).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('useDebouncedFetcherQuery gated by autoExecute', () => {
  it('sends neither the query nor the url the gate was closed for', async () => {
    respondWithUrlAndEcho();
    const { result, rerender } = renderHook(
      ({ tenant, keyword }: { tenant?: number; keyword: string }) =>
        useDebouncedFetcherQuery<
          { keyword: string },
          { url: string; echo: { keyword: string } }
        >({
          fetcher,
          url: `/tenants/${tenant}/search`,
          query: { keyword },
          autoExecute: tenant !== undefined && keyword.length >= 2,
          debounce: { delay: 100 },
        }),
      { initialProps: { keyword: '' } as { tenant?: number; keyword: string } },
    );

    rerender({ tenant: 7, keyword: 'a' });
    rerender({ tenant: 7, keyword: 'ab' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(99);
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ status: 'idle', pending: true });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.result).toEqual({
      url: 'https://query.test/tenants/7/search',
      echo: { keyword: 'ab' },
    });
  });
});
