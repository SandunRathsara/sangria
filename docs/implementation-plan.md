# Sangria — Implementation plan

Version 1.0 (2026-12-29). Read together with [requirements.md](requirements.md) (what to build), [api-contract.md](api-contract.md) (the seam between daemon and web app), `docs/design/` (wireframes, mockups, tokens, microcopy) and [model-research.md](model-research.md) (evidence behind section 9).

**Audience.** An orchestrator agent — Gemini Neon, run through the Antigravity CLI inside T3 Code — that directs worker agents — DeepSeek V4.1 Flash 1214, run on the Pi harness with the OpenCode Go subscription — to implement the whole product in one run. Section 9 is the operating manual for that run. Sections 2–7 are the design every task must follow. Section 8 is the task list.

**Orchestrator: read in this order.** This file fully → requirements.md → api-contract.md → `docs/design/README.md` → then start at task T-00.

---

## 1. Outcome

When the last task is accepted:

- `main` contains the daemon, the web app, the installer, packaging, CI and release workflows and user docs.
- `scripts/check.sh all` and the end-to-end suite pass locally and in CI.
- Every **M** requirement is mapped to a passing test or a manual-acceptance step in `docs/STATUS.md`.
- A release can be cut by pushing a tag. Section 11 lists the few steps only the owner can do.

---

## 2. Architecture

```
 phone / laptop (tailnet)                         host computer
┌────────────────────────┐   HTTPS (Tailscale)  ┌──────────────────────────────────────────────────────┐
│ Sangria PWA (Svelte)   │ ───────────────────▶ │ tailscaled: `tailscale serve` terminates TLS         │
│  service worker        │ ◀─────────────────── │        │ http://127.0.0.1:7264                       │
└────────────────────────┘   REST + SSE         │        ▼                                             │
        ▲                                       │ sangria daemon (Blood, one process)                  │
        │ Web Push (via browser vendor)         │   HTTP server: /api/*, /api/events, static web/      │
        │                                       │   engine tick (1 s) · probes · store · locations     │
 ┌──────┴───────────────┐   HTTPS (outbound)    │   push sender (background lane)                      │
 │ FCM / APNs / Mozilla │ ◀──────────────────── │        │ JSON-RPC over http://127.0.0.1:7265         │
 └──────────────────────┘                       │        ▼                                             │
                                                │ aria2c child process ──▶ files in the chosen folders │
                                                │ state: ~/.local/share/sangria/data/*.json            │
                                                └──────────────────────────────────────────────────────┘
```

Key decisions (do not revisit without the owner):

| # | Decision | Reason |
|---|---|---|
| D-1 | One daemon process that supervises `aria2c` as a child | One service unit on both OSes; aria2 dies with the daemon |
| D-2 | Talk to aria2 by JSON-RPC over loopback HTTP, **polling once per second** with one `system.multicall` | No WebSocket client state machine; one code path; 1 s meets DL-4 |
| D-3 | Metadata preview is done **by aria2 itself**: `dry-run` for HTTP/FTP, `pause-metadata` for magnets | Works for every scheme aria2 accepts; the daemon needs no FTP or HTTPS download code; verified (section 3) |
| D-4 | Browser updates over **Server-Sent Events**, with a polling fallback in the client | Simple, auto-reconnecting, works through `tailscale serve` |
| D-5 | State in **JSON files** written atomically, not a database | Small data, `@derive(std.Json)` only, inspectable, fewest moving parts in a pre-alpha language |
| D-6 | Web assets ship as a `web/` directory beside the binary | Blood has no embedding facility we rely on (C-3) |
| D-7 | The HTTP thread never does internet I/O. aria2 RPC (loopback, milliseconds) is allowed on it; push sends go to a background lane | A slow remote server must never freeze the UI (NTF-6) |
| D-8 | Contract-first: object shapes, service interfaces and fixtures are written before any implementation | Lets daemon and web app be built in parallel by independent workers |
| D-9 | Web app is a plain Vite + Svelte 5 + TypeScript single-page app; no SvelteKit, no UI kit, no CSS framework; only runtime dependency is `svelte` | Smallest bundle and smallest surface for workers to get wrong |
| D-10 | Installer is one idempotent POSIX `sh` script; re-running it is the update path and the repair path | INS-10 |

---

## 3. Facts already verified (2026-12-29, Linux x86-64, Blood 0.0.26, aria2 1.37.0)

These were checked by hand while writing this plan. Workers may rely on them.

1. `blood new`, `blood pkg add http`, `blood pkg lock`, `blood build -o hello` work on a machine with Clang 21; a minimal HTTP server built in 7 s to an 820 KB binary that links only against glibc.
2. That server answered `GET /hello/{name}` and exited with status 0 on SIGTERM using `http.listen` + `std.sys.Signals.open([.Int, .Term])` + `http.serve_on_signals`.
3. `blood pkg add http` requires these lines in `package.blood` (then `blood pkg lock`):
   ```
   deps:   Dep { name: "http", source: .Blood, caps: [.Clock, .Fs, .Net, .Process, .Random, .Scheduler] }
   grants: Grant { via: ["http", "schedule"], caps: [.Clock] }
           Grant { via: ["http", "tls"], caps: [.Fs] }
           Grant { via: ["http", "tls.io"], caps: [.Fs, .Net] }
   ```
4. aria2 dry-run probe over RPC: `aria2.addUri` with `{"dry-run":"true"}` on an HTTPS URL finished with `status: "complete"`, the correct `totalLength`, the file name in `files[0].path`, and **no file on disk**. This is the HTTP/FTP preview mechanism (api-contract §9.4).
5. The pinned toolchain's signature index lists everything the design needs. Names to look up with `blood show <name>`:
   - Server: `http.App`, `http.Exchange` (with `Outcome.Reply` / `Outcome.Sse`), `http.serve_exchange_on`, `http.serve_on_signals`, `http.ServeOptions` (`tick_ms`), `http.Ticker`, `http.TickAction`, `http.Request.json/param/header/query`, `http.Response.json/text/with_header`, `http.unmatched_response`.
   - SSE: `http.SseHub` (`subscribe`, `publish`, `push_to`), `http.SseHub.Memory`, `http.SseFrame`, `http.SseConfig` (`heartbeat_ms`).
   - Static files: `http.serve_file`, `http.FileOptions`.
   - Client: `http.Client`, `http.ClientRequest`, `http.ClientFetch(http.ClientFetchConfig { allow_http, allow_private_ips })`, `http.Client.Stub` + `http.ClientStubCtrl` for tests, `http.TestServer`, `http.Call.Loopback`.
   - Background work: `http.WorkerPool`, `http.WorkerLane`, `std.tasks`.
   - Processes and signals: `std.sys.command`, `std.sys.spawn_io`, `std.sys.Process.kill/pid/self_path`, `std.sys.Signals`.
   - Crypto for Web Push: `tls.p256_public`, `tls.p256_shared`, `tls.ecdsa_p256_sign`, `std.crypto.hkdf_sha256_extract/expand`, `std.crypto.aes_gcm_seal`, `std.sys.Random`.
   - Data: `@derive(std.Json)`, `std.json.encode/decode`, `std.sys.Fs`, `std.sys.MemFs` (tests), packages `config` / `toml`.

