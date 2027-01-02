# Sangria — Requirements Specification

| | |
|---|---|
| Product | **Sangria** — a self-hosted download manager: a background daemon that wraps `aria2c` and is controlled from an installable web app on your Tailscale network |
| Version of this document | 1.0 (2026-12-29) |
| Status | Approved for implementation |
| Companion documents | [api-contract.md](api-contract.md) (HTTP API, event stream, data model) · [implementation-plan.md](implementation-plan.md) (architecture, work packages, orchestration) |

The words **must**, **should** and **may** are used as in RFC 2119. Every requirement has an ID. Work packages in the implementation plan refer to these IDs, and the final acceptance run (section 9) checks them.

---

## 1. Purpose and vision

Sangria is not a desktop application. It is a daemon that runs in the background on one computer (the **host**), downloads files with `aria2c`, and serves a web interface. The interface is published to the owner's tailnet with `tailscale serve`, so any device on the tailnet (laptop, phone, tablet) can open it in a browser or install it as a Progressive Web App and manage the downloads that run on the host.

The project is free, open source (MIT) and public on GitHub. A stranger must be able to install it with one copied command.

### 1.1 The owner's story (the primary acceptance scenario)

1. I open the GitHub repository, copy one line from the README and paste it into a terminal on my Linux or Mac computer.
2. The script downloads the binary, sets it up to run in the background, makes it start when the computer starts, and publishes the web app on my tailnet. It prints the address.
3. I open the address on my phone and install the web app to my home screen. I do the same on my laptop.
4. I open the app and see every download: the ones running now and the ones that finished earlier.
5. I press **Add download**. If my clipboard holds a link, it is already filled in. If it holds anything else, nothing is filled in.
6. Before anything is downloaded I see a preview: the title, the file name, the size, where it comes from.
7. I pick one of my saved download locations and press **Start download**.
8. The download appears in the list and its progress updates continuously and looks good.
9. When it finishes I get a notification, even if the app is closed.

### 1.2 Decisions already made by the owner

| Topic | Decision |
|---|---|
| Daemon language | Blood (pre-alpha; pinned toolchain `0.0.26`) |
| Download engine | `aria2c`, run and supervised by the daemon as a child process |
| Web interface | Svelte + Vite + TypeScript, built to static files and shipped with the daemon |
| aria2c provisioning | The install script installs `aria2` with the system package manager if it is missing |
| Access control | Anyone on the tailnet may use the app. No login. The daemon listens on loopback only and is reachable from other devices only through `tailscale serve` |
| Service type | User-level service: systemd user unit with linger on Linux (starts at boot), LaunchAgent on macOS (starts at login) |
| Link types in v1 | HTTP, HTTPS, FTP (and SFTP where the installed aria2 supports it) and magnet links |
| Optional features in v1 | Completion notifications (Web Push), Android share target, batch paste |
| Download locations | Saved locations chosen with a folder browser or a typed path |
| License | MIT |

### 1.3 Assumptions

