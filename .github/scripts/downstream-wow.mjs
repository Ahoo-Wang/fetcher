/*
 * Copyright [2021-present] [ahoo wang <ahoowang@qq.com> (https://github.com/Ahoo-Wang)].
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may obtain a copy at http://www.apache.org/licenses/LICENSE-2.0
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * The test jobs of downstream-wow.yml, read from the Wow checkout: every
 * package under Wow's `typescript/` gets its own runner, so a package Wow adds
 * is tested without a change here, and a red job names the package.
 */

/** Not unit tests; Wow's own `pnpm test` leaves out the same two. */
export const EXCLUDED = ['wow-integration-test', 'wow-storybook'];

/** Suites too long for one runner, split as in Wow's ci.yml. */
export const SHARDS = { '@ahoo-wang/wow-view-engine': 4 };

/**
 * A package's `test` script as `count` commands: its `vitest run` is sharded,
 * and what follows it (`&& pnpm test:type`) runs once, with the first shard.
 * Coverage is off: thresholds mean nothing for a fraction of a suite. A script
 * of another shape is not split, so nothing in it is lost.
 */
export function commands(testScript, count = 1) {
  const [suite, ...checks] = testScript.split(/\s*&&\s*/);
  if (count === 1 || !/^vitest run(\s|$)/.test(suite)) return ['pnpm test'];
  const run = suite.replace(/\s+--coverage(?=\s|$)/g, '');
  return Array.from({ length: count }, (_, index) =>
    [
      `${run} --coverage.enabled=false --shard=${index + 1}/${count}`,
      ...(index === 0 ? checks : []),
    ].join(' && '),
  );
}

/**
 * `legs`: one `{ name, package, command }` per test job, `package` being the
 * directory under `typescript/`. `untested`: packages without a `test` script.
 */
export function plan(typescriptDir) {
  const legs = [];
  const untested = [];
  for (const directory of readdirSync(typescriptDir).sort()) {
    const manifest = join(typescriptDir, directory, 'package.json');
    if (!existsSync(manifest)) continue;
    const { name, scripts } = JSON.parse(readFileSync(manifest, 'utf8'));
    if (EXCLUDED.includes(name)) continue;
    if (!scripts?.test) {
      untested.push(directory);
      continue;
    }
    const split = commands(scripts.test, SHARDS[name]);
    split.forEach((command, index) =>
      legs.push({
        name:
          split.length === 1
            ? directory
            : `${directory} (${index + 1}/${split.length})`,
        package: directory,
        command,
      }),
    );
  }
  assert.ok(legs.length > 0, `No package to test in ${typescriptDir}`);
  return { legs, untested };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [typescriptDir] = process.argv.slice(2);
  assert.ok(typescriptDir, 'Usage: downstream-wow.mjs <wow typescript dir>');
  const { legs, untested } = plan(typescriptDir);
  // stdout is the step's $GITHUB_OUTPUT; the log gets the readable list.
  for (const { name, command } of legs) console.error(`${name}: ${command}`);
  for (const directory of untested)
    console.error(`${directory}: no test script, built and type-checked only`);
  console.log(`legs=${JSON.stringify(legs)}`);
}