Not yet verified — each is a spike in Phase 0 with a named fallback (section 10): the exact SSE-plus-tick server pattern, a cleartext loopback client call from Blood, child-process supervision, off-thread work, the Web Push cryptography against the RFC 8291 test vector, and the magnet `pause-metadata` + `changeOption(dir)` flow.

---

## 4. Repository layout

Module names are normative. Exact Blood file and directory conventions are confirmed in T-00 and recorded in `AGENTS.md`; if the toolchain requires a flatter layout, keep the module names as file names.

```
sangria/
├── README.md  LICENSE  CONTRIBUTING.md  CHANGELOG.md  THIRD-PARTY-NOTICES.md
├── AGENTS.md                     rules every agent follows (written in T-00)
├── VERSION                       single source of the version number
├── .blood-version                pinned toolchain version (0.0.26)
├── install.sh
├── assets/icon.svg
├── docs/
│   ├── requirements.md  api-contract.md  implementation-plan.md  model-research.md
│   ├── design/                   README.md, design-spec.md, tokens.css, icons.svg, wireframes.md, mockups/, screens/
│   ├── blood-notes.md            verified Blood patterns and known issues (T-06; appended to all run long)
│   ├── STATUS.md                 task board and requirement traceability (orchestrator only)
│   └── manual-acceptance.md      checklist for the owner (T-67)
├── fixtures/                     contract fixtures shared by both sides (T-07)
│   ├── links.json                link-validation vectors
│   ├── state.json  download.*.json  probe.*.json  location.json  server.json  errors.json
├── daemon/                       Blood package `sangria`
│   ├── package.blood
│   ├── main.blood                CLI entry and wiring
│   ├── version.blood  config.blood  paths.blood
│   ├── model.blood               all API and store types
│   ├── services.blood            service interfaces (signatures only)
│   ├── links.blood
│   ├── store.blood
│   ├── aria2_rpc.blood  aria2_fake.blood  aria2_supervisor.blood  aria2_map.blood
│   ├── engine.blood  engine_actions.blood  engine_recovery.blood
│   ├── probes.blood
│   ├── locations.blood  fsbrowse.blood
│   ├── api_guard.blood  api_static.blood  api_routes.blood  api_downloads.blood  api_locations.blood  api_events.blood
│   ├── push_vapid.blood  push_ece.blood  push_sender.blood
│   ├── doctor.blood
│   └── *_tests.blood             one test file beside each module
├── web/
│   ├── package.json  vite.config.ts  tsconfig.json  index.html
│   ├── public/                   manifest.webmanifest, sw.js, icons/
│   ├── src/
│   │   ├── main.ts  App.svelte  app.css  tokens.css (copied from docs/design)
│   │   ├── lib/api/              types.ts, client.ts, events.ts
│   │   ├── lib/stores/           downloads, probes, locations, server, connection, toasts, settings (`*.svelte.ts`)
│   │   ├── lib/                  links.ts, format.ts, strings.ts, clipboard.ts, push.ts, pwa.ts, router.ts
│   │   ├── components/           names exactly as in docs/design/design-spec.md
│   │   └── routes/               Downloads, DownloadDetail, Locations, Settings, Share
│   ├── mock/server.mjs           contract-faithful fake daemon with simulated downloads
│   ├── tests/                    Vitest unit and component tests
│   └── e2e/                      Playwright: `mock/` specs and `real/` specs
├── packaging/                    sangria.service, dev.sangria.daemon.plist (reference copies of what install.sh writes)
├── scripts/                      check.sh, dev.sh, e2e.sh, build-release.sh, fixture-server.mjs, verify-task.sh
├── spikes/                       Phase 0 experiments (kept, not shipped)
└── .github/workflows/            ci.yml, release.yml
```

Shared files — **orchestrator-owned, workers never edit them**: `docs/*` except `docs/blood-notes.md` (append-only for workers), `fixtures/*`, `daemon/package.blood`, `daemon/model.blood`, `daemon/services.blood`, `web/package.json`, `web/src/lib/api/types.ts`, `web/src/lib/strings.ts`, `scripts/check.sh`, `AGENTS.md`, `VERSION`.

---

## 5. Daemon design (Blood)

### 5.1 Services and layers

Blood's `service` (interface) and `layer` (implementation) are the unit of decomposition. T-07 writes the interfaces; each later task supplies one live layer and tests it against fakes.

| Service | Operations (sketch — exact signatures fixed in T-07) | Live layer | Test layer |
|---|---|---|---|
| `Aria2` | `add_uri`, `tell_all` (one multicall: active + waiting + stopped), `tell_status`, `get_files`, `pause`, `unpause`, `remove`, `remove_result`, `change_option`, `version`, `save_session`, `shutdown` | `Aria2.Rpc` (HTTP JSON-RPC) | `Aria2.Fake` — scriptable in-memory engine |
| `Supervisor` | `state`, `tick`, `stop` | `Supervisor.Process` | `Supervisor.Fixed(state)` |
| `Store` | load and save for downloads, locations, push subscriptions, VAPID keys | `Store.Files(dir)` over `std.sys.Fs` | same layer over `std.sys.MemFs` |
| `Locations` | list, create, update, delete, reorder, `fs_list`, `mkdir`, `resolve(location_id or dir)` | `Locations.Live` | uses `MemFs` |
| `Probes` | `create(text)`, `get`, `retry`, `cancel`, `take(id)`, `tick(jobs, now)` | `Probes.Live` | — |
| `Engine` | `state`, `detail`, `start`, `pause`, `resume`, `retry`, `remove`, bulk actions, `tick(jobs, now)`, `recover` | `Engine.Live` | `Engine.Fake` for API tests |
| `Events` | `publish(Event)` | `Events.Sse` (wraps `http.SseHub`) | `Events.Recorder` |
| `Push` | `config`, `subscribe`, `unsubscribe`, `test`, `notify(Download)` | `Push.Live` | `Push.Recorder`, `Push.Off` |

### 5.2 The tick

One function runs once per second on the server's tick hook, in this order:

1. `Supervisor.tick` — start, health-check or restart aria2c. If the engine is not `running`, publish a `server` event on change and stop here.
2. `Aria2.tell_all` — one round trip returning every job.
3. `Probes.tick(jobs)` — advance probes; expire those older than 30 min; publish `probe` events.
4. `Engine.tick(jobs)` — for every stored unfinished download, map its job to the API fields, follow magnet metadata jobs to their real job, detect completion and failure, publish `download` events for changed downloads only, call `aria2.removeDownloadResult` for jobs that reached a final state.
5. Persist: status changes are saved immediately; progress of running downloads is saved at most every 10 s.
6. For each download that just reached `completed` or `failed`: `Push.notify` (enqueue only — never sends inline).
7. Publish a `server` event if total speed or active count changed.

A failed RPC call inside the tick is logged and the tick ends; the next tick retries. Nothing in the tick may trap.

### 5.3 Download state machine

