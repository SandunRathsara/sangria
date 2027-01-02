# Changelog

All notable changes to Sangria are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.3.0] - 2027-01-01

### Added

- `SECURITY.md` and `docs/threat-model.md` covering disclosure policy,
  supported versions, trust boundaries, SEC-1..12 traceability, and Web Push
  crypto/TLS audit notes (#6, #7).
- `docs/compatibility.md` freezing the v1 public surface (HTTP routes, error
  codes, SSE events, `config.toml` keys, `schema: 1` state files, CLI, and
  installer variables) alongside API snapshot tests and a recorded `v0.2.0`
  client replay suite in CI (#3).
- Committed `v0.1.0` and `v0.2.0` release state fixtures under
  `fixtures/state/` with automated load/migration tests in CI (#4).
- Downgrade escape hatch for newer config files: pass `--allow-unknown-config`
  to `sangria`, `sangria serve`, or `sangria doctor`, or set
  `SANGRIA_ALLOW_UNKNOWN_CONFIG=1`, to skip unknown sections/keys with stderr
  warnings while still rejecting syntax and type errors (#4).
- `install.sh --rollback` to revert `current` to the previous healthy version
  and restart the service, plus automatic revert on failed upgrade health
  checks and expanded containerized upgrade/interrupt/rollback drills (#4).
- Optional `push.allowed_hosts` array in `config.toml` for self-hosted Web
  Push endpoints (such as UnifiedPush) alongside the built-in browser push
  provider allowlist (#8).
- Automated route security matrix tests sweeping all `SangriaExchange` routes
  against Host, Origin, Content-Type, body-limit, and response-header checks
  (#6).

### Changed

- Calmer, denser interface. Downloads are rows in one divided list instead of
  cards, so a desktop window shows about twelve at once. Surfaces are neutral
  greys; wine is kept for the main action and the running progress bar (#1).
- The progress bar is thin and flat. The gradient, moving sheen and glow are
  gone, and queued downloads no longer show an empty bar (#2).
- Row actions appear on hover and keyboard focus with a mouse. They stay
  visible on touch screens, where every control is at least 44 px (#1).
- **Add download** is in the header on phones too, so it no longer covers the
  buttons of a row (#1).
- Why a download failed is always shown in full, on its own line (#1).
- Inter and JetBrains Mono are bundled with the app. Nothing is loaded from
  other servers (#1).
- The header and the browser tab use a flat version of the logo. The
  installed app keeps its detailed icon (#2).
- Shorter wording across the app (#1).
- Cross-origin `Origin` headers on `GET` / `HEAD` `/api/*` requests are now
  validated against `Host` and rejected with `403 forbidden_origin` when
  mismatched; requests without an `Origin` header remain allowed (#6).
- `aria2.extra_options` is strictly validated against an allowlist (rejecting
  newlines/control chars, Sangria-managed keys, hooks, and unsafe directives)
  and rendered before managed directives in `aria2.conf`; `aria2c` stderr is
  captured and surfaced in logs and `sangria doctor`; runtime RPC option
  mutations verify their applied values (#5).
- `POST /api/push/subscribe` enforces strict HTTPS endpoint hygiene (no
  userinfo, IP literals, localhost, non-443 ports, URLs over 2048 bytes, or
  unlisted hosts) against the built-in push provider allowlist plus
  `push.allowed_hosts`, and non-retryable TLS/SSRF delivery errors no longer
  retry (#7, #8).
- `schema: 1` state files now tolerate additive unknown JSON fields without
  quarantining files as `.corrupt` on downgrade (#4).
- CLI argument parsing is strict: `sangria serve`, `sangria doctor`, and
  `sangria version` (`--version`, `-V`) reject unexpected flags or extra
  arguments with usage on stderr and exit code `2` (#4).

### Fixed

- The header fits on screens 320 px wide (#1).
- Clicking anywhere on a row, including its status line, opens the download
  (#1).
- Web Push VAPID/ECE/sender review fixes including specific transport/TLS
  error diagnostics and non-blocking accept handling (#7).

### Removed

- The static HTML design mockups. `npm run screens` in `web/` now takes the
  documentation screenshots from the real app (#1).

## [0.2.0] - 2026-12-30

### Changed

- New logo: a glass drop, part filled with wine, falling into a tray. It comes
  as a detailed icon for the installed app and a simplified one for the browser
  tab and the header. If you already installed the web app, you may need to
  remove and reinstall it to see the new icon.
- Rose replaces amber as the secondary colour, in the running progress bar and
  the keyboard focus ring, in both themes.
- Design mockup screenshots show the new logo and colours.
- CI and release workflows use GitHub Actions versions that run on Node 24.

### Fixed

- A link preview could stay on "Looking up file details…" forever when the
  result arrived before the server's reply to the request. Retrying a preview
  and starting a very small download had the same problem.
- `install.sh` resolves the latest release version correctly. Its log output no
  longer ends up in the version number.

## [0.1.0] - 2026-12-29

Initial release.

### Added

- Blood daemon (`sangria serve`, `sangria version`, `sangria doctor`) pinned
  to the Blood `0.0.26` toolchain, listening on loopback only and serving the
  static web app and API from one port with SPA fallback.
- `aria2c` supervision: loopback RPC with a per-start random secret passed via
  a `0600` configuration file, `--stop-with-process`, clean session save and
  shutdown, automatic restart with 1 s–30 s back-off, and session/crash
  recovery of unfinished downloads.
- HTTP, HTTPS, FTP, SFTP and magnet link validation and metadata preview
  without writing target files; probes show name, size, kind, host and magnet
  file lists, with cancel, retry and 30-minute expiry.
- Full download lifecycle: preview then start, live progress over server-pushed
  SSE events with polling fallback, pause, resume, retry, remove with optional
  safe file deletion, bulk pause/resume/clear-finished, filters, search, detail
  view, and persistent history.
- Named download locations with absolute host paths, icons, default location,
  reordering, and a host folder browser with breadcrumbs, shortcuts, hidden
  toggle, new folder and typed-path entry.
- Svelte 5 + Vite + TypeScript PWA: responsive layout, dark-first and light
  themes, installable manifest and icons derived from `assets/icon.svg`,
  service worker app-shell caching (never caching `/api/*`), update prompt,
  clipboard link detection, batch paste, Android share target, and Settings
  with versions, engine state, theme and per-browser install guidance.
- Web Push completion and failure notifications with VAPID and RFC 8291 payload
  encryption, per-device subscriptions, test notifications, automatic pruning
  of gone subscriptions, non-blocking sender, and `push.enabled = false` to
  disable the feature.
- Security hardening: Host and Origin checks, strict same-origin CSP and
  security headers, 256 KiB body limit, safe state-file writes with `0600`
  secrets, and trap-free handling of external input.
- POSIX `sh` installer and updater (`install.sh`) with SHA-256 verification,
  aria2 provisioning, systemd user unit with linger / launchd LaunchAgent setup,
  non-destructive `tailscale serve` HTTPS publishing, and `--uninstall` /
  `--purge`.
- Release packaging (`scripts/build-release.sh`) for Linux x86_64, Linux arm64
  and macOS arm64 with `SHA256SUMS.txt`.
- Automated gates (`scripts/check.sh`), end-to-end harness (`scripts/e2e.sh`),
  contract fixtures, and CI/release workflows.

[0.3.0]: https://github.com/SandunRathsara/sangria/releases/tag/v0.3.0
[0.2.0]: https://github.com/SandunRathsara/sangria/releases/tag/v0.2.0
[0.1.0]: https://github.com/SandunRathsara/sangria/releases/tag/v0.1.0
