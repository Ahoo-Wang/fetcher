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

import type { FetcherError } from '@ahoo-wang/fetcher';
import type { UseQueryOptions, UseQueryReturn } from '../useQuery.js';
import { useQuery } from '../useQuery.js';
import type { DebounceCapable } from './useDebouncedExecutePromise.js';
import { useDebouncedSnapshot } from './useDebouncedSnapshot.js';

export interface UseDebouncedQueryOptions<Q, R, E = FetcherError>
  extends UseQueryOptions<Q, R, E>, DebounceCapable {}

export interface UseDebouncedQueryReturn<
  R,
  E = FetcherError,
> extends UseQueryReturn<R, E> {
  /** Whether a query change is waiting for the debounce delay. */
  pending: boolean;
  /** Applies the waiting query change now. */
  flush: () => void;
}

/**
 * `useQuery` that follows the query once it has stopped changing for
 * `debounce.delay` milliseconds. The first query executes at once. An
 * `autoExecute` that changes together with the query applies with it.
 */
export function useDebouncedQuery<Q, R, E = FetcherError>(
  options: UseDebouncedQueryOptions<Q, R, E>,
): UseDebouncedQueryReturn<R, E> {
  // Only undefined is the default; any other falsy gate is closed.
  const { autoExecute: gate = true } = options;
  const {
    value: query,
    companion: autoExecute,
    pending,
    flush,
  } = useDebouncedSnapshot(options.query, Boolean(gate), options.debounce);
  return { ...useQuery({ ...options, query, autoExecute }), pending, flush };
}
