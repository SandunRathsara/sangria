# Sangria v1 compatibility policy and public surface

This document declares the frozen **v1 public surface** of Sangria and the
SemVer rules that protect it. The companion machine-checked snapshot is
`fixtures/v1_api_snapshot.json`; the recorded representative `v0.2.0`
old-client request sequence is `fixtures/v02_client_replay.json`. Both are enforced by
`daemon/compat_tests.blood` and `web/tests/contracts.test.ts` in CI.

## SemVer compatibility rules

Sangria follows Semantic Versioning for the daemon, web app, HTTP API, SSE
event stream, on-disk state schema, CLI, and installer.

### Additive-only changes in a 1.x minor release

The following changes are allowed in any `1.x` release (including patch
releases when fixing bugs):

- adding a new optional request field, with a server-side default when absent;
- adding a new response field to an existing object;
- adding a new `/api/*` route or a new SSE event name;
- adding a new enum value or a new error code, subject to the enum policy
  below;
- adding a new optional `config.toml` key with a default;
- adding a new additive CLI subcommand/flag or installer environment variable;
- adding a new optional field or new top-level metadata to `schema: 1` state
  files while keeping `schema: 1` readable.

Clients must ignore unknown response fields, unknown enum values, and unknown
SSE event names. The daemon ignores unknown request fields. Unknown error
codes fall back to the human-readable `error.message`.

### Enum values

Frozen enum values listed below must never be removed, renamed, or change
meaning in a 1.x release. Adding a new enum value is an additive minor change
only when existing clients safely handle unknown values with a fallback (for
example, fall back to `error.message`, ignore an unknown event, or display a
default icon). The snapshot must be updated in the same minor change. Removing
or renaming an existing enum value is breaking and requires `2.0.0`.

### Breaking changes require 2.0.0

The following changes are **breaking** and require a major version (`2.0.0`):

- removing, renaming, or changing the method or path of an existing v1 route;
- changing the success status code of an existing route behavior;
- changing the HTTP status code paired with an existing error code;
- removing or renaming a frozen enum value;
- removing, renaming, or changing the JSON type of a required response field;
- removing or renaming an SSE event or a required payload field;
- removing, renaming, or changing the type or default meaning of a
  `config.toml` key;
- changing the meaning or readability of `schema: 1` on-disk state files;
- removing or renaming a CLI subcommand, or changing its documented exit
  codes;
- removing or renaming an installer environment variable or flag.

The v1 snapshot validator intentionally fails on removed, renamed, or retyped
keys while accepting additive fields. An intentional breaking change must be
released as `2.0.0` together with a new snapshot version, updated
`docs/api-contract.md`, migration notes, and updated compatibility tests.

### Deprecation policy

A v1 feature is deprecated for at least **two minor releases or 90 days,
whichever is longer**, before it can be removed in the next major release.
Deprecation announcements appear in this file, `CHANGELOG.md`, and the
relevant `docs/api-contract.md` section, and must name the replacement and
migration steps. Deprecated v1 endpoints, fields, config keys, and flags must
remain functional throughout the notice window. Removing a deprecated item
still requires a major version.

## HTTP API (`/api/*`)

All request and response bodies are UTF-8 JSON with `snake_case` field names.
A value that is not known is `null`; response fields are never omitted.
Success statuses are `200`, `201`, `202`, and `204`. Every state-changing request
(methods other than `GET` and `HEAD`) must send
`Content-Type: application/json`; request bodies are limited to 256 KiB,
except `POST /api/probes/torrent`, which accepts up to 6 MiB.
`Host` must be `127.0.0.1`, `localhost`, `*.ts.net`, or listed in
`server.allowed_hosts`. When `Origin` is present, its host must match `Host`
on all `/api/*` requests.

### Routes

The v1 API surface has 30 routes. `POST /api/probes/torrent`,
`POST /api/downloads/{id}/queue` and `PATCH /api/settings` were added in
v0.4.0:

