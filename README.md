<p align="center">
  <img src="assets/icon.svg" width="96" height="96" alt="Sangria icon">
</p>

# Sangria

Sangria is a self-hosted download manager for your own Tailscale network. A
small Blood daemon wraps `aria2c` on a host machine, supervises it, and serves
an installable Svelte 5 Progressive Web App (PWA) over `tailscale serve`
HTTPS. From your phone or laptop, paste links or upload a `.torrent` file,
preview the contents, and choose a saved location on the host. You can follow
progress live and receive Web Push notifications when a download completes or
fails, even when the app is closed.

- Select individual files from a torrent or magnet preview. The detail view
  marks the files you skipped.
- Set a shared download speed limit in Settings. The header shows the active
  cap. In **Queued**, use **More actions** to move a download up, down or to
  the top.
- If space is tight, compare the required and available space before you
  pick another location or choose **Start anyway**.
- Use **Retry** to reconnect a stalled transfer. Open a failed download to
  see a suggested next step for the error.

Sangria is free and open source under the [MIT licence](LICENSE).

## Install

Run this one command as your normal desktop user (not root) on the host:

```sh
curl -fsSL https://raw.githubusercontent.com/SandunRathsara/sangria/main/install.sh | sh
```

The installer:

- detects Linux x86_64/arm64 or macOS arm64, downloads the matching release
  archive and `SHA256SUMS.txt`, and verifies the SHA-256 checksum;
- installs missing `aria2` with the system package manager (printing each
  privileged command first);
- installs under your home directory:
  - program files in `~/.local/share/sangria/versions/<version>/` with a
    `current` symlink and `~/.local/bin/sangria`;
  - configuration in `~/.config/sangria/config.toml` (created only if absent);
  - state in `~/.local/share/sangria/data/`;
- sets up a user-level service that starts automatically:
  - Linux: a systemd user unit with linger enabled, so it runs at boot;
  - macOS: a LaunchAgent with `RunAtLoad` and `KeepAlive`;
- publishes the app on your tailnet with `tailscale serve` HTTPS (port 443,
  falling back to 8443 or 10000 if another serve entry uses it);
- waits for `GET /api/health` to answer, then prints the HTTPS address, the
  local address, and lines for status, logs and uninstall.

It asks no questions, apart from any `sudo` password prompt issued by `sudo`
itself. If Tailscale is missing, logged out, or HTTPS certificates are not
enabled, the local installation still completes, the installer explains what
is missing, and re-running the same command finishes publishing.

## Screenshots

![Downloads list on desktop, dark theme](docs/design/screens/downloads-populated.desktop.dark.png)

![Add download previews on desktop, dark theme](docs/design/screens/add-previews-ready.desktop.dark.png)

![Download detail on desktop, dark theme](docs/design/screens/detail-downloading.desktop.dark.png)

![Folder browser on desktop, dark theme](docs/design/screens/folder-browser.desktop.dark.png)

![Saved locations on desktop, dark theme](docs/design/screens/locations-list.desktop.dark.png)

![Notification settings on desktop, dark theme](docs/design/screens/settings-notifications-on.desktop.dark.png)

![Downloads list on mobile, dark theme](docs/design/screens/downloads-populated.mobile.dark.png)

## Requirements

- **Host platform:** Linux x86_64 (x86-64-v3, glibc 2.27+), Linux arm64
  (glibc 2.27+), or macOS 15+ on Apple Silicon.
- **aria2:** `aria2c` 1.36 or newer (1.37.0 is the reference version). The
  installer installs it with `apt-get`, `dnf`, `pacman`, `zypper` or Homebrew
  if missing, and stops with instructions on other systems.
- **Tailscale:** installed and logged in on the host, with MagicDNS and HTTPS
  certificates enabled for the tailnet. `tailscale serve` provides inbound
  HTTPS; the installer does not install Tailscale or create an account.
- **Browser:** current and previous major versions of Chrome, Edge, Firefox
  and Safari on desktop; Chrome on Android; Safari on iOS/iPadOS 16.4+.
- **Build-time only:** Node.js LTS and the Blood toolchain (see
  [CONTRIBUTING.md](CONTRIBUTING.md)). There is no runtime dependency beyond
  the OS, `aria2c` and Tailscale.

## Security model

Sangria is designed for a personal or small trusted tailnet. Read this before
sharing your tailnet with anyone else. See [SECURITY.md](SECURITY.md) for the
vulnerability disclosure process and supported versions, and
[docs/threat-model.md](docs/threat-model.md) for the full trust boundaries,
protected assets, `Host` header trade-off and `SEC-1`..`SEC-12` traceability.