```
            start ──▶ queued ──▶ downloading ──▶ completed
                        ▲  │          │  ▲            
   (magnet) preparing ──┘  ▼          ▼  │ resume     
                         paused ◀── pause             any unfinished ──error──▶ failed ──retry──▶ queued
```

- `start` validates the directory (LOC-7) before creating anything.
- `retry` re-adds the same source to the same directory with the same name and keeps the download ID.
- `remove` works from any state; file deletion follows SEC-6 and api-contract §9.7.
- At startup `Engine.recover` runs once after the engine is `running`: downloads whose job aria2 restored continue; unfinished downloads whose job is gone are re-added from their source (REL-3); aria2 jobs that belong to no stored download (stale probes, orphans) are removed.

### 5.4 HTTP layer

- One `http.Exchange` (or `http.App`, per the T-01 spike) with a route table. Handlers are thin: guard → decode → call a service → encode.
- `api_guard`: `Host` allow-list, `Origin` and content-type checks, body limit, security headers (SEC-2, 3, 9, 10). It runs before every handler, including static files and the event stream.
- Errors use one function that turns a typed failure into the body of api-contract §5.1.
- `api_events`: subscribe the connection to the hub, then push a `state` frame to that connection only; heartbeat 15 s.
- `api_static`: `http.serve_file` from the web directory with the cache rules of api-contract §3.6 and the single-page-app fallback. Web directory resolution order: `SANGRIA_WEB_DIR`, else `web/` next to the executable (`std.sys.Process.self_path`).

### 5.5 Rules for all Blood code in this project

1. **Never guess an API.** Before using any `std` or package function, confirm it with `blood show <name>` or by searching the signature index (`rg -i '<word>' ~/.blood/toolchains/v0.0.26/share/skill/std.sig` and `pkg.sig`). Never load those two files whole.
2. **No traps on external data.** In any code reached from a request, a file, or an aria2 response: use `get_view` / `get` instead of `v[i]`, `parse_u64(...)` with error handling, `checked_add` or equivalents instead of bare arithmetic on parsed numbers, and never slice a `str` at an unchecked offset. A trap kills the daemon.
3. Inner loop: edit a little, run `blood test <target>`. Finish gate: `blood check`, `blood lint`, `blood build`. All three must be clean.
4. Tests run without network and without a real aria2: provide `Aria2.Fake`, `http.Client.Stub`, `std.sys.MemFs`, a test clock. Integration tests that need real aria2 live in `scripts/e2e.sh` only.
5. Use packages that exist (`http`, `config`/`toml`, `schedule` for back-off) instead of writing your own. Do not add a dependency that is not already in `daemon/package.blood`; ask the orchestrator.
6. Read `blood guide <topic>` when stuck (`language`, `ownership`, `effects`, `concurrency`, `testing`, `traps`, `packages`), and `docs/blood-notes.md` first of all.
7. When a compiler error or behaviour costs more than ten minutes, add a three-line entry to `docs/blood-notes.md` under "Known issues" (symptom, cause, fix).

---

## 6. Web app design

- **Source of truth for look and wording:** `docs/design/`. Start at its `README.md`, which maps every screen and state to a mockup, screenshots, requirement IDs and component names. Components are named as in `design-spec.md` §3; CSS variables come from `tokens.css` unchanged; icons come from `icons.svg` only; every user-visible string comes from the microcopy tables (`design-spec.md` §8) via `src/lib/strings.ts`. Workers do not invent colours, spacings, components, icons or text. Class names and markup structure are taken from the matching `mockups/*.html` file; `wireframes.md` is the text fallback.
- **The implementation warnings in `design-spec.md` §10 are binding.** In particular: the Content-Security-Policy forbids inline `style="…"` attributes and inline scripts, so dynamic values are set with Svelte's `style:--name={value}` and the theme is applied by a small same-origin `theme.js` loaded in `<head>`; Safari 16.4 lacks CSS nesting, `light-dark()`, `popover` and `@starting-style`; `mockup.css` §27, `mockup.js` and the `.is-*` classes exist only for the static mockups.
- **Counts.** The filter-tab counts for Completed and Failed come from `server.completed_total` and `server.failed_total`; the header's "N downloading" is `server.active_count`.
- **State.** Svelte 5 runes in `lib/stores/*.svelte.ts`. `events.ts` owns the `EventSource`: on `state` replace everything; on other events upsert; on failure back off 1 s → 15 s; after three consecutive failures switch to polling `GET /api/state` every 2 s while still retrying the stream every 30 s. The `connection` store exposes `connected | reconnecting | engine_down` for the banner (DL-11).
- **Progress smoothness (DL-4, DL-5).** The store keeps server values; the card animates the bar with a CSS transition on `transform: scaleX()` lasting the update interval, and never renders a lower percentage than it has already shown for the same download while it is `downloading`.
- **Routing.** A 60-line history router: `/` (list), `/downloads/:id` (detail; side panel from 1100 px), `/locations`, `/settings`, `/share` (share target → opens the add dialog with the shared text), and `?add=1` to open the add dialog.
- **Clipboard (ADD-3).** `clipboard.ts`: `navigator.clipboard.readText()` inside the click handler that opens the dialog; any rejection or missing API → show the Paste button; validate with `links.ts` (same vectors as the daemon, `fixtures/links.json`).
- **Service worker (`public/sw.js`, hand-written).** Precache the app shell (the build injects the asset list and a build ID); cache-first for `/assets/*`; stale-while-revalidate for the shell document; never intercept `/api/*`; `push` and `notificationclick` handlers per api-contract §7; on a new version, tell open pages so they can show "Update available — reload" (PWA-3).
- **Manifest.** Name, icons (192, 512, maskable — generated from `assets/icon.svg` at build), `display: standalone`, colours from tokens, `share_target` with `method: GET`, `action: /share`, params `title`, `text`, `url`.
- **Mock daemon (`mock/server.mjs`).** A dependency-free Node script that implements every endpoint and the event stream of api-contract.md from the fixtures, with simulated downloads that progress, pause, fail and complete on a timer, and scripted probe outcomes chosen by magic host names (`ok.test`, `slow.test`, `notfound.test`, `magnet` with delayed metadata). All web tasks develop and test against it.
- **Budgets.** No runtime dependency other than `svelte`. No web fonts unless the design spec bundles one. First load ≤ 300 KiB compressed (REL-5), checked by a script in `scripts/check.sh web`.

---

## 7. Installer, packaging, CI

