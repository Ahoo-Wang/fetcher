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

import { type ChangeEvent, useEffect, useState } from 'react';
import { act, render, renderHook } from '@testing-library/react';
import {
  InMemoryStorage,
  KeyStorage,
  type StorageEvent,
} from '@ahoo-wang/fetcher-storage';
import { useImmerKeyStorage, useKeyStorage } from '../../src';

const cleanup: (() => void)[] = [];
afterEach(() => {
  for (const close of cleanup.splice(0)) close();
});

function draftStorage(initial = 'hello') {
  const storage = new KeyStorage<string>({
    key: 'draft',
    storage: new InMemoryStorage(),
  });
  cleanup.push(() => storage.destroy());
  storage.set(initial);
  return storage;
}

/** What a browser does when the user types: change the DOM, then notify. */
function edit(
  input: HTMLInputElement | HTMLTextAreaElement,
  value: string,
  caret = value.length,
) {
  const { set } = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(input),
    'value',
  )!;
  set!.call(input, value);
  input.setSelectionRange(caret, caret);
  act(() => {
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  });
}

type Draft = (
  storage: KeyStorage<string>,
) => readonly [string | null, (value: string) => void];

const useDraft: Draft = storage => {
  const [value, setValue] = useKeyStorage(storage);
  return [value, setValue];
};
const useImmerDraft: Draft = storage => {
  const [value, update] = useImmerKeyStorage(storage);
  return [value, next => update(() => next)];
};

describe.each([
  ['useKeyStorage', useDraft],
  ['useImmerKeyStorage', useImmerDraft],
])('%s bound to a controlled input', (_, useValue) => {
  it('keeps the typed text and the caret when the event ends', async () => {
    const storage = draftStorage();
    await act(async () => {});
    function Editor() {
      const [value, setValue] = useValue(storage);
      return (
        <input
          value={value ?? ''}
          onChange={(event: ChangeEvent<HTMLInputElement>) =>
            setValue(event.target.value)
          }
        />
      );
    }
    const { container } = render(<Editor />);
    const input = container.querySelector('input')!;

    // React restores a controlled value when the event ends: a write it has
    // not heard of yet is undone, which moves the caret and breaks an IME.
    edit(input, 'hXello', 2);
    expect(input.value).toBe('hXello');
    expect(input.selectionStart).toBe(2);
    edit(input, 'hXYello', 3);
    expect(input.value).toBe('hXYello');
    expect(input.selectionStart).toBe(3);

    await act(async () => {});
    expect(input.value).toBe('hXYello');
    expect(input.selectionStart).toBe(3);
  });
});

type Field = {
  value: string | null;
  setValue: (value: string) => void;
  as?: 'input' | 'textarea';
};

function TextField({ value, setValue, as: Tag = 'input' }: Field) {
  return (
    <Tag
      value={value ?? ''}
      onChange={(event: ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) =>
        setValue(event.target.value)
      }
    />
  );
}