| Route | Success | Response body |
|---|---|---|
| `GET /api/health` | `200` | `HealthResponse` |
| `GET /api/state` | `200` | `StateSnapshot` |
| `GET /api/events` | `200` | SSE stream; first event is `state` |
| `POST /api/probes` | `200` | `CreateProbesResponse` |
| `GET /api/probes/{id}` | `200` | `Probe` |
| `POST /api/probes/{id}/retry` | `200` | `Probe` |
| `DELETE /api/probes/{id}` | `204` | none |
| `POST /api/probes/torrent` | `200` | `Probe` |
| `POST /api/downloads` | `201` | `Download` |
| `GET /api/downloads` | `200` | `DownloadPageResponse` |
| `POST /api/downloads/pause-all` | `200` | `AffectedResponse` |
| `POST /api/downloads/resume-all` | `200` | `AffectedResponse` |
| `POST /api/downloads/clear-finished` | `200` | `AffectedResponse` |
| `GET /api/downloads/{id}` | `200` | `DownloadDetail` |
| `POST /api/downloads/{id}/pause` | `200` | `Download` |
| `POST /api/downloads/{id}/resume` | `200` | `Download` |
| `POST /api/downloads/{id}/retry` | `200` | `Download` |
| `POST /api/downloads/{id}/queue` | `200` | `Download` |
| `DELETE /api/downloads/{id}` | `204` | none |
| `PATCH /api/settings` | `200` | `ServerInfo` |
| `GET /api/locations` | `200` | `LocationsResponse` |
| `POST /api/locations` | `201` | `Location` |
| `PUT /api/locations/order` | `200` | `LocationsResponse` |
| `PATCH /api/locations/{id}` | `200` | `Location` |
| `DELETE /api/locations/{id}` | `204` | none |
| `GET /api/fs/list` | `200` | `FsListResponse` |
| `POST /api/fs/mkdir` | `201` | `MkdirResponse` |
| `POST /api/push/subscribe` | `204` | none |
| `POST /api/push/unsubscribe` | `204` | none |
| `POST /api/push/test` | `202` | `OkResponse` |

Query parameters: `GET /api/downloads` accepts `before_id` and `limit`
(1-200, default 100); `DELETE /api/downloads/{id}` requires `delete_files`
(`true` or `false`); `GET /api/fs/list` accepts `path` (absolute, empty means
home) and `hidden` (`true` or `false`).

Static web delivery: any `GET` outside `/api/` serves the built web app from
the web directory. If no file matches and the path's last segment has no file
extension, `index.html` is returned with status `200` (single-page-app
fallback). A missing path whose last segment has a file extension returns
`404`. A static path containing `..`, `\`, or NUL returns `400 bad_path`.

### Request bodies

```text
POST /api/probes
  { "text": string }                       (lines; maximum 50)
POST /api/probes/torrent
  { "filename"?: string | null,
    "torrent_base64": string }             (at most 4 MiB decoded)
POST /api/probes/{id}/retry                {}
POST /api/downloads
  { "probe_id": number,
    "location_id"?: number | null,
    "dir"?: string | null,
    "name"?: string | null,
    "select_files"?: [number] | null,      (1-based; null = all files;
                                            torrents only, else 422)
    "ignore_space_check"?: boolean }       (defaults to false)
  exactly one of location_id and dir must be non-null
POST /api/downloads/{id}/pause             {}
POST /api/downloads/{id}/resume            {}
POST /api/downloads/{id}/retry             {}
POST /api/downloads/{id}/queue             { "action": "top" | "up" | "down" }
PATCH /api/settings
  { "max_overall_download_limit_bps": number | null }
  0 = unlimited; null = back to the config.toml default;
  the key is required: without it 422 missing_parameter
POST /api/downloads/pause-all              {}
POST /api/downloads/resume-all             {}
POST /api/downloads/clear-finished         {}
POST /api/locations
  { "name": string, "path": string, "icon": enum LocationIcon,
    "is_default"?: boolean }              (defaults to false)
PATCH /api/locations/{id}
  subset of { "name", "path", "icon", "is_default" };
  only true is accepted for is_default
PUT /api/locations/order                   { "ids": [number] }
POST /api/fs/mkdir                         { "parent": string, "name": string }
POST /api/push/subscribe
  { "endpoint": string,
    "keys": { "p256dh": string, "auth": string } }
POST /api/push/unsubscribe                 { "endpoint": string }
POST /api/push/test                        { "endpoint": string }
```

### Response shapes

`T | null` means the field is present and may be JSON `null`.

```text
HealthResponse
  ok: boolean
  version: string
  engine_state: enum EngineState

