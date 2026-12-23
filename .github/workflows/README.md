# GitHub Actions workflows

Use pnpm 10.34.9 and Node 22/24. Node 20 reached end of life on 2026-04-30 and is no longer tested; the root `engines` asks for Node >=22.12.0, while the libraries keep declaring their own consumer range. Install with `--frozen-lockfile`.
PR updates cancel superseded runs; pushes to main and releases are not cancelled.
Jobs have explicit timeouts (5 minutes for scope/labels, 20 for quality/service
tests, 30 for browser acceptance and 45 for the Node test matrix).

| Workflow                         | Responsibility                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`                         | Build packages and run all package tests on Node 22/24. Node 24 collects and uploads coverage; Node 22 runs the same assertions, compiler/type checks and timeouts without coverage instrumentation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `quality.yml`                    | CI policy tests (including the agent-skill drift guard, `skills.test.mjs`), the dependency-direction check (no package, integration test or documentation example may depend on `@ahoo-wang/wow-*`, `@ahoo-wang/cosec-*` or `@ahoo-wang/fetcher-cosec`), changed-file formatting, the published-package type check (`package-types.mjs`: attw on each packed package under node10/node16/bundler, then a dual consumer — an `.mts` and a `.cts` importing the package in one strict `tsc` run under node16/nodenext — so `.d.ts` and `.d.cts` load together), read-only lint, all-package source type checks and documentation build. Its `Package load` jobs (`package-load.mjs`) load every entry of each packed package with `require()` and `import()` on Node 20.19.0 and 22.12.0, skipping a package whose `engines.node` excludes the version. |
| `pr-quality.yml`                 | Lightweight title/description checks, including edited events, without install/build.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `changes.yml`                    | Reusable conservative change classification. Workflows always start; irrelevant jobs skip without leaving workflow-level path checks pending.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `build-storybook.yml`            | Package build, story type check, one Storybook production build with its static index check, and Chromium interaction tests in two shards on separate runners, run from source without a package build. `STORYBOOK_BROWSERS` widens the matrix; see below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `integration-test.yml`           | Build the integration workspace and dependencies, type-check it, and run its `required` project: the integration cases that reach nothing outside the job, including the Fetcher and decorator suites against a local JSONPlaceholder (json-server, started by the Vitest globalSetup). Required, and part of release admission.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `integration-external.yml`       | Advisory, not required and not in release admission: the `external` integration project (`integration-test/test/external/`, the OpenAI-compatible provider behind the `FETCHER_LLM_*` secrets), then the JSONPlaceholder suites again against the live site. Runs nightly on the default branch and on dispatch, never on a pull request or a push. See below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `downstream-wow.yml`             | Advisory, not required: on changes to the core packages Wow consumes, build and pack them with `pnpm pack`, install the tarballs into a checkout of Ahoo-Wang/Wow through `pnpm.overrides`, and run Wow's TypeScript build and type checks, then its unit tests with one job per Wow package.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `downstream-cosec.yml`           | Advisory, not required: on changes to the packages CoSec takes as peers (`fetcher`, `eventbus`, `storage`), pack them, install the tarballs into a checkout of Ahoo-Wang/CoSec's `typescript/` workspace, and run its build, type checks and tests on CoSec's Node 22/24 legs with CoSec's pnpm; the job summary says whether CoSec's peer ranges admit the packed versions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `pr-labeler.yml`                 | Apply labels using trusted base configuration; never check out PR code in the write-permission workflow.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `deploy-wiki.yml`                | Build packages once, then Wiki and Storybook, deploy GitHub Pages.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `release.yml`                    | Admit the checked-out SHA against successful full CI and trusted quality checks before build/publish.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `gitee-sync.yml`, `renovate.yml` | Existing repository automation; unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

## Scope and gates

Any package, lockfile, root configuration, CI script or unknown path runs all
verification scopes. Only known independent paths narrow the work:

- `wiki/**`: documentation build.
- `stories/**`, `.storybook/**`: Storybook acceptance and documentation build.
- `integration-test/**`: integration tests and static checks (the advisory
  `integration-external.yml` does not run on pull requests).
- Root README/license, Markdown in `docs/**`, `skills/**` and anywhere under
  `packages/<name>/`, and PR/issue templates: formatting and metadata checks.
  A regression test requires that no package test reads a `.md` file, so
  package Markdown stays documentation only. Markdown next to any other change
  still runs every scope. Changes to executable root scripts remain full scope.

Main pushes and manual dispatch always run all scopes. Deleted and renamed paths
are included in classification: rename detection is disabled so both the old and
new paths are assessed. A real Git repository regression verifies source-to-docs
moves cannot skip code tests; invalid revisions fail closed. Errors while determining scope fail the job.
The source and regression cases live in `.github/scripts/ci-scope*`.

PR description structure is guided by the template, not brittle prose parsing.
The separate metadata workflow requires a Conventional Commit title and meaningful
body after removing template comments and empty headings. Editing PR prose does
not retrigger package builds or static/documentation checks.
Dependency bots obey the same minimum rules.

No repository branch/ruleset settings are changed by these workflows. If adding
required checks, use current job names: the removed standalone
`build-test-upload-coverage` job is replaced by Node 24 CI and Codecov checks.
At inspection, main had no classic branch protection and an active Copilot rule.
Recheck repository settings before changing enforcement.

## Required checks on `main` (maintainer setting)

`main` has no required status checks, so a pull request with auto-merge on
merges before its CI finishes (#1965 did). Branch protection is a repository
setting the maintainer owns; these are the checks it should require:

| Required check        | Workflow               | Why this one                                                     |
| --------------------- | ---------------------- | ---------------------------------------------------------------- |
| `CI gate`             | `ci.yml`               | Unit tests on Node 22 and 24, and combined coverage              |
| `Storybook gate`      | `build-storybook.yml`  | Storybook build, static verification and both interaction shards |
| `Integration gate`    | `integration-test.yml` | The required integration run (local JSONPlaceholder server)      |
| `Engineering Quality` | `quality.yml`          | Lint, format, type and package checks, CI script tests           |
| `PR Metadata`         | `pr-quality.yml`       | Conventional Commits title and a filled description              |

Require the gates, not the jobs behind them. A matrix job skipped by scope
reports its name unexpanded (`Node ${{ matrix.node-version }} / …`), so a
required `Node 22 / core` would never appear on a docs-only pull request and
would block it; and a job whose dependency failed reports `skipped`, which a
required check counts as passing. Each gate always runs and fails unless every
job it needs succeeded or was skipped by scope.

Leave advisory checks optional: `Wow TypeScript against this fetcher` and the
jobs it sums up, `Build and type-check Wow` and `Test wow-…`
(`downstream-wow.yml`), `Pack fetcher packages` and `CoSec TypeScript against
this fetcher / Node …` (`downstream-cosec.yml`), `Integration External`,
`Label Pull Request` and the `changes / changes` scope jobs. Codecov stays a release admission condition,
not a merge requirement (it does not report on every pull request).

**Codacy** is neither a merge nor a release check. It stopped analysing this
repository from 2026-09-28 to 2026-10-04 unnoticed, and when it runs it leaves
a second `Codacy Static Code Analysis` check `in_progress` forever, so pull
requests look pending; what it checks overlaps typescript-eslint and the type
and package checks. Nothing in the repository configures it (no config file or
badge): to remove it, uninstall the Codacy GitHub App for this repository and
remove the repository on app.codacy.com.

## Verification and cost

Local checks:

```sh
node --test .github/scripts/*.test.mjs
actionlint
pnpm -r --filter './packages/*' build
pnpm -r --filter './packages/*' exec eslint .
pnpm --dir integration-test exec eslint .
pnpm lint:stories
pnpm typecheck:stories
pnpm -r --filter './packages/*' exec tsc --noEmit --incremental false --composite false
VITEST_MAX_WORKERS=1 pnpm test:unit
pnpm --dir wiki build
```

Formatting uses Prettier already installed by the fetcher workspace, since the
root does not declare a direct Prettier dependency. Only changed files are checked;
no repository-wide rewrite is performed. Manual dispatch formats HEAD's diff
against its parent.

The skill drift guard (`skills.test.mjs`) checks only the shape of each skill's
`claude plugin eval` suite (`skills/<skill>/evals/<case>/`). Running the suites
is `pnpm eval:skills`: it needs a Claude login and spends money per run, so it
is local only and no workflow calls it.

The React package build checks generated declaration imports as a real consumer,
without source aliases, in addition to ESM context identity. The core runtime output
uses `core.es.js` so relative declaration imports of `./core` resolve to the
`core/index.d.ts` directory rather than the JavaScript entrypoint. Unit tests retain
existing type and architecture contract checks. Every package runs an explicit `tsc --noEmit` against built dependencies, once
in Engineering Quality. The integration job type-checks its sources as well. Build log diagnostics alone are not proof of a failing
exit status. Node 24 coverage JSON is retained as a seven-day artifact even when
a later uploader fails.

Baseline run 34383307720: Node 24 install 4s, build 74s, lint 29s, tests 1016s.
The changes remove one complete duplicate coverage build/test, two repeated lint
runs, the duplicate Storybook production build, and repeated integration install.
They do not reduce the Node matrix, browsers, test assertions or performance and
coverage thresholds. Actual elapsed-time improvement requires a new CI run;
runner load and cache state make local timing unsuitable for that claim.

Performance acceptance must run separately from CPU-heavy tests/builds. Keep
phase timings and failure artifacts; do not rerun a performance failure until it
passes. Distinguish source-repository/network failures from code defects.

## Secrets

Codecov, npm, optional LLM integration and mirroring secrets stay in GitHub
settings. Do not print them. No PR code is executed by the privileged
labeler. Coverage uploader failures fail Node 24 CI rather than being hidden.

Third-party pnpm/Codecov/labeler actions are pinned to verified commit SHAs.
`downstream-wow.yml` and `downstream-cosec.yml` read Ahoo-Wang/Wow and
Ahoo-Wang/CoSec anonymously with read-only `contents` permission, run on
`pull_request` (never `pull_request_target`), check out without persisted
credentials and receive no secrets.

## Release admission

`pnpm update-version <version>` versions every workspace package and
`scripts/publish-npm.sh` publishes every scoped one. The isolated
release-script test uses a fake publisher and a fake `npm view` and never
sends packages to npm.

Before building, the release workflow runs `scripts/release-version.mjs check`
(and the publisher runs it again): every versioned `package.json` must carry
the same version, written `MAJOR.MINOR.PATCH` or
`MAJOR.MINOR.PATCH-<lowercase word>.<number>` (`8.0.0-rc.1`; semver compares
prerelease identifiers by ASCII, so `8.0.0-RC1` would sort below
`8.0.0-beta.9`), the GitHub release's tag must be `v<version>`, and its
pre-release flag must match whether the version is a prerelease. Each package
is then published with an explicit dist-tag (npm refuses a prerelease without
one, and otherwise moves `latest` to whatever was published):

| Version                                        | dist-tag                                |
| ---------------------------------------------- | --------------------------------------- |
| prerelease (`8.0.0-rc.1`, `8.0.0-beta.2`)      | its word (`rc`, `beta`), never `latest` |
| stable, at or above the package's npm `latest` | `latest`                                |
| stable, below the package's npm `latest`       | `latest-<major>` (`latest-6`)           |

The last row keeps a maintenance release (6.x after 8.0.0) from taking
`latest` back; it is decided per package, so a package with no newer major
(`fetcher-cosec`) keeps `latest`. `NPM_DIST_TAG` overrides the choice but
cannot put a prerelease on `latest`.

`release-version.mjs plan` makes every npm lookup before the first package
goes out: each package's dist-tag and whether npm already has this version
(`npm view <name>@<version> version`). A lookup that fails other than with a
404 stops the release with nothing published. A package npm already has is
skipped and named in the log, so rerunning a release that stopped part-way
publishes only the rest. The publish loop reads the plan from its own file
descriptor, so a publisher that reads standard input (npm asking for a
one-time password) cannot swallow the remaining packages, and it exits
non-zero unless published plus skipped equals the number of planned packages.

Admission reads `git rev-parse HEAD` after checkout (including release tags), then
requires the latest successful `push` or `workflow_dispatch` run for that SHA of
CI, Engineering Quality, Build Storybook and Integration Test (Generator Test
moved to the Wow repository with the generator; a regression test requires
every listed workflow to exist). The advisory Integration External is
deliberately absent: a third-party outage must not hold a release.
PR runs are excluded because they may test a synthetic merge. Main pushes now
also run Storybook delivery verification. Missing/pending/failed checks block;
manual dispatch of the verification workflows can validate another release SHA.
Codacy is not a release gate: it stopped analysing this repository after
2026-09-28 unnoticed and held the 6.0.0 release, and lint, types, the package
checks, tests and Codecov already cover what it checked (5.x dropped it in
#1919). Codecov project checks
must come from the Codecov App; when no such Check Run exists, the latest
`codecov/project` commit status must be successful and authored by the
`codecov[bot]` Bot account. A failed Check Run cannot fall back to a status.
No npm publish command is invoked by policy tests or local admission verification.

Default `pnpm test:unit` still collects coverage. `test:no-coverage` scripts retain
all existing commands and timeouts; a regression check prevents the
compatibility suite from drifting away from the default suite. Coverage thresholds
remain unchanged and enforced by Node 24.

## Critical-path follow-up

Completed Node 20/22 compatibility tests in run 34415983833 took 711s/665s;
builds took 40s/32s. Coverage removal alone did not eliminate the long test path.
Use the locally validated scheduler (one workspace at a time, two Vitest workers)
instead of several workspaces each with one worker. All assertions remain.

Storybook run 34415983847 took about eight minutes: interactions 111s and
delivery 285s were sequential. They now use independent runners; the delivery job keeps its package build and the interaction shards run from source.

Interactions run on Chromium; `STORYBOOK_BROWSERS=chromium,firefox,webkit pnpm
test:storybook` runs the matrix locally.
This trades one additional setup/build for overlap. Actual wall-clock savings
must be measured on the new CI run, not inferred from local hardware.

## Shard the Storybook interactions

Storybook interactions run as `Storybook interactions (n/2)`, each a Vitest
`--shard` of the same suite, with the Playwright browser download cached by
version. They build no package: `.storybook/main.ts` resolves every workspace
package to its source, and a regression test requires that alias list to name
every directory in `packages/`. The delivery job still builds, because
`typecheck:stories` checks the stories against the built declarations.

## One suite, two Node versions

Since the Wow packages moved to the Wow repository (migration step 3′: Wow
client, React hooks, view engine and generator; the frozen viewer stays on the
`5.x` branch), each Node version runs a single `core` suite with every package.
The partition regression uses pnpm's actual workspace selection to require
every package exactly once; the matrix keeps its `suite` axis so a future split
is a one-line change.

Node 24 artifacts preserve `packages/<name>/coverage/coverage-final.json` paths.
Node 24 (`node24`) is split from the Node 22 compatibility matrix
(`build-and-test`), so the combined coverage job waits for the Node 24 job only.
Compatibility jobs still gate CI. The coverage job requires a valid JSON report
from every package before uploading once.

## Advisory external integration

The integration cases that call a host on the public internet live in
`integration-test/test/external/` (Vitest project `external`, `pnpm
test:it:external`) and run only in `integration-external.yml`. That workflow is
not a required check and `release-admission.mjs` does not list it, so a
third-party timeout (the LLM provider's connect timeouts forced repeated reruns
of required runs) blocks neither a merge nor a release. It has no
`continue-on-error`: a failure still shows as a red run, to be read as "a live
service disagreed" first and a regression second. The `FETCHER_LLM_*` secrets
go only to this workflow; without them the LLM cases skip. It runs nightly on
the default branch and on dispatch, not on pull requests or pushes, so an
outage does not turn every change red; dispatch it on a branch to try a change
against the live services before merging.

The Fetcher and decorator JSONPlaceholder suites keep their end-to-end coverage
in the required run: `integration-test/test/jsonplaceholder/globalSetup.ts`
starts json-server 0.17 with JSONPlaceholder's own fake-write mode on a free
local port, serving a fixture cut from the real dataset, and publishes it as
`JSONPLACEHOLDER_BASE_URL`. The advisory workflow then runs the same suites
with `JSONPLACEHOLDER_BASE_URL=https://jsonplaceholder.typicode.com` (a set
variable skips the local server), so drift between the fixture and the live
service shows up there. A regression test in `release-admission.test.mjs`
requires that the required run keeps excluding `test/external/`, starts the
local server, fails on an empty run (no `--passWithNoTests`) and receives no
secrets.

## Downstream Wow check

`downstream-wow.yml` runs when a pull request or a push touches a core package
the Wow TypeScript packages consume — `fetcher`, `decorator`, `eventstream`,
`openapi`, or `react` (plus `pnpm-workspace.yaml`, `downstream-wow.yml`,
`.github/scripts/downstream-overrides.mjs` or
`.github/scripts/downstream-wow.mjs`). It is advisory: nothing requires it, and
a failure means "Wow will need a change when it picks up this fetcher version",
not "this change is wrong".

- `Build and type-check Wow` builds all workspace packages, packs each with
  `pnpm pack` (rewriting `workspace:` and `catalog:` ranges so each tarball
  installs like a published package), checks out Ahoo-Wang/Wow's `main`, merges
  the packed tarballs into Wow's `pnpm.overrides` via
  `downstream-overrides.mjs`, installs without a frozen lockfile, and runs Wow's
  TypeScript build and type checks. It hands the tarballs, the lockfile and the
  built `dist` directories to the test jobs as one artifact.
- `Test wow-…` runs one Wow package's tests on its own runner, at the Wow commit
  the first job resolved, so the jobs agree even when Wow's `main` moves
  meanwhile. The red job names the package.
- `Wow TypeScript against this fetcher` fails unless the build and every test
  job succeeded.

`downstream-wow.mjs` reads the test jobs from Wow's `typescript/` directory, so
a package Wow adds is tested without a change here. It leaves out
`wow-integration-test` and `wow-storybook`, as Wow's own `pnpm test` does, and
splits `wow-view-engine` into four Vitest shards, as Wow's `ci.yml` does; the
type checks in its `test` script run with the first shard, and coverage is off
in the shards.

The tests used to share one runner. On a slow one they ran into Wow's own time
limits: run 51217748318 (2026-12-23) failed twice on timeouts alone, which hid
whether anything was incompatible. The limits themselves are unchanged. The case
that failed both times, in `wow-generator`'s `regeneration.test.ts`, took 5.9 to
10.8 of its 15 seconds in 12 runs of Wow's own CI, one package to a runner.

## Downstream CoSec check

`downstream-cosec.yml` runs when a pull request or a push touches a package the
CoSec clients take as a peer — `fetcher`, `eventbus`, `storage` — or the root
`package.json` and `pnpm-workspace.yaml` that shape their build. One job builds
and packs every package with this repository's toolchain; then, on each of
CoSec's TypeScript CI legs (Node 22.23.4 and 24.22.2, copied from CoSec's
`ci.yml`), it checks out Ahoo-Wang/CoSec's `main`, installs the pnpm version
that CoSec's `packageManager` pins (read from the checkout's
`typescript/package.json`, so a pnpm upgrade in CoSec needs no change here),
adds `overrides:` for the tarballs to that checkout's
`typescript/pnpm-workspace.yaml` (where CoSec keeps its pnpm settings), installs
without freezing the lockfile, and runs CoSec's build, type checks, workspace
script tests and package tests. `allowBuilds` and `minimumReleaseAge` stay as
CoSec sets them. `pnpm test:host` is not run: it needs a CoSec host built with
Gradle, which CoSec's own CI covers.

Each step runs every package (`pnpm -r --no-bail`), and a step runs whenever
the steps it needs passed, so one failure does not hide another. The job
summary (`downstream-cosec.mjs`) names the CoSec commit tested, the pnpm that
ran against the one CoSec pins, each peer range CoSec declares (resolved
through its `catalogs.peers`), the version packed here and whether the range
admits it, and on failure the step and the CoSec packages that failed. An
unmet range is not a failure: it means CoSec widens the range when it takes
this fetcher version. The summary never fails the job itself: when it cannot
read CoSec's peer ranges or a per-package report (CoSec changed how it writes
them, say), it says so in one line and reports the rest.

It is advisory, like the Wow check: a failure means "CoSec will need a change
when it picks up this fetcher version", and by the agreed convention fetcher
tells CoSec. Only CoSec `main` is tested for now. After CoSec 8.0 GA a second
leg at the latest `v8.*` tag is planned; a release tag is not red on its own the
way `main` can be, so that leg is the candidate for a required check.
