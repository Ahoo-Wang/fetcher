/*
 * Copyright [2021-present] [ahoo wang <ahoowang@qq.com> (https://github.com/Ahoo-Wang)].
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may obtain a copy at http://www.apache.org/licenses/LICENSE-2.0
 */
import assert from 'node:assert/strict';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { commands, plan } from './downstream-wow.mjs';

function withPackages(packages, run) {
  const root = mkdtempSync(join(tmpdir(), 'downstream-wow-'));
  try {
    writeFileSync(join(root, 'AGENTS.md'), '');
    for (const [directory, manifest] of Object.entries(packages)) {
      mkdirSync(join(root, directory));
      writeFileSync(
        join(root, directory, 'package.json'),
        JSON.stringify(manifest),
      );
    }
    return run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const VIEW_ENGINE = {
  name: '@ahoo-wang/wow-view-engine',
  scripts: { test: 'vitest run --coverage && pnpm test:type' },
};

test('every Wow package gets a job, one this repository never heard of too', () => {
  withPackages(
    {
      'integration-test': {
        name: 'wow-integration-test',
        scripts: { test: 'vitest run' },
      },
      storybook: { name: 'wow-storybook', scripts: { test: 'vitest run' } },
      'wow-brand-new': {
        name: '@ahoo-wang/wow-brand-new',
        scripts: { test: 'node --test' },
      },
      'wow-client': {
        name: '@ahoo-wang/wow-client',
        scripts: { test: 'vitest run --coverage && pnpm test:type' },
      },
      'wow-types': { name: '@ahoo-wang/wow-types' },
      'wow-view-engine': VIEW_ENGINE,
    },
    root => {
      const { legs, untested } = plan(root);
      assert.deepEqual(
        legs.map(leg => leg.name),
        [
          'wow-brand-new',
          'wow-client',
          'wow-view-engine (1/4)',
          'wow-view-engine (2/4)',
          'wow-view-engine (3/4)',
          'wow-view-engine (4/4)',
        ],
      );
      assert.deepEqual(legs[1], {
        name: 'wow-client',
        package: 'wow-client',
        command: 'pnpm test',
      });
      assert.equal(legs[2].package, 'wow-view-engine');
      assert.deepEqual(untested, ['wow-types']);
    },
  );
});

test('a checkout without packages fails instead of testing nothing', () => {
  withPackages({}, root => assert.throws(() => plan(root), /No package/));
});

test('shards keep the arguments and run the other checks once', () => {
  assert.deepEqual(
    commands('vitest run --coverage --testTimeout=15000 && pnpm test:type', 2),
    [
      'vitest run --testTimeout=15000 --coverage.enabled=false --shard=1/2 && pnpm test:type',
      'vitest run --testTimeout=15000 --coverage.enabled=false --shard=2/2',
    ],
  );
});

test('a test script that is not a vitest run is not split', () => {
  assert.deepEqual(commands('pnpm test:unit && pnpm test:type', 4), [
    'pnpm test',
  ]);
});

const workflow = readFileSync(
  new URL('../workflows/downstream-wow.yml', import.meta.url),
  'utf8',
);

/** The text of one job, from its key to the next. */
function job(name) {
  const [, body] = workflow.split(new RegExp(`^  ${name}:\\n`, 'm'));
  assert.ok(body, `No job ${name}`);
  return body.split(/^  \S/m)[0];
}

test('every test job checks out the Wow commit the build job resolved', () => {
  assert.match(job('build'), /wow-sha: \$\{\{ steps\.plan\.outputs\.wow-sha/);
  assert.match(job('test'), /ref: \$\{\{ needs\.build\.outputs\.wow-sha \}\}/);
  assert.doesNotMatch(job('test'), /inputs\.wow-ref/);
});

test('the summary keeps the check name and waits for every other job', () => {
  const summary = job('wow-typescript');
  assert.match(summary, /^    name: Wow TypeScript against this fetcher$/m);
  assert.match(summary, /^    needs: \[build, test\]$/m);
  assert.match(summary, /^    if: always\(\)$/m);
});
