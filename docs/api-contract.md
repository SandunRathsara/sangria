# Sangria — API contract and data model

Version 1.0 (2026-12-29). Companion to [requirements.md](requirements.md) and [implementation-plan.md](implementation-plan.md).

This file is the single seam between the daemon (Blood) and the web app (Svelte). Both sides are built against it in parallel. **It is owned by the orchestrator.** A worker that needs a change must stop and ask; it must not edit this file or work around it.

Contents: 1 Conventions · 2 Objects · 3 Endpoints · 4 Event stream · 5 Errors · 6 Link validation · 7 Push messages · 8 Configuration file · 9 aria2 mapping · 10 Files on disk

---

## 1. Conventions

- Base path `/api`. Same origin as the web app. No authentication (requirements §5.1).
- Request and response bodies are JSON, UTF-8, `Content-Type: application/json`. Field names are `snake_case`.
- Times are integers: milliseconds since the Unix epoch, UTC. Field names end in `_at_ms`. Durations end in `_seconds`. Sizes end in `_bytes`. Rates end in `_bps` (bytes per second).
- A value that is not known is `null`. Fields are never omitted.
- IDs are positive integers below 2^53, unique per object type, never reused.
- Every non-GET request must send `Content-Type: application/json` (an empty body is sent as `{}`). See SEC-2 and SEC-3 for `Host` and `Origin` rules.
- Unknown fields in requests are ignored. Clients must ignore unknown fields in responses and unknown event names.
- Success codes: `200` with a body, `201` for a created object, `202` for an accepted asynchronous action, `204` with no body. Errors: section 5.

---

## 2. Objects

### 2.1 Download

```json
{
  "id": 42,
  "kind": "http",
  "source": "https://releases.example.org/tool-2.4.1-linux-x86_64.tar.gz",
  "name": "tool-2.4.1-linux-x86_64.tar.gz",
  "dir": "/home/sam/Downloads",
  "path": "/home/sam/Downloads/tool-2.4.1-linux-x86_64.tar.gz",
  "location_id": 1,
  "location_name": "Downloads",
  "status": "downloading",
  "total_bytes": 734003200,
  "completed_bytes": 183500800,
  "speed_bps": 5242880,
  "eta_seconds": 105,
  "connections": 8,
  "seeders": null,
  "file_count": 1,
  "error": null,
  "added_at_ms": 1798560277000,
  "started_at_ms": 1798560278000,
  "finished_at_ms": null
}
```

| Field | Type | Notes |
|---|---|---|
| `kind` | `"http"` \| `"ftp"` \| `"magnet"` \| `"torrent"` | `http` covers http and https; `ftp` covers ftp and sftp; `torrent` is an uploaded `.torrent` file |
| `source` | string | The link exactly as accepted |
| `name` | string | File name, or torrent name. Before it is known: the magnet `dn` value, else the last URL path segment, else the host |
| `dir` | string | Absolute directory on the host |
| `path` | string \| null | Absolute path of the file (single-file) or top directory (multi-file torrent); null until known |
| `location_id` | integer \| null | The saved location chosen at start; null for a one-off directory or a deleted location |
| `location_name` | string | Name of the location at the time of starting, or the directory's base name for a one-off directory. Stored with the download, so it survives deletion of the location |
| `status` | enum | `queued` `preparing` `downloading` `paused` `completed` `failed` |
| `total_bytes` | integer \| null | null when the size is unknown |
| `completed_bytes` | integer | Never decreases while the status is `downloading` |
| `speed_bps` | integer | 0 unless `downloading` or `preparing` |
| `eta_seconds` | integer \| null | null unless `downloading` with known size and speed > 0 |
| `connections` | integer | Connections (HTTP/FTP) or connected peers (magnet/torrent) |
| `seeders` | integer \| null | Magnet and torrent only |
| `file_count` | integer | 1 for HTTP/FTP |
| `error` | Error \| null | Set only when `status` is `failed` (section 5.2) |
| `queue_position` | integer \| null | 0-based position among `queued` items in execution order; null unless `queued` |
| `stalled` | boolean | True when `downloading` or `preparing` has transferred 0 bytes past `downloads.stall_timeout_seconds` |
| `stalled_since_ms` | integer \| null | Timestamp when the current stall period began; null unless `stalled` is true |

### 2.2 DownloadDetail

Returned by `GET /api/downloads/{id}`: every Download field plus

```json
{
  "average_speed_bps": 4980736,
  "files": [
    { "index": 1, "path": "Album/01 - Intro.flac", "total_bytes": 31457280, "completed_bytes": 31457280, "selected": true }
  ]
}
```

`files[].path` is relative to `dir`. At most 2000 entries are returned; `file_count` holds the true number.

### 2.3 Probe

```json
{
  "id": 7,
  "status": "ready",
  "kind": "magnet",
  "source": "magnet:?xt=urn:btih:…&dn=Some+Name",
  "host": null,
  "name": "Some Name",
  "total_bytes": 1503238553,
  "file_count": 12,
  "files": [ { "index": 1, "path": "Some Name/disc1.iso", "total_bytes": 734003200 } ],
  "peers": 14,
  "started_at_ms": 1798560277000,
  "error": null,
  "duplicate_of": null
}
```