describe('a text field bound to useKeyStorage', () => {
  it('keeps the text and the caret in a textarea', () => {
    const storage = draftStorage();
    function Editor() {
      const [value, setValue] = useKeyStorage(storage);
      return <TextField as="textarea" value={value} setValue={setValue} />;
    }
    const field = render(<Editor />).container.querySelector('textarea')!;
    edit(field, 'hXello', 2);
    expect([field.value, field.selectionStart]).toEqual(['hXello', 2]);
  });

  it('keeps the text and the caret inside a shadow tree', () => {
    // Listeners inside a shadow tree cannot see the event as window.event.
    const storage = draftStorage();
    function Editor() {
      const [value, setValue] = useKeyStorage(storage);
      return <TextField value={value} setValue={setValue} />;
    }
    const host = document.body.appendChild(document.createElement('div'));
    cleanup.push(() => host.remove());
    const container = host
      .attachShadow({ mode: 'open' })
      .appendChild(document.createElement('div'));
    render(<Editor />, { container });
    const field = container.querySelector('input')!;
    field.focus();
    edit(field, 'hXello', 2);
    expect([field.value, field.selectionStart]).toEqual(['hXello', 2]);
  });

  it('keeps the caret when a component commits a composition at its end', () => {
    // It shows a draft while composing and hands the text over afterwards.
    const storage = draftStorage();
    function ComposingField({ value, setValue }: Field) {
      const [draft, setDraft] = useState<string>();
      return (
        <input
          value={draft ?? value ?? ''}
          onCompositionStart={event => setDraft(event.currentTarget.value)}
          onChange={event => setDraft(event.target.value)}
          onCompositionEnd={event => {
            setValue(event.currentTarget.value);
            setDraft(undefined);
          }}
        />
      );
    }
    function Editor() {
      const [value, setValue] = useKeyStorage(storage);
      return <ComposingField value={value} setValue={setValue} />;
    }
    const field = render(<Editor />).container.querySelector('input')!;
    const compose = (type: string) =>
      act(() => {
        field.dispatchEvent(new CompositionEvent(type, { bubbles: true }));
      });
    compose('compositionstart');
    edit(field, 'h你好ello', 3);
    compose('compositionend');
    expect([field.value, field.selectionStart]).toEqual(['h你好ello', 3]);
  });

  it('keeps the text when an earlier write of the event changed nothing', () => {
    const form = new KeyStorage<{ touched: boolean; text: string }>({
      key: 'form',
      storage: new InMemoryStorage(),
    });
    cleanup.push(() => form.destroy());
    form.set({ touched: true, text: 'hello' });
    function Editor() {
      const [value, update] = useImmerKeyStorage(form);
      return (
        <TextField
          value={value!.text}
          setValue={text => {
            update(draft => {
              draft!.touched = true;
            });
            update(draft => {
              draft!.text = text;
            });
          }}
        />
      );
    }
    const field = render(<Editor />).container.querySelector('input')!;
    edit(field, 'hXello', 2);
    expect([field.value, field.selectionStart]).toEqual(['hXello', 2]);
  });

  it('may be followed by writes in effects without a limit', async () => {
    const queue = new KeyStorage<string[]>({
      key: 'pasted',
      storage: new InMemoryStorage(),
    });
    cleanup.push(() => queue.destroy());
    let handled = 0;
    function Paste() {
      const [lines, setLines] = useKeyStorage(queue, []);
      useEffect(() => {
        if (lines.length === 0) return;
        handled++;
        setLines(lines.slice(1));
      }, [lines, setLines]);
      return (
        <textarea
          value={lines.join('\n')}
          onChange={event => setLines(event.target.value.split('\n'))}
        />
      );
    }
    const field = render(<Paste />).container.querySelector('textarea')!;
    edit(field, Array.from({ length: 120 }, (_, i) => `line ${i}`).join('\n'));
    await act(async () => {});
    await act(async () => {});
    expect([field.isConnected, field.value, handled]).toEqual([true, '', 120]);
  });

  it('updates every hook on the storage, and no other', async () => {
    const storage = draftStorage();
    const other = draftStorage('other');
    await act(async () => {});
    function Editor() {
      const [value, setValue] = useKeyStorage(storage);
      return <TextField value={value} setValue={setValue} />;
    }
    const field = render(<Editor />).container.querySelector('input')!;
    const mirror = renderHook(() => useKeyStorage(storage));
    const otherHook = renderHook(() => useKeyStorage(other));
    const unmounted = renderHook(() => useKeyStorage(storage));
    unmounted.unmount();
    const consulted = vi.spyOn(other, 'get');

    edit(field, 'typed');
    expect(mirror.result.current[0]).toBe('typed');
    expect(otherHook.result.current[0]).toBe('other');
    expect(consulted).not.toHaveBeenCalled();
  });

  it('no longer consults a hook that unmounted', async () => {
    const storage = draftStorage();
    await act(async () => {});
    const { result, unmount } = renderHook(() => useKeyStorage(storage));
    const setValue = result.current[1];
    unmount();
    const { container } = render(<TextField value="" setValue={setValue} />);
    const consulted = vi.spyOn(storage, 'get');

    edit(container.querySelector('input')!, 'late');
    // Only set() itself, for the event's old value.
    expect(consulted).toHaveBeenCalledTimes(1);
  });

  it('does not wait for a slow listener registered before the hook', () => {
    const storage = draftStorage();
    storage.addListener({
      name: 'never-settles',
      handle: () => new Promise<void>(() => {}),
    });
    function Editor() {
      const [value, setValue] = useKeyStorage(storage);
      return <TextField value={value} setValue={setValue} />;
    }
    const field = render(<Editor />).container.querySelector('input')!;
    edit(field, 'typed');
    expect(field.value).toBe('typed');
  });

  it('keeps the shown value when the storage refuses the write', () => {
    const storage = draftStorage();
    let failure: unknown;
    function Editor() {
      const [value, setValue] = useKeyStorage(storage);
      return (
        <TextField
          value={value}
          setValue={next => {
            try {
              setValue(next);
            } catch (error) {
              failure = error;
            }
          }}
        />
      );
    }
    const field = render(<Editor />).container.querySelector('input')!;
    vi.spyOn(storage.storage, 'setItem').mockImplementation(() => {
      throw new Error('Quota exceeded');
    });
    edit(field, 'too large');
    expect(failure).toEqual(new Error('Quota exceeded'));
    expect(field.value).toBe('hello');
  });

  it('sends one change event per edit and renders once', async () => {
    const storage = draftStorage();
    await act(async () => {});
    const events: StorageEvent<string>[] = [];
    storage.addListener({
      name: 'observe',
      handle: event => {
        events.push(event);
      },
    });
    let renders = 0;
    function Editor() {
      renders++;
      const [value, setValue] = useKeyStorage(storage);
      return <TextField value={value} setValue={setValue} />;
    }
    const field = render(<Editor />).container.querySelector('input')!;
    renders = 0;
    edit(field, 'typed');
    await act(async () => {});
    expect(events).toEqual([{ newValue: 'typed', oldValue: 'hello' }]);
    expect(renders).toBe(1);
  });
});