| ID | Assumption |
|---|---|
| A-1 | The GitHub repository is `SandunRathsara/sangria` (confirmed by the owner). The owner/repo pair appears in exactly one variable in `install.sh` and one constant in the daemon, so it can be changed in one edit. |
| A-2 | Tailscale is already installed and logged in on the host. The installer does not install Tailscale or create an account. |
| A-3 | HTTPS certificates and MagicDNS are (or can be) enabled for the tailnet. PWA installation, clipboard access and push notifications all require HTTPS; `tailscale serve` provides it. |
| A-4 | One Sangria instance per host, used by one person or a small trusted group. There are no per-user views. |
| A-5 | The host can reach the internet (for downloads, and for the browser vendors' push services). |

---

## 2. Scope

### 2.1 In scope for version 1

- A daemon binary `sangria` for Linux x86-64, Linux arm64 and macOS arm64.
- A one-line installer (`install.sh`) that installs, updates and uninstalls.
- Background service that starts automatically.
- Publishing to the tailnet over HTTPS with `tailscale serve`.
- A responsive, installable PWA.
- Downloads over HTTP, HTTPS, FTP/SFTP, magnet links and `.torrent` file uploads, with metadata preview and add-time selective file download before starting.
- Live progress, pause, resume, cancel, retry, queue priority reordering, global download speed limit, disk-space preflight, stalled-download detection with error recovery hints, and remove (with or without deleting files).
- Persistent download history.
- Saved download locations with a folder browser.
- Clipboard link detection, batch paste, Android share target.
- Web Push notifications on completion and failure.
- CI, release pipeline and user documentation.

### 2.2 Out of scope for version 1 (do not build)

| ID | Not in v1 |
|---|---|
| NG-1 | Metalink, changing individual file selection after a download has started |
| NG-2 | Time-of-day bandwidth schedules, per-download speed limits, queue-size controls in the UI (concurrency comes from the config file) |
| NG-3 | Pulling a finished file from the host to the browsing device |
| NG-4 | Login, user accounts, allow-lists, per-user history |
| NG-5 | Windows, Intel macOS, a native desktop or mobile app, a browser extension |
| NG-6 | Video-site extraction (yt-dlp style), link crawlers, RSS |
| NG-7 | Public internet exposure (Tailscale Funnel), a built-in TLS server |
| NG-8 | Controlling several hosts from one app instance |
| NG-9 | Seeding torrents after completion (seed time is fixed at 0 unless changed in the config file) |

If a worker believes an out-of-scope item is needed to satisfy an in-scope requirement, it must stop and report instead of building it.

---

## 3. Users and platforms

| ID | Requirement |
|---|---|
| PL-1 | The daemon must run on Linux x86-64 (x86-64-v3 CPUs, glibc 2.27 or newer), Linux arm64 (glibc 2.27 or newer) and macOS 15+ on Apple Silicon. |
| PL-2 | The installer must support Debian/Ubuntu (`apt-get`), Fedora/RHEL (`dnf`), Arch (`pacman`), openSUSE (`zypper`) and macOS with Homebrew. On any other system it must stop with a clear message that says how to install `aria2` by hand and re-run. |
| PL-3 | The web app must work in the current and previous major versions of Chrome, Edge, Firefox and Safari on desktop, Chrome on Android, and Safari on iOS/iPadOS 16.4 or newer. |
| PL-4 | The web app must be usable from 320 px to 2560 px viewport width, with touch, mouse and keyboard. |

---

## 4. Functional requirements

Priority: **M** = must (v1 is not done without it), **S** = should (build it unless it blocks an M item; report if dropped).

### 4.1 Installation, service and updates (INS)

| ID | P | Requirement |
|---|---|---|
| INS-1 | M | The README must show one command of the form `curl -fsSL https://raw.githubusercontent.com/<owner>/sangria/main/install.sh \| sh` that performs a complete installation without further questions, except for `sudo` password prompts issued by `sudo` itself. |
| INS-2 | M | The installer must detect OS and CPU architecture, download the matching release archive and `SHA256SUMS.txt` from the latest GitHub release (or the version in `SANGRIA_VERSION`), verify the SHA-256 checksum and refuse to continue on a mismatch. |
| INS-3 | M | The installer must install everything under the user's home directory: program files in `~/.local/share/sangria/versions/<version>/`, a `current` symlink beside them, a `~/.local/bin/sangria` symlink, configuration in `~/.config/sangria/config.toml` (created only if absent) and state in `~/.local/share/sangria/data/`. `XDG_CONFIG_HOME` and `XDG_DATA_HOME` must be honoured. It must never be run as root and must refuse if it is. |
| INS-4 | M | If `aria2c` is missing, the installer must install it with the system package manager, using `sudo` only for that command and printing the command before running it. |
| INS-5 | M | Linux: the installer must write a systemd user unit, enable and start it, and enable linger for the user so the service starts at boot without a login. macOS: it must write a LaunchAgent plist with `RunAtLoad` and `KeepAlive` and load it. |
| INS-6 | M | After starting the service the installer must wait (up to 30 s) for `GET /api/health` to answer and fail with the service's last log lines if it does not. |
| INS-7 | M | The installer must publish the app on the tailnet with `tailscale serve` in background (persistent) mode, HTTPS, proxying to the daemon's loopback port. It must not disturb any existing `tailscale serve` configuration: if HTTPS port 443 is already in use by another serve entry it must use 8443, then 10000, and say which it chose. `SANGRIA_HTTPS_PORT` overrides the choice. |
| INS-8 | M | At the end the installer must print the HTTPS address of the app (for example `https://myhost.tailnet-name.ts.net/`), the local address, and one line each on how to check status, read logs and uninstall. |
| INS-9 | M | If Tailscale is not installed, not logged in, or HTTPS certificates are not enabled, the installer must finish the local installation, explain exactly what is missing and what to do, and state that re-running the same command completes the publishing step. It must exit non-zero in this case. |
| INS-10 | M | Re-running the installer must be safe and must act as the update path: it installs the new version next to the old one, switches the `current` symlink, restarts the service and keeps configuration, history and saved locations. Unfinished downloads must resume. |
| INS-11 | M | `install.sh --uninstall` (run as `… \| sh -s -- --uninstall`) must stop and remove the service, remove Sangria's `tailscale serve` entry (only its own), and remove program files and the `~/.local/bin` symlink. It must keep configuration, history and downloaded files unless `--purge` is also given; `--purge` removes configuration and state but never downloaded files. |
| INS-12 | S | The installer should support `SANGRIA_NO_TAILSCALE=1` (skip publishing), `SANGRIA_NO_SERVICE=1` (install files only; used by CI), `SANGRIA_PORT` (daemon port) and `SANGRIA_TARBALL=/path` (install from a local archive instead of downloading). |
| INS-13 | M | The installer must be a POSIX `sh` script that passes `shellcheck`, uses `set -eu`, wraps all logic in functions called from a final `main "$@"` line (so a truncated download cannot execute a partial script) and cleans up its temporary directory on exit. |

### 4.2 Daemon and aria2 supervision (DMN)

| ID | P | Requirement |
|---|---|---|
| DMN-1 | M | `sangria serve` must run in the foreground (the service manager daemonises it), log to stderr, and exit cleanly on SIGTERM and SIGINT within 10 s. |
| DMN-2 | M | The daemon must start `aria2c` as a child process with its RPC interface bound to loopback, protected by a random secret generated at each start. The secret must be passed through a generated configuration file with mode `0600`, never on the command line. |
| DMN-3 | M | If `aria2c` exits unexpectedly, the daemon must restart it (back-off 1 s, 2 s, 4 s … capped at 30 s), keep serving the web app, and show the engine as unavailable in the UI until it is back. |
| DMN-4 | M | `aria2c` must be started so that it exits when the daemon dies (`--stop-with-process`), and on a clean shutdown the daemon must ask aria2 to save its session and shut down before exiting. |
| DMN-5 | M | Unfinished downloads must survive a daemon restart, a host reboot and an aria2 crash: they resume from where they stopped (aria2 session file plus `--continue`). |
| DMN-6 | M | The daemon must read `config.toml` at start. Every key is optional and has a default (see api-contract.md §8). An unreadable or invalid file must stop the daemon with a message naming the key and line. |
| DMN-7 | M | `sangria version` prints the version. `sangria doctor` checks and reports, one line each with OK/FAIL: aria2c found and its version, data directory writable, default download directory writable, default download directory disk space (`df -Pk`), daemon port free or served by Sangria, Tailscale installed and logged in, serve entry present and its URL. Exit status is non-zero if any check fails. |
| DMN-8 | M | The daemon must serve the web app's static files and the API from the same port, with single-page-app fallback (unknown non-API paths return `index.html`). |
| DMN-9 | S | Idle resource use should stay below 60 MB resident memory and 1 % of one CPU core for the daemon itself (excluding aria2c). |

### 4.3 Adding a download and the metadata preview (ADD)

| ID | P | Requirement |
|---|---|---|
| ADD-1 | M | The app must have an always-visible **Add download** control: a button in the sticky header (icon only on narrow screens), which never covers other controls, and the keyboard shortcut `N`. |
| ADD-2 | M | The add dialog must accept text typed or pasted into a field. A line is a valid link if, after trimming, it is one of: an absolute `http://`, `https://`, `ftp://` or `sftp://` URL with a host; or a `magnet:?` URI containing an `xt=urn:btih:` parameter with a 40-character hex or 32-character base32 info-hash. Everything else is invalid. Validation rules are identical on the client and the server; the server is authoritative. |
| ADD-3 | M | **Clipboard.** When the add dialog opens, the app must try to read the clipboard text. If the whole trimmed text is one valid link, or several lines that are all valid links, the field is filled with it and marked "from clipboard". If the clipboard is empty, is not text, or contains anything that is not a valid link, the field stays empty and nothing is shown or logged. If the browser denies or lacks clipboard read access, a **Paste** button is shown instead, and no error appears. |
| ADD-4 | M | **Batch.** Several links, one per line, may be submitted together. Each line becomes its own preview. Invalid lines are listed with the reason and do not block the valid ones. A batch is limited to 50 links. |
| ADD-5 | M | **Preview without downloading.** Submitting links starts a *probe* for each one. A probe must not write any part of the target file to a download location. The preview card shows, as soon as each is known: the name (the file name, or the torrent's title), total size (human readable, or "Unknown size"), kind (HTTP, FTP, Magnet), source host, and for magnets the number of files and the first files' names and sizes. While probing, the card shows a skeleton state and, for magnets, the number of peers found. |
| ADD-6 | M | HTTP/HTTPS/FTP probes must finish or fail within 20 s. Magnet probes have no fixed limit: they show elapsed time and can be cancelled. The magnet's display name and size from the URI (`dn`, `xl`), when present, are shown immediately. |
| ADD-7 | M | A failed probe shows the reason in plain language (not found, access denied, host unreachable, timed out, not a valid link) and offers **Retry** and **Start anyway**. |
| ADD-8 | M | Each preview has a location selector (section 4.5) preset to the default location and a **Start download** button. For a batch there is also **Start all**, which uses the selected location for every item whose own selector was not changed. |
| ADD-9 | M | Pressing **Start download** adds the download, closes the preview and shows the new download in the list within 1 s. |
| ADD-10 | M | Closing the dialog or pressing **Cancel** on a preview cancels its probe. Probes that are never started are discarded automatically after 30 minutes. |
| ADD-11 | S | For HTTP/FTP links the file name in the preview should be editable before starting. Path separators and names that are empty, `.` or `..` are rejected. |
| ADD-12 | S | If a link is identical to one in an unfinished download, the preview should say so and still allow starting. |
| ADD-13 | M | **Share target** (Android). The installed app must register as a share target so that sharing a link or text from another app opens the add dialog with that text, subject to the same validation as ADD-3. |

### 4.4 Download list, progress and control (DL)

| ID | P | Requirement |
|---|---|---|
| DL-1 | M | The home screen lists all downloads: unfinished ones first (newest first), then finished ones grouped by day (Today, Yesterday, date). It must show downloads that finished before the app was opened and before the daemon was last restarted. |
| DL-2 | M | Every download shows: name, kind icon, status, progress bar and percentage, bytes done of total, current speed, estimated time remaining, and its location name. Finished downloads show size, finish time and location. Failed downloads show the reason. |
| DL-3 | M | Statuses are exactly: **Queued**, **Preparing** (magnet metadata being fetched), **Downloading**, **Paused**, **Completed**, **Failed**. |
| DL-4 | M | Progress of active downloads must update at least once per second without user action, through a server-pushed event stream. Values must not jump backwards or flicker; the bar animates smoothly between updates. If the stream cannot be established, the app must fall back to polling every 2 s. |
| DL-5 | M | The progress presentation must be clear, calm and legible: a thin, flat, single-colour bar that moves smoothly while downloading, a muted static bar when paused or failed, a distinct success state on completion, no bar for queued downloads, and number transitions that do not cause layout shift (tabular figures). No gradients, glows or decorative motion. Animations must be disabled under `prefers-reduced-motion`. |
| DL-6 | M | Controls per download: **Pause** (queued, preparing, downloading), **Resume** (paused), **Retry** (failed), **Remove** (any). Remove asks whether to also delete the files; for unfinished downloads the default is to delete the partial files, for completed ones the default is to keep them. |
| DL-7 | M | Bulk controls: **Pause all**, **Resume all**, **Clear finished** (removes completed and failed entries from the list, never files). |
| DL-8 | M | Filter tabs: All, Active (queued, preparing, downloading, paused), Completed, Failed, each with a count. A search field filters by name. |
| DL-9 | M | A detail view for a download shows: full source link with a copy button, full path on the host with a copy button, status history times (added, started, finished), average speed, connections or peers, the error code and message when failed, and for multi-file torrents the file list with per-file size and progress. |
| DL-10 | M | The header shows the total download speed and the number of downloads currently downloading. |
| DL-11 | M | When the daemon or the network is unreachable, the app must show a clear "Disconnected — retrying" state, keep the last known list visible but dimmed, disable actions, and recover automatically without a reload. When only the aria2 engine is down (DMN-3) it shows "Download engine restarting". |
| DL-12 | M | History is kept until the user clears it, up to a limit (`downloads.history_limit`, default 2000 finished entries; the oldest are dropped first). |
| DL-13 | S | The list should stay smooth (no dropped frames while scrolling) with 2000 history entries and 20 active downloads. |

### 4.5 Download locations (LOC)

| ID | P | Requirement |
|---|---|---|
| LOC-1 | M | The user can save any number of named download locations. A location has a name (1–40 characters, unique), an absolute directory path on the host, and an icon chosen from a fixed set. |
| LOC-2 | M | On first start one location exists: "Downloads" → the user's `~/Downloads` directory (created if absent). Exactly one location is the default at all times. |
| LOC-3 | M | The path of a location is chosen with a **folder browser** that lists directories on the host, starting at the home directory, with: breadcrumb navigation, "up", a shortcut list (Home, saved locations, mounted volumes where detectable), a **New folder** action, and a text field to type or paste an absolute path. Only directories are listed, never files. Hidden directories (leading dot) are hidden unless "Show hidden" is on. |
| LOC-4 | M | A location can be saved only if its directory exists (or was just created) and is writable by the daemon's user. The reason is shown otherwise. |
| LOC-5 | M | Locations can be renamed, re-pointed, deleted and reordered, and any one can be made the default. Deleting a location never deletes its directory or files, and existing downloads keep their path. The last remaining location cannot be deleted. |
| LOC-6 | M | In the add dialog, saved locations appear as one-tap chips in the saved order. **Other…** opens the folder browser to choose a one-off directory, with a "Save as location" option. |
| LOC-7 | M | If a location's directory is missing or not writable when a download is started, the start fails with a clear message and no download entry is created. |

### 4.6 Progressive Web App (PWA)

| ID | P | Requirement |
|---|---|---|
| PWA-1 | M | The app must be installable on Android (Chrome), iOS/iPadOS (Safari "Add to Home Screen"), and desktop Chrome/Edge: valid web app manifest (name "Sangria", short name, `display: standalone`, theme and background colours, 192 px, 512 px and maskable icons derived from `assets/icon.svg`), Apple touch icon and meta tags, and a service worker with a fetch handler. |
| PWA-2 | M | The service worker caches the app shell so the installed app opens instantly and shows the disconnected state (DL-11) when the host is unreachable. API responses are never cached. |
| PWA-3 | M | A new version of the web app must take effect without a manual cache clear: after an update of the daemon, the next app launch (or a visible "Update available — reload" prompt in an open app) loads the new assets. |
| PWA-4 | M | A Settings/About screen shows: app and daemon version, aria2 version and state, host name, notification controls (section 4.7), theme choice (System, Dark, Light), and installation instructions matching the current browser when the app is not yet installed. |
| PWA-5 | M | In standalone mode the layout respects device safe areas (notch, home indicator) and has no browser-only affordances that break (no reliance on the back button or hover). |
| PWA-6 | S | On browsers that fire `beforeinstallprompt`, an **Install app** button should trigger the native install prompt. |

### 4.7 Notifications (NTF)

| ID | P | Requirement |
|---|---|---|
| NTF-1 | M | A user can enable notifications per device from Settings. Enabling asks for the browser's notification permission and registers a Web Push subscription with the daemon. A **Send test notification** button verifies it. |
| NTF-2 | M | When a download completes or fails, the daemon sends a push message to every subscribed device. The notification shows the download name and "Download complete" with the size, or "Download failed" with the reason. Tapping it opens the app on that download's detail view. |
| NTF-3 | M | Notifications arrive when the app is closed (Android, desktop) and, on iOS/iPadOS 16.4+, when the app is installed to the home screen. Where the platform cannot support push, the control is hidden or disabled with a one-line explanation. |
| NTF-4 | M | Subscriptions the push service reports as gone (HTTP 404 or 410) are deleted automatically. A device can disable notifications, which removes its subscription. |
| NTF-5 | M | While the app is open and visible, completion and failure also show as an in-app toast. |
| NTF-6 | M | Sending push messages must never delay or block downloads, the API or the event stream. |
| NTF-7 | M | Push can be turned off for the whole instance with `push.enabled = false` in the configuration file; the app then hides the notification controls. |

---

## 5. Non-functional requirements

### 5.1 Security (SEC)

The trust model: every device on the tailnet that Tailscale's access rules let reach the host is trusted to manage downloads. Other websites, other programs on the internet and non-tailnet devices are not.

| ID | P | Requirement |
|---|---|---|
| SEC-1 | M | The daemon must listen only on `127.0.0.1`. The aria2 RPC port must listen only on loopback. |
| SEC-2 | M | The daemon must reject (HTTP 403) any request whose `Host` header is not `127.0.0.1`, `localhost`, a name ending in `.ts.net`, or a name listed in `server.allowed_hosts` (port ignored). This blocks DNS-rebinding attacks from web pages. |
| SEC-3 | M | Every state-changing request (any method other than GET or HEAD) must carry `Content-Type: application/json`, and if it carries an `Origin` header, that origin's host must equal the request's `Host`. Otherwise HTTP 403. This blocks cross-site request forgery from a web page open on the host or any tailnet device. |
| SEC-4 | M | Only the link schemes in ADD-2 are accepted. `file:`, `data:`, `javascript:` and all others are rejected by the server regardless of what the client sends. |
| SEC-5 | M | The folder API must canonicalise every path, refuse relative paths and NUL bytes, list directories only, and create a directory only as a single validated name inside an existing directory. |
| SEC-6 | M | "Delete files" must delete only files that aria2 reported as belonging to that download and that lie inside the download's own directory, plus the matching `.aria2` control file. It must never follow a symlink out of that directory or remove a non-empty directory it did not create. |
| SEC-7 | M | State files, the VAPID private key, push subscriptions and the generated aria2 configuration must be created with mode `0600`, in a directory with mode `0700`. |
| SEC-8 | M | The aria2 RPC secret, the VAPID private key and push subscription keys must never be logged or returned by the API. |
| SEC-9 | M | Responses must carry `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and a Content-Security-Policy that allows scripts, styles, images, fonts and connections from the app's own origin only (no inline scripts, no inline `style` attributes) and forbids framing. The web app must not load anything from third-party origins (fonts and icons are bundled). |
| SEC-10 | M | Request bodies are limited to 256 KiB. Malformed input must produce a 4xx response and must never crash the daemon: handlers must not use operations that trap on bad input (unchecked indexing, unchecked arithmetic on request data). |
| SEC-11 | M | The installer never pipes to `sudo sh`, uses `sudo` only for the package installation, `loginctl enable-linger` and `tailscale` commands that need it, prints each such command first, and downloads only over HTTPS with checksum verification. |
| SEC-12 | M | The README must state the trust model above in plain words, including that any tailnet member with access can make the host fetch a URL and write into directories the host user can write to, and that Blood's TLS and cryptography (used for outbound push messages only) are pre-alpha and unaudited. |

### 5.2 Reliability and performance (REL)

| ID | P | Requirement |
|---|---|---|
| REL-1 | M | No user action in the web app, and no response from aria2 or a remote server, may crash the daemon. The service manager restarts it if it ever exits (systemd `Restart=always`, launchd `KeepAlive`). |
| REL-2 | M | State files are written atomically (write to a temporary file in the same directory, flush, rename). A power loss must not leave a truncated state file. An unreadable state file is renamed aside with a timestamp, reported in the log, and the daemon starts with empty state for that file. |
| REL-3 | M | After a restart the daemon reconciles its stored list with what aria2 restored: downloads known to both continue; downloads in the store that aria2 no longer knows and that are unfinished are re-added from their source link into the same directory. |
| REL-4 | M | The API answers list and control requests within 200 ms at the 95th percentile on the host with 2000 history entries. |
| REL-5 | M | The web app's first load transfers at most 300 KiB compressed (JavaScript, CSS, HTML and fonts, excluding icons), and reaches an interactive list within 2 s on a mid-range phone over the tailnet. |
| REL-6 | M | The event stream sends a keep-alive at least every 20 s, and the client reconnects with back-off (1 s doubling to 15 s) and fully resynchronises on reconnect. |

### 5.3 Usability and accessibility (UX)

| ID | P | Requirement |
|---|---|---|
| UX-1 | M | Visual identity: a dark-first interface with neutral surfaces and one deep wine-red accent, used for the primary action of a screen and the bar of a running download, plus a light theme. Inter and JetBrains Mono are bundled. Design tokens (colour, spacing, radius, type scale, motion) are defined once as CSS custom properties. |
| UX-2 | M | Text and interactive elements meet WCAG 2.1 AA contrast in both themes. Every control is reachable and operable by keyboard with a visible focus ring. Progress bars expose `role="progressbar"` with current values. Targets are at least 44 × 44 px on touch devices (`pointer: coarse`). |
| UX-3 | M | Layout: one column below 640 px, usable from 320 px without horizontal scrolling; a centred column of at most 1120 px from 640 px; the add button is in the header at every width; from 1100 px the detail view opens as a side panel beside the list instead of replacing it. Dialogs are bottom sheets on narrow screens and centred modals on wide ones. |
| UX-4 | M | Every destructive action is confirmed or undoable. Every failed action shows a human-readable message; raw error codes appear only in the detail view. |
| UX-5 | M | Sizes use binary units with one decimal (for example 1.4 GiB), speeds per second, times as "3 min left" / "1 h 12 min left", and absolute times in the device's locale. The interface language is English; all user-visible strings live in one module so translation is possible later. |
| UX-6 | M | Empty states (no downloads yet, no results for a filter, no locations beyond the default) explain what to do next. |

### 5.4 Maintainability and openness (MNT)

| ID | P | Requirement |
|---|---|---|
| MNT-1 | M | The repository is MIT licensed, with `LICENSE`, `README.md`, `CONTRIBUTING.md` and `CHANGELOG.md`. Third-party notices list the web dependencies and note that aria2 (GPL-2.0-or-later) is a separate program installed from the OS, not bundled. |
| MNT-2 | M | One command (`scripts/check.sh`) runs every automated gate locally: Blood tests, `blood check`, `blood lint`, the daemon build, web lint, type check, unit tests, web build and `shellcheck`. CI runs the same script. |
| MNT-3 | M | CI on every push and pull request runs `scripts/check.sh` and the end-to-end suite. A tag `vX.Y.Z` builds release archives for the three platforms, generates `SHA256SUMS.txt` and publishes a GitHub release. |
| MNT-4 | M | The Blood toolchain version is pinned in the repository and installed in CI from the official release archive with checksum verification. |
| MNT-5 | M | The HTTP API is documented in `docs/api-contract.md` and kept true: contract fixtures are checked by tests on both the daemon and the web side. |
| MNT-6 | M | Core logic (link validation, store, engine state machine, probes, API handlers, push encryption) has unit tests that run without network access and without a real aria2. An integration suite runs against a real `aria2c` and a local fixture file server. |

---

## 6. Constraints

| ID | Constraint |
|---|---|
| C-1 | Blood is pre-alpha (`0.0.26`), with no compatibility guarantee. Only APIs verified to exist in the pinned toolchain may be used. A runtime trap terminates the whole daemon, so request-handling code must use the fallible forms of indexing, parsing and arithmetic. |
| C-2 | Blood's TLS and cryptography are unaudited. They are used only where unavoidable: outbound HTTPS to push services and Web Push payload encryption. All inbound TLS is terminated by Tailscale. Remote file transfers are done by aria2, not by the daemon. |
| C-3 | Blood has no file-embedding facility that this project relies on; the web assets ship as a `web/` directory next to the binary inside the release archive. |
| C-4 | aria2 1.36 or newer is required (1.37.0 is the reference version). The daemon checks the version at start and reports an older one in `doctor` and in the health endpoint. |
| C-5 | `tailscale serve` HTTPS is available only on ports 443, 8443 and 10000. |
| C-6 | No runtime dependency beyond the OS, `aria2c` and Tailscale. Node.js is a build-time dependency only. |

---

## 7. Glossary

| Term | Meaning |
|---|---|
| Host | The computer where the daemon and aria2c run and where files are saved |
| Daemon | The `sangria` process |
| Engine | The supervised `aria2c` child process |
| Probe | A metadata lookup for one link that does not download the file |
| Download | One entry in the list, from start to completion or failure, including history |
| Location | A saved, named directory on the host |
| GID | aria2's identifier for one of its jobs; internal to the daemon, never shown |
| Tailnet | The owner's private Tailscale network |

---

## 8. Requirement-to-acceptance traceability

Every **M** requirement must be covered by at least one automated test or one step of the manual acceptance run below. The orchestrator maintains the mapping in `docs/STATUS.md` (see implementation-plan.md §9).

## 9. Acceptance run (definition of done for version 1)

Automated (must pass in CI):

| ID | Scenario | Covers |
|---|---|---|
| AT-1 | `scripts/check.sh` passes on Linux x86-64 | MNT-2, MNT-6 |
| AT-2 | E2E: add an HTTP link served by the fixture server → preview shows name and size and no file exists in the location → start → progress events arrive at least once per second → status Completed → file on disk has the expected checksum | ADD-5, ADD-9, DL-1–4 |
| AT-3 | E2E: pause, resume, then restart the daemon mid-download → download resumes and completes | DL-6, DMN-5, REL-3 |
| AT-4 | E2E: a link that returns 404 → probe fails with "not found"; **Start anyway** → download Failed with reason; **Retry** works after the fixture is fixed | ADD-7, DL-6 |
| AT-5 | E2E: batch of three links with one invalid line → two previews, one rejection; **Start all** | ADD-4, ADD-8 |
| AT-6 | E2E: clipboard holds a valid link → field prefilled; clipboard holds plain text → field empty | ADD-3 |
| AT-7 | E2E: create a location with the folder browser including a new folder; start a download into it; delete the location; file remains | LOC-1–7 |
| AT-8 | E2E: remove with "delete files" removes the partial file and control file and nothing else | DL-6, SEC-6 |
| AT-9 | API tests: wrong `Host`, cross-origin `Origin`, wrong content type, oversized body, forbidden scheme, path traversal in the folder API → 4xx, daemon still alive | SEC-2–5, SEC-10 |
| AT-10 | Engine test with a fake aria2: kill and restart the engine → UI state "engine restarting" then recovery | DMN-3, DL-11 |
| AT-11 | Push unit tests: payload encryption reproduces the RFC 8291 Appendix A test vector; VAPID token verifies with the public key; a 410 response deletes the subscription | NTF-1–4 |
| AT-12 | Lighthouse (or equivalent) run reports the app as installable; first-load transfer under the REL-5 budget | PWA-1, REL-5 |
| AT-13 | Installer smoke test in a clean container with `SANGRIA_NO_SERVICE=1 SANGRIA_NO_TAILSCALE=1 SANGRIA_TARBALL=…`: files are laid out as INS-3, `sangria version` runs, a second run is a no-op update, `--uninstall` removes program files and keeps data | INS-2, INS-3, INS-10–13 |
| AT-14 | Magnet integration test (skipped automatically when no peers are reachable): probe returns name, size and file list without creating files in the location | ADD-5, ADD-6 |

Manual (performed by the owner once, on real devices; the orchestrator prepares a checklist in `docs/manual-acceptance.md`):

| ID | Scenario | Covers |
|---|---|---|
| MT-1 | Run the README one-liner on a Linux machine and on a Mac; the printed `ts.net` address opens the app from another tailnet device | INS-1–9 |
| MT-2 | Reboot the Linux host without logging in; the app is reachable and an interrupted download resumes | INS-5, DMN-5 |
| MT-3 | Install the PWA on an Android phone, an iPhone and a desktop browser | PWA-1, PWA-5 |
| MT-4 | Enable notifications on each device, close the app, finish a download, receive the notification, tap it | NTF-1–3 |
| MT-5 | Android: share a link from the browser to Sangria | ADD-13 |
| MT-6 | Add a real magnet link; see the preview; download it | ADD-5, ADD-6, DL-3 |
| MT-7 | Uninstall with and without `--purge` | INS-11 |
