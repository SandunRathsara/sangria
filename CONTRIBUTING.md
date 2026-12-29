# Contributing to Sangria

Thanks for helping improve Sangria. Sangria is an MIT-licensed self-hosted
download manager: a Blood daemon wrapping `aria2c` and serving a Svelte 5 PWA
over `tailscale serve`.

## Prerequisites

- **Blood toolchain `0.0.26`**, pinned in `.blood-version`. Install the
  official release for your platform and verify its checksum. Guides and
  signatures live under
  `~/.blood/toolchains/v0.0.26/share/skill/` (`blood guide <topic>` and
  `blood show <name>`).
- **Clang 16 or newer** (Blood compiles through Clang).
- **Node.js LTS** (build-time only; there is no Node runtime dependency).
- **`aria2c` 1.36 or newer** (1.37.0 is the reference version).
- **`shellcheck`** for `install.sh` and `scripts/*.sh`.
- **Chromium** for Playwright. The config auto-detects `/usr/bin/chromium`,
  `/usr/bin/chromium-browser` or `/usr/bin/google-chrome`, or set
  `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

Repository rules for agents and humans are in [AGENTS.md](AGENTS.md). In
particular: never guess a Blood API (confirm with `blood show` or search
`std.sig`/`pkg.sig`), treat external data as untrusted so request handling
never traps the daemon, and do not add dependencies that are not already in
`daemon/package.blood` or `web/package.json`.

## Build, test and lint

Install web dependencies once:

```sh
cd web && npm ci
```

Run one gate, or all of them:

```sh
./scripts/check.sh all
./scripts/check.sh daemon
./scripts/check.sh web
./scripts/check.sh installer
```

`./scripts/check.sh` accepts one argument: `daemon`, `web`, `installer` or
`all` (default `all`). It runs:

- `daemon`: `blood check`, `blood lint`, `blood test`, `blood build -o sangria`
  in `daemon/`.
- `web`: `npm run check`, `npm run lint`, `npm test`, `npm run build`, plus the
  300 KiB gzip bundle budget check in `web/`.
- `installer`: `shellcheck` on `install.sh` and `scripts/*.sh`, plus the
  installer smoke test once present.

Fast daemon inner loop:

```sh
cd daemon && blood test <target>
```

Run the end-to-end suite (builds daemon and web, starts the local fixture
server and a real daemon with a real `aria2c`, runs the smoke check and any
`web/e2e/real/` Playwright specs, then tears everything down):

```sh
./scripts/e2e.sh
```

Run the Playwright mock suite against the mock daemon:

```sh
cd web && npx playwright test e2e/mock/
```

Run the real-daemon Playwright suite through the harness:

```sh
./scripts/e2e.sh
```

Build a release archive and `SHA256SUMS.txt` (default output `dist/`):

```sh
./scripts/build-release.sh
```

See `./scripts/build-release.sh --help` for `--out-dir`, `--target`,
`--version` and `--skip-build`. Supported targets are `linux-x86_64`,
`linux-arm64` and `macos-arm64`.

### Web development with the mock daemon

The mock daemon is a dependency-free Node server implementing the HTTP API,
SSE event stream and fixtures with simulated downloads:

```sh
# terminal 1: mock daemon on http://127.0.0.1:7264
node web/mock/server.mjs

# terminal 2: Vite dev server on http://127.0.0.1:5173 (proxies /api to 7264)
cd web && npm run dev
```

The mock supports scripted probe outcomes via magic host names (`ok.test`,
`slow.test`, `notfound.test`, `magnet`).

## Repository layout

```
daemon/        Blood daemon sources, sibling tests, package.blood
web/           Svelte 5 + Vite + TypeScript PWA, tests, mock daemon, e2e specs
scripts/       check.sh, e2e.sh, build-release.sh, fixture server, helpers
packaging/     systemd user unit and launchd plist templates
docs/          requirements, api-contract, design, manual acceptance, notes
fixtures/      shared API contract and link-validation fixtures
assets/        application icon and derived PWA icons
install.sh     POSIX sh installer and updater (--uninstall/--purge)
```

## Tests and fixtures

- Unit tests in `daemon/*_tests.blood` run without network and without a real
  aria2, using `Aria2.Fake`, `http.Client.Stub`, `std.sys.MemFs` and a test
  clock.
- Web unit tests in `web/tests/` run with Vitest and jsdom; Playwright specs
  in `web/e2e/mock/` use the mock daemon, and `web/e2e/real/` run against the
  real daemon via `scripts/e2e.sh`.
- API contract fixtures in `fixtures/` are checked by tests on both the daemon
  and web sides; do not change the contract without updating both.

## Reporting changes

Keep commits focused and describe behaviour and tests. Update
[CHANGELOG.md](CHANGELOG.md) under an Unreleased or new version heading for
user-visible changes. If you add a third-party library, icon or tool, update
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) with its licence. Do not
weaken, skip or delete tests to make the gate pass.