- **Release archive:** `sangria-<version>-<linux-x86_64|linux-arm64|macos-arm64>.tar.gz` containing `sangria`, `web/`, `LICENSE`, `README.md`; plus one `SHA256SUMS.txt` per release.
- **`scripts/build-release.sh`:** builds the web app, builds the daemon in release mode, assembles and checksums the archive. Used by CI and by local smoke tests (`SANGRIA_TARBALL`).
- **`install.sh` flow:** refuse root → detect platform → check `curl`, `tar`, SHA tool → ensure `aria2c` (package manager) → fetch or take the archive → verify → unpack to `versions/<v>` → switch `current` → write default config if absent → write and start the service (systemd user unit with `Restart=always`, `KillMode=control-group`, an explicit `PATH`; or LaunchAgent with `RunAtLoad`, `KeepAlive`) → enable linger → wait for `/api/health` → `tailscale serve --bg --https=<port> http://127.0.0.1:<port>` (try without `sudo`, then with, printing the command) → print the `https://<name>.ts.net` address (from `tailscale status --json`, parsed without `jq`). Each step prints one status line; each failure prints what to do next (INS-9).
- **CI (`ci.yml`):** on push and pull request: install the pinned Blood toolchain from the release archive with checksum verification, Clang ≥ 16, Node LTS, aria2; run `scripts/check.sh all`; run `scripts/e2e.sh`; run the installer smoke test in a clean container.
- **Release (`release.yml`):** on tag `v*`: check tag equals `VERSION`; matrix build on the oldest available Ubuntu x86-64 and arm64 runners (to keep the glibc requirement low; install a newer Clang there) and on macOS arm64; upload archives and `SHA256SUMS.txt` to a GitHub release with notes from `CHANGELOG.md`.

---

## 8. Tasks

Conventions:

- **Who:** `O` = the orchestrator does it itself. `W` = a worker. `W*` = a worker, and the orchestrator reviews the full diff line by line before merging (security-sensitive or easy to fake).
- **Think:** the worker's thinking level (`low`, `high`, `max`).
- Every task ends with the gate named in **Accept**. `check daemon` means `scripts/check.sh daemon`, and so on.
- Target size is 15–40 minutes of worker time. If a task turns out larger, the orchestrator splits it before delegating; it does not hand a worker a bigger job.

### Phase 0 — Foundation (sequential except T-02…T-05, which run in parallel)

**T-00 Scaffold** · O
- Create the layout of section 4: `daemon/` package named `sangria` with the http dependency and grants, a hello server; `web/` Vite + Svelte 5 + TypeScript app with ESLint, Prettier, `svelte-check`, Vitest, Playwright; `LICENSE` (MIT), `.gitignore`, `VERSION` (`0.1.0`), `.blood-version`.
- Write `scripts/check.sh` with scopes `daemon`, `web`, `installer`, `all` (MNT-2) and `scripts/verify-task.sh <task-id>` (section 9.5).
- Write `AGENTS.md`: section 5.5 and section 9.4 of this plan verbatim, the exact build and test commands, file-ownership rule, report format.
- Decide and record how parallel work trees share or isolate the Blood store (`BLOOD_DB`): run two builds in two work trees at once; if they interfere, every work tree sets `BLOOD_DB=$PWD/.blood-db` (git-ignored).
- Create `docs/STATUS.md` with one row per task and one row per **M** requirement.
- Accept: `check all` passes on the scaffold; the hello daemon serves the Vite build's `index.html`.

**T-01 Spike A: server pattern** · O
- In `spikes/server/`: one runnable program with (a) JSON routes with path parameters and request bodies, (b) an SSE endpoint that sends a snapshot frame to the new connection and then broadcast frames, (c) a 1-second tick that publishes a counter to all subscribers, (d) static files with single-page-app fallback and custom headers, (e) a guard that rejects by `Host`, (f) clean SIGTERM shutdown.
- Accept: `curl -N` shows the snapshot then one frame per second; two concurrent SSE clients both receive frames; the guard returns 403; a test using `http.TestServer` or `http.Call.Loopback` passes.

**T-02 Spike B: aria2 link** · W · max
- In `spikes/aria2/`: write the config file with mode 0600; spawn `aria2c` with `--conf-path` and `--stop-with-process`; wait until `aria2.getVersion` answers over cleartext loopback HTTP from Blood; run `addUri` with `dry-run`; parse `tellStatus`; send `system.multicall`; shut down with `aria2.shutdown`; detect that the child exited; kill a stuck child.
- Accept: the program prints version, name and size for a URL served by a local file server, leaves no `aria2c` process behind, and has a test with `http.Client.Stub`.

**T-03 Spike C: background lane** · W · max
- In `spikes/background/`: from a request handler or tick, hand a job to a background task that performs a slow outbound HTTPS GET and returns its result, while the server keeps answering other requests. Show how shared state is passed safely.
- Accept: with a 5-second remote delay, `/ping` still answers in under 50 ms; the result becomes visible on a later request.

**T-04 Spike D: Web Push cryptography** · W* · max
- In `spikes/push/`: reproduce the RFC 8291 Appendix A example byte for byte (ECDH P-256, HKDF-SHA-256, AES-128-GCM, `aes128gcm` framing); produce an ES256 VAPID JWT (raw 64-byte `r‖s` signature, converting from DER if the library returns DER) and verify it; generate a key pair and print the uncompressed public key as base64url.
- Accept: the test comparing against the RFC vector passes. **Go/no-go:** if it cannot be made to pass within the task budget, record why in `docs/blood-notes.md` and apply fallback R-3 (section 10).

**T-05 Spike E: magnet flow** · W · high
- A shell script with `curl` against a real `aria2c`: run the flow of api-contract §9.5 with a well-seeded, legal test torrent (for example a current Linux distribution image); record the exact JSON seen at each step; confirm that `changeOption` moves a paused torrent's `dir` and that nothing is written before `unpause`. If not, test and document fallback B (remove and re-add with `dir`).
- Accept: a findings section in `docs/blood-notes.md` with the real request and response bodies; api-contract §9.5 corrected by the orchestrator if reality differs.

**T-06 Cookbook** · O
- Merge the spike results into `docs/blood-notes.md`: one short, compiling snippet per pattern (route + JSON, SSE, tick, static files, guard, client call, stub test, spawn child, background job, atomic file write, MemFs test, JSON derive with optional fields, fallible parsing), each with the names of the functions used; then "Known issues".
- Accept: every snippet is copied from code that compiles in `spikes/`.

**T-07 Contracts** · O
- `daemon/model.blood`: every object of api-contract §2 and §10 with `@derive(std.Json)`; `daemon/services.blood`: the interfaces of section 5.1; empty fake layers that compile.
- `fixtures/`: one JSON file per object and state, plus `links.json` (at least 60 vectors: valid and invalid, every rule of api-contract §6) and `errors.json`.
- `web/src/lib/api/types.ts` mirroring the objects; `web/src/lib/strings.ts` generated by a small script from the microcopy tables in `docs/design/design-spec.md` §8 (keys unchanged; error keys equal the API error codes).
- Contract tests on both sides: the daemon decodes and re-encodes every fixture; the web type tests parse every fixture.
- Accept: `check all`.

### Phase 1 — Daemon (parallel; dependencies in the table of section 8.1)

**T-10 Config and paths** · W · high — `config.blood`, `paths.blood`. Load `config.toml` per api-contract §8 with defaults, range checks, unknown-key errors naming the key, `~/` expansion, environment overrides, XDG paths; create the data directory with mode 0700. Accept: unit tests for defaults, each override, each error; `check daemon`.

**T-11 Links** · W · high — `links.blood`. Validation, classification, batch splitting, derived `host`/`name`/`total_bytes`, magnet parsing, percent-decoding, per api-contract §6. Accept: every vector in `fixtures/links.json` passes; no trap on arbitrary bytes (a fuzz or property test with random input).

