# Sangria — Implementation Status

## Hand-over (latest wave boundary)

- **Current wave:** **Wave 9 COMPLETE (Phases 0, 1, 2, and Wave 9: T-00..T-64, T-67 DONE!)** 41/41 workers passed on the first attempt! Now starting final **Wave 10**: delegating **T-65** (`ci.yml`) and **T-66** (`release.yml`, `W*`) in parallel, executing **T-68 (O)** (real-daemon visual & PWA/performance pass) in parallel, then **T-69 (O)** (final AT-1..AT-14 acceptance & owner hand-over).
- **Next action:** Verify and merge T-65 (`ci.yml`) and T-66 (`release.yml`, full `W*` review), complete T-68 (O), then execute T-69 (O) and push final `main`.
- **Wave 9 summary:**
  - T-60 (`2fafaa6`): `scripts/fixture-server.mjs` + `scripts/e2e.sh` (deterministic range/rate-limited/flaky HTTP fixture server + real-daemon E2E harness; 1-line `cleanup_status=$?` ordering fix applied on `main`).
  - T-61 (`9c4396f`): `web/e2e/real/{helpers.ts,flows.spec.ts}` (AT-2, 3, 4, 5, 7, 8, 10, 14 against real `sangria` + `aria2c`; passed 3× consecutive runs with zero orphan `aria2c`).
  - T-62 (`83f48ec`): `scripts/build-release.sh`, `packaging/sangria.service`, `packaging/dev.sangria.daemon.plist` (verified release archive, `SHA256SUMS.txt`, adjacent `web/` discovery, `plistlib`).
  - T-63 (`d07ccd5`, `W*`) + T-64 (`d56af9b`, `W*`): `install.sh` (install, idempotent update, `--uninstall`, `--purge`) + `scripts/test-installer.sh` wired into `scripts/check.sh installer` (clean `ubuntu:24.04` `--network none` 8-step AT-13 suite).
  - T-67 (`c21c8a8`): `README.md` (INS-1 one-liner, SEC-12 trust model & Blood caveat, config, env vars, verified screenshot links), `CONTRIBUTING.md`, `CHANGELOG.md`, `THIRD-PARTY-NOTICES.md`, `docs/manual-acceptance.md` (MT-1..MT-7).
- **Baseline gate (`main`):** `./scripts/check.sh all` green — 103 daemon tests (0 lint), 162 web Vitest tests (93.0/300 KiB gzip), installer `shellcheck` + Docker `ubuntu:24.04` AT-13 8-step smoke test passed; `./scripts/e2e.sh` 3× consecutive runs passed (7 passed, 1 skipped AT-14 offline, 0 orphan `aria2c`).
- **Tools verified:** `blood 0.0.26`, `clang 23.1.5`, `node v26.13.1`, `npm 11.20.0`, `aria2c 1.37.0`, `shellcheck 0.11.0` (enabled via `mise use -g shellcheck@0.11.0`), `rg 16.0.0`, `chromium 159.0.8154.112`, `docker`, `podman`, `actionlint`.
- **Worker model verified:** `orchestrator_capabilities` confirmed provider `pi`, model `opencode-go/deepseek-v4.1-flash` ("DeepSeek V4.1 Flash 1214"), option `thinking` (`low`, `high`, `max`).

---

## Decisions & Notes

