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

import { useCallback, useEffect, useState } from 'react';
import { dequal } from 'dequal';
import { useLatest } from '../useLatest.js';
import { useStableValue } from '../useStableValue.js';
import type { UseDebouncedCallbackOptions } from './useDebouncedCallback.js';
import { useDebouncedCallback } from './useDebouncedCallback.js';

export interface UseDebouncedSnapshotReturn<T, C> {
  /** The value, `delay` milliseconds after it last changed. */
  value: T;
  /** The companion that belongs to `value`. */
  companion: C;
  /** Whether a value change is waiting for the debounce delay. */
  pending: boolean;
  /** Applies the latest value now. */
  flush: () => void;
}

/**
 * Debounces `value` and keeps `companion` in step with it: the two are applied
 * together, so a value is never seen with the companion of another one. While
 * no change of the value is outstanding, a change of the companion alone
 * applies at once.
 *
 * The query hooks pass `autoExecute` as the companion. It is usually derived
 * from the query (`keyword.length >= 2`), so a gate that opened for the next
 * query must not execute the one it was closed for.
 */
export function useDebouncedSnapshot<T, C>(
  value: T,
  companion: C,
  options: UseDebouncedCallbackOptions,
): UseDebouncedSnapshotReturn<T, C> {
  const latestValue = useStableValue(value);
  // Named a ref for React Compiler, which must not depend on its `current`.
  const latestRef = useLatest({ value: latestValue, companion });
  const [applied, setApplied] = useState({ value: latestValue, companion });
  const { run, cancel } = useDebouncedCallback(
    (next: { value: T; companion: C }) => {
      // The companion may have changed alone while the value waited.
      const { current } = latestRef;
      setApplied(current.value === next.value ? current : next);
    },
    options,
  );
  const trailing = options.trailing ?? true;
  // Stays true for a change that a debounce without `trailing` dropped.
  const changed = !dequal(applied.value, latestValue);
  if (!changed && applied.companion !== companion) {
    setApplied({ value: applied.value, companion });
  }
  useEffect(() => {
    if (!trailing) cancel();
  }, [trailing, cancel]);
  useEffect(() => {
    if (changed) {
      run({ value: latestValue, companion: latestRef.current.companion });
    } else cancel();
  }, [latestValue, changed, run, cancel, latestRef]);
  const flush = useCallback(() => {
    cancel();
    // Read by the updater: a flush() in a transition renders after an urgent
    // update made next to it, and applies that one.
    setApplied(applied => {
      const { current } = latestRef;
      return Object.is(applied.value, current.value) &&
        Object.is(applied.companion, current.companion)
        ? applied
        : current;
    });
  }, [cancel, latestRef]);
  return {
    value: applied.value,
    companion: changed ? applied.companion : companion,
    pending: trailing && changed,
    flush,
  };
}