describe('other writes through useKeyStorage', () => {
  it.each(['button', 'checkbox'])(
    'reach the listeners before the hook renders (%s)',
    async type => {
      // Listeners registered earlier may prepare what a render reads.
      const storage = draftStorage('en');
      await act(async () => {});
      let language = 'en';
      storage.addListener({
        name: 'switch-language',
        handle: event => {
          language = event.newValue!;
        },
      });
      const effects: string[] = [];
      function Switch() {
        const [value, setValue] = useKeyStorage(storage);
        useEffect(() => {
          effects.push(`${value}:${language}`);
        }, [value]);
        return (
          <label>
            {value}:{language}
            {type === 'button' ? (
              <button onClick={() => setValue('fr')} />
            ) : (
              <input
                type="checkbox"
                checked={value === 'fr'}
                onChange={() => setValue('fr')}
              />
            )}
          </label>
        );
      }
      const { container } = render(<Switch />);
      await act(async () =>
        container.querySelector<HTMLElement>('button,input')!.click(),
      );
      expect(container.textContent).toBe('fr:fr');
      expect(effects).toEqual(['en:en', 'fr:fr']);
    },
  );

  it('reach the listeners first while a field in a shadow tree has the focus', async () => {
    const storage = draftStorage('en');
    await act(async () => {});
    let language = 'en';
    storage.addListener({
      name: 'switch-language',
      handle: event => {
        language = event.newValue!;
      },
    });
    const host = document.body.appendChild(document.createElement('div'));
    cleanup.push(() => host.remove());
    const container = host
      .attachShadow({ mode: 'open' })
      .appendChild(document.createElement('div'));
    function Switch() {
      const [value, setValue] = useKeyStorage(storage);
      return (
        <label>
          {value}:{language}
          <input onKeyDown={() => setValue('fr')} />
        </label>
      );
    }
    render(<Switch />, { container });
    const field = container.querySelector('input')!;
    field.focus();
    edit(field, 'x');
    await act(async () => {
      field.dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, composed: true }),
      );
    });
    expect(container.textContent).toBe('fr:fr');
  });

  it('reach the listeners first once an edit is over', async () => {
    const storage = draftStorage('en');
    await act(async () => {});
    let language = 'en';
    storage.addListener({
      name: 'switch-language',
      handle: event => {
        language = event.newValue!;
      },
    });
    const seen: string[] = [];
    let setValue!: (value: string) => void;
    function Page() {
      const [value, set] = useKeyStorage(storage);
      setValue = set;
      seen.push(`${value}:${language}`);
      // Not bound to the storage.
      const [query, setQuery] = useState('');
      return <TextField value={query} setValue={setQuery} />;
    }
    const field = render(<Page />).container.querySelector('input')!;
    edit(field, 'x');
    await act(async () => setValue('fr'));
    expect(seen.at(-1)).toBe('fr:fr');
  });

  it.each([
    // React Native defines window, but neither document nor window.event.
    ['a document', { document: undefined }],
    // A renderer for the terminal has neither.
    ['a window', { document: undefined, window: undefined }],
  ])('do not need %s', async (_, globals) => {
    const storage = draftStorage();
    const { result } = renderHook(() => useKeyStorage(storage));
    const [, setValue, remove] = result.current;
    for (const [name, value] of Object.entries(globals)) {
      vi.stubGlobal(name, value);
    }
    try {
      expect(() => setValue('set')).not.toThrow();
      expect(storage.get()).toBe('set');
      expect(() => remove()).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
    await act(async () => {});
    expect(result.current[0]).toBeNull();
  });

  it('may follow one another in effects without a limit', async () => {
    const queue = new KeyStorage<number[]>({
      key: 'queue',
      storage: new InMemoryStorage(),
    });
    cleanup.push(() => queue.destroy());
    queue.set(Array.from({ length: 120 }, (_, index) => index));
    let handled = 0;
    function Drain() {
      const [items, setItems] = useKeyStorage(queue, []);
      const [started, start] = useState(false);
      useEffect(() => {
        if (!started || items.length === 0) return;
        handled++;
        setItems(items.slice(1));
      }, [started, items, setItems]);
      return <button onClick={() => start(true)}>{items.length}</button>;
    }
    const { container } = render(<Drain />);
    await act(async () => container.querySelector('button')!.click());
    await act(async () => {});
    expect([container.textContent, handled]).toEqual(['0', 120]);
  });
});