| Field | Notes |
|---|---|
| `status` | `probing` \| `ready` \| `failed` |
| `host` | Host name of the URL; null for magnets |
| `name`, `total_bytes` | May be filled while still `probing` (from the URL or the magnet's `dn` / `xl`); authoritative once `ready` |
| `file_count`, `files` | Magnet and torrent: known when `ready`; `files` holds up to 1000 entries with 1-based aria2 `index`. HTTP/FTP: `file_count` 1 and `files` empty |
| `peers` | Magnet only, while probing |
| `error` | Set only when `failed` (section 5.2) |
| `duplicate_of` | ID of an unfinished download with the identical `source`, else null |

### 2.4 Location

```json
{ "id": 1, "name": "Downloads", "path": "/home/sam/Downloads", "icon": "download", "is_default": true, "position": 0, "available": true }
```

`icon` is one of `folder`, `download`, `film`, `tv`, `music`, `image`, `book`, `document`, `package`, `game`, `archive`, `drive` (the set in `docs/design/design-spec.md` §3.27); anything else → `422 bad_icon`. The first location uses `download`. `available` is true when the directory exists and is writable at the moment the object is produced.

### 2.5 Server

```json
{
  "version": "1.0.0",
  "host_name": "homeserver",
  "engine": { "state": "running", "version": "1.37.0" },
  "push": { "enabled": true, "public_key": "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U" },
  "home_dir": "/home/sam",
  "speed_bps": 5242880,
  "active_count": 1,
  "completed_total": 131,
  "failed_total": 6
}
```

`speed_bps` is the sum over running downloads. `active_count` is the number of downloads whose status is `downloading`. `completed_total` and `failed_total` count every finished entry in the store, including those not in the snapshot; the filter tabs (DL-8) show them.

`engine.state`: `starting` \| `running` \| `restarting` \| `unavailable` (aria2c not found or too old). `push.public_key` is the VAPID public key, base64url without padding, or null when push is disabled.

### 2.6 State (snapshot)

```json
{
  "server": { },
  "downloads": [ ],
  "locations": [ ],
  "probes": [ ]
}
```

`downloads` holds every unfinished download and the 200 most recently finished ones, ordered: unfinished by `added_at_ms` descending, then finished by `finished_at_ms` descending. The totals of all finished entries are in `server`. `probes` holds all live probes.

---

## 3. Endpoints

### 3.1 Health and state

| Method and path | Request | Response |
|---|---|---|
| `GET /api/health` | — | `200` `{ "ok": true, "version": "1.0.0", "engine_state": "running" }`. Used by the installer and `doctor`. The `Host` rule (SEC-2) applies here too. |
| `GET /api/state` | — | `200` State |
| `GET /api/events` | — | `200` `text/event-stream` (section 4) |

### 3.2 Probes

| Method and path | Request | Response |
|---|---|---|
| `POST /api/probes` | `{ "text": "one or more lines" }` | `200` `{ "probes": [Probe], "rejected": [ { "line": 2, "text": "hello", "reason": "not_a_link" } ] }`. Lines are split on `\n`, trimmed, blank lines skipped. More than 50 non-blank lines → `422 too_many_links`. `reason` is one of `not_a_link`, `unsupported_scheme`, `bad_magnet`. Identical lines in one request produce one probe. |
| `POST /api/probes/torrent` | `{ "filename": "ubuntu.torrent", "torrent_base64": "…" }` | `200` Probe (`kind: "torrent"`). Accepts a base64-encoded `.torrent` file up to 4 MiB decoded (6 MiB HTTP request body limit on this route; all other routes keep 256 KiB). Errors: `413 body_too_large`, `422 bad_torrent`, `503 engine_unavailable`. |
| `GET /api/probes/{id}` | — | `200` Probe |
| `POST /api/probes/{id}/retry` | `{}` | `200` Probe, status `probing` again. `409 probe_not_failed` if the probe is not `failed`. |
| `DELETE /api/probes/{id}` | — | `204`. Cancels and discards. Unknown ID → `204` as well (idempotent). |

### 3.3 Downloads

| Method and path | Request | Response |
|---|---|---|
| `POST /api/downloads` | `{ "probe_id": 7, "location_id": 1, "dir": null, "name": null, "select_files": null, "ignore_space_check": false }` | `201` Download. Exactly one of `location_id` and `dir` is non-null. `name` (optional, HTTP/FTP only) overrides the file name (ADD-11). `select_files` (optional, magnet/torrent) is an array of 1-based file indexes (`null`/omitted = all files; empty `[]` → `422 bad_request`). Preflight checks free disk space on the target filesystem (`needed_bytes + in-flight remaining on same mount + 100 MiB <= available_bytes`) unless `ignore_space_check` is `true` or total size is unknown; on `422 insufficient_space` the probe is preserved and the error detail includes `needed_bytes` and `available_bytes`. Allowed for a probe in any status (`probing` and `failed` are "start anyway"). The probe is consumed only once validation and preflight succeed. Errors: `404 probe_not_found`, `404 location_not_found`, `422 dir_unavailable`, `422 bad_name`, `422 bad_request`, `422 insufficient_space`, `503 engine_unavailable`. |
| `GET /api/downloads?before_id=&limit=` | `limit` 1–200 (default 100) | `200` `{ "downloads": [Download], "has_more": true }`. Finished downloads only, older than the finished download `before_id`, newest first. Used to page history beyond the snapshot. |
| `GET /api/downloads/{id}` | — | `200` DownloadDetail |
| `POST /api/downloads/{id}/pause` | `{}` | `200` Download. Allowed from `queued`, `preparing`, `downloading`; otherwise `409 bad_status`. |
| `POST /api/downloads/{id}/resume` | `{}` | `200` Download. Allowed from `paused`. |
| `POST /api/downloads/{id}/retry` | `{}` | `200` Download. Allowed from `failed`, or from `downloading`/`preparing` when `stalled` is `true`. Keeps the same ID, directory, name and selected files; resumes partial data when possible. |
| `POST /api/downloads/{id}/queue` | `{ "action": "top" \| "up" \| "down" }` | `200` Download. Reorders a `queued` item in aria2's waiting queue (skipping interleaved `paused` entries) and saves the session. Idempotent at queue bounds. Non-queued items return `409 bad_status`. |
| `PATCH /api/settings` | `{ "max_overall_download_limit_bps": 2097152 }` | `200` ServerInfo. Updates the global download speed limit live via `aria2.changeGlobalOption` (`0` = unlimited, `null` = reset to `config.toml` default), persists the override in `<data>/settings.json`, and broadcasts a `server` SSE event. |
| `DELETE /api/downloads/{id}?delete_files=true` | — | `204`. `delete_files` is required (`true` or `false`); missing → `422 missing_parameter`. |
| `POST /api/downloads/pause-all` | `{}` | `200` `{ "affected": 3 }` |
| `POST /api/downloads/resume-all` | `{}` | `200` `{ "affected": 3 }` |
| `POST /api/downloads/clear-finished` | `{}` | `200` `{ "affected": 120 }`. Removes `completed` and `failed` entries from the store. Never deletes files. |

### 3.4 Locations and folders

| Method and path | Request | Response |
|---|---|---|
| `GET /api/locations` | — | `200` `{ "locations": [Location] }` ordered by `position` |
| `POST /api/locations` | `{ "name": "Movies", "path": "/mnt/media/movies", "icon": "film", "is_default": false }` | `201` Location. Errors: `422 bad_name`, `409 name_taken`, `422 dir_unavailable`, `422 bad_icon`. |
| `PATCH /api/locations/{id}` | Any subset of `name`, `path`, `icon`, `is_default` (only `true` is accepted for `is_default`) | `200` Location |
| `DELETE /api/locations/{id}` | — | `204`. `409 last_location` if it is the only one. Deleting the default makes the first remaining location the default. |
| `PUT /api/locations/order` | `{ "ids": [3, 1, 2] }` | `200` `{ "locations": [Location] }`. `ids` must be a permutation of all location IDs, else `422 bad_order`. |
| `GET /api/fs/list?path=&hidden=false` | `path` absolute; empty or missing means the home directory | `200` `{ "path": "/home/sam", "parent": "/home", "writable": true, "entries": [ { "name": "Videos", "path": "/home/sam/Videos" } ], "shortcuts": [ { "name": "Home", "path": "/home/sam", "kind": "home" } ] }`. `path` is the canonical path. `parent` is null at `/`. Entries are directories only, sorted case-insensitively, at most 2000. `shortcuts[].kind`: `home` \| `location` \| `volume`. Errors: `422 bad_path`, `404 dir_not_found`, `403 dir_not_readable`. |
| `POST /api/fs/mkdir` | `{ "parent": "/home/sam", "name": "Movies" }` | `201` `{ "path": "/home/sam/Movies" }`. `name`: 1–255 bytes, no `/`, no NUL, not `.` or `..`. Errors: `422 bad_name`, `404 dir_not_found`, `409 already_exists`, `403 dir_not_writable`. |

### 3.5 Push

| Method and path | Request | Response |
|---|---|---|
| `POST /api/push/subscribe` | `{ "endpoint": "https://…", "keys": { "p256dh": "…", "auth": "…" } }` (exactly the browser's `PushSubscription.toJSON()` shape) | `204`. Idempotent on `endpoint`. `422 bad_subscription` when the endpoint, a key or the subscription count breaks the rules below. `404 push_disabled` when push is off. |
| `POST /api/push/unsubscribe` | `{ "endpoint": "https://…" }` | `204` (idempotent) |
| `POST /api/push/test` | `{ "endpoint": "https://…" }` | `202`. Queues one test message (section 7) to that subscription. `404 subscription_not_found`. |

**Subscription rules (SSRF protection).** `POST /api/push/subscribe` stores nothing and
returns `422 bad_subscription` unless all of these hold. The message never repeats the
endpoint or a key.

- `endpoint` is at most 2048 bytes of visible ASCII with no backslash and starts with
  `https://` (any letter case).
- The authority has no `@` (no credentials) and no port other than `:443`.
- The host is a DNS name of at least two labels and at most 253 bytes. Each label is 1–63
  letters, digits or hyphens and does not start or end with a hyphen. The last label starts
  with a letter. This refuses every IPv4 spelling (dotted, short, decimal, octal, hex),
  IPv6 literals, a trailing dot and non-ASCII names. `localhost` and `*.localhost` are refused.
- The host is on the push service allowlist, compared without regard to case:
  - `fcm.googleapis.com`
  - `android.googleapis.com`
  - `*.push.services.mozilla.com`
  - `*.push.apple.com`
  - `*.notify.windows.com`
  - every `push.allowed_hosts` entry (section 8)
- `keys.p256dh` is base64url of a valid 65-byte uncompressed P-256 point (at most 88
  characters) and `keys.auth` is base64url of 16 bytes (at most 24 characters). Trailing `=`
  padding is accepted.
- At most 50 subscriptions are stored. A new endpoint beyond that is refused; no existing
  subscription is dropped. Subscribing a known endpoint again always refreshes it.

A plain rule matches that exact host only. A `*.` rule matches one or more labels before the
suffix, on a label boundary: `*.push.apple.com` matches `web.push.apple.com` but not
`push.apple.com` or `evilpush.apple.com`.

**Recovering from a full list.** Subscriptions of devices that stopped using Sangria without
turning notifications off stay until their push service answers `404` or `410`. If new devices
are refused because 50 are stored, the operator can free slots in one of two ways. Both need
the list in `<data>/push.json`; no API returns it. A low `added_at_ms` marks a subscription
that has not been refreshed for a long time.

- With the daemon running, send `POST /api/push/unsubscribe` with the `endpoint` of each stale
  entry. This also works while push is disabled.
- Stop the daemon, remove the stale entries from `subscriptions` in `push.json`, keep the file
  valid JSON with mode `0600`, and start the daemon. Do not edit the file while the daemon
  runs: its next save overwrites the change.

A device removed by mistake must turn notifications off and on again in the app.

The endpoint rules are checked again before every delivery, so a stored subscription whose
host is no longer allowed is kept but never contacted.

### 3.6 Static files

Any `GET` whose path does not start with `/api/` serves a file from the web directory. If no file matches and the path has no file extension, `index.html` is returned with status 200 (single-page-app fallback). Cache headers: files under `/assets/` (content-hashed by Vite) get `Cache-Control: public, max-age=31536000, immutable`; everything else, including `index.html`, `sw.js` and `manifest.webmanifest`, gets `Cache-Control: no-cache`.

---

## 4. Event stream

`GET /api/events` is a Server-Sent Events stream. Each event has an `event:` name and one `data:` line of JSON.

| Event | Data | When |
|---|---|---|
| `state` | State (2.6) | First event on every connection. The client replaces all of its state with it. |
| `download` | Download | A download was added or any of its fields changed. At most one per download per second, except status changes, which are sent immediately. |
| `download_removed` | `{ "id": 42 }` | Removed, or cleared from history. |
| `probe` | Probe | A probe was created or changed. |
| `probe_removed` | `{ "id": 7 }` | Cancelled, expired, or consumed by starting its download. |
| `locations` | `{ "locations": [Location] }` | Any change to locations. |
| `server` | Server | Engine state changed, or `completed_total` / `failed_total` changed (sent immediately); also at most once per second while `speed_bps` or `active_count` is changing. |

A comment line (`: keep-alive`) is sent whenever 15 s pass without an event. There are no event IDs: after any reconnect the client receives a fresh `state`.

Client rules: on `download`, upsert by `id`; a `download` event for an unknown finished ID is inserted in order. The client raises its own completion/failure toast when a `download` event changes a known download's status to `completed` or `failed` (NTF-5).

Polling fallback (DL-4): if the stream fails three times in a row, the client polls `GET /api/state` every 2 s and keeps retrying the stream every 30 s.

---

## 5. Errors

### 5.1 HTTP error body

```json
{ "error": { "code": "dir_unavailable", "message": "The folder /mnt/media is not writable." } }
```

`message` is English, complete, and safe to show. The web app maps `code` to its own text where it has one (see the microcopy table in `docs/design/design-spec.md`) and falls back to `message`.

| Status | Codes |
|---|---|
| 400 | `bad_json` (body is not valid JSON), `bad_request`, `bad_path` (invalid static path) |
| 403 | `forbidden_host`, `forbidden_origin`, `bad_content_type`, `dir_not_readable`, `dir_not_writable` |
| 404 | `not_found`, `download_not_found`, `probe_not_found`, `location_not_found`, `dir_not_found`, `subscription_not_found`, `push_disabled` |
| 405 | `bad_request` (defined path with an unsupported method) |
| 409 | `bad_status`, `probe_not_failed`, `name_taken`, `last_location`, `already_exists` |
| 413 | `body_too_large` (over 256 KiB, or over 6 MiB on `POST /api/probes/torrent`) |
| 422 | `bad_request`, `missing_parameter`, `too_many_links`, `bad_name`, `bad_icon`, `bad_path`, `bad_order`, `bad_subscription`, `dir_unavailable`, `bad_torrent`, `insufficient_space` (includes `needed_bytes` and `available_bytes`) |
| 500 | `internal` |
| 503 | `engine_unavailable` |

Request guard rules enforced before any handler runs:

- `Host` must be `127.0.0.1`, `localhost`, a name ending in `.ts.net`, or an
  entry in `server.allowed_hosts` (port ignored). Otherwise HTTP 403
  `forbidden_host`.
- Every state-changing request (any method other than `GET` or `HEAD`) must
  carry `Content-Type: application/json` (parameters such as `charset` are
  allowed). Otherwise HTTP 403 `bad_content_type`.
- When an `Origin` header is present, its host must equal the request's
  `Host` host. This is enforced on every state-changing request and on
  `GET`/`HEAD` requests whose path is `/api` or starts with `/api/` (for
  example `/api/events`, `/api/state` and `/api/fs/list`). `Origin: null` and
  malformed `Origin` values fail closed. Otherwise HTTP 403
  `forbidden_origin`. Static `GET`/`HEAD` requests outside `/api/*` ignore
  `Origin` so page navigation still works.
- A declared request body over 262,144 bytes (256 KiB) returns HTTP 413
  `body_too_large`; an invalid `Content-Length` returns HTTP 400
  `bad_request`.

Some malformed framing is refused by the embedded `http` server before the
request guard or the response `on_send` hook runs. Those responses are plain
text and do not use the JSON error envelope or carry security headers: an
invalid `Content-Length` returns `400`, an HTTP/1.1 request with no `Host`
returns `400`, and a chunked request body over the 256 KiB cap returns `413`.

### 5.2 Error object on a failed download or probe

```json
{ "code": "not_found", "message": "The server says this file does not exist (HTTP 404).", "aria2_code": 3 }
```

| `code` | Meaning | aria2 error codes |
|---|---|---|
| `not_found` | The file does not exist | 3, 4 |
| `timed_out` | No answer in time, or too slow | 2, 5 |
| `network` | Host unreachable, name not resolved, server overloaded | 6, 19, 29 |
| `access_denied` | Login required or forbidden | 24 |
| `bad_response` | The server answered in an unexpected way | 21, 22, 23 |
| `no_space` | The disk is full | 9 |
| `file_error` | The file could not be created or written | 13, 14, 15, 16, 17, 18 |
| `bad_link` | The link or torrent data is invalid | 25, 26, 27 |
| `interrupted` | The engine stopped before the download finished | 7 |
| `probe_timeout` | The preview took longer than 20 s (probes only) | — |
| `unknown` | Anything else | 1 and all others |

`aria2_code` is null when the failure did not come from aria2.

---

## 6. Link validation (ADD-2)

The same rules are implemented in `daemon` (authoritative) and in the web app (for instant feedback). Shared test vectors live in `fixtures/links.json`; both sides run them.

For each line, after trimming ASCII whitespace:

1. If it starts with `magnet:?` (case-insensitive scheme): parse the query string. It is valid if a parameter `xt` has a value `urn:btih:` followed by 40 hex characters or 32 base32 characters (`A–Z`, `2–7`, case-insensitive). Otherwise `bad_magnet`. Kind `magnet`.
2. Else if it matches `scheme://`: the scheme (lower-cased) must be `http`, `https`, `ftp` or `sftp`, else `unsupported_scheme`. After the scheme there must be a non-empty host (letters, digits, `-`, `.`, or a bracketed IPv6 literal), optional `user:pass@` before it and optional `:port` (1–65535) after it. No whitespace or control characters anywhere in the line. Maximum length 8192 bytes. Kind `http` for http/https, `ftp` for ftp/sftp.
3. Anything else: `not_a_link`.

Clipboard rule (ADD-3): the clipboard text is used only if it has 1–50 non-blank lines and **every** non-blank line is valid.

Derived fields for a new probe: `host` (URL host, lower-cased); initial `name` = percent-decoded last path segment of the URL if non-empty, else the host; for magnets, `dn` if present (percent-decoded, `+` as space), else `"Magnet " + first 8 characters of the info-hash`; initial `total_bytes` = magnet `xl` if it is a valid integer, else null.

---

## 7. Push messages (NTF)

Standards: Web Push (RFC 8030), message encryption `aes128gcm` (RFC 8291), VAPID (RFC 8292, `Authorization: vapid t=<JWT>, k=<public key>`; JWT is ES256 with claims `aud` = origin of the endpoint, `exp` = now + 12 h, `sub` = `push.contact`). Headers on each send: `TTL: 86400`, `Urgency: normal`, `Content-Encoding: aes128gcm`, `Content-Type: application/octet-stream`.

Decrypted payload (JSON, at most 1000 bytes; `title` and `body` are truncated to fit):

```json
{ "type": "download_completed", "download_id": 42, "title": "tool-2.4.1-linux-x86_64.tar.gz", "body": "Download complete · 700.0 MiB", "url": "/downloads/42" }
```

`type`: `download_completed` \| `download_failed` \| `test`. For `download_failed`, `body` is `"Download failed · " + error.message`. For `test`, `title` is `"Sangria"`, `body` is `"Notifications are working."`, `url` is `/settings`.

Service worker behaviour: on `push`, always show a notification with `title`, `body`, `tag` = `"download-" + download_id` (so a retry replaces the earlier one) and the app icon. On `notificationclick`, focus an open app window and navigate it to `url`, or open a new window at `url`.

Sender behaviour: any `2xx` response → done. `404` or `410` → delete the subscription. `429` or `5xx` → retry up to 3 times with back-off (5 s, 15 s, 60 s), then drop the message. Any other status → log and drop. Redirects are never followed.

Transport errors: connection, DNS, timeout, body-read and dropped-connection errors are
retried like `5xx`. These are final after one attempt: a certificate that is expired, not yet
valid, from an unknown CA, for another host or otherwise invalid; any other TLS handshake or
protocol failure; a host that resolves to a private or other non-global address; a cleartext
or invalid URL; a redirect; and a response over 64 KiB or malformed.

Every message dropped for a reason other than `404` or `410` logs exactly one line,
`sangria push: delivery failed category=<category> attempts=<n>`. `attempts` is the number of
requests made. The line never contains the endpoint, a key or the error detail. Categories:

- Before any request (`attempts=0`): `queue_full` (256 messages are already waiting),
  `queue_closed` (the daemon is stopping), `endpoint_not_allowed`, `encryption_failed`,
  `signing_failed`, `request_build_failed`.
- Certificate and TLS: `tls_cert_expired` (also not yet valid), `tls_unknown_ca`,
  `tls_hostname_mismatch`, `tls_bad_cert`, `tls_disabled`, `tls_protocol`, `tls_handshake`,
  `tls_closed`.
- Request and transport: `invalid_url`, `invalid_header`, `insecure_scheme`, `private_address`,
  `redirect_refused`, `cancelled`, `connect`, `dns`, `timeout`, `transport`, `body_read`.
- Response: `http_status_<code>`, `response_too_large`, `response_malformed`.

---

## 8. Configuration file

`${XDG_CONFIG_HOME:-$HOME/.config}/sangria/config.toml`. Every key is optional. Unknown keys are an error by default (to catch typos). During a downgrade, pass `--allow-unknown-config` (to `sangria`, `sangria serve`, or `sangria doctor`) or set `SANGRIA_ALLOW_UNKNOWN_CONFIG=1` to skip unknown sections and keys with a stderr warning while still rejecting syntax errors, wrong types, and invalid values for known keys.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `server.port` | integer | `7264` | Port of the daemon (loopback by default) |
| `server.bind` | string | `"127.0.0.1"` | Bind address (`"127.0.0.1"` or `"0.0.0.0"`; opt-in `"0.0.0.0"` is for containers behind `-p 127.0.0.1:7264:7264`) |
| `server.log_level` | string | `"info"` | Log verbosity (`"error"`, `"warn"`, `"info"`, `"debug"`); gates daemon stderr and maps to `aria2c --console-log-level` |
| `server.allowed_hosts` | array of strings | `[]` | Extra accepted `Host` names (SEC-2) |
| `aria2.path` | string | `"aria2c"` | Program name or absolute path |
| `aria2.rpc_port` | integer | `7265` | Loopback port for aria2's RPC |
| `aria2.max_concurrent_downloads` | integer 1–20 | `3` | Downloads running at once; the rest are queued |
| `aria2.connections_per_download` | integer 1–16 | `8` | Connections per HTTP/FTP download |
| `aria2.max_overall_download_limit` | string or integer | `"0"` | Default global download speed cap (`"0"` unlimited, or bytes/sec / `"K"` / `"M"`, e.g. `"10M"`); overridden by `<data>/settings.json` when changed via Settings |
| `aria2.extra_options` | array of strings | `[]` | Validated extra `key=value` lines emitted before Sangria-managed aria2 directives |
| `downloads.default_dir` | string | `"~/Downloads"` | Directory of the first location, created on first start |
| `downloads.history_limit` | integer 100–100000 | `2000` | Finished entries kept |
| `downloads.stall_timeout_seconds` | integer ≥ 0 | `60` | Seconds of zero byte progress before an active download is marked `stalled` (`0` disables) |
| `torrent.seed_minutes` | integer ≥ 0 | `0` | How long to seed after completion |
| `push.enabled` | boolean | `true` | Web Push on or off |
| `push.contact` | string | `"https://github.com/SandunRathsara/sangria"` | VAPID `sub` claim (`https:` or `mailto:` URL) |
| `push.allowed_hosts` | array of strings | `[]` | Extra push service hosts, added to the built-in list |

`push.allowed_hosts` is for self-hosted push services such as UnifiedPush. Each entry is a DNS
host name (`push.example.org`) or a `*.` wildcard over a suffix of at least two labels
(`*.up.example.org`), matched as described in section 3.5 and stored in lower case. An entry
with a scheme, port, path, credentials, spaces or IP address, a single label, `*`, `*.com` or a
`*` anywhere else fails with `bad_config` naming the one-based `push.allowed_hosts[N]` entry.
An entry only extends the host list: the service must still use HTTPS on port 443 with a
certificate the system trusts, and resolve to public addresses only. A push service on a LAN
or tailnet address cannot be used.

`aria2.extra_options` entries are validated strictly. Each entry is trimmed and must be
`key=value` with a non-empty key made of ASCII letters, digits, and `-`; keys are normalized
to lowercase. Empty entries, embedded `\n`, `\r`, NUL or other control bytes, missing `=`,
and invalid keys fail with `bad_config` naming the one-based `aria2.extra_options[N]`
entry and its escaped key when present. The diagnostic omits the option value.
Keys must be on the allowlist of safe aria2 options, covering transfer, proxy, TLS, network,
and BitTorrent tuning (for example `max-tries`, `retry-wait`, `timeout`, `connect-timeout`,
`max-download-limit`, `max-upload-limit`, `user-agent`, `header`, `referer`, proxy options,
`check-certificate`, `ca-certificate`, `disable-ipv6`, `async-dns`, `bt-*`, `seed-ratio`,
`disk-cache`, `piece-length`, `continue`, `follow-torrent`, `listen-port`, and
`dht-listen-port`). Sangria-managed keys are rejected with a clear reason: `enable-rpc`,
`rpc-*`, `dir`, `save-session`, `save-session-interval`, `input-file`, `stop-with-process`,
`console-log-level`, `log-level`, `max-concurrent-downloads`, `max-connection-per-server`,
`split`, `min-split-size`, `auto-file-renaming`, `allow-overwrite`, `file-allocation`,
`follow-metalink`, `seed-time`, `enable-dht`, `dht-file-path`, `max-download-result`,
`max-overall-download-limit`, `bt-save-metadata`, `rpc-save-upload-metadata`,
`bt-remove-unselected-file`, `summary-interval`, and `show-console-readout`. Hook keys (`on-download-*`, `on-bt-*`) and
unsafe keys (`daemon`, `conf-path`, `log`, `quiet`, `stderr`, `stop`, `no-conf`, `help`,
`version`, `torrent-file`, `metalink-file`, `show-files`, `gid`, `out`, `index-out`,
`select-file`, `checksum`, `pause`, `dry-run`) are rejected. Any other key fails with
`unknown or unsupported option '<key>'`. Allowlisted options are written before Sangria's
security-critical managed directives in `<data>/aria2.conf` so managed values win.

A leading `~/` in path values is expanded to the home directory. Environment overrides for containers, development, tests, and downgrades: `SANGRIA_CONFIG` (path of the config file), `SANGRIA_DATA_DIR`, `SANGRIA_WEB_DIR`, `SANGRIA_PORT`, `SANGRIA_BIND` (`"127.0.0.1"` or `"0.0.0.0"`), `SANGRIA_DEFAULT_DIR`, `SANGRIA_ALLOWED_HOSTS` (comma-separated, merged into `server.allowed_hosts`), `SANGRIA_LOG_LEVEL` (`error`|`warn`|`info`|`debug`), `SANGRIA_NO_TAILSCALE=1`, and `SANGRIA_ALLOW_UNKNOWN_CONFIG=1`.

---

## 9. aria2 mapping

### 9.1 Generated aria2 configuration

Sangria writes `<data>/aria2.conf` (mode 0600) on every engine start and runs
`aria2c --conf-path=<data>/aria2.conf --stop-with-process=<daemon pid>`.
The first two lines set defaults that `aria2.extra_options` can override.
Sangria manages all directives after the extra options.

```
continue=true
follow-torrent=false
<aria2.extra_options lines>
enable-rpc=true
rpc-listen-all=false
rpc-listen-port=<aria2.rpc_port>
rpc-secret=<64 random hex characters, new at every start>
rpc-allow-origin-all=false
rpc-max-request-size=8M
dir=<default location path>
save-session=<data>/aria2.session
save-session-interval=30
input-file=<data>/aria2.session        # only when the file exists
max-concurrent-downloads=<aria2.max_concurrent_downloads>
max-connection-per-server=<aria2.connections_per_download>
max-overall-download-limit=<effective global limit bytes/sec>
split=<aria2.connections_per_download>
min-split-size=8M
auto-file-renaming=true
allow-overwrite=false
file-allocation=none
follow-metalink=false
bt-save-metadata=true
rpc-save-upload-metadata=true
bt-remove-unselected-file=false
seed-time=<torrent.seed_minutes>
enable-dht=true
dht-file-path=<data>/dht.dat
max-download-result=200
console-log-level=warn
show-console-readout=false
summary-interval=0
```

### 9.2 RPC

JSON-RPC 2.0 over HTTP POST to `http://127.0.0.1:<rpc_port>/jsonrpc`. The first parameter of every call is `"token:<secret>"`. Numbers in aria2 responses are strings and must be parsed with fallible parsing.

Methods used: `aria2.getVersion`, `aria2.addUri`, `aria2.addTorrent`, `aria2.tellStatus`, `aria2.tellActive`, `aria2.tellWaiting`, `aria2.tellStopped`, `aria2.getFiles`, `aria2.pause`, `aria2.forcePause`, `aria2.unpause`, `aria2.remove`, `aria2.forceRemove`, `aria2.removeDownloadResult`, `aria2.changeOption`, `aria2.changeGlobalOption`, `aria2.getGlobalOption`, `aria2.changePosition`, `aria2.getGlobalStat`, `aria2.saveSession`, `aria2.shutdown`, `system.multicall`.

Status keys requested: `gid`, `status`, `totalLength`, `completedLength`, `downloadSpeed`, `connections`, `numSeeders`, `errorCode`, `errorMessage`, `dir`, `files`, `bittorrent`, `infoHash`, `followedBy`, `following`.

### 9.3 Status mapping

| aria2 | Sangria |
|---|---|
| `waiting` | `queued` |
| `active`, job is a magnet's metadata download (`bittorrent` present, no `info`, or name starts with `[METADATA]`) | `preparing` |
| `active` | `downloading` |
| `paused` | `paused` |
| `complete` | `completed` (but see 9.5: a completed metadata job is followed, not completed) |
| `error` | `failed` with the error mapped per 5.2 |
| `removed` | The download is deleted from the store (only happens through Sangria's own remove) |

`eta_seconds` = `(total − completed) / speed`, rounded up, when `total` is known and `speed` > 0.

### 9.4 HTTP/FTP probe (verified against aria2 1.37.0 on 2026-12-29)

`aria2.addUri([[link], { "dry-run": "true", "dir": "<data>/probe", "max-tries": "2", "timeout": "10", "connect-timeout": "10" }])`, then poll `aria2.tellStatus` once per tick. On `complete`: `total_bytes` = `totalLength` (0 means unknown → null), `name` = base name of `files[0].path` (if empty, keep the initial name). On `error`: map per 5.2. After 20 s without a result: `aria2.forceRemove`, fail with `probe_timeout`. In every case finish with `aria2.removeDownloadResult`. A dry run writes nothing to disk.

### 9.5 Magnet probe and start (verified against aria2 1.37.0 in T-05)

Probe: `aria2.addUri([[magnet], { "pause-metadata": "true", "dir": "<default location path>" }])` → metadata job **M**. (`follow-torrent=false` in §9.1 still follows magnet metadata.) While M is `active` the probe is `probing` and `peers` = M's `connections`. When M is `complete`, its `followedBy[0]` is the real job **R**, created paused. Read R with `aria2.tellStatus` and `aria2.getFiles`: `name` = `bittorrent.info.name`, `file_count` and `files` from `aria2.getFiles`, and `total_bytes` = the sum of `length` across `aria2.getFiles` (note: while R is paused, `tellStatus.totalLength` is `"0"` even though `getFiles` has full file lengths; use `totalLength` if non-zero, otherwise sum `getFiles`). The probe is now `ready`; R stays paused and holds no data on disk.

Start from a ready probe:
- If `<chosen dir>` equals R's creation `dir`, call `aria2.unpause(R)`; the download's engine job is R.
- If `<chosen dir>` differs from R's creation `dir` (or always, for simplicity): apply **Fallback B (R-4)**, verified in T-05 because `aria2.changeOption(R, { "dir": ... })` returns `"OK"` without moving file paths in aria2 1.37.0: call `aria2.forceRemove(R)` + `aria2.removeDownloadResult(R)` (and `removeDownloadResult(M)` if still present), then `aria2.addUri([[magnet], { "dir": <chosen dir> }])` → new metadata job **M2** whose `followedBy[0]` becomes active job **R2** in `<chosen dir>`. The download starts in `preparing` with job M2 and transitions to `downloading` with R2 once M2 completes.

"Start anyway" while still probing: if `<chosen dir>` equals M's creation `dir`, create the download immediately in status `preparing` with job M and unpause R automatically when M completes; if `<chosen dir>` differs, remove M (`aria2.forceRemove(M)` + `aria2.removeDownloadResult(M)`) and call `aria2.addUri([[magnet], { "dir": <chosen dir> }])` so M2/R2 write directly into `<chosen dir>`.

Cancel or expiry: `aria2.forceRemove` on M (and on R if created) and `aria2.removeDownloadResult`.

### 9.6 Starting an HTTP/FTP download

`aria2.addUri([[link], { "dir": <chosen dir>, "out": <name, only if the user overrode it> }])`. The download's `name` and `path` are updated from `files[0].path` once aria2 reports it (aria2 may rename to avoid overwriting an existing file).

### 9.7 Remove and delete files

Unfinished: `aria2.forceRemove`, wait for status `removed` (up to 5 s), `aria2.removeDownloadResult`. With `delete_files=true`: delete each file aria2 listed for the job, the `<path>.aria2` control file, and for multi-file torrents the then-empty directories, subject to SEC-6.

---

## 10. Files on disk

```
~/.config/sangria/config.toml                 user-editable settings (section 8)
~/.local/share/sangria/
    versions/<version>/sangria                daemon binary
    versions/<version>/web/                   built web app (index.html, assets/, sw.js, manifest.webmanifest, icons/)
    current -> versions/<version>             switched atomically on update
    data/                                     mode 0700
        downloads.json                        { "next_id": 43, "downloads": [StoredDownload] }
        locations.json                        { "next_id": 3, "locations": [Location without "available"] }
        push.json                             { "subscriptions": [ { "endpoint", "p256dh", "auth", "added_at_ms" } ] }
        settings.json                         { "schema": 1, "max_overall_download_limit_bps": null }
        vapid.json                            { "private_key": "<base64url 32 bytes>", "public_key": "<base64url 65 bytes>" }
        torrents/<id>.torrent                 uploaded .torrent metadata persisted for Retry & recovery (mode 0600)
        aria2.conf  aria2.session  dht.dat    engine files
        probe/                                scratch directory for probes
~/.local/bin/sangria -> ../share/sangria/current/sangria
```

`StoredDownload` is a Download without the live-only fields (`speed_bps`, `eta_seconds`, `connections`, `seeders`) plus `gid` (string or null, the current aria2 job), `average_speed_bps` and `schema: 1`. All state files carry `"schema": 1` at the top level; a file with a higher schema number is treated as unreadable (REL-2).