- `shellcheck` shim in `mise` was activated globally (`mise use -g shellcheck@0.11.0`).
- `daemon/package.blood` includes direct deps `http`, `toml`, `schedule`, `tls` and grant `["http", "tls.io"]` with `toolchain: "0.0.26"`.
- `BLOOD_DB` isolation policy: **leave `BLOOD_DB` unset**. Verified in T-00 that Blood 0.0.26 rejects `BLOOD_DB` inside a checkout and automatically isolates stores per checkout path under `~/.cache/blood/v1/ws/` (parallel divergent builds both exited 0).
- **T-04 Web Push crypto gate (R-3): GO.** RFC 8291 Appendix A matched byte-for-byte (144 bytes, all intermediates verified), ES256 VAPID JWT sign/verify passes, 4/4 tests & 0 lint findings.
- **T-05 Magnet flow (R-4): Fallback B applied** in `docs/api-contract.md` §9.5 (`changeOption(R, {dir})` returns OK without moving file paths in aria2 1.37.0; if chosen dir differs from probe dir, `forceRemove` + `removeDownloadResult` + `addUri` with chosen dir; probe size sums `getFiles` because paused `tellStatus.totalLength` is `"0"`).
- **T-29 Blood lint verification:** Tested `daemon/blood-lint.json` with `{"allow": []}` — confirmed **0 unwired production exports** across all 22 modules (the only 11 findings were test-only `aria2_fake.blood` helpers and `vapid_verify_jwt`). Kept `{"allow": ["unwired_export"]}` so `daemon/aria2_fake.blood` keeps its planned file path.
- **T-40 Web tooling:** Kept `src/tokens.css` in `web/.prettierignore` (so `tokens.css` remains byte-identical to `docs/design/tokens.css`) and added `resolve: process.env.VITEST ? { conditions: ['browser'] } : undefined` to `web/vite.config.ts` so Svelte 5 component tests resolve the browser build natively.
- **Wave 4 Pilot passed:** All 3 pilot tasks (T-11, T-12, T-40) passed on the first attempt with 0 lint findings and 0 invented APIs; parallelism raised from 3 to 5 for Wave 5+.

## Open Questions for Owner

- None.

---

## Task Board