EngineInfo
  state: enum EngineState
  version: string | null

PushInfo
  enabled: boolean
  public_key: string | null

ServerInfo
  version: string
  host_name: string
  engine: EngineInfo
  push: PushInfo
  home_dir: string
  speed_bps: number
  active_count: number
  completed_total: number
  failed_total: number
  max_overall_download_limit_bps: number   (since v0.4.0; 0 = unlimited)
  default_download_limit_bps: number       (since v0.4.0)

StateSnapshot
  server: ServerInfo
  downloads: Download[]
  locations: Location[]
  probes: Probe[]

Download
  id: number
  kind: enum DownloadKind
  source: string
  name: string
  dir: string
  path: string | null
  location_id: number | null
  location_name: string
  status: enum DownloadStatus
  total_bytes: number | null
  completed_bytes: number
  speed_bps: number
  eta_seconds: number | null
  connections: number
  seeders: number | null
  file_count: number
  error: DownloadError | null
  added_at_ms: number
  started_at_ms: number | null
  finished_at_ms: number | null
  queue_position: number | null            (since v0.4.0; 0 = next)
  stalled: boolean                         (since v0.4.0)
  stalled_since_ms: number | null          (since v0.4.0)

DownloadDetail
  all Download fields, plus:
  average_speed_bps: number
  files: DownloadFile[]

DownloadFile
  index: number                            (since v0.4.0; 1-based)
  path: string
  total_bytes: number
  completed_bytes: number
  selected: boolean                        (since v0.4.0)

DownloadError
  code: enum DownloadErrorCode
  message: string
  aria2_code: number | null

Probe
  id: number
  status: enum ProbeStatus
  kind: enum DownloadKind
  source: string
  host: string | null
  name: string
  total_bytes: number | null
  file_count: number
  files: ProbeFile[]
  peers: number | null
  started_at_ms: number
  error: DownloadError | null
  duplicate_of: number | null

ProbeFile
  index: number                            (since v0.4.0; 1-based)
  path: string
  total_bytes: number

Location
  id: number
  name: string
  path: string
  icon: enum LocationIcon
  is_default: boolean
  position: number
  available: boolean

CreateProbesResponse
  probes: Probe[]
  rejected: RejectedLink[]

RejectedLink
  line: number
  text: string
  reason: enum LinkRejectReason

DownloadPageResponse
  downloads: Download[]
  has_more: boolean

AffectedResponse
  affected: number

LocationsResponse
  locations: Location[]

FsListResponse
  path: string
  parent: string | null
  writable: boolean
  entries: FsEntry[]
  shortcuts: FsShortcut[]

FsEntry
  name: string
  path: string

FsShortcut
  name: string
  path: string
  kind: enum FsShortcutKind

MkdirResponse
  path: string

OkResponse
  ok: boolean

IdEvent
  id: number