**T-12 Store** · W · high — `store.blood`. `Store.Files`: atomic write (temp file, flush, rename), mode 0600, schema field, unreadable file renamed aside (REL-2), ID allocation, history limit (DL-12). Accept: tests on `MemFs` for round trip, corruption recovery, limit trimming, concurrent-save ordering.

**T-13 aria2 RPC client** · W · high — `aria2_rpc.blood`, `aria2_map.blood`. `Aria2.Rpc` for every method of api-contract §9.2; token handling; string-number parsing; JSON-RPC error mapping; `tell_all` as one multicall; status and error-code mapping (§9.3, §5.2). Accept: tests with `http.Client.Stub` using response bodies captured in T-02 and T-05.

**T-14 aria2 fake** · W · high — `aria2_fake.blood`. `Aria2.Fake`: an in-memory engine tests can script (add job, advance bytes, complete, fail with a code, magnet metadata then follow-up job, lose all jobs to simulate a restart). Accept: its own tests; used by T-16…T-20.

**T-15 Supervisor** · W* · max — `aria2_supervisor.blood`. Generate `aria2.conf` (§9.1), fresh secret per start, spawn, readiness by `getVersion`, version check (C-4), restart back-off 1 s → 30 s, `engine.state` transitions, clean stop (`saveSession`, `shutdown`, wait, kill). Accept: unit tests with a fake process layer; an integration check in `scripts/e2e.sh` that kills aria2c and sees it return (AT-10).

**T-16 Engine: start and tick** · W · max — `engine.blood`. `start` from a probe (HTTP/FTP and magnet), directory validation, the tick's step 4, event publishing with the once-per-second rule, speed/ETA, completion and failure detection, persistence cadence. Accept: tests with `Aria2.Fake` and `Events.Recorder` for each status transition.