- **Tailscale is the authentication and transport encryption.** Sangria has no
  login, accounts or allow-lists. **Any tailnet member whose Tailscale ACLs
  allow them to reach the `tailscale serve` URL can use Sangria: they can make
  the host fetch any URL and write files into any directory the host user can
  write to, and they can delete those files.** If other people share your
  tailnet, restrict access to the Sangria host and port with Tailscale ACLs,
  or do not share the tailnet.
- **Blood's TLS and cryptography are pre-alpha and not independently audited.**
  Sangria uses them only for outbound Web Push notification delivery (HTTPS to
  browser push services and Web Push payload encryption), which is on by
  default. All inbound TLS is terminated by Tailscale, and file transfers are
  performed by `aria2c`, not by the daemon. We reviewed Sangria's own push code
  and test that expired, untrusted and wrong-host certificates are refused, but
  that review does not cover the Blood libraries underneath. A flaw there could
  expose notification text (download names and error messages) or the push
  signing key. See the
  [threat model](docs/threat-model.md#web-push-tls-and-cryptography-review) for
  the scope and the remaining risk. If you do not accept it, turn Web Push off
  in `config.toml`:

  ```toml
  [push]
  enabled = false
  ```

  With `push.enabled = false` the daemon sends no push messages and the app
  hides the notification controls.
- **Push messages go only to known push services.** Subscriptions are accepted
  only for HTTPS endpoints at Google, Mozilla, Apple and Microsoft push hosts,
  plus any you list in `push.allowed_hosts`. Redirects are not followed, and a
  host that resolves to a private address is never contacted.
- **Local-only listener.** The Sangria daemon and aria2's RPC interface bind
  to loopback (`127.0.0.1`) only. Other devices reach the app solely through
  `tailscale serve`, which proxies to the loopback port.
- **Host and Origin checks.** Requests whose `Host` header is not
  `127.0.0.1`, `localhost`, a name ending in `.ts.net`, or a name listed in
  `server.allowed_hosts` are rejected with HTTP 403. State-changing requests
  (anything other than GET or HEAD) require `Content-Type: application/json`.
  When an `Origin` header is present, its host must match `Host` on every
  state-changing request and on `GET`/`HEAD` requests to `/api` and `/api/*`
  (cross-origin API reads and `Origin: null` are rejected); static page
  navigation ignores `Origin`. Violations return HTTP 403. Only `http://`,
  `https://`, `ftp://`, `sftp://` and valid `magnet:` links are accepted,
  including server-side.
- **Strict web security.** Responses carry `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, and a same-origin Content Security Policy
  that forbids inline scripts, inline styles, third-party origins and framing.
  Only `POST /api/probes/torrent` accepts request bodies up to 6 MiB
  (4 MiB of decoded torrent data). All other routes have a 256 KiB limit.
- **Private secrets.** aria2's RPC secret is generated at each start and
  passed only through a generated configuration file with mode `0600` (never
  on the command line). State files, including `settings.json`, the VAPID
  private key and push subscriptions use mode `0600` inside a `0700`
  directory. Uploaded torrent metadata uses mode `0600` in the `0700`
  `torrents/` directory until you remove the download. Sangria never logs
  secrets or returns them through the API.
- **Safe file deletion.** "Delete files" removes only files aria2 reported for
  that download that lie inside the download's own directory, plus the
  matching `.aria2` control file. It never follows a symlink out of that
  directory and never removes a directory it did not create.

## Configuration

The configuration file is
`${XDG_CONFIG_HOME:-$HOME/.config}/sangria/config.toml`. Every key is
optional and has a default. By default, unknown keys and invalid values stop
the daemon with a message naming the key. A leading `~/` in path values expands
to your home directory.

```toml
[server]
port = 7264
allowed_hosts = []

[aria2]
path = "aria2c"
rpc_port = 7265
max_concurrent_downloads = 3
max_overall_download_limit = "0"
connections_per_download = 8
extra_options = []

[downloads]
default_dir = "~/Downloads"
history_limit = 2000
stall_timeout_seconds = 60

[torrent]
seed_minutes = 0

[push]
enabled = true
contact = "https://github.com/SandunRathsara/sangria"
allowed_hosts = []
```

| Key | Type | Default | Meaning |
|---|---|---|---|
| `server.port` | integer | `7264` | Loopback port of the daemon |
| `server.allowed_hosts` | array of strings | `[]` | Extra accepted `Host` names |
| `aria2.path` | string | `"aria2c"` | Program name or absolute path |
| `aria2.rpc_port` | integer | `7265` | Loopback port for aria2's RPC |
| `aria2.max_concurrent_downloads` | integer 1–20 | `3` | Downloads running at once; the rest queue |
| `aria2.max_overall_download_limit` | string or integer ≥ 0 | `"0"` | Shared bytes/s limit, zero for unlimited |
| `aria2.connections_per_download` | integer 1–16 | `8` | Connections per HTTP/FTP download |
| `aria2.extra_options` | array of strings | `[]` | Validated allowlisted `key=value` lines written before Sangria-managed directives; managed/unsafe options are rejected |
| `downloads.default_dir` | string | `"~/Downloads"` | Directory of the first location, created on first start |
| `downloads.history_limit` | integer 100–100000 | `2000` | Finished entries kept; oldest are dropped first |
| `downloads.stall_timeout_seconds` | integer ≥ 0 | `60` | Seconds without progress before Stalled appears, zero to disable |
| `torrent.seed_minutes` | integer ≥ 0 | `0` | How long to seed after completion |
| `push.enabled` | boolean | `true` | Web Push on or off |
| `push.contact` | string | `"https://github.com/SandunRathsara/sangria"` | VAPID `sub` claim (`https:` or `mailto:` URL) |
| `push.allowed_hosts` | array of strings | `[]` | Extra push service hosts, such as `push.example.org` or `*.up.example.org`; must be public HTTPS on port 443 |

For the speed limit, use bytes per second or a string with a binary suffix.
For example, `"512K"` means 512 KiB/s, and `"2M"` and `"10M"` mean 2 and
10 MiB/s. A limit set in Settings takes effect immediately and overrides
the configuration across restarts. Choose **Unlimited** to remove the cap.

### Environment variables

Daemon (development and tests):

| Variable | Meaning |
|---|---|
| `SANGRIA_CONFIG` | Path of the config file |
| `SANGRIA_ALLOW_UNKNOWN_CONFIG` | Only `1` skips unknown keys and sections with warnings |
| `SANGRIA_DATA_DIR` | Directory for state, keys and subscriptions |
| `SANGRIA_WEB_DIR` | Directory of the built web assets |
| `SANGRIA_PORT` | Overrides `server.port` (must differ from `aria2.rpc_port`) |

Installer:

| Variable | Meaning |
|---|---|
| `SANGRIA_REPO` | GitHub `owner/repository` (default `SandunRathsara/sangria`) |
| `SANGRIA_VERSION` | Release version to install (default: latest) |
| `SANGRIA_TARBALL` | Install from a local `.tar.gz` instead of downloading |
| `SANGRIA_SHA256SUMS` | Checksum file to use with `SANGRIA_TARBALL` |
| `SANGRIA_PORT` | Daemon loopback port (default `7264`) |
| `SANGRIA_HTTPS_PORT` | HTTPS port for `tailscale serve` (default `443`, then `8443`, `10000`) |
| `SANGRIA_NO_TAILSCALE` | Set to `1` to skip `tailscale serve` publishing |
| `SANGRIA_NO_SERVICE` | Set to `1` to install files only and skip service setup |

After changing configuration, restart the service so the daemon reads it:

```sh
systemctl --user restart sangria.service
```

On macOS, unload and reload the LaunchAgent or log out and back in.

## Upgrading & Rollback

**Upgrade** as the same user who installed Sangria. Keep the installer for
a possible rollback.

```sh
curl -fsSL https://raw.githubusercontent.com/SandunRathsara/sangria/main/install.sh -o install.sh
sh install.sh
```

The installer keeps the previous release alongside the new one, switches
`current`, restarts the service and checks `/api/health`. Your configuration,
state and downloaded files stay in place.

**If the new service fails to start or pass health checks**, the installer
switches back to the previous eligible version when available, restarts it
and checks health again. It exits `1` even when recovery succeeds. The same
recovery runs if you interrupt the switch with Ctrl-C or SIGTERM, or if
your terminal disconnects. Reinstalling a healthy release you already run
does not switch versions, even if you interrupt it or it fails its health
check.
Check the reported version and [service logs](#status-and-logs).

**After a power loss or forced kill**, rerun the installer for the same
release. If the retry fails, the installer can recover using the recorded
previous version. To go straight back, use the rollback command below.

**To undo a successful upgrade**, run the saved installer and verify the
running version. Substitute your configured port if needed.

```sh
sh install.sh --rollback
curl -fsS http://127.0.0.1:7264/api/health
```

Rollback prefers the recorded previous release, then the highest installed
version below the current one. If no lower version qualifies, it uses the
highest other eligible version. A release that failed or was interrupted
during an upgrade is excluded. It becomes eligible again when you reinstall
it and it passes its health check, or when you repair it yourself and it is
running and healthy on `/api/health` as the next upgrade or rollback begins.
If no candidate remains, install a release explicitly, for example
`SANGRIA_VERSION=0.2.0 sh install.sh`.

If manual rollback leaves the service unhealthy, run `sh install.sh --rollback`
again to return to the version you left. With `SANGRIA_NO_SERVICE=1`, restart
and verify the service yourself. Rolling back changes the program version
only. Back up state before downgrading because older writers can drop fields
they do not recognize.

**If a downgrade reports unknown configuration**, check for typos first.
Temporarily run `sangria doctor --allow-unknown-config` to see which names
will be ignored. Use `sangria serve --allow-unknown-config` for a foreground
run with the service stopped, or set `SANGRIA_ALLOW_UNKNOWN_CONFIG=1` in the
daemon's service environment and restart. Known settings are still validated.
Remove the opt-in after updating the file. For older binaries without this
option, back up `config.toml` and comment out unsupported settings before
rolling back.

## Status and logs

Linux (systemd user service):

```sh
systemctl --user status sangria.service
journalctl --user -u sangria.service -f
```

macOS (LaunchAgent):

```sh
launchctl print gui/$(id -u)/dev.sangria.daemon
tail -n 40 "$HOME/Library/Logs/sangria.log"
```

The CLI also has two diagnostics:

```sh
sangria version
sangria doctor
```

`sangria doctor` checks the aria2 version, options and log, write access to
the data and default download directories, and whether the daemon port is
free or served by Sangria. The `disk_space` check reports free space on the
filesystem holding the default download directory. It also checks Tailscale
login and the `tailscale serve` entry and URL. Each check prints OK or FAIL.
The command exits non-zero if any check fails.

## Uninstalling

Remove the service, Sangria's own `tailscale serve` entry, program files and
the `~/.local/bin/sangria` symlink. Configuration, history and downloaded
files are kept:

```sh
curl -fsSL https://raw.githubusercontent.com/SandunRathsara/sangria/main/install.sh | sh -s -- --uninstall
```

To also remove configuration and daemon state (never downloaded files):

```sh
curl -fsSL https://raw.githubusercontent.com/SandunRathsara/sangria/main/install.sh | sh -s -- --uninstall --purge
```

With `--purge`, configuration and state are removed, but files you downloaded
are left untouched.

## Troubleshooting

- **The app is not reachable at the printed `ts.net` address.**
  Run `sangria doctor`. Check `tailscale status` says `Running`, and that
  MagicDNS and HTTPS certificates are enabled in the Tailscale admin console.
  Then re-run the installer one-liner; it finishes the publishing step.
- **Installer stopped with "publishing on your tailnet did not complete".**
  The local installation is fine. Fix the Tailscale issue the message names
  (`tailscale up`, sign in, enable MagicDNS/HTTPS) and re-run the one-liner.
- **Installer says aria2c is too old.**
  Sangria requires `aria2c` 1.36 or newer. Upgrade aria2 with your package
  manager and re-run the installer.
- **Service fails to start or `/api/health` does not answer.**
  Read the logs above. A configuration typo stops the daemon with an error
  naming the key. Fix `config.toml` and restart the service.
- **Notifications do not arrive.**
  Confirm `push.enabled` is `true` in `config.toml`, enable notifications per
  device in Settings, and use **Send test notification**. On iOS/iPadOS the
  PWA must be installed to the home screen (16.4+). Some browsers or
  environments do not support Web Push; Settings shows a disabled control
  with an explanation.
- **A download fails with "not found" or "access denied".**
  The source refused the request. Check the link in a browser, then use
  **Retry** in the app after fixing it.
- **A tailnet device gets HTTP 403.**
  The `Host` header was not accepted. If you use a custom hostname, add it to
  `server.allowed_hosts` in `config.toml` and restart the service.
- **Port already in use.**
  `sangria doctor` identifies whether the daemon port is free or served by
  Sangria. Change `server.port` (and keep `aria2.rpc_port` different) if
  another program holds it.
- **Where is the config?**
  `${XDG_CONFIG_HOME:-$HOME/.config}/sangria/config.toml`. The installer
  creates it once and never overwrites it.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md) for prerequisites, build/test
commands, and the repository layout. The HTTP API is documented in
[docs/api-contract.md](docs/api-contract.md), the frozen v1 public surface and
compatibility guarantees in
[docs/compatibility.md](docs/compatibility.md), requirements in
[docs/requirements.md](docs/requirements.md), and manual acceptance steps in
[docs/manual-acceptance.md](docs/manual-acceptance.md). Third-party notices
are in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) and release history in
[CHANGELOG.md](CHANGELOG.md).