```

`POST /api/push/test` returns `OkResponse` (`{ "ok": true }`) with status
`202`.

### Enums

Frozen v1 enum values (JSON strings):

- `EngineState`: `starting`, `running`, `restarting`, `unavailable`
- `DownloadKind`: `http`, `ftp`, `magnet`, `torrent` (since v0.4.0)
- `DownloadStatus`: `queued`, `preparing`, `downloading`, `paused`,
  `completed`, `failed`
- `ProbeStatus`: `probing`, `ready`, `failed`
- `LocationIcon`: `folder`, `download`, `film`, `tv`, `music`, `image`,
  `book`, `document`, `package`, `game`, `archive`, `drive`
- `LinkRejectReason`: `not_a_link`, `unsupported_scheme`, `bad_magnet`
- `FsShortcutKind`: `home`, `location`, `volume`
- `ApiErrorCode`: all HTTP error codes listed under Error codes below
- `DownloadErrorCode`: `not_found`, `timed_out`, `network`, `access_denied`,
  `bad_response`, `no_space`, `file_error`, `bad_link`, `interrupted`,
  `probe_timeout`, `unknown`

`ApiErrorDetail.code` is an `ApiErrorCode`; `DownloadError.code` is a
`DownloadErrorCode`. `Location.icon` uses `LocationIcon`, and `RejectedLink.reason`
uses `LinkRejectReason`.

### SSE event stream (`GET /api/events`)

Each event has an `event:` name and one `data:` line containing JSON. There
are no event IDs. A `: keep-alive` comment is sent after 15 s without an
event. On reconnect the first event is always a fresh `state` snapshot.

| Event | Data payload |
|---|---|
| `state` | `StateSnapshot` |
| `download` | `Download` |
| `download_removed` | `IdEvent` (`{ "id": number }`) |
| `probe` | `Probe` |
| `probe_removed` | `IdEvent` (`{ "id": number }`) |
| `locations` | `LocationsResponse` |
| `server` | `ServerInfo` |

### Error codes

HTTP errors use the envelope:

```json
{ "error": { "code": "dir_unavailable", "message": "Human-readable text." } }
```

`422 insufficient_space` (since v0.4.0) carries two more numbers in the same
`error` object: `needed_bytes` and `available_bytes`.

The complete set of frozen v1 `{ code, status }` error pairs:

- `400`: `bad_json`, `bad_request`, `bad_path` (invalid static path)
- `403`: `forbidden_host`, `forbidden_origin`, `bad_content_type`,
  `dir_not_readable`, `dir_not_writable`
- `404`: `not_found`, `download_not_found`, `probe_not_found`,
  `location_not_found`, `dir_not_found`, `subscription_not_found`,
  `push_disabled`
- `405`: `bad_request` (defined path with an unsupported method)
- `409`: `bad_status`, `probe_not_failed`, `name_taken`, `last_location`,
  `already_exists`
- `413`: `body_too_large`
- `422`: `missing_parameter`, `too_many_links`, `bad_name`, `bad_icon`,
  `bad_path` (invalid folder-browser path), `bad_order`,
  `bad_subscription`, `dir_unavailable`; since v0.4.0 also `bad_request`
  (invalid `select_files`, queue action or speed limit), `bad_torrent` and
  `insufficient_space`
- `500`: `internal`
- `503`: `engine_unavailable`

Both the code and the HTTP status are frozen; changing the status paired with
an existing error code requires `2.0.0`. `bad_subscription` remains `422`.
`bad_path` is `400` for invalid static paths and `422` for invalid
folder-browser paths. Malformed HTTP framing (invalid `Content-Length`, missing
HTTP/1.1 `Host`, or a chunked body over 6 MiB) is rejected by the embedded HTTP
server before the JSON error envelope applies. A smaller chunked body over the
route's own limit gets the normal `413 body_too_large`. `bad_config` is a CLI/config-file
diagnostic (printed to stderr, exit code `1`), not an HTTP API error code.

A failed download or probe carries an embedded `DownloadError` object
(`code`, `message`, `aria2_code`). Its v1 `code` values are: `not_found`,
`timed_out`, `network`, `access_denied`, `bad_response`, `no_space`,
`file_error`, `bad_link`, `interrupted`, `probe_timeout`, `unknown`.

## `config.toml`

Path: `${XDG_CONFIG_HOME:-$HOME/.config}/sangria/config.toml`. Every key is
optional. By default, unknown keys, unknown sections and invalid values stop
the daemon with a message naming the key. Only TOML syntax errors include a
line number, column and byte offset. A leading `~/` in path values expands
to the home directory.

| Key | Type | Default |
|---|---|---|
| `server.port` | integer `1..65535` | `7264` |
| `server.bind` | `"127.0.0.1"` or `"0.0.0.0"` (since v0.5.0) | `"127.0.0.1"` |
| `server.log_level` | `"error"|"warn"|"info"|"debug"` (since v0.5.0) | `"info"` |
| `server.allowed_hosts` | string array | `[]` |
| `aria2.path` | non-empty string | `"aria2c"` |
| `aria2.rpc_port` | integer `1..65535` | `7265` |
| `aria2.max_concurrent_downloads` | integer `1..20` | `3` |
| `aria2.connections_per_download` | integer `1..16` | `8` |
| `aria2.max_overall_download_limit` | integer or string (`K`/`M` suffix) | `"0"` |
| `aria2.extra_options` | string array | `[]` |
| `downloads.default_dir` | string | `"~/Downloads"` |
| `downloads.history_limit` | integer `100..100000` | `2000` |
| `downloads.stall_timeout_seconds` | integer `>= 0` (`0` disables) | `60` |
| `torrent.seed_minutes` | integer `>= 0` | `0` |
| `push.enabled` | boolean | `true` |
| `push.contact` | string (`https:` or `mailto:`) | `"https://github.com/SandunRathsara/sangria"` |
| `push.allowed_hosts` | string array | `[]` |

`server.port` and `aria2.rpc_port` must differ. `aria2.extra_options` entries
are trimmed allowlisted `key=value` lines; keys are normalized to lowercase,
managed/unsafe/hook keys are rejected, and diagnostics never echo option
values. `push.allowed_hosts` adds extra exact or `*.suffix` push service hosts
to the built-in Web Push allowlist.

Daemon environment overrides: `SANGRIA_CONFIG` (config file path),
`SANGRIA_DATA_DIR` (state directory), `SANGRIA_WEB_DIR` (built web directory),
`SANGRIA_PORT` (overrides `server.port`; must differ from `aria2.rpc_port`),
`SANGRIA_BIND` (since v0.5.0; overrides `server.bind`),
`SANGRIA_DEFAULT_DIR` (since v0.5.0; overrides `downloads.default_dir`),
`SANGRIA_ALLOWED_HOSTS` (since v0.5.0; comma-separated hosts merged into
`server.allowed_hosts`), `SANGRIA_LOG_LEVEL` (since v0.5.0; overrides
`server.log_level`), and `SANGRIA_NO_TAILSCALE=1` (since v0.5.0; omits
Tailscale checks in `doctor` and `diagnostics`).

During a downgrade, `--allow-unknown-config` or the exact environment value
`SANGRIA_ALLOW_UNKNOWN_CONFIG=1` tells the daemon to skip unknown top-level
sections and keys, including unknown keys within known sections. Each skipped
name produces a warning on stderr without its value. Other environment values
(including `true`) do not enable this behavior. Syntax errors, wrong types,
out-of-range values and invalid aria2 options still fail.

## On-disk state schema `schema: 1`

State lives in `<data>/` (default `$XDG_DATA_HOME/sangria/data`, otherwise
`~/.local/share/sangria/data`), directory mode `0700`, files mode `0600`.
Every state file has top-level `"schema": 1`. Readers ignore additive JSON
fields at the top level and inside array items and nested objects such as
download errors. Older writers may drop ignored fields on the next save.
Invalid JSON, missing required fields and unsupported schemas (including
`0` and `2`) cause the file to be renamed to `<file>.corrupt.<timestamp_ms>`
and the store to return its empty default.

- `downloads.json`:
  `{ "schema": 1, "next_id": number, "downloads": [StoredDownload] }`.
  `StoredDownload` has `schema: 1` plus the `Download` fields except the
  live-only `speed_bps`, `eta_seconds`, `connections`, `seeders`, plus
  `gid: string | null` and `average_speed_bps: number`. It also omits the
  live-only `queue_position`, `stalled` and `stalled_since_ms`. Since v0.4.0
  it may hold `selected_files: [number] | null` and `info_hash: string | null`.
- `settings.json` (since v0.4.0):
  `{ "schema": 1, "max_overall_download_limit_bps": number | null }`; `null`
  or a missing file means the `config.toml` default.
- `torrents/<id>.torrent` (since v0.4.0): the uploaded metadata of a `torrent`
  download, used by retry and recovery and deleted with the download. It is
  plain bencode without a `schema` field.
- `locations.json`:
  `{ "schema": 1, "next_id": number, "locations": [StoredLocation] }`.
  `StoredLocation` is `Location` without `available`: `id`, `name`, `path`,
  `icon`, `is_default`, `position`.
- `push.json`:
  `{ "schema": 1, "subscriptions": [ { "endpoint", "p256dh", "auth", "added_at_ms" } ] }`.
- `vapid.json`:
  `{ "schema": 1, "private_key": string, "public_key": string }` (base64url
  keys; private key never returned by the API).

## CLI

- `sangria serve` — starts the daemon (also the default with no arguments).
  Exit `0` on clean shutdown after SIGINT/SIGTERM; exit `1` on config, bind,
  store, push, or server failure.
- `sangria version` (`--version`, `-V`) — prints `sangria <version>`. Exit
  `0` on success; exit `1` on write failure.
- `sangria health` (since v0.5.0) — probes `http://127.0.0.1:<port>/api/health`
  with zero disk writes. Exit `0` iff `ok == true`; exit `1` otherwise.
