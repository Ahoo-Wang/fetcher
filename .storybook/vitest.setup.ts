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

import { afterEach } from 'vitest';

/**
 * Filter the benign ResizeObserver loop browser error while failing stories on
 * any other uncaught `window` `error` event.
 *
 * "ResizeObserver loop completed with undelivered notifications" is the
 * browser saying an observer's callback resized what it observes and the
 * next round was deferred to the following frame — by specification, not a
 * fault; Chrome reports it as an `error` event anyway.
 *
 * Vitest's `error-catcher` wraps `window.addEventListener` and skips reporting
 * unhandled `error` events once any listener is registered on `window`. Because
 * registering this capture listener suppresses Vitest's default `error`
 * reporting, we explicitly collect every non-benign `error` event and throw it
 * in `afterEach` so genuine uncaught window errors still fail the test.
 */
const BENIGN =
  /ResizeObserver loop (limit exceeded|completed with undelivered notifications)/;

const unexpectedWindowErrors: unknown[] = [];

window.addEventListener(
  'error',
  event => {
    const message =
      event.message ||
      (event.error instanceof Error ? event.error.message : '');
    if (BENIGN.test(message)) {
      event.stopImmediatePropagation();
      return;
    }
    unexpectedWindowErrors.push(
      event.error ?? new Error(message || 'Uncaught window error'),
    );
  },
  // Capture phase, so nothing else on `window` sees the benign event.
  true,
);

afterEach(() => {
  if (unexpectedWindowErrors.length === 0) return;
  const errors = unexpectedWindowErrors.splice(0);
  if (errors.length === 1) {
    throw errors[0];
  }
  throw new AggregateError(
    errors,
    `${errors.length} uncaught window errors during story execution`,
  );
});