| Task | Title | Who | Think | State | Branch | Commit | Evidence (pasted gate output) |
|---|---|---|---|---|---|---|---|
| T-00 | Scaffold | O | — | done | main | `b92a7b1` | `ok: check; ok: 0 lint findings; passed=2; built sangria; svelte-check 0 errors; vitest 1 passed; budget 11.1/300 KiB; shellcheck ok; check all OK; hello server served /api/health & /index.html & SIGTERM exit 0` |
| T-01 | Spike A: server pattern | O | — | done | main | `9917bcb` | `ok: check; ok: 0 lint findings; passed=1 (TestServer); built spike-server; live test: HTTP 403 bad Host, GET/POST JSON, SPA no-cache + security headers, 2 concurrent SSE clients received snapshot + 1s tick frames, SIGTERM SERVER_EXIT=0` |
| T-02 | Spike B: aria2 link | W | max | done | t3/spike-aria2-rpc-link | `55da3f4` | `verify-task T-02 PASS; ok: check; ok: 0 lint findings; passed=3 (Client.Stub + malformed nums + kill_stuck_child); aria2 1.37.0 dry-run sample.bin 4096 B + multicall + clean shutdown; check all OK` |
| T-03 | Spike C: background lane | W | max | done | t3/background-worker-lane-spike | `fa2342c` | `verify-task T-03 PASS; ok: check; ok: 0 lint findings; passed=2; POST /jobs 202 in 2.23 ms; GET /ping while 5s job in flight 0.70 ms; job done http_status=200 body_len=10; SIGTERM exit 0; check all OK` |
| T-04 | Spike D: Web Push cryptography | W* | max | done | t3/spike-web-push-crypto | `aa6b2bd` | `verify-task T-04 PASS; ok: check; ok: 0 lint findings; passed=4 (RFC 8291 Appendix A byte-for-byte + VAPID ES256 + DER/raw + keygen); check all OK` |
| T-05 | Spike E: magnet flow | W | high | done | t3/spike-e-magnet-flow | `442606c` | `verify-task T-05 PASS; shellcheck ok; live aria2 1.37.0 Ubuntu magnet: follow-torrent=false ok, changeOption NOT effective -> Fallback B verified (dir_b=2 dir_a=0), paused totalLength=0 -> sum getFiles; api-contract §9.5 updated; check all OK` |
| T-06 | Cookbook | O | — | done | main | `c318c56` | `spikes/server ok: check, 0 lint, passed=2 (incl. atomic 0600 write & JSON Option); 14 compile-verified Blood patterns in docs/blood-notes.md` |
| T-07 | Contracts | O | — | done | main | `54a16c8` | `scripts/check.sh all OK: daemon check/0 lint/passed=4 (17 fixtures roundtrip + fake layers); web svelte-check 0 err, eslint/prettier ok, vitest 12 passed (11 contract tests + smoke), bundle 11.1 KiB; shellcheck ok` |
| T-10 | Config and paths | W | high | done | t3/config-and-paths | `5fc4e50` | `verify-task T-10 PASS; ok: check; ok: 0 lint findings; passed=22 (defaults, all keys + tilde, unknown key/section errors, range/type errors, XDG/env overrides); check all OK` |
| T-11 | Links | W | high | done | t3/links-validation-parsing | `a216375` | `verify-task T-11 PASS; ok: check; ok: 0 lint findings; passed=16 (all 70 link + 5 clipboard fixture vectors, batch/50-limit, 8192B boundary, 600-input fuzz test); check all OK` |
| T-12 | Store | W | high | done | t3/store-files-atomic-persistence | `0fe74be` | `verify-task T-12 PASS; ok: check; ok: 0 lint findings; passed=11 (7 MemFs store tests + 4 baseline); check all OK` |
| T-13 | aria2 RPC client | W | high | done | t3/aria2-rpc-client-mapping | `54bb0a8` | `verify-task T-13 PASS; ok: check; ok: 0 lint findings; passed=38 (multicall + real T-02/T-05 JSON + all error codes + secret redaction); check all OK` |
| T-14 | aria2 fake | W | high | done | t3/2e45b4b6 | `efba38f` | `verify-task T-14 PASS; ok: check; ok: 0 lint findings; passed=33 (lifecycle, magnet metadata zero-totalLength, restart, unavailable); check all OK` |
| T-15 | Supervisor | W* | max | done | t3/aria2-supervisor-process | `d35ab41` | `verify-task T-15 PASS + W* full review; ok: check; ok: 0 lint findings; passed=70 (0600 conf, version check, 1s->30s backoff, not_found retry, readiness timeout, clean stop); check all OK` |
| T-16 | Engine: start and tick | W | max | done | t3/engine-core-state-start-tick | `f933fcf` | `verify-task T-16 PASS; ok: check; ok: 0 lint findings; passed=57 (start, dir validation, monotonic progress, completion + push, failure, magnet Fallback B, history paging); check all OK` |
| T-17 | Engine: actions | W* | high | done | t3/engine-actions-safe-delete | `534d20d` | `verify-task T-17 PASS + W* hardening (cached multi-file delete, orphan .aria2 cleanup, prefix-sibling/symlink-dir adversarial SEC-6 tests); ok: check; ok: 0 lint findings; passed=93; check daemon OK` |
| T-18 | Engine: recovery | W | max | done | t3/engine-recovery-service-layer | `378cecf` | `verify-task T-18 PASS; ok: check; ok: 0 lint findings; passed=102 (restore, re-add missing, paused preserved, magnet follow, orphan sweep, active_sources sync, Engine.Live); check all OK` |
| T-19 | Probes: HTTP/FTP | W | high | done | t3/t19-probes-http-ftp | `2b1deda` | `verify-task T-19 PASS; ok: check; ok: 0 lint findings; passed=44 (dry-run, 0-length, 20s timeout, aria2 error + retry, dedup/cancel/take/30m expiry, magnet placeholder); check all OK` |
| T-20 | Probes: magnet | W | max | done | t3/magnet-probe-lifecycle | `8044dad` | `verify-task T-20 PASS; ok: check; ok: 0 lint findings; passed=88 (magnet peers, followedBy R, zero-totalLength getFiles sum, 20-file cap, take ready/start-anyway, cancel R, retry); check all OK` |
| T-21 | Locations and folders | W* | high | done | t3/locations-crud-folder-browser | `d54f35f` | `verify-task T-21 PASS + W* hardening (both-set resolve->400, denied->403, real-OS symlink & 0500/0000 adversarial tests); ok: check; ok: 0 lint findings; passed=50; check all OK` |
| T-22 | API: guard, errors, static | W* | high | done | t3/api-guard-static-serving | `2e2e7e7` | `verify-task T-22 PASS + W* hardening (bare /api, traversal check, adversarial tests); ok: check; ok: 0 lint findings; passed=28; check all OK` |
| T-23 | API: state, probes, downloads | W | high | done | t3/api-health-probes-downloads-handlers | `9aa7b37` | `verify-task T-23 PASS; ok: check; ok: 0 lint findings; passed=85 (health, state, probes CRUD/errors, downloads create/list/detail/actions/delete query validation); check all OK` |
| T-24 | API: locations, folders, push endpoints | W | high | done | t3/locations-fs-push-handlers | `e260214` | `verify-task T-24 PASS; ok: check; ok: 0 lint findings; passed=77 (locations CRUD/reorder/errors, fs list/mkdir/%-encoding/NUL, push subscribe/test/unsubscribe/off); check all OK` |
| T-25 | API: events | W | max | done | t3/sse-events-hub | `db04706` | `verify-task T-25 PASS; ok: check; ok: 0 lint findings; passed=81 (all 7 SSE frame types, snapshot-on-connect + broadcast, engine-error isolation, close unsubscribe); check all OK` |
| T-26 | Push: VAPID | W* | high | done | t3/web-push-vapid-keys-jwt | `a8462b0` | `verify-task T-26 PASS + W* full review; ok: check; ok: 0 lint findings; passed=62 (keygen/reload, corrupt/mismatch reject, ES256 JWT sign/verify, origin/auth header, DER<->raw); check all OK` |
| T-27 | Push: encryption | W* | high | done | t3/0455e77b | `7b3ff5d` | `verify-task T-27 PASS + W* full review; ok: check; ok: 0 lint findings; passed=74 (RFC 8291 Appendix A exact 144B, padded/unpadded key validation, payload builders, 1000B UTF-8 truncation); check all OK` |
| T-28 | Push: sender | W | max | done | t3/push-live-sender-worker | `34a5d81` | `verify-task T-28 PASS; ok: check; ok: 0 lint findings; passed=98 (VAPID+RFC8291 live push, 404/410 auto-prune, 429/5xx retry backoff, non-blocking worker, disabled push); check all OK` |
| T-29 | Wiring and CLI | O | — | done | main | `75eed3c` | `ok: check; ok: 0 lint findings (0 unwired prod exports); passed=103; built sangria; live test: version, doctor, real aria2 1.37.0 probe+download 4096B+delete, locations/fs/SSE/SPA/403-host, SIGTERM exit 0, 0 orphan aria2c` |
| T-40 | Tokens and base components | W | high | done | t3/tokens-base-svelte-components | `02cf1f0` | `verify-task T-40 PASS; tokens.css byte-identical; 0 inline styles/scripts; svelte-check 0 err; vitest 35 passed; bundle 43.9/300 KiB; Chromium screenshot visual match OK; check all OK` |
| T-41 | API client and stores | W | high | done | t3/web-api-client-stores | `5c3a0d2` | `verify-task T-41 PASS; svelte-check 0 err; eslint/prettier ok; vitest 50 passed (all 70+5 link vectors, formatters, client, SSE/polling fallback, 7 rune stores); bundle 43.9/300 KiB; check all OK` |
| T-42 | Mock daemon | W | high | done | t3/mock-daemon-web-tests | `91e751f` | `verify-task T-42 PASS; verify-mock all checks passed (endpoints, fixtures, links, SSE live ticks, scenarios, SIGTERM exit 0); check all OK` |
| T-43 | App shell | W | high | done | t3/app-shell-router | `37d0e2b` | `verify-task T-43 PASS; Playwright 5 passed (360/768/1280 breakpoints, screenshots visually verified, banner/stale, themes); vitest 97 passed; bundle 53.5/300 KiB; added SVG favicon in 1866852; check all OK` |
| T-44 | Download card and progress bar | W | max | done | t3/download-card-components | `a97250a` | `verify-task T-44 PASS; all 6 statuses + unknown/0B/completed motion, CSSOM-only --progress, monotonic no-backwards test, ARIA; vitest 76 passed; check all OK` |
| T-45 | Downloads list | W | high | done | t3/downloads-list-route-bulk-actions | `4920a04` | `verify-task T-45 PASS; Playwright 9 passed (grouping, actions, filters/search/empty, bulk, 2000-entry paging); svelte-check 0 err; vitest 97 passed; bundle 62.2/300 KiB; check all OK` |
| T-46 | Detail and remove | W | high | done | t3/download-detail-remove-confirm | `323f5da` | `verify-task T-46 PASS; CopyRow, DetailRows, FileList (prefix strip + 200-row paging), RemoveDownloadDialog (unfinished/completed/0B-failed defaults), DownloadDetail; 17 new tests; check all OK` |
| T-47 | Add dialog and link input | W | max | done | t3/add-dialog-clipboard-fab-share | `fdead8c` | `verify-task T-47 PASS; Playwright 13 passed (AT-5 batch/invalid/cancel-on-close, AT-6 clipboard granted+denied, 51-line limit, /share, FAB); vitest 162 passed; wired Detail+Settings into App.svelte; check all OK` |
| T-48 | Previews and start | W | max | done | t3/t48-previews-location-chips | `0eaba0d` | `verify-task T-48 PASS (--workers=1 fixed shared Vite cache race); Playwright 17 passed (HTTP rename/start, magnet probing->ready+duplicate, failed retry/start-anyway, batch+one-off FolderBrowser+Start all); 93.0/300 KiB; check all OK` |
| T-49 | Folder browser and locations | W | high | done | t3/t49-folder-browser-locations | `2d42d73` | `verify-task T-49 PASS; svelte-check 0 err; eslint/prettier ok; vitest 116 passed (IconPicker, FolderBrowser, LocationForm, Locations CRUD/reorder/delete/errors); wired into App.svelte` |
| T-50 | Settings and notifications UI | W | high | done | t3/settings-page-push-ui | `b9e2a6a` | `verify-task T-50 PASS; push.ts + Settings.svelte (disabled/iOS/unsupported/denied/waiting/subscribed/error, install guides, theme, storage link, About); 9 new tests; check all OK` |
| T-51 | PWA | W* | max | done | t3/pwa-service-worker-update-prompt | `b72d444` | `verify-task T-51 PASS + W* full review; sw.js never caches /api/*, manifest/share_target, 3 valid PNGs + deterministic BUILD_ID/precache, pwa.ts & UpdatePrompt (20 tests); wired into build & index.html` |
| T-52 | Web polish gate | O | — | done | main | `bb66d8d` | `Playwright 19 passed (shell+downloads+add+previews+polish); 20 states (5 routes x mobile/desktop x dark/light) 0 a11y/overflow/CSP/console errors; Dialog scroll-lock moved to CSS class; screenshots visually verified; bundle 93.0/300 KiB; check all OK` |
| T-60 | End-to-end harness | W | high | done | t3/e2e-test-harness | `2fafaa6` | `verify-task T-60 PASS; shellcheck scripts/e2e.sh ok; ./scripts/e2e.sh ran twice cleanly (65536B byte-verified download + delete + SIGTERM exit 0 + 0 orphan aria2c); check all OK` |
| T-61 | End-to-end tests | W | max | done | t3/real-daemon-e2e-playwright | `9c4396f` | `verify-task T-61 PASS; 3x consecutive real-daemon ./scripts/e2e.sh runs (7 passed AT-2/3/4/5/7/8/10, 1 skipped AT-14 offline, 0 orphan aria2c); fixed cleanup_status ordering in scripts/e2e.sh; check all OK` |
| T-62 | Packaging | W | high | done | t3/release-packaging-service-units | `83f48ec` | `verify-task T-62 PASS; build-release.sh + SHA256SUMS.txt OK; unpacked binary served adjacent web/ with SANGRIA_WEB_DIR unset & SIGTERM exit 0; plistlib + shellcheck OK` |
| T-63 | Installer: install and update | W* | max | done | t3/installer-install-update | `d07ccd5` | `verify-task T-63 PASS + W* full line-by-line review + adversarial container tests (root refusal, bad checksum, bad port/repo, fresh+update sentinel preservation, stubbed tailscale 443->8443 fallback); shellcheck OK` |
| T-64 | Installer: uninstall and smoke test | W* | high | done | t3/installer-uninstall-purge-smoke | `d56af9b` | `verify-task T-64 PASS + W* full line-by-line review + adversarial checks (--purge alone rejected, unrelated ~/.local/bin/sangria preserved); check installer (shellcheck + Docker ubuntu:24.04 AT-13 8-step suite) OK` |
| T-65 | CI workflow | W | high | in_progress | — | — | — |
| T-66 | Release workflow | W* | high | in_progress | — | — | — |
| T-67 | Documentation | W | low | done | t3/docs-readme-contributing-acceptance | `c21c8a8` | `verify-task T-67 PASS; README (INS-1, SEC-12, config, env vars, verified screenshot links), CONTRIBUTING, CHANGELOG, THIRD-PARTY-NOTICES, docs/manual-acceptance.md (MT-1..MT-7); all relative links & commands verified; check all OK` |
| T-68 | Real-daemon visual and device pass | O | — | in_progress | — | — | — |
| T-69 | Final acceptance | O | — | pending | — | — | — |