- `sangria doctor [--json] [--no-tailscale]` — prints one `OK`/`FAIL` line
  per diagnostic check, or `{ "version", "ok", "checks": [...] }` with
  `--json` (since v0.5.0). `--no-tailscale` or `SANGRIA_NO_TAILSCALE=1` omits
  `tailscale` and `tailscale_serve`. Exit `0` when all checks pass; exit `1`
  when any check fails or config cannot load.
- `sangria setup [--uninstall] [--no-service] [--no-tailscale] [--port N]
  [--https-port N] [--no-sudo]` (since v0.5.0) — writes default `config.toml`
  if missing, installs/enables or removes the user service (systemd on Linux,
  LaunchAgent on macOS) with an upgrade-safe binary path, and configures
  `tailscale serve` idempotently. Never blocks on non-interactive `sudo`.
- `sangria export <archive.tar.gz> [--include-push] [--force]` (since v0.5.0)
  — writes a mode-`0600` `.tar.gz` backup of `config.toml`, state JSONs,
  `torrents/*.torrent`, and `manifest.json` (SHA-256 checksums). Excludes
  `vapid.json` and `push.json` unless `--include-push` is passed. Never
  touches downloaded payload files.
- `sangria import <archive.tar.gz> [--force] [--skip-push]` (since v0.5.0) —
  validates archive structure, 64 MiB cap, SHA-256 digests, and parses before
  writing. Refuses while Sangria is running on the configured port and refuses
  to overwrite existing state without `--force`. Restores push keys if present
  unless `--skip-push` is passed; warns on missing old-host directories.
