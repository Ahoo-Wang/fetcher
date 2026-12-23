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

import { useCallback, useRef, useSyncExternalStore } from 'react';
import { dequal } from 'dequal';
import type { KeyStorage } from '@ahoo-wang/fetcher-storage';
import { nameGenerator } from '@ahoo-wang/fetcher-eventbus';

/** The mounted hooks of each KeyStorage, to tell of a write made by one. */
const mountedHooks = new WeakMap<object, Set<() => void>>();

/** The inputs that have neither a caret nor an input method to disturb. */
const NON_TEXT_INPUT =
  /^(?:button|checkbox|color|file|image|radio|range|reset|submit)$/;

/** The events in which React, or an input component, sets a field's text. */
const EDIT_EVENT = /^(?:input|change|compositionend)$/;

/** The last edit seen on its way into the page. */
let lastEdit: Event | undefined;
let watchingEdits = false;

/** Keeps `lastEdit`: `window.event` is hidden from listeners in a shadow tree. */
function watchEdits(): void {
  if (watchingEdits || typeof document === 'undefined') return;
  watchingEdits = true;
  const record = (event: Event) => {
    lastEdit = event;
  };
  window.addEventListener('input', record, true);
  window.addEventListener('compositionend', record, true);
}

/** The event being handled, if it edits a text field. */
function currentEdit(): Event | undefined {
  // React Native has a window, but no document and no events on it.
  if (typeof document === 'undefined') return undefined;
  const event =
    window.event ??
    (lastEdit && lastEdit.eventPhase !== Event.NONE ? lastEdit : undefined);
  if (!event || !EDIT_EVENT.test(event.type)) return undefined;
  // Outside its shadow tree, the target of an event is the host.
  const field: Partial<HTMLInputElement> =
    event.composedPath()[0] ?? event.target ?? {};
  const isText =
    field.tagName === 'TEXTAREA' ||
    (field.tagName === 'INPUT' && !NON_TEXT_INPUT.test(field.type ?? ''));
  return isText ? event : undefined;
}

/** The edit each KeyStorage last told its hooks of at once. */
const toldEdits = new WeakMap<object, Event>();

/**
 * Makes a change to the storage, and tells React of it at once if it is the
 * text the user just edited. The storage's event bus is asynchronous, and
 * React restores a controlled field to the value it knows as soon as the event
 * handler returns: told later, it first undoes the edit, which moves the caret
 * and breaks an input method's composition. The bus event that follows finds
 * the same snapshot and renders nothing.
 *
 * Any other write is left to the bus, which runs the listeners ordered before
 * the hook first: they may prepare what the next render reads. That includes
 * the later writes of the same event. The render already scheduled reads them
 * too, and the ones made by its effects must not nest without end.
 */
function write<T>(keyStorage: KeyStorage<T>, change: () => void): void {
  const hooks = mountedHooks.get(keyStorage);
  const edit = hooks?.size ? currentEdit() : undefined;
  if (!edit || toldEdits.get(keyStorage) === edit) {
    change();
    return;
  }
  const before = keyStorage.get();
  change();
  // A write that changed nothing schedules no render to read the next one.
  if (keyStorage.get() === before) return;
  toldEdits.set(keyStorage, edit);
  hooks?.forEach(notify => notify());
}

export function useKeyStorage<T>(
  keyStorage: KeyStorage<T>,
): [T | null, (value: T) => void, () => void];

export function useKeyStorage<T>(
  keyStorage: KeyStorage<T>,
  defaultValue: NonNullable<T>,
): [T, (value: T) => void, () => void];

/** A default that may be `null` or `undefined` leaves the value nullable. */
export function useKeyStorage<T>(
  keyStorage: KeyStorage<T>,
  defaultValue: T | null | undefined,
): [T | null, (value: T) => void, () => void];

