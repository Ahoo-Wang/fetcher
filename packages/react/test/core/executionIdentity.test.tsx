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

import {
  Activity,
  memo,
  StrictMode,
  useEffect,
  useLayoutEffect,
  type ReactNode,
} from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import {
  ExchangeError,
  Fetcher,
  FetchTimeoutError,
  HttpStatusValidationError,
  type FetchRequest,
} from '@ahoo-wang/fetcher';
import {
  createExecuteApiHooks,
  useExecutePromise,
  useFetcher,
  type UseExecutePromiseReturn,
} from '../../src';

const never = () => new Promise<string>(() => {});

describe('re-entering execute from a cancellation keeps every execution cancelable (#2006)', () => {
  function useReentrant(reenter: { current: boolean }) {
    const controllers: AbortController[] = [];
    let hook!: UseExecutePromiseReturn<string>;
    const view = renderHook(() => {
      hook = useExecutePromise<string>({
        onAbort: () => {
          if (!reenter.current) return;
          reenter.current = false;
          void hook.execute(controller => {
            controllers.push(controller);
            return never();
          });
        },
      });
      return hook;
    });
    const start = () =>
      act(() => {
        void view.result.current.execute(controller => {
          controllers.push(controller);
          return never();
        });
      });
    return { ...view, controllers, start };
  }

  it.each(['unmount', 'abort', 'reset'] as const)(
    'cancels all of them on %s',
    how => {
      const { controllers, start, result, unmount } = useReentrant({
        current: true,
      });
      start();
      start();
      expect(controllers.length).toBeGreaterThanOrEqual(2);
      expect(result.current.status).toBe('loading');
      if (how === 'unmount') unmount();
      else act(() => result.current[how]());
      expect(controllers.map(c => c.signal.aborted)).toEqual(
        controllers.map(() => true),
      );
      if (how !== 'unmount') expect(result.current.status).toBe('idle');
    },
  );

  it('a later execute cancels the re-entered one', () => {
    const { controllers, start, unmount } = useReentrant({ current: true });
    start();
    start();
    const reentered = controllers[controllers.length - 1];
    start();
    expect(reentered.signal.aborted).toBe(true);
    expect(controllers.filter(c => !c.signal.aborted)).toHaveLength(1);
    unmount();
  });

  it('re-entering from an abort listener of the signal fires onAbort once', async () => {
    const controllers: AbortController[] = [];
    const onAbort = vi.fn();
    let reenter = true;
    const { result, unmount } = renderHook(() =>
      useExecutePromise<string>({ onAbort }),
    );
    const preempted = vi.fn(() => never());
    let resolveReentered!: (value: string) => void;
    const supplier = (controller: AbortController) => {
      controllers.push(controller);
      controller.signal.addEventListener('abort', () => {
        if (!reenter) return;
        reenter = false;
        void result.current.execute(inner => {
          controllers.push(inner);
          return new Promise<string>(resolve => {
            resolveReentered = resolve;
          });
        });
      });
      return never();
    };
    act(() => {
      void result.current.execute(supplier);
    });
    act(() => {
      void result.current.execute(preempted);
    });
    expect(onAbort).toHaveBeenCalledTimes(1);
    expect(preempted).not.toHaveBeenCalled();
    expect(controllers[0].signal.aborted).toBe(true);
    expect(controllers[1].signal.aborted).toBe(false);
    await act(async () => {
      resolveReentered('from-listener');
    });
    expect(result.current.status).toBe('success');
    expect(result.current.result).toBe('from-listener');
    unmount();
  });

  it('re-entering from onAbort without a guard neither overflows nor double-fires onAbort', async () => {
    const controllers: AbortController[] = [];
    let resolveFallback!: (value: string) => void;
    let hook!: UseExecutePromiseReturn<string>;
    const onAbort = vi.fn(() => {
      void hook.execute(controller => {
        controllers.push(controller);
        return new Promise<string>(resolve => {
          resolveFallback = resolve;
        });
      });
    });
    const { result } = renderHook(() => {
      hook = useExecutePromise<string>({ onAbort });
      return hook;
    });
    const preempted = vi.fn(() => never());
    act(() => {
      void result.current.execute(controller => {
        controllers.push(controller);
        return never();
      });
    });
    act(() => {
      void result.current.execute(preempted);
    });
    expect(onAbort).toHaveBeenCalledTimes(1);
    expect(preempted).not.toHaveBeenCalled();
    expect(controllers).toHaveLength(2);
    expect(controllers[0].signal.aborted).toBe(true);
    expect(controllers[1].signal.aborted).toBe(false);
    expect(result.current.status).toBe('loading');
    await act(async () => {
      resolveFallback('recovered');
    });
    expect(result.current.status).toBe('success');
    expect(result.current.result).toBe('recovered');
    expect(onAbort).toHaveBeenCalledTimes(1);
  });
});