- `sangria diagnostics [output.tar.gz] [--include-urls] [--no-tailscale]`
  (since v0.5.0) — writes a secret-redacted mode-`0600` `.tar.gz` support
  bundle containing `doctor.json`, sanitized `config.toml`, sanitized tail of
  `aria2.log`, `settings.json`, and `downloads_summary.json` (URLs redacted
  by default unless `--include-urls`). Never includes `vapid.json`,
  `push.json`, `aria2.conf`, `torrents/`, `aria2.session`, or `dht.dat`.

The downgrade flag `--allow-unknown-config` is accepted by `sangria`,
`sangria serve`, `sangria doctor`, `sangria health`, `sangria export`,
`sangria import`, and `sangria diagnostics`. An unknown command, unknown flag,
or invalid argument prints usage to stderr and exits `2`. Version commands
accept no additional arguments.

## Installer (`install.sh`)

Flags:

- `-h`, `--help`: print usage and exit `0`.
- `--rollback` restores the previous installed version without downloading
  an archive. Combining it with `--uninstall` or `--purge` exits `1`.
- `--uninstall`: remove service, Sangria's own `tailscale serve` entry,
  program files, and symlink; keep configuration, state, and downloads.
- `--purge`: must be combined with `--uninstall`; also removes configuration
  and state, never downloaded files.
- `--`: end option parsing.

Environment variables:

| Variable | Meaning |
|---|---|
| `SANGRIA_REPO` | GitHub `owner/repository` (default `SandunRathsara/sangria`) |
| `SANGRIA_VERSION` | Release version to install (default: latest release) |
| `SANGRIA_TARBALL` | Local `.tar.gz` archive instead of downloading |
| `SANGRIA_SHA256SUMS` | Checksum file used with `SANGRIA_TARBALL` |
| `SANGRIA_PORT` | Daemon loopback port (default `7264`) |
| `SANGRIA_HTTPS_PORT` | `tailscale serve` HTTPS port (default tries `443`, `8443`, `10000`) |
| `SANGRIA_NO_TAILSCALE` | `1` skips `tailscale serve` publish/cleanup |
| `SANGRIA_NO_SERVICE` | `1` installs files only; skips service setup/removal |