/**
 * A React hook that provides reactive state management for a KeyStorage instance.
 *
 * This hook creates a reactive connection to a KeyStorage instance, automatically subscribing
 * to storage changes and updating the component state when the stored value changes.
 * It leverages React's `useSyncExternalStore` for optimal performance and proper SSR support.
 *
 * The hook provides two usage patterns:
 * 1. Without a default value: Returns nullable state that reflects the storage state
 * 2. With a default value: Returns non-nullable state, using the default when storage is empty
 *
 * @template T - The type of value stored in the key storage
 * @param keyStorage - The KeyStorage instance to subscribe to and manage. This should be a
 *                     stable reference (useRef, memo, or module-level instance)
 * @param defaultValue - Optional default value to use when storage is empty.
 *                      A non-nullish default makes the returned value non-null;
 *                      a `null` or `undefined` one returns `null`.
 * @returns A tuple containing the current stored value (or default/null), a function to update it,
 *          and a function to remove the stored value.
 *          The value will be null if no default is provided and storage is empty.
 * @throws {Error} Propagates errors from KeyStorage operations, such as serialization failures
 *                 or storage access errors that may occur during get, set, or remove operations.
 *
 * @example
 * ```typescript
 * import { useKeyStorage } from '@ahoo-wang/fetcher-react';
 * import { KeyStorage } from '@ahoo-wang/fetcher-storage';
 *
 * // Create a storage instance (typically at module level or with useRef)
 * const userStorage = new KeyStorage<string>('user');
 *
 * function UserProfile() {
 *   // Without default value - can be null
 *   const [userName, setUserName, removeUserName] = useKeyStorage(userStorage);
 *
 *   return (
 *     <div>
 *       <p>Current user: {userName || 'Not logged in'}</p>
 *       <button onClick={() => setUserName('John Doe')}>
 *         Set User
 *       </button>
 *       <button onClick={removeUserName}>
 *         Logout
 *       </button>
 *     </div>
 *   );
 * }
 * ```
 *
 * @example
 * ```typescript
 * // With default value - guaranteed to be non-null
 * const [theme, setTheme, resetTheme] = useKeyStorage(themeStorage, 'light');
 *
 * return (
 *   <div className={theme}>
 *     <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
 *       Toggle Theme
 *     </button>
 *     <button onClick={resetTheme}>
 *       Reset to Default
 *     </button>
 *   </div>
 * );
 * ```
 *
 * @example
 * ```typescript
 * // Using with complex objects
 * const [userPrefs, setUserPrefs, clearPrefs] = useKeyStorage(preferencesStorage, {
 *   theme: 'light',
 *   language: 'en',
 *   notifications: true
 * });
 *
 * // Update specific properties
 * const updateTheme = (newTheme: string) => {
 *   setUserPrefs({ ...userPrefs, theme: newTheme });
 * };
 *
 * // Clear all preferences
 * const resetPrefs = () => clearPrefs();
 * ```
 */
export function useKeyStorage<T>(
  keyStorage: KeyStorage<T>,
  defaultValue?: T,
): [T | null, (value: T) => void, () => void] {
  // Cache of the last default snapshot returned by getSnapshot.
  // useSyncExternalStore requires getSnapshot to return a referentially-stable
  // value for unchanged logical state, otherwise React warns "getSnapshot
  // should be cached to avoid an infinite loop". KeyStorage.get() returns a
  // stable reference on cache hits, so a stored value is returned as is: its
  // content may be anything a serializer restores (private fields, cycles)
  // and is never compared. Only the inline defaultValue fallback is a fresh
  // object each render (e.g. `useKeyStorage(ks, { theme: 'light' })`); it is
  // captured once and replaced only when its content changes (dequal).
  const defaultSnapshotRef = useRef<{ value: T | null } | undefined>(undefined);

  // Create subscription function for useSyncExternalStore
  // This function returns an unsubscribe function that will be called on cleanup
  const subscribe = useCallback(
    (callback: () => void) => {
      watchEdits();
      let hooks = mountedHooks.get(keyStorage);
      if (!hooks) {
        hooks = new Set();
        mountedHooks.set(keyStorage, hooks);
      }
      hooks.add(callback);
      const removeListener = keyStorage.addListener({
        name: nameGenerator.generate('useKeyStorage'), // Generate unique listener name
        handle: callback, // Callback to trigger React re-render on storage changes
      });
      return () => {
        hooks.delete(callback);
        removeListener();
      };
    },
    [keyStorage], // Recreate subscription only if keyStorage changes
  );

  // Create snapshot function that returns current storage state
  // This function is called by useSyncExternalStore to get the current value
  const getSnapshot = useCallback((): T | null => {
    const storedValue = keyStorage.get();
    if (storedValue !== null) return storedValue;
    const current = defaultValue ?? null;
    const cached = defaultSnapshotRef.current;
    // First call, or a genuine content change: adopt the new reference.
    // dequal also handles primitives (via ===).
    if (
      cached === undefined ||
      (cached.value !== current && !dequal(current, cached.value))
    ) {
      defaultSnapshotRef.current = { value: current };
      return current;
    }
    // Return the cached, stable reference.
    return cached.value;
  }, [keyStorage, defaultValue]);

  // Use React's useSyncExternalStore for reactive external store connection
  // This ensures proper subscription management and SSR compatibility
  // The server has no browser storage: it renders the default, so hydration
  // must start from the same value; the stored value follows right after.
  const serverSnapshotRef = useRef<T | null | undefined>(undefined);
  const getServerSnapshot = useCallback((): T | null => {
    const current = defaultValue ?? null;
    if (
      serverSnapshotRef.current === undefined ||
      !dequal(current, serverSnapshotRef.current)
    ) {
      serverSnapshotRef.current = current;
    }
    return serverSnapshotRef.current as T | null;
  }, [defaultValue]);

  const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // Create stable setter function reference
  // This function updates the storage and triggers re-renders in subscribed components
  const setValue = useCallback(
    (value: T) => write(keyStorage, () => keyStorage.set(value)),
    [keyStorage], // Recreate setter only if keyStorage changes
  );

  // Create stable remover function reference
  // This function removes the stored value and triggers re-renders
  const remove = useCallback(
    () => write(keyStorage, () => keyStorage.remove()),
    [keyStorage], // Recreate remover only if keyStorage changes
  );

  // Return tuple of current value, setter function, and remover function
  return [value, setValue, remove];
}