describe('a caller signal wrapped by Fetcher returns to idle (#2018)', () => {
  // A fetch that waits for its signal, like a real request in flight.
  function hangingFetcher(started?: () => void) {
    return new Fetcher({
      baseURL: 'https://abort.test',
      fetch: (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          if (signal?.aborted) return reject(signal.reason);
          signal?.addEventListener('abort', () => reject(signal.reason));
          started?.();
        }),
    });
  }

  it.each(['before sending', 'in flight'] as const)(
    'useFetcher, aborted %s',
    async when => {
      let notify!: () => void;
      const sent = new Promise<void>(resolve => (notify = resolve));
      const fetcher = hangingFetcher(() => notify());
      const onError = vi.fn();
      const { result } = renderHook(() => useFetcher({ fetcher, onError }));
      const caller = new AbortController();
      if (when === 'before sending') caller.abort();
      let pending!: ReturnType<typeof result.current.execute>;
      act(() => {
        pending = result.current.execute({
          url: '/slow',
          signal: caller.signal,
        });
      });
      let state!: Awaited<typeof pending>;
      await act(async () => {
        if (when === 'in flight') {
          await sent;
          caller.abort();
        }
        state = await pending;
      });
      expect(state.status).toBe('idle');
      expect(result.current.status).toBe('idle');
      expect(result.current.error).toBeUndefined();
      expect(onError).not.toHaveBeenCalled();
    },
  );

  it('an execute API hook calling a service with the caller signal', async () => {
    const fetcher = hangingFetcher();
    class Service {
      async load(signal: AbortSignal): Promise<unknown> {
        const exchange = await fetcher.exchange({ url: '/load', signal });
        return exchange.extractResult();
      }
    }
    const hooks = createExecuteApiHooks({ api: new Service() });
    const onError = vi.fn();
    const { result } = renderHook(() => hooks.useLoad({ onError }));
    const caller = new AbortController();
    let pending!: ReturnType<typeof result.current.execute>;
    act(() => {
      pending = result.current.execute(caller.signal);
    });
    let state!: Awaited<typeof pending>;
    await act(async () => {
      await Promise.resolve();
      caller.abort();
      state = await pending;
    });
    expect(state.status).toBe('idle');
    expect(result.current.status).toBe('idle');
    expect(onError).not.toHaveBeenCalled();
  });

  async function failWith(request: FetchRequest, fetcher: Fetcher) {
    const onError = vi.fn();
    const { result } = renderHook(() => useFetcher({ fetcher, onError }));
    let state!: Awaited<ReturnType<typeof result.current.execute>>;
    await act(async () => {
      state = await result.current.execute(request);
    });
    expect(state.status).toBe('error');
    expect(result.current.status).toBe('error');
    expect(onError).toHaveBeenCalledOnce();
    return state.error;
  }

  it('keeps a network failure an error', async () => {
    const fetcher = new Fetcher({
      baseURL: 'https://abort.test',
      fetch: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    const error = await failWith({ url: '/down' }, fetcher);
    expect(error).toBeInstanceOf(ExchangeError);
  });

  it('keeps an HTTP status failure an error', async () => {
    const fetcher = new Fetcher({
      baseURL: 'https://abort.test',
      fetch: async () => new Response('nope', { status: 500 }),
    });
    const error = await failWith({ url: '/500' }, fetcher);
    expect(error).toBeInstanceOf(HttpStatusValidationError);
  });

  it('keeps a timeout an error', async () => {
    const error = await failWith(
      { url: '/slow', timeout: 5 },
      hangingFetcher(),
    );
    expect(error).toBeInstanceOf(ExchangeError);
    expect((error as ExchangeError).cause).toBeInstanceOf(FetchTimeoutError);
  });
});

describe('an execution waiting for effects to reconnect has its identity (#2023)', () => {
  it('Activity reveal: the latest execute decides the result', async () => {
    let latest!: UseExecutePromiseReturn<string>;
    const calls: string[] = [];
    function Probe() {
      latest = useExecutePromise<string>();
      const { execute } = latest;
      useLayoutEffect(() => {
        calls.push('request:layout');
        void execute(async () => {
          calls.push('supplier:layout');
          return 'layout';
        });
      }, [execute]);
      useEffect(() => {
        calls.push('request:passive');
        void execute(async () => {
          calls.push('supplier:passive');
          return 'passive';
        });
      }, [execute]);
      return null;
    }
    const view = render(
      <Activity mode="visible">
        <Probe />
      </Activity>,
    );
    await waitFor(() => expect(latest.result).toBe('passive'));
    view.rerender(
      <Activity mode="hidden">
        <Probe />
      </Activity>,
    );
    view.rerender(
      <Activity mode="visible">
        <Probe />
      </Activity>,
    );
    await act(async () => {});
    expect(calls.slice(-4)).toEqual([
      'request:layout',
      'supplier:layout',
      'request:passive',
      'supplier:passive',
    ]);
    expect(latest.result).toBe('passive');
  });

  it('Activity reveal: layout-effect execute still runs when passive effects are deferred to a later task', async () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    const trace: string[] = [];
    let latest!: UseExecutePromiseReturn<string>;
    const counter = { current: 0 };

    const Probe = memo(function Probe({
      counter,
    }: {
      counter: { current: number };
    }) {
      latest = useExecutePromise<string>();
      const { execute } = latest;
      useLayoutEffect(() => {
        counter.current += 1;
        const runId = counter.current;
        trace.push(`layout:${runId}`);
        void execute(async () => {
          trace.push(`supplier:${runId}`);
          return `layout:${runId}`;
        });
        void Promise.resolve().then(() => trace.push(`microtask:${runId}`));
        // Keep the commit busy so React schedules passive effects in the next task.
        const until = performance.now() + 10;
        while (performance.now() < until) {
          // intentional busy-wait
        }
      }, [execute, counter]);
      useEffect(() => {
        trace.push('passive');
      }, [execute]);
      return <output>{latest.result ?? latest.status}</output>;
    });

    const probeElement = <Probe counter={counter} />;
    const actEnv = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT;
    try {
      await act(async () => {
        root.render(<Activity mode="visible">{probeElement}</Activity>);
      });
      await waitFor(() => expect(latest.result).toBe('layout:1'));

      await act(async () => {
        root.render(<Activity mode="hidden">{probeElement}</Activity>);
      });

      // Reveal outside act() so passive effects are NOT flushed synchronously.
      (
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = false;
      root.render(<Activity mode="visible">{probeElement}</Activity>);

      await waitFor(() => {
        expect(latest.status).toBe('success');
        expect(latest.result).toBe('layout:2');
      });
      expect(trace).toContain('supplier:2');
    } finally {
      (
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = actEnv;
      await act(async () => {
        root.unmount();
      });
    }
  });

  it('Activity reveal: child layout effect calling parent execute still runs before passive effects', async () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    let latest!: UseExecutePromiseReturn<string>;
    const counter = { current: 0 };

    const Child = memo(function Child({
      execute,
      counter,
    }: {
      execute: UseExecutePromiseReturn<string>['execute'];
      counter: { current: number };
    }) {
      useLayoutEffect(() => {
        counter.current += 1;
        const id = counter.current;
        void execute(async () => `child:${id}`);
        const until = performance.now() + 10;
        while (performance.now() < until) {
          // intentional busy-wait
        }
      }, [execute, counter]);
      return null;
    });

    const Parent = memo(function Parent() {
      latest = useExecutePromise<string>();
      return (
        <>
          <Child execute={latest.execute} counter={counter} />
          <output>{latest.result ?? latest.status}</output>
        </>
      );
    });

    const parentElement = <Parent />;
    const actEnv = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT;
    try {
      await act(async () => {
        root.render(<Activity mode="visible">{parentElement}</Activity>);
      });
      await waitFor(() => expect(latest.result).toBe('child:1'));

      await act(async () => {
        root.render(<Activity mode="hidden">{parentElement}</Activity>);
      });

      (
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = false;
      root.render(<Activity mode="visible">{parentElement}</Activity>);

      await waitFor(() => {
        expect(latest.status).toBe('success');
        expect(latest.result).toBe('child:2');
      });
    } finally {
      (
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = actEnv;
      await act(async () => {
        root.unmount();
      });
    }
  });

  it('renders under SSR without React warnings', () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    function SsrProbe() {
      const { status } = useExecutePromise<string>();
      return <span>{status}</span>;
    }
    try {
      const html = renderToString(<SsrProbe />);
      expect(html).toContain('idle');
      expect(consoleError).not.toHaveBeenCalled();
      expect(consoleWarn).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
      consoleWarn.mockRestore();
    }
  });

  it.each([
    ['plain', ({ children }: { children: ReactNode }) => <>{children}</>],
    ['StrictMode', StrictMode],
  ] as const)(
    '%s: abort right after execute in a layout effect',
    async (_, wrapper) => {
      const supplier = vi.fn(async () => 'cancelled');
      const { result } = renderHook(
        () => {
          const state = useExecutePromise<string>();
          const { execute, abort } = state;
          useLayoutEffect(() => {
            void execute(supplier);
            abort();
          }, [execute, abort]);
          return state;
        },
        { wrapper },
      );
      await act(async () => {});
      expect(result.current.status).toBe('idle');
      expect(result.current.result).toBeUndefined();
    },
  );

  it('StrictMode: a layout-effect execution still runs after the replay', async () => {
    const { result } = renderHook(
      () => {
        const state = useExecutePromise<string>();
        const { execute } = state;
        useLayoutEffect(() => {
          void execute(async () => 'layout');
        }, [execute]);
        return state;
      },
      { wrapper: StrictMode },
    );
    await waitFor(() => expect(result.current.status).toBe('success'));
    expect(result.current.result).toBe('layout');
  });

  it('does not run after a real unmount', async () => {
    const supplier = vi.fn(async () => 'late');
    const { result, unmount } = renderHook(() => useExecutePromise<string>());
    const { execute } = result.current;
    unmount();
    const state = await execute(supplier);
    expect(state.status).toBe('idle');
    expect(supplier).not.toHaveBeenCalled();
  });
});