The installer records the previous eligible version in
`$DATA_ROOT/.previous-version` before atomically replacing `$DATA_ROOT/current`.
Here `DATA_ROOT` is `${XDG_DATA_HOME:-$HOME/.local/share}/sangria`.
For service installs and rollbacks the installer creates
`versions/.failed-<version>` before switching and clears it after a
successful restart and health check. Both the saved choice and fallback
search exclude marked versions. A marked version becomes eligible again in
either of these cases:

- An explicit installation with service checks enabled passes its health
  check.
- It is the current version when a switch to another version begins, and
  `/api/health` reports `"ok":true` with that exact version. This covers a
  release the user repaired and restarted outside the installer.

A health check passes only when `/api/health` reports `"ok":true` and the
version being started. `SANGRIA_VERSION` and archive filenames must
therefore match the version built into the daemon.

If startup or the 30-second health check fails during an upgrade, the
installer restores the previous eligible version when available, restarts
it, rechecks health and exits `1`. SIGHUP, SIGINT and SIGTERM during an
unverified switch trigger the same recovery with exit `129`, `130` and `143`
respectively. If the switch stops before `current` changes, the installer
restores the earlier record and leaves no new marker. SIGKILL cannot be
trapped. When retrying a marked version already selected by `current`, the
installer uses the recorded eligible version for recovery.

Reinstalling the current version when it is not marked never selects an
older release. If interrupted, it stays selected and unmarked. If it fails
its health check, it stays selected and is marked failed, and `--rollback`
returns to an earlier release.

Manual rollback prefers the recorded version, then the highest eligible
installed version below the current version, then the highest other
eligible version. Fallback compares major, minor and patch numerically,
placing prereleases below the matching stable release. With no candidate
it exits `1` without changing `current`. If the rollback fails its health
check, the selected version stays active and is marked failed. Run
`--rollback` again to return to the previous healthy release. Interrupting
a rollback does not mark a target that was eligible when it began.

`SANGRIA_NO_SERVICE=1` skips restarts and health checks and leaves failure
markers unchanged. Neither installation nor rollback restores old state
or configuration files.

Installer exit codes: `0` on success or `--help`; `1` on validation,
download, checksum, service, or Tailscale publish failure; `129` on SIGHUP;
`130` when interrupted by SIGINT; `143` when terminated by SIGTERM. The
installer refuses to run as root (`exit 1`). During `--uninstall`,
`SANGRIA_NO_SERVICE=1` skips service removal and `SANGRIA_NO_TAILSCALE=1`
skips `tailscale serve` cleanup.

## Compatibility gates

- `daemon/compat_tests.blood` validates `fixtures/v1_api_snapshot.json`
  (including frozen enum values and HTTP error `{ code, status }` pairs),
  rejects removed/renamed/retyped fields and unknown enum values, accepts
  additive fields, iterates the snapshot routes and dispatches each through
  `SangriaExchange` (including `GET /api/events`), cross-checks that all
  snapshot routes are compiled (allowing future additive routes), verifies
  representative live error code/status responses, validates all seven SSE
  event payloads, checks frozen `LocationIcon` values against the live daemon
  validator, and replays `fixtures/v02_client_replay.json` against an upgraded
  daemon with representative `v0.2.0` client requests (allowlisted push
  endpoint and valid RFC 8291 keys). Adding new routes, SSE events, or HTTP
  error pairs to `fixtures/v1_api_snapshot.json` in a future minor release
  requires updating the pinned baseline counts in `daemon/compat_tests.blood`
  and `web/tests/contracts.test.ts`. Fields and error pairs added after the
  first v1 surface carry a `"since"` version in the snapshot. Live responses
  must contain them; fixtures recorded before that version are checked
  against the snapshot without them.
- `web/tests/contracts.test.ts` validates the snapshot against the TypeScript
  web contract types, enums, HTTP error pairs, SSE events, and existing
  fixtures, and runs the same additive-only and enum validator negative tests.
- `daemon/store_tests.blood` loads the v0.1.0 and v0.2.0 release fixtures
  in memory and checks schema compatibility and quarantine behavior.
- `scripts/test-installer.sh` exercises upgrade, failed-release exclusion
  and repair, HUP and TERM recovery, retry after KILL, manual rollback and
  purge with live loopback health checks. Independent drill groups run in
  parallel offline containers.
- Run `./scripts/check.sh all` for the daemon, web and installer gates.