**T-17 Engine: actions** · W* · high — `engine_actions.blood`. Pause, resume, retry, remove with and without file deletion (SEC-6: only listed files inside the download's directory, control file, no symlink escape), pause-all, resume-all, clear-finished. Accept: tests including a symlink-escape attempt and a file outside the directory.

**T-18 Engine: recovery** · W · max — `engine_recovery.blood`. Startup reconciliation (REL-3), orphan sweep, magnet job following across restarts, behaviour while the engine is down (actions return `engine_unavailable`). Accept: tests with `Aria2.Fake` "restart" scripts.

**T-19 Probes: HTTP/FTP** · W · high — `probes.blood` (part 1). Create from text (uses `links`), dry-run flow (§9.4), 20 s timeout, duplicate detection, retry, cancel, 30-minute expiry, `take`. Accept: tests with `Aria2.Fake`.

**T-20 Probes: magnet** · W · max — `probes.blood` (part 2). Flow of §9.5 as confirmed by T-05, peers count, "start anyway" hand-over to the engine. Accept: tests with `Aria2.Fake` metadata scripts.

**T-21 Locations and folders** · W* · high — `locations.blood`, `fsbrowse.blood`. CRUD, default rules, reorder, first-run default location, `available`; `fs_list` and `mkdir` with canonicalisation and every check of SEC-5; shortcuts (home, saved locations, `/mnt/*`, `/media/$USER/*`, `/Volumes/*`). Accept: tests on `MemFs` plus traversal and NUL-byte cases.

**T-22 API: guard, errors, static** · W* · high — `api_guard.blood`, `api_static.blood`. SEC-2, 3, 9, 10; the error body; static serving and fallback (§3.6). Accept: AT-9 cases as tests through `http.TestServer`.

**T-23 API: state, probes, downloads** · W · high — `api_routes.blood`, `api_downloads.blood`. Every endpoint of §3.1–3.3 against `Engine.Fake` and `Probes` fakes, including the `server` totals; response shapes checked against fixtures. Accept: one test per endpoint and per documented error.

**T-24 API: locations, folders, push endpoints** · W · high — `api_locations.blood`. §3.4 and §3.5. Accept: as T-23.

**T-25 API: events** · W · max — `api_events.blood`. `Events.Sse`, snapshot-on-connect, heartbeat, frame encoding per §4, using the T-01 pattern. Accept: a test that subscribes, receives `state`, then a published `download` frame.

**T-26 Push: VAPID** · W* · high — `push_vapid.blood`. Key generation and storage (mode 0600), public key export, JWT per §7, from the T-04 code. Accept: unit tests; AT-11 (token part).

**T-27 Push: encryption** · W* · high — `push_ece.blood`. RFC 8291 `aes128gcm` from the T-04 code, payload building and truncation. Accept: the RFC vector test (AT-11).

**T-28 Push: sender** · W · max — `push_sender.blood`. `Push.Live`: subscriptions in the store, limits, `notify` enqueue, background send with the T-03 pattern, retries and pruning per §7, `push.enabled` switch, test message. Accept: tests with `http.Client.Stub` for 201, 404/410 pruning, 429 retry (AT-11).

**T-29 Wiring and CLI** · O — `main.blood`, `doctor.blood`. Compose live layers; the tick of section 5.2; signals and shutdown order (stop accepting → save store → stop engine); `serve`, `version`, `doctor`; logging to stderr without secrets. Accept: the daemon runs against real aria2 and the mock-free web build; `check daemon`; manual `curl` of every endpoint.

### Phase 2 — Web app (parallel with Phase 1; starts when T-07 and `docs/design/` are ready)

**T-40 Tokens and base components** · W · high — `app.css`, `tokens.css` (copied unchanged), `theme.js`, the Icon component over `docs/design/icons.svg`, and the base components of design-spec §3 (Button, IconButton, Dialog, ConfirmDialog, Menu, Toast and ToastRegion, Notice, Switch, Checkbox, Segmented, Field, Input, EmptyState, skeleton styles), following `mockups/components.html`. Accept: component tests; a `/dev/components` page rendering every variant; orchestrator compares its screenshots with the mockups.

**T-41 API client and stores** · W · high — `lib/api/client.ts`, `events.ts`, all stores, `format.ts` (UX-5), `links.ts`. Accept: Vitest for upsert logic, reconnect and polling fallback with a fake `EventSource`, formatters, and all `fixtures/links.json` vectors.

**T-42 Mock daemon** · W · high — `mock/server.mjs` per section 6. Accept: a script that walks every endpoint and checks shapes against the fixtures; the event stream emits progress.

**T-43 App shell** · W · high — `App.svelte`, `router.ts`, AppHeader (speed, active count), FilterTabs, ConnectionBanner, theme switching, safe areas, layout at the three breakpoints (UX-3). Accept: Playwright (mock) screenshots at 360, 768 and 1280 px match the mockups' structure.

**T-44 Download card and progress bar** · W · max — DownloadCard for all six statuses, ProgressBar with the motion spec (DL-5), reduced-motion behaviour, ARIA. Accept: component tests for each status; no backwards movement test; orchestrator visual review against `docs/design/screens/`.

**T-45 Downloads list** · W · high — `routes/Downloads.svelte`: ordering and day grouping (DL-1), filters with counts and search (DL-8), bulk actions (DL-7), empty states, history paging, list performance with 2000 entries (DL-13). Accept: Playwright (mock).

**T-46 Detail and remove** · W · high — `routes/DownloadDetail.svelte` as page and side panel (DL-9), copy buttons, torrent file list, per-download actions (DL-6), remove confirmation with the delete-files choice and its defaults. Accept: Playwright (mock).

**T-47 Add dialog and link input** · W · max — AddButton, AddDialog, LinkInput: clipboard prefill and Paste fallback (ADD-3), validation as you type, batch with invalid lines (ADD-4), shortcut `N`, `?add=1`, `/share` route (ADD-13). Accept: Playwright (mock) with granted and denied clipboard permission (AT-6), batch case (AT-5).

**T-48 Previews and start** · W · max — PreviewCard in every state (ADD-5…ADD-12), LocationChips with **Other…**, **Start download**, **Start all**, cancel-on-close. Accept: Playwright (mock) for HTTP ready, magnet probing → ready, failed → retry, start anyway, duplicate hint.

**T-49 Folder browser and locations** · W · high — FolderBrowser (LOC-3, LOC-4), `routes/Locations.svelte` (LOC-1, 2, 5), "Save as location" from the add dialog (LOC-6). Accept: Playwright (mock) (AT-7 on the mock).

**T-50 Settings and notifications UI** · W · high — `routes/Settings.svelte`, `push.ts`: versions and engine state, theme, notification toggle with permission flow, test button, unsupported states (NTF-1, 3, 7), install instructions per platform and install button (PWA-4, PWA-6). Accept: component tests with mocked `Notification` and `PushManager`.

**T-51 PWA** · W* · max — `public/sw.js`, manifest, icon generation, build-ID and precache injection in `vite.config.ts`, update prompt (PWA-1…3, 5), push and click handlers (§7). Accept: Playwright checks installability criteria (manifest, service worker controlling the page, offline shell shows the disconnected state); a unit test drives the push handler.

**T-52 Web polish gate** · O — run the whole mock suite, the bundle budget, an accessibility scan (axe) on every route, and compare screenshots of every screen and state with `docs/design/screens/` at mobile and desktop sizes in both themes. File fix tasks for workers; repeat until clean.

### Phase 3 — Integration and distribution

**T-60 End-to-end harness** · W · high — `scripts/fixture-server.mjs` (serves files with a rate limit, a 404 path, a path that fails then recovers, range support), `scripts/e2e.sh` (builds, starts daemon with temp data dir and real aria2, runs suites, tears down). Accept: the script starts and stops everything cleanly twice in a row.

**T-61 End-to-end tests** · W · max — `web/e2e/real/`: AT-2, 3, 4, 5, 7, 8 and AT-10 against the real daemon; AT-14 magnet test that skips itself when no peers are reachable. Accept: `scripts/e2e.sh` green three times in a row.

**T-62 Packaging** · W · high — `scripts/build-release.sh`, `packaging/` reference unit files. Accept: the archive unpacks to the documented layout and the binary serves the bundled web app from a different directory.

**T-63 Installer: install and update** · W* · max — `install.sh` (INS-1…10, 12, 13; SEC-11). Accept: `shellcheck`; container test AT-13 (install, re-run as update).

**T-64 Installer: uninstall and smoke test** · W* · high — `--uninstall`, `--purge` (INS-11); the container smoke test script wired into `check installer`. Accept: AT-13 complete.

**T-65 CI workflow** · W · high — `ci.yml` per section 7. Accept: the workflow passes on a branch (owner-side step if the repository has no remote yet: validate with `actionlint` and a local dry run).

**T-66 Release workflow** · W* · high — `release.yml` per section 7. Accept: `actionlint`; a dry run producing archives for the host platform.

**T-67 Documentation** · W · low — `README.md` (one-liner, what it is, screenshots from `docs/design/screens/` until real ones exist, requirements, security model per SEC-12, configuration, troubleshooting, update, uninstall), `CONTRIBUTING.md`, `CHANGELOG.md`, `THIRD-PARTY-NOTICES.md`, `docs/manual-acceptance.md` (MT-1…7 as a checklist). Accept: orchestrator reads it against the requirements; every command in it was run once.

**T-68 Real-daemon visual and device pass** · O — run the built daemon with real downloads; check every screen at 360 and 1280 px in both themes; Lighthouse installability and performance (AT-12); fix or file tasks.

**T-69 Final acceptance** · O — run AT-1…AT-14; fill the traceability table in `docs/STATUS.md`; list anything not met with the reason; write the hand-over note for the owner (section 11).

### 8.1 Dependencies and waves

| Task | Needs |
|---|---|
| T-01 | T-00 |
| T-02, T-03, T-04, T-05 | T-00 (T-03 also T-01) |
| T-06 | T-01…T-05 |
| T-07 | T-06, `docs/design/` |
| T-10, T-11, T-12, T-13, T-14 | T-07 |
| T-15 | T-10, T-13 |
| T-16 | T-12, T-14 |
| T-17, T-18 | T-16 |
| T-19 | T-11, T-14 |
| T-20 | T-19, T-16, T-05 |
| T-21 | T-10, T-12 |
| T-22 | T-07 |
| T-23, T-24, T-25 | T-22 (they use fakes, not the live layers) |
| T-26, T-27 | T-04, T-12 |
| T-28 | T-26, T-27, T-03 |
| T-29 | every T-1x and T-2x |
| T-40, T-41, T-42 | T-07 |
| T-43, T-44 | T-40, T-41, T-42 |
| T-45, T-46, T-47, T-49, T-50 | T-43 (T-45 and T-46 also T-44) |
| T-48 | T-47 |
| T-51 | T-43 |
| T-52 | T-40…T-51 |
| T-60 | T-29 |
| T-61 | T-60, T-52 |
| T-62 | T-29, T-52 |
| T-63, T-64 | T-62 |
| T-65, T-66 | T-61, T-64 |
| T-67 | T-63 |
| T-68 | T-61 |
| T-69 | everything |

Suggested waves (run tasks in a wave in parallel, up to the limit in section 9.3):

1. T-00 → T-01
2. T-02, T-03, T-04, T-05
3. T-06 → T-07
4. **Pilot:** T-11, T-12, T-40 (section 9.6) — review before going wider
5. T-10, T-13, T-14, T-22, T-41, T-42
6. T-15, T-16, T-19, T-21, T-23, T-24, T-25, T-26, T-27, T-43, T-44
7. T-17, T-18, T-20, T-28, T-45, T-46, T-47, T-49, T-50, T-51
8. T-29, T-48 → T-52
9. T-60, T-62 → T-61, T-63 → T-64
10. T-65, T-66, T-67, T-68 → T-69

---

## 9. Orchestration guidelines

The evidence for this section is in [model-research.md](model-research.md). Numbers quoted here come from it.

### 9.1 Before starting — the setup

The run happens in **T3 Code**. The orchestrator is **Gemini Neon through the Antigravity CLI**; the workers are **DeepSeek V4.1 Flash 1214 on the Pi harness**, paid for by the **OpenCode Go** subscription.

| # | Item | Why |
|---|---|---|
| 1 | The orchestrator thread uses T3 Code's Antigravity provider with Gemini Neon. Enable that provider on the machine where the run happens (on the machine this plan was written on, it was disabled). Neon's usage is billed through the owner's Antigravity plan, not through OpenCode Go, which does not include Neon. | Go catalogue; local T3 Code provider list on 2026-12-29 |
| 2 | Workers are started with T3 Code's `delegate_task`: provider `pi`, model `opencode-go/deepseek-v4.1-flash` (shown as "DeepSeek V4.1 Flash 1214"), option `thinking` = `low`, `high` or `max`. Do **not** use `deepseek-v4.1-flash-fast`: its Go limit is five times smaller. | Local T3 Code catalogue; Go plan page |
| 3 | In the OpenCode workspace, set Regions to "Global" (Settings › Privacy), or DeepSeek requests are refused. | Go docs |
| 4 | Decide whether "Use balance" is on. Off: workers stop when a Go window is exhausted (safe, slower). On: they continue on paid credit. | Go docs |
| 5 | Limits to plan around: DeepSeek on Go has $100 per month, $50 per week (resets Monday 00:00 UTC) and $20 per rolling 5 hours. Peak hours (Mon–Fri 01:00–04:00 and 06:00–10:00 UTC) cost double. Check `GET https://opencode.ai/inference/go/v1/usage` before each wave. | Go docs |
| 6 | On the build machine: Blood 0.0.26, Clang ≥ 16, Node LTS, aria2 ≥ 1.36, `shellcheck`, `ripgrep`, Chrome for Playwright. Prefer a machine with 16 GB of memory; on 8 GB keep to three workers. | Tasks need them |
| 7 | The Blood skill ships with the toolchain: `~/.blood/toolchains/v0.0.26/share/skill/SKILL.md`, the guides under `share/guide/`, and `blood guide <topic>`. Workers on Pi do not load skills automatically; `AGENTS.md` and each brief point to these paths. | Toolchain layout |

Expected worker spend: about $0.65 per worker-hour off-peak. Around 45 worker tasks with rework is $15–60, inside one month of Go but possibly more than one weekly window. Do not try to finish all worker tasks inside a single week at peak hours.

**How to delegate in T3 Code**

1. Call `orchestrator_capabilities` once at the start of the thread to confirm the `pi` provider and the model id are available. If they are not, stop and tell the owner; do not substitute another model.
2. Commit everything a worker needs to `main` first. A worker's work tree is created from the current commit; uncommitted edits are not in it.
3. Start each worker with `delegate_task`: `target` = `{ providerInstanceId: "pi", model: "opencode-go/deepseek-v4.1-flash", options: { thinking: "<level>" } }`, `isolation: "worktree"`, `mode: "async"`, `role: "implementation"` (or `"test"`), a `title` beginning with the task id, and the brief of section 9.4 as `task`. The worker knows nothing except the brief.
4. Send all workers of a wave in one go, then continue with orchestrator work. A finished worker wakes the thread; do not poll, sleep or watch. Read the result with `task_status`.
5. A correction or a second attempt is a **new** `delegate_task` carrying the original brief, the report and the failing output. Stop a worker that is no longer needed with `task_cancel`.
6. The worker's branch and work tree are the deliverable. Verify and merge them as in section 9.5.

### 9.2 Who does what

The orchestrator (Neon) scores about 57 on the Artificial Analysis intelligence index against 37 for the worker, and answers wrongly instead of abstaining far less often (14% against 60%). The worker is fast and cheap, traces existing code well (93%), implements less reliably (56%) and audits its own work poorly (52%). So:

- **The orchestrator does itself:** architecture and anything in the "orchestrator-owned" file list; the first working Blood example of each pattern (T-01, T-06, T-07); final wiring (T-29); every merge; review of every `W*` task; debugging that spans modules; anything a worker has failed twice.
- **Workers do:** one module or one screen at a time, against a fixed interface, with tests named in advance.
- **A worker never reviews a worker.** Reviews are done by the orchestrator, by the automated gates, or by a different model family if the owner provides one.
- **The orchestrator verifies its own claims too.** It is documented as confidently wrong about library behaviour (reconnect logic in one test). For anything about aria2 or Blood behaviour, it runs the experiment instead of reasoning from memory — especially disconnects, restarts and timeouts.

Thinking levels: workers use the level on the task card — `low` for mechanical edits and docs, `high` by default, `max` for concurrency, process control, cryptography and stubborn compiler errors (`max` costs about 20% more than `high`). The orchestrator runs at `high`; `xhigh` costs about 2.4 times more per task and is reserved for T-01, T-07, T-29 and hard debugging.

### 9.3 Parallelism

- Start with **3 workers** at once. After the pilot, go to **4–6 off-peak**, 3 at peak. The $20 five-hour window funds roughly six continuous workers off-peak.
- Requests-per-minute limits are not published. On HTTP 429, halve the number of workers for 15 minutes.
- The build machine is the other limit: check memory and CPU pressure before widening; each Blood build and each Playwright run is heavy. On an 8 GB machine do not run more than three builds at once.
- Each worker works in **its own git work tree and branch**, created by `delegate_task` with `isolation: "worktree"` from the current `main`. Two running tasks never own the same file. The orchestrator merges one finished task at a time, re-running the gate after each merge.

### 9.4 The worker brief

Every delegation uses this template. A worker starts with no memory: the brief is all it knows. Keep it under about 1,500 words plus the listed readings.

```
TASK <id> — <title>
GOAL: <one sentence: the deliverable>
YOU OWN (create or edit only these): <file list>
DO NOT TOUCH: everything else. If you need a change elsewhere, stop and say so in your report.
READ FIRST (in this order, only these):
  1. AGENTS.md
  2. docs/blood-notes.md                      (Blood tasks)   |  docs/design/design-spec.md §<n> + mockups/<file>.html (web tasks)
  3. docs/api-contract.md §<n>
  4. docs/requirements.md: <requirement IDs>
  5. <the interface file and one existing module that is a good example>
INTERFACE YOU IMPLEMENT: <pasted signatures>
BEHAVIOUR: <numbered, testable statements — no "appropriately", no "etc.">
TESTS YOU MUST WRITE: <named cases>
ACCEPTANCE COMMAND: <exact command>; it must exit 0.
RULES: follow AGENTS.md. Build and test after every small change. Look up every API before using it.
  If the same error survives 5 different fix attempts, or you have made 20 build-fix cycles in total, STOP and report.
  Do not weaken, skip or delete tests to make the gate pass. Do not add dependencies.
WHEN DONE: commit on your branch, then write reports/<id>.md with exactly these headings:
  STATUS (done | blocked), COMMIT (hash), FILES CHANGED, ACCEPTANCE OUTPUT (last 30 lines, pasted),
  DEVIATIONS FROM THE BRIEF, QUESTIONS, NOTES ADDED TO blood-notes.md
```

Rules for writing briefs, each tied to a known weakness of the worker model:

1. **One deliverable, one acceptance command, a short file list.** Its agent-benchmark tasks average 17 minutes; long sessions score lower (68%).
2. **Spell out interfaces, error behaviour and edge cases.** It plans fixes correctly only about two times in three; do the planning for it.
3. **Put the language rules in front of it.** For an unfamiliar language, models go from near 5% to over 50% when the rules are in the prompt, and higher with a compile loop. Every Blood brief points to `docs/blood-notes.md` and one existing module that compiles; the worker may also run `blood guide <topic>`.
4. **The compile-and-test loop is mandatory**, with the stop rule above.
5. **One task per session, and keep sessions short** (aim under about 200k tokens). There are open reports of sessions dying at the context limit without compacting. Never continue a second task in a used session; hand over through `reports/<id>.md`.
6. **Tell workers to avoid very long lines and very wide tables in files they write.** A provider-side repetition filter has truncated file writes on such content.
7. **Paste only what the task needs** from the contract and requirements, and name sections for the rest. Never tell a worker to "read the whole plan".

### 9.5 Accepting work — trust nothing that is only text

Known failure modes: the worker's turn can end with a tool call leaked as plain text, which looks like "finished"; the orchestrator model has, in another tool, written sub-agent results that never happened. A worker's result is only what `task_status` returns and what is in its branch — never something the orchestrator wrote itself. Therefore a task is accepted only by **evidence the orchestrator produces itself**:

1. `scripts/verify-task.sh <id>` checks that the branch exists, that `reports/<id>.md` exists with all headings, that the reported commit is the branch head, and that only owned files changed (`git diff --name-only main...branch` against the task's file list). It then runs the acceptance command and `scripts/check.sh <scope>` and prints the real exit codes.
2. The orchestrator reads the diff. It looks for: tests deleted, skipped or loosened; assertions that cannot fail; `TODO`/`unimplemented`; hard-coded fixture answers in production code; unchecked indexing or arithmetic on external data in Blood (rule 5.5-2); strings or colours not from the design files; new dependencies; edits outside the owned files.
3. For `W*` tasks the orchestrator reads every line and, for T-17, T-21, T-22, T-63 and T-64, tries to break the code with its own extra test before merging.
4. Only then: merge to `main`, re-run `scripts/check.sh all`, and record in `docs/STATUS.md` the task, branch, commit hash and the **pasted** tail of the gate output. A row without pasted output is not done.

If a task fails verification: send the worker one precise correction (what failed, the output, what to change) in a **new** session with the report and diff as context. If it fails a second time, the orchestrator does the task itself or splits it. Do not loop a third time.

### 9.6 Pilot, then scale

Wave 4 is a pilot: two Blood tasks (T-11, T-12) and one web task (T-40). After it, measure: minutes per task, build-fix cycles, how many API names were invented, whether the report matched reality. Then adjust before wave 5:

- Tasks took more than 40 minutes or needed a second round → split the remaining tasks of that kind further and add the missing patterns to `docs/blood-notes.md`.
- Workers invented Blood APIs despite the rules → add an "APIs you will need" list with exact signatures to every Blood brief.
- Everything passed first time → keep the sizes; raise parallelism.

### 9.7 Keeping the orchestrator on track

- **State lives in files, not in the conversation.** `docs/STATUS.md` holds the task board (id, state, branch, commit, evidence), decisions taken, open questions for the owner, and the requirement traceability table. Update it after every merge.
- **Restart the orchestrator session at each wave boundary** (its accuracy drops over long sessions). The first action of a new session: read this plan's section 9, `docs/STATUS.md`, and `git log --oneline -30`.
- **Never change `requirements.md`.** Change `api-contract.md` only deliberately: update the fixtures and both type files in the same commit, and tell running workers.
- **Stop and ask the owner** only for: a requirement that cannot be met, a fallback from section 10 marked "owner decision", a spend above the budget in 9.1, or anything in section 11. Everything else: decide, record the decision in `docs/STATUS.md`, continue.
- **Do not leave processes behind.** Every script that starts aria2c, the daemon, the mock or a file server must stop it on exit; check with `pgrep` after each end-to-end run.

---

## 10. Risks and fallbacks

| ID | Risk | Detection | Fallback |
|---|---|---|---|
| R-1 | A Blood API behaves differently from its signature, or a compiler bug blocks a pattern | Phase 0 spikes | Use the alternative noted in `docs/blood-notes.md`; isolate the workaround in one module; do not upgrade the toolchain mid-project |
| R-2 | SSE with a tick cannot be built on the pinned `http` package | T-01 | Serve `GET /api/state` only; the client's polling fallback (already required) becomes the main path at a 1 s interval. DL-4 is still met |
| R-3 | Web Push cryptography cannot reproduce the RFC vector, or sending over Blood's HTTPS client fails | T-04, T-28 | **Owner decision.** Ship with `push.enabled = false` by default, keep in-app toasts (NTF-5), mark NTF-1…4 as not met in STATUS, and document it in the README |
| R-4 | `changeOption` cannot move a paused torrent | T-05 | Fallback B in api-contract §9.5: remove the paused job and re-add the magnet with the chosen directory |
| R-5 | Workers cannot write correct Blood at an acceptable rate | Pilot (9.6) | Smaller tasks and richer briefs; then the orchestrator writes the hard modules (T-15, T-16, T-18, T-25, T-28) itself; then ask the owner about a stronger worker model |
| R-6 | Go usage windows or rate limits stall the run | Usage endpoint, 429s | Fewer workers, off-peak scheduling, continue next window; orchestrator work (reviews, wiring) fills the wait |
| R-12 | The amber app icon and the wine-red accent look unrelated | Owner review of `docs/design/screens/` | Keep as designed (amber is the secondary colour), or the owner supplies a redrawn `assets/icon.svg`; no token changes are needed either way |
| R-7 | Release binaries need a newer glibc than users have | `objdump -T` in the release job | Build on the oldest runner image; if still too new, document the minimum distribution versions |
| R-8 | iOS limits (clipboard prompt, push only when installed, no share target) | Manual tests MT-3…5 | Already reflected in the requirements; the UI explains instead of failing |
| R-9 | Parallel work trees corrupt or thrash the shared Blood store | T-00 experiment | One `BLOOD_DB` per work tree |
| R-10 | A trap in the daemon in production | Code review rule 5.5-2; fuzz test in T-11 and T-22 | Service manager restarts it; aria2 keeps downloading and the session is restored |
| R-11 | `tailscale serve` syntax or permissions differ across Tailscale versions | T-63 testing | Detect the version; on any failure print the exact manual command and exit per INS-9 |

---

## 11. Steps only the owner can do

1. Enable the Antigravity provider in T3 Code and start the orchestrator thread with Gemini Neon; set the OpenCode Go workspace region to Global.
2. Create the public GitHub repository and push; confirm the owner/repo name (A-1).
3. Enable HTTPS certificates and MagicDNS for the tailnet in the Tailscale admin console, if not already on.
4. Push the first tag to trigger the release workflow.
5. Run the manual acceptance checklist (`docs/manual-acceptance.md`) on a Linux host, a Mac, an Android phone and an iPhone.
6. Decide on R-3 if the push spike fails.