---

## Requirement Traceability (All M Requirements)

| Req ID | Summary | Covering Task(s) | Automated Test / Manual Step | Status |
|---|---|---|---|---|
| INS-1 | README one-line install command | T-63, T-67 | MT-1 | pending |
| INS-2 | Platform detection, archive download & SHA-256 verification | T-63 | AT-13, MT-1 | pending |
| INS-3 | User-home XDG layout, refuse root | T-63 | AT-13, MT-1 | pending |
| INS-4 | Install missing aria2c via OS package manager | T-63 | MT-1 | pending |
| INS-5 | systemd user unit + linger / LaunchAgent | T-62, T-63 | MT-1, MT-2 | pending |
| INS-6 | Wait up to 30s for `/api/health`, show logs on failure | T-63 | MT-1 | pending |
| INS-7 | `tailscale serve` HTTPS 443/8443/10000 without disturbing existing entries | T-63 | MT-1 | pending |
| INS-8 | Print HTTPS URL, local URL, status/logs/uninstall lines | T-63 | MT-1 | pending |
| INS-9 | Graceful non-zero exit with guidance when Tailscale/HTTPS unavailable | T-63 | MT-1 | pending |
| INS-10 | Idempotent re-run update preserving config/history/locations | T-63 | AT-13 | pending |
| INS-11 | `--uninstall` and `--purge` | T-64 | AT-13, MT-7 | pending |
| INS-13 | POSIX `sh`, `shellcheck`, `set -eu`, `main "$@"`, temp cleanup | T-63, T-64 | AT-1, AT-13 | pending |
| DMN-1 | `sangria serve` foreground, stderr logs, clean SIGTERM/SIGINT <=10s | T-29 | AT-3 | pending |
| DMN-2 | Supervise `aria2c` loopback RPC, random secret in 0600 conf | T-15 | AT-2, AT-10 | pending |
| DMN-3 | Auto-restart `aria2c` with 1s->30s backoff, UI shows restarting | T-15, T-43 | AT-10 | pending |
| DMN-4 | `--stop-with-process` and clean `saveSession` + `shutdown` | T-15, T-29 | AT-3, AT-10 | pending |
| DMN-5 | Unfinished downloads survive daemon/aria2 restart & reboot | T-15, T-18 | AT-3, MT-2 | pending |
| DMN-6 | Optional-key `config.toml`, clear error on invalid/unknown key | T-10 | AT-1 | covered |
| DMN-7 | `sangria version` and `sangria doctor` | T-29 | AT-1, AT-13 | pending |
| DMN-8 | Serve static web app + API on same port with SPA fallback | T-22, T-29 | AT-2, AT-9 | pending |
| ADD-1 | Always-visible Add download control (FAB / header / `N`) | T-43, T-47 | AT-2, AT-5 | pending |
| ADD-2 | Identical client/server link validation (HTTP/HTTPS/FTP/SFTP/magnet) | T-07, T-11, T-41, T-47 | AT-1, AT-5, AT-9 | covered (daemon+web) |
| ADD-3 | Clipboard prefill on open, silent ignore, Paste fallback | T-47 | AT-6 | pending |
| ADD-4 | Batch paste up to 50 links, invalid lines listed without blocking | T-11, T-19, T-47, T-48 | AT-5 | pending |
| ADD-5 | Preview without writing target file; name, size, kind, host, magnet files | T-19, T-20, T-48 | AT-2, AT-14, MT-6 | pending |
| ADD-6 | HTTP/FTP 20s timeout; magnet elapsed time, cancel, immediate dn/xl | T-19, T-20, T-48 | AT-14, MT-6 | pending |
| ADD-7 | Plain-language failed probe reason with Retry and Start anyway | T-19, T-48 | AT-4 | pending |
| ADD-8 | Location selector preset to default, Start download & Start all | T-48 | AT-2, AT-5 | pending |
| ADD-9 | Start download adds entry and shows in list within 1s | T-16, T-48 | AT-2 | pending |
| ADD-10 | Cancel probe on close/Cancel; auto-expire after 30 min | T-19, T-48 | AT-1, AT-2 | pending |
| ADD-13 | Android PWA share target (`/share`) | T-47, T-51 | MT-5 | pending |
| DL-1 | Home list: unfinished newest-first, finished grouped by day, persistent | T-12, T-16, T-45 | AT-2, AT-3 | pending |
| DL-2 | Card fields for active, finished, and failed downloads | T-44 | AT-2 | pending |
| DL-3 | Exact 6 statuses (Queued, Preparing, Downloading, Paused, Completed, Failed) | T-13, T-16, T-44 | AT-1, AT-2, MT-6 | pending |
| DL-4 | >=1/s SSE progress updates, non-decreasing, smooth bar, 2s polling fallback | T-16, T-25, T-41, T-44 | AT-1, AT-2 | pending |
| DL-5 | Animated gradient bar + sheen, static paused, success state, tabular nums, reduced motion | T-44 | T-52, T-68 | pending |
| DL-6 | Per-download Pause, Resume, Retry, Remove with delete-files default | T-17, T-44, T-46 | AT-3, AT-4, AT-8 | pending |
| DL-7 | Bulk Pause all, Resume all, Clear finished (never deletes files) | T-17, T-45 | AT-1, T-52 | pending |
| DL-8 | Filter tabs (All, Active, Completed, Failed) with counts + search | T-23, T-45 | AT-1, T-52 | pending |
| DL-9 | Detail view: source/path copy, times, avg speed, peers/conns, error, torrent files | T-23, T-46 | AT-2, T-52 | pending |
| DL-10 | Header total speed and active downloading count | T-23, T-43 | AT-2, T-52 | pending |
| DL-11 | Disconnected banner + dimmed disabled list + auto-recover; engine restarting banner | T-41, T-43 | AT-10 | pending |
| DL-12 | History limit (`downloads.history_limit`, default 2000) | T-12 | AT-1 | covered |
| LOC-1 | Named locations (1–40 chars unique), absolute path, fixed icon set | T-21, T-49 | AT-7 | pending |
| LOC-2 | First-run default "Downloads" -> `~/Downloads`, always one default | T-21 | AT-7 | pending |
| LOC-3 | Folder browser: breadcrumbs, up, shortcuts, New folder, typed path, dirs only, hidden toggle | T-21, T-49 | AT-7 | pending |
| LOC-4 | Save location only if dir exists & writable, show reason otherwise | T-21, T-49 | AT-7 | pending |
| LOC-5 | Rename, repoint, delete, reorder, set default; cannot delete last; keep files | T-21, T-49 | AT-7 | pending |
| LOC-6 | Location chips in add dialog + Other… with Save as location | T-48, T-49 | AT-7 | pending |
| LOC-7 | Start fails cleanly with message if target dir missing/unwritable | T-16, T-48 | AT-1, AT-7 | pending |
| PWA-1 | Valid manifest, icons from `assets/icon.svg`, Apple touch/meta, SW fetch | T-51 | AT-12, MT-3 | pending |
| PWA-2 | SW caches app shell for instant offline launch; never caches `/api/*` | T-51 | AT-12 | pending |
| PWA-3 | Seamless update without manual cache clear ("Update available — reload") | T-51 | T-52 | pending |
| PWA-4 | Settings/About: versions, engine, host, notifications, theme, install guide | T-50 | T-52 | pending |
| PWA-5 | Safe areas in standalone mode, no hover/back-button reliance | T-43, T-52 | MT-3 | pending |
| NTF-1 | Per-device notification toggle, permission flow, subscription, test button | T-24, T-28, T-50 | AT-11, MT-4 | pending |
| NTF-2 | Push on complete/fail with title/body, tap opens detail view | T-27, T-28, T-51 | AT-11, MT-4 | pending |
| NTF-3 | Background push delivery; unsupported platforms show disabled + explanation | T-50, T-51 | MT-4 | pending |
| NTF-4 | Auto-prune 404/410 subscriptions; device disable removes subscription | T-28, T-50 | AT-11 | pending |
| NTF-5 | In-app toast on completion/failure while app visible | T-40, T-41, T-43 | T-52 | pending |
| NTF-6 | Push sends run in background lane, never blocking API/SSE/downloads | T-03, T-28 | AT-1 | pending |
| NTF-7 | `push.enabled = false` disables push and hides UI controls | T-28, T-50 | AT-1, T-52 | pending |
| SEC-1 | Daemon and aria2 RPC listen on loopback (`127.0.0.1`) only | T-15, T-29 | AT-9 | pending |
| SEC-2 | Reject invalid `Host` headers with HTTP 403 | T-22 | AT-9 | covered |
| SEC-3 | Non-GET/HEAD require `application/json` and matching `Origin` host | T-22 | AT-9 | covered |
| SEC-4 | Reject forbidden link schemes server-side | T-11, T-19 | AT-9 | partial (T-11 done) |
| SEC-5 | Folder API canonicalises paths, rejects relative/NUL, dirs only, single-name mkdir | T-21 | AT-9 | pending |
| SEC-6 | Delete files limited to aria2-listed files inside download dir + `.aria2`, no symlink escape | T-17 | AT-8 | pending |
| SEC-7 | State, VAPID, push, aria2.conf files mode `0600` in `0700` dir | T-10, T-12, T-15, T-26 | AT-1 | pending |
| SEC-8 | Never log or return aria2 secret, VAPID private key, or push subscription keys | T-15, T-26, T-28, T-29 | AT-1 | pending |
| SEC-9 | `nosniff`, `no-referrer`, strict same-origin CSP (no inline script/style, no framing) | T-22 | AT-9 | covered |
| SEC-10 | 256 KiB body limit; malformed input returns 4xx and never traps daemon | T-11, T-22 | AT-9 | covered |
| SEC-11 | Installer never pipes to `sudo sh`, scoped printed `sudo`, HTTPS + SHA-256 | T-63 | AT-13 | pending |
| SEC-12 | README explains trust model and pre-alpha Blood TLS/crypto caveat | T-67 | T-67 review | pending |
| REL-1 | No input/aria2/remote response crashes daemon; service restarts | T-11, T-13, T-22, T-62 | AT-9, AT-10 | pending |
| REL-2 | Atomic state writes; corrupt/newer schema renamed aside with timestamp | T-12 | AT-1 | covered |
| REL-3 | Startup reconciliation with aria2 session + re-add missing unfinished downloads | T-18 | AT-3 | pending |
| REL-4 | API list/control p95 <= 200 ms with 2000 history entries | T-12, T-23 | T-68 | pending |
| REL-5 | First-load bundle <= 300 KiB compressed, interactive <= 2 s | T-00, T-52 | AT-1, AT-12 | pending |
| REL-6 | SSE keep-alive <= 20 s; client backoff 1s->15s + full resync | T-25, T-41 | AT-1, AT-2 | pending |
| UX-1 | Dark-first wine-red + amber palette, light theme, CSS custom property tokens | T-40 | T-52, T-68 | covered (T-40 done) |
| UX-2 | WCAG 2.1 AA contrast, keyboard nav + focus ring, progressbar ARIA, >=44px touch targets | T-40, T-44, T-52 | T-52 | pending |
| UX-3 | Responsive breakpoints (<640, >=640, >=1100 side panel) and bottom sheets/modals | T-43, T-46 | T-52, T-68 | pending |
| UX-4 | Destructive actions confirmed/undoable; human-readable errors; raw codes in detail only | T-46, T-49 | T-52 | pending |
| UX-5 | Binary units, speeds/s, durations, locale times, centralized English strings module | T-07, T-41 | AT-1 | covered |
| UX-6 | Actionable empty states | T-45, T-49 | T-52 | pending |
| MNT-1 | MIT LICENSE, README, CONTRIBUTING, CHANGELOG, THIRD-PARTY-NOTICES | T-00, T-67 | T-67 review | pending |
| MNT-2 | Single `scripts/check.sh` gate locally and in CI | T-00, T-65 | AT-1 | pending |
| MNT-3 | CI runs check + e2e on push/PR; `vX.Y.Z` tag builds 3 platforms + SHA256SUMS + release | T-65, T-66 | T-65, T-66 | pending |
| MNT-4 | Pinned Blood toolchain version installed with checksum verification in CI | T-00, T-65 | T-65 | pending |
| MNT-5 | Contract fixtures checked by tests on both daemon and web sides | T-07 | AT-1 | covered |
| MNT-6 | Offline unit tests for core logic + real aria2/fixture integration suite | T-10..T-28, T-60, T-61 | AT-1..AT-11 | pending |
