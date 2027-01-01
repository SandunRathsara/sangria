# Changelog

All notable changes to Sangria are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Calmer, denser interface. Downloads are rows in one divided list instead of
  cards, so a desktop window shows about twelve at once. Surfaces are neutral
  greys; wine is kept for the main action and the running progress bar.
- The progress bar is thin and flat. The gradient, moving sheen and glow are
  gone, and queued downloads no longer show an empty bar.
- Row actions appear on hover and keyboard focus with a mouse. They stay
  visible on touch screens, where every control is at least 44 px.
- **Add download** is in the header on phones too, so it no longer covers the
  buttons of a row.
- Why a download failed is always shown in full, on its own line.
- Inter and JetBrains Mono are bundled with the app. Nothing is loaded from
  other servers.
- The header and the browser tab use a flat version of the logo. The
  installed app keeps its detailed icon.
- Shorter wording across the app.

### Fixed

- The header fits on screens 320 px wide.
- Clicking anywhere on a row, including its status line, opens the download.

### Removed

- The static HTML design mockups. `npm run screens` in `web/` now takes the
  documentation screenshots from the real app.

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

[0.2.0]: https://github.com/SandunRathsara/sangria/releases/tag/v0.2.0
[0.1.0]: https://github.com/SandunRathsara/sangria/releases/tag/v0.1.0
