# Sangria Threat Model

This document records what Sangria trusts, what it protects, why the default
`Host` allow-list accepts `*.ts.net`, and how every security requirement
`SEC-1` through `SEC-12` maps to implementation, tests or a documented
residual risk.

Scope: the local daemon, its HTTP API and static web app, the supervised
`aria2c` child process, outbound downloads and outbound Web Push notices.
Physical access to the host, a compromised operating system or root account,
and a compromised Tailscale installation are out of scope. Tailscale Funnel
or public internet exposure is not supported.

## 1. Trust Boundaries

### Tailnet members

Every device or user that Tailscale ACLs allow to reach the `tailscale serve`
URL for the Sangria host is trusted to manage downloads. There is no login,
account or per-user authorization. A trusted member can:

- make the host fetch any URL or magnet link accepted by link validation;
- choose any existing writable directory (or create a child directory) as a
  download location;
- pause, resume, retry, remove and delete the files of downloads;
- subscribe a browser to Web Push, send test notifications and change local
  state through the API.

Tailscale authenticates devices and encrypts transport, but the daemon does
not currently read Tailscale identity headers or maintain a user allow-list.
Those are planned follow-ups in issue `#18` (`server.allowed_users` and
Tailscale identity integration).

### Shared devices

Any local browser profile, app or terminal on a device that can reach the
Serve endpoint shares that trust. Sangria cannot distinguish users of a
shared laptop or phone. The request guard stops other websites open in that
browser from reading `/api/*` or making state-changing requests cross-origin,
but it does not stop a local user from using `curl` or the browser directly
as a trusted tailnet client. Treat a shared device like a shared password.

### Tagged devices and Tailscale ACLs

A tagged device (for example a server tag) may reach Sangria if its ACL grant
allows the host and port. Tailscale ACLs are the only access-control boundary
for remote network clients; they do not restrict local accounts or processes
on the host that can connect to the unauthenticated loopback API. Restrict
the Sangria host and Serve port to the users and devices that need it; do
not grant a broad tag access to personal download management.
`server.allowed_hosts` narrows nothing by itself (it only adds accepted
`Host` names); ACLs are what restrict who can connect over the tailnet.

### Local host processes

The loopback HTTP API (`127.0.0.1:7264`) has no local-user authentication.
Any local account or process able to connect to `127.0.0.1:7264` can use the
full API as the host user: read state, make downloads, browse directories,
create folders and delete download files. The `0600`/`0700` file modes
protect files on disk from other local users, not the loopback API serving
them. Any process running as the host user can also read the user's files
and the Sangria data directory, connect to loopback ports and signal the
daemon. The aria2 RPC port is additionally protected by a per-start random
secret stored in `<data>/aria2.conf` (`0600`) and in daemon memory, though a
same-user process can read that file. A host process running as the host
user is inside the trust boundary; the data file modes protect against other
local users and casual disclosure, not against same-user malware or local
access to the loopback HTTP API.

### Container deployments and opt-in `server.bind = "0.0.0.0"`

By default, Sangria binds exclusively to `127.0.0.1` (`server.bind = "127.0.0.1"`).
In OCI container bridge networks, a container-internal loopback listener is
unreachable from the host, so the official `Containerfile` sets
`SANGRIA_BIND=0.0.0.0` alongside `-p 127.0.0.1:7264:7264` in Compose/docs so
the **host** still exposes the daemon only on loopback (and via `tailscale serve`).
Never set `server.bind = "0.0.0.0"` or `SANGRIA_BIND=0.0.0.0` on a bare host
or publish `-p 7264:7264` on a public/LAN interface: the HTTP API has no
built-in authentication beyond the Host/Origin guards.

### Backups (`sangria export`/`import`) and diagnostic bundles (`sangria diagnostics`)

- `sangria export` writes a mode-`0600` `.tar.gz` containing configuration,
  state JSON, and `.torrent` files. It omits `vapid.json` and `push.json` by
  default (`--include-push` opts in). Treat any exported archive—especially
  with `--include-push` or credentialed `aria2.extra_options`—as private.
- `sangria import` enforces a strict member allowlist, rejects symlinks and
  path traversal, caps decompression at 64 MiB (4 MiB per `.torrent`), verifies
  all SHA-256 digests and parses before modifying disk, and refuses while the
  daemon is live.
- `sangria diagnostics` is designed to be safe to share in public issue
  reports: it excludes `vapid.json`, `push.json`, `aria2.conf`, `torrents/`,
  `aria2.session`, and `dht.dat`, scrubs credentialed `aria2.extra_options` and
  `aria2.log` tokens/URLs, and omits download URLs/filenames unless
  `--include-urls` is explicitly passed.

### Remote download servers, redirectors and torrent metadata

Download sources, HTTP redirects, server responses, file metadata and
torrent metadata are untrusted. `aria2c`, not the daemon, performs the
network transfer, but the daemon parses aria2 RPC responses, probes and
errors. Protections:

- Link validation accepts only `http://`, `https://`, `ftp://`, `sftp://`
  and valid `magnet:?` URIs (`SEC-4`).
- JSON, UTF-8, query strings, IDs, numbers and paths from requests and aria2
  are parsed fallibly with no unchecked slicing or trapping arithmetic
  (`SEC-10`).
- Delete-files removes only files aria2 reported for that download that lie
  strictly inside the download's own directory, plus the matching `.aria2`
  control file, without following symlinks out of the directory (`SEC-6`).
- RPC-level aria2 errors are redacted by `redact_message` before being
  stored or returned, so the RPC secret cannot leak through a malicious or
  malformed RPC-level error (`SEC-8`). Per-job failing download
  `errorMessage` values from `aria2.tellStatus` pass through `map_aria2_error`
  without secret redaction.
- A trusted tailnet member can intentionally make the host fetch URLs on
  the host's network (including private addresses). Blocking private IPs is
  not a goal: the tailnet member is trusted to fetch what the host can reach.

### Browser Web Push endpoints

A trusted tailnet member registers a browser push subscription (endpoint
plus `p256dh`/`auth` keys). The endpoint must be HTTPS on port 443 at an
allowlisted push service host and is stored with mode `0600` in
`<data>/push.json`. The daemon sends notifications to those endpoints using
outbound HTTPS. The VAPID private key lives in
`<data>/vapid.json` (`0600`) and is never returned by the API; only the
public key is exposed in `/api/state`. Push can be disabled with
`push.enabled = false`, which suppresses VAPID key generation and loading and
all outbound push traffic; stored subscription records are still read. Blood's TLS and cryptography used on this outbound path are
pre-alpha and not independently audited (`SEC-12`).

#### SSRF controls

Without limits, a subscription would let any API caller make the daemon send
HTTPS requests to a host of their choice. Three layers prevent that:

1. **Subscribe time.** `push_validate_endpoint` (`daemon/push_vapid.blood`)
   accepts only a strict `https://` DNS name on port 443 that matches the
   push service allowlist. `docs/api-contract.md` §3.5 lists every rule. The
   50-subscription, endpoint-length and key-length limits bound stored state.
2. **Send time.** The same check runs before every delivery, so entries in
   an older `push.json` or for a host removed from `push.allowed_hosts` are
   never contacted.
3. **Connect time.** `push_client_config` sets `allow_http: false` and
   `allow_private_ips: false`. The client resolves the host once, refuses the
   request if any answer is loopback, private, link-local, CGNAT (which
   includes tailnet addresses), metadata or otherwise non-global, and dials
   only the addresses it checked, so DNS rebinding cannot swap them. It
   handles a single hop and never follows a redirect; `http` 0.0.26 has no
   `max_redirects` setting because this client cannot follow any.

An operator who adds a host to `push.allowed_hosts` extends layers 1 and 2
only. A wildcard entry trusts everyone who can create names under that suffix,
and wildcards over shared suffixes such as `*.co.uk` are not detected.

#### Web Push TLS and cryptography review

Issue `#7` chose to keep `push.enabled = true` and review the code path. This
was an internal review done while hardening the code, **not an independent
audit**.

**In scope:** Sangria's own code in `daemon/push_vapid.blood` (VAPID keys,
RFC 8292 tokens, DER conversion, endpoint parsing), `daemon/push_ece.blood`
(RFC 8291 encryption) and `daemon/push_sender.blood` (delivery and retries),
plus how the pinned `http` 0.0.26 client resolves, verifies and reports errors.

**Out of scope:** the correctness and side-channel resistance of Blood's own
`tls`, `http` and `std.crypto` code and of its compiler.

Findings, all fixed:

- Endpoint parsing accepted IP literals, credentials, any port and any host.
- Permanent failures (bad certificates, private addresses, cleartext, invalid
  URLs) were retried three times and logged only as "transport error".
- An oversized or malformed reply was also retried, which could repeat a
  notification that had already been accepted. Replies were read up to 8 MiB;
  the limit is now 64 KiB.
- Encryption accepted a plaintext too large for the single 4096-byte record
  that RFC 8291 allows. Sangria's payloads (at most 1000 bytes) never reached
  that limit.
- The ephemeral private key, ECDH secret and derived keys stayed in memory
  after use. They are now wiped, as is each delivery's copy of the VAPID key.
- Key strings were decoded before any length check.
- A bad server-side key was reported as a bad subscription.
- Success replies other than `200`, `201` and `202` were treated as failures.

Tested TLS behaviour, using a real TLS 1.3 handshake on loopback with
generated certificates:

- A trusted, current certificate for the right host is accepted.
- A certificate that is expired, not yet valid, for another host, from an
  unknown CA, or signed by a CA that only shares a trusted root's name is
  refused, and the server receives no request.
- Every such failure is final after one attempt.

A manual check on 2027-01-01 with the same client settings completed verified
TLS connections to one host of each built-in allowlist rule.

**Residual risk:**

- Blood's TLS and cryptography are early pre-alpha, and their authors advise
  against production use. An undiscovered flaw could let an attacker on the
  network path read or alter push traffic, expose the VAPID private key, or
  crash the daemon. Payloads are encrypted separately, but by the same
  library family.
- Certificate revocation (OCSP and CRL) is not checked.
- Only TLS 1.3 is supported. A push service without it cannot be reached.
- The VAPID private key stays in memory while push is enabled, and its stored
  text form cannot be wiped after loading.
- Push services see the endpoint, timing and size of each message. Payloads
  are not padded, so size reveals the approximate length of a download name.

To remove this risk, set `enabled = false` under `[push]` in `config.toml` and
restart the service. Sangria then neither creates nor loads the VAPID key and
sends no push traffic. It still reads the subscription records in `push.json`
at startup, so they are kept and can be removed with
`POST /api/push/unsubscribe`, but nothing is delivered to them.

## 2. Protected Assets

### Host filesystem outside intended paths

Download locations are chosen deliberately by a trusted tailnet member; the
host user's writable directories are intentionally reachable through
downloads. The daemon must not expose files outside the web root or delete
files outside a download's own directory.

- Static serving is rooted at `web_dir` with SPA fallback and traversal
  rejection tests (`api_guard_tests.blood`).
- The folder API canonicalises paths, rejects relative paths and NUL bytes,
  lists directories only and creates a single validated directory name
  inside an existing directory (`SEC-5`, `fsbrowse.blood`).
- Delete-files validates every aria2-reported path and rejects symlink
  escapes, `..`, relative paths, metadata placeholders and files outside the
  download directory (`SEC-6`, `engine_actions.blood`).

### aria2 RPC secret

The supervisor generates a new 64-hex-character secret at each start,
writes it into `<data>/aria2.conf` with mode `0600` (atomic temp+rename) and
passes only `--conf-path` to `aria2c`. The secret is held in a shared mutex
in memory, read for each RPC call, and redacted from RPC-level error
messages. Generated aria2 configuration also sets `rpc-listen-all=false`,
`rpc-listen-port=<loopback RPC port>` and `rpc-allow-origin-all=false`.
The secret is never logged or returned by the API.

### VAPID private key

The P-256 VAPID private key is generated on first enablement and persisted
in `<data>/vapid.json` with mode `0600` inside the `0700` data directory.
Only the base64url public key is returned in the server info; private key
material is never logged, included in error messages or exposed by a
response. With `push.enabled = false` the key is neither generated nor loaded.

### Push subscription endpoints and keys

Subscriptions (endpoint, `p256dh`, `auth`, `added_at_ms`) are stored in
`<data>/push.json` with mode `0600`. Subscription keys are never returned by
the API or included in errors. Subscriptions reported as gone (HTTP 404 or
410) are pruned automatically, and a device can unsubscribe. Subscription
count is capped at 50 (new devices are refused beyond that, so one client
cannot evict another) and delivery runs in a background lane so push work
cannot block API or download control. The cost of refusing is that stale or
unwanted entries can fill the list and keep new devices out. The operator
recovers by removing them with `POST /api/push/unsubscribe`, or by stopping the
daemon and pruning `push.json`; `docs/api-contract.md` §3.5 has the steps.

### Download and location state files

`<data>/downloads.json`, `<data>/locations.json`, `<data>/push.json` and
`<data>/vapid.json` are written atomically (temp file, flush, rename) with
mode `0600` in a directory created with mode `0700`. A corrupt or newer
schema file is renamed aside with a timestamp instead of being trusted.
History is bounded by `downloads.history_limit`. The file and directory
modes prevent other local users from reading these files directly, but the
loopback API that serves them is unauthenticated: any local account or
process able to reach `127.0.0.1:7264` can read download and location state
through the API as the host user.

## 3. Host Header Trade-off Analysis

### Default allow-list

`is_host_allowed` (`daemon/api_guard.blood`) accepts a `Host` header whose
normalized lower-case host, with port ignored, is one of:

- `127.0.0.1`;
- `localhost`;
- any name ending in `.ts.net` with at least one character before the suffix
  (`host.len() > 7`, so bare `.ts.net` is rejected);
- any host listed in `server.allowed_hosts`, normalized the same way
  (lower-case, port ignored; bracketed IPv6 literals supported).

Any other `Host`, or a missing `Host`, receives `403 forbidden_host` before
routing. The same check applies to every route, including `GET /api/events`
and static files.

### DNS-rebinding threat model

A malicious web page open in a browser on the host or on a tailnet device
can try to resolve an attacker-controlled domain to `127.0.0.1` or the
tailnet address of the host, then issue requests to the daemon. The browser
sends `Host: attacker.example`, which fails the allow-list and returns `403`
before any handler runs. This blocks DNS-rebinding attacks (`SEC-2`).

Origin checks complement the Host check (`SEC-3`):

- state-changing methods require `Content-Type: application/json` and, when
  `Origin` is present, `Origin`'s host must equal `Host`'s host;
- `GET` and `HEAD` requests to `/api` or `/api/*` also validate `Origin`
  when it is present, so another website cannot read API data through a
  cross-origin fetch even if a request reaches the origin;
- `Origin: null` and malformed `Origin` values fail closed;
- static `GET`/`HEAD` navigation outside `/api/*` ignores `Origin`.

### Why `*.ts.net` is accepted by default

Sangria is designed for zero-configuration tailnet installs. The installer
publishes the app with `tailscale serve` using the host's MagicDNS name,
which looks like `<host>.<tailnet>.ts.net`. The daemon does not query the
Tailscale control plane or lock itself to one MagicDNS name at startup
because:

- a user may rename the host or tailnet, and the MagicDNS suffix changes;
- `tailscale serve` can expose multiple aliases or ports (for example 443
  and a fallback 8443/10000) for the same daemon;
- the daemon may start before `tailscaled` is ready or while offline; local
  `http://127.0.0.1:7264` and `http://localhost:7264` still work without
  Tailscale, and a startup dependency on Tailscale would break local
  recovery;
- tailnet hostnames are owned by Tailscale and end in `.ts.net`, so an
  arbitrary internet domain cannot match the suffix.

The trade-off is that any `Host` ending in `.ts.net` is accepted, not only
this host's own MagicDNS name. A successful DNS-rebinding attack would need
to make a victim browser send a request with a `Host` ending in `.ts.net`
while resolving that name to the host's loopback address; the wildcard is
therefore weaker than an exact-name pin. Tightening the default to a single
MagicDNS name would require querying Tailscale at startup (or a new config
field) and would break renames, aliases, multi-port Serve setups and offline
startup. The current choice keeps the zero-config install working and leaves
hardening to `server.allowed_hosts` (for custom hostnames) and to Tailscale
ACLs (the real access-control boundary). Future issue `#18`
(`server.allowed_users` plus Tailscale identity headers) is intended to add
identity-based restriction rather than relying on the Host wildcard alone.

### How to harden a deployment

- Restrict the Sangria host and Serve port in Tailscale ACLs to the people
  and devices who should manage downloads.
- Use `server.allowed_hosts` for custom DNS names or non-`ts.net` aliases
  that front the daemon; entries are matched case-insensitively with the
  port ignored.
- Keep `tailscale serve` pointed at `http://127.0.0.1:7264` and do not use
  Tailscale Funnel.
- Keep the data directory mode `0700` and its files mode `0600` by letting
  Sangria create the directory (the installer and daemon do this) instead
  of copying state files from elsewhere.
- Set `push.enabled = false` if you do not want the pre-alpha outbound
  TLS/crypto path active.

## 4. SEC-1 .. SEC-12 Traceability Matrix

Each requirement lists implementation files, automated tests or verification
commands, and any residual risk or limitation. Test names are exact names in
the repository at this revision.

### SEC-1 — Loopback-only daemon and aria2 RPC

- **Implementation:** `daemon/main.blood` (`run_serve` binds `cfg.server_bind`,
  defaulting to `127.0.0.1` via `http.listen_on(http.LOOPBACK, port)`; opt-in
  `"0.0.0.0"` uses `http.ANY_ADDR` for container bridge networks where the
  host publishes `-p 127.0.0.1:7264:7264`); `daemon/aria2_supervisor.blood`
  (`render_aria2_config` emits `rpc-listen-all=false`, `rpc-listen-port=...`
  and `rpc-allow-origin-all=false`); `daemon/aria2_rpc.blood` calls
  `127.0.0.1:<rpc_port>`.
- **Tests:** `daemon/aria2_supervisor_tests.blood`
  `renders_aria2_conf_with_and_without_session_and_extra_options` asserts
  the complete generated aria2 config including loopback RPC flags;
  `scripts/e2e.sh` runs the real daemon and real `aria2c` over loopback.
- **Residual risk:** no automated test attempts a connection on a
  non-loopback interface; the loopback bind is delegated to the pinned
  `http.listen` helper (`LOOPBACK`) and to aria2's `rpc-listen-all=false`.
  Loopback binding does not authenticate local callers: any local account or
  process able to reach `127.0.0.1:7264` has full API access as the host
  user. Non-local network clients are excluded by the loopback bind and
  Tailscale ACLs.

### SEC-2 — Host allow-list / 403 on disallowed Host

- **Implementation:** `daemon/api_guard.blood` (`guard_normalize_host`,
  `is_host_allowed`, `check_request_guard`); `daemon/api_routes.blood`
  (`SangriaExchange.check_head`); `daemon/main.blood` passes
  `server.allowed_hosts`; `daemon/config.blood` parses the option.
- **Tests:** `daemon/api_guard_tests.blood`
  `host_guard_accepts_allowed_and_rejects_rebinding`,
  `orchestrator_adversarial_guard_and_static_checks`;
  `daemon/security_matrix_tests.blood`
  `security_matrix_host_allowlist_all_routes` (all 29 mounted routes with
  loopback Host, `.ts.net` Host, disallowed Host and missing Host; also
  cross-checks the compiled `Router.len` against the matrix count and that
  accepted requests do not get router-level unmatched 404/405 replies);
  `daemon/main_tests.blood`
  `sangria exchange wires all routes, guard, security headers, and static SPA`.
- **Residual risk:** wildcard `*.ts.net` trade-off documented in section 3
  above.

### SEC-3 — CSRF guard (Content-Type and Origin)

- **Implementation:** `daemon/api_guard.blood` (`guard_origin_host`,
  `guard_media_type_is_json`, `check_request_guard`): state-changing
  methods require JSON Content-Type; Origin host must equal Host on
  state-changing requests and on `GET`/`HEAD` `/api` + `/api/*` when Origin
  is present; `Origin: null`, malformed values, non-UTF-8 raw header values
  and duplicate `Origin` headers fail closed; path bytes are decoded with
  fallible `std.text.from_utf8_slice`.
- **Tests:** `daemon/api_guard_tests.blood`
  `csrf_guard_checks_content_type_and_origin`, `get_head_api_origin_guard`,
  `origin_guard_rejects_non_utf8_and_duplicate_headers`;
  `daemon/security_matrix_tests.blood`
  `security_matrix_origin_guard_all_api_routes` (all 27 API routes reject
  cross-origin and `Origin: null`, accept same-origin; every GET API route
  also rejects cross-origin `HEAD`),
  `security_matrix_content_type_required_on_mutations` (all 19 mutating
  routes reject missing and `text/plain` Content-Type).
- **Residual risk:** Origin is not a substitute for Tailscale ACLs; a
  non-browser local client can omit Origin and still acts as a trusted
  tailnet client. Origin host matching ignores port and scheme: another
  application on the same hostname at a different port (for example
  `http://box.tail1234.ts.net:8080` vs `https://box.tail1234.ts.net`) is
  treated as same-origin.

### SEC-4 — Link scheme validation

- **Implementation:** `daemon/links.blood` (`validate_link`,
  `parse_link_batch`; only `http`, `https`, `ftp`, `sftp` and valid
  `magnet:?` URIs); `daemon/probes.blood` calls `parse_link_batch` for every
  probe creation; `daemon/api_downloads.blood` `handle_downloads_create`
  accepts only a `probe_id` and starts from the already validated probe
  source, so clients cannot inject an unvalidated scheme.
- **Tests:** `daemon/links_tests.blood` `all_fixture_line_vectors_pass`
  (includes `file:`, `javascript:`, `data:` and unsupported schemes),
  `all_fixture_clipboard_vectors_pass`,
  `no_trap_fuzz_arbitrary_inputs`; `daemon/probes_tests.blood`
  `duplicate_detection_batch_rejections_cancel_take_and_30m_expiry`.
- **Residual risk:** `aria2c` itself follows HTTP redirects; a validated
  `https://` URL may redirect to another scheme or host, which is accepted
  as part of the trusted-host network fetch boundary (see section 1).

### SEC-5 — Folder API canonicalisation and safe mkdir

- **Implementation:** `daemon/fsbrowse.blood` (`is_valid_abs_path`,
  `is_valid_dir_name`, `canonicalize_existing_dir`, `fs_list_dir`,
  `fs_mkdir_single`); `daemon/locations.blood` (`Locations.resolve`,
  `fs_list`, `mkdir`); `daemon/api_locations.blood` handlers.
- **Tests:** `daemon/locations_tests.blood`
  `security_path_traversal_relative_and_nul_byte_rejected`,
  `fs_list_dirs_only_hidden_toggle_sorting_and_shortcuts`,
  `fs_mkdir_creates_single_dir_and_rejects_bad_names_and_existing`,
  `orchestrator_adversarial_fsbrowse_and_locations_security`;
  `daemon/api_locations_tests.blood`
  `api_fs_list_and_mkdir_including_percent_encoding_and_security`.
- **Residual risk:** paths are resolved with the host filesystem's real
  permissions; a trusted tailnet member can still browse readable host
  directories and create directories where the host user can write, as
  intended by the trust model.

### SEC-6 — Safe "delete files"

- **Implementation:** `daemon/engine_actions.blood`
  (`safe_delete_download_files` and `sec6_*` helpers); removal flow in
  `engine_remove` deletes only aria2-reported files strictly inside the
  download directory, the `.aria2` control file, and only empty
  subdirectories owned by a multi-file torrent, rejecting symlinks and
  `..` traversal.
- **Tests:** `daemon/engine_actions_tests.blood`
  `remove_keep_files_vs_delete_files_and_control_file`,
  `security_sec6_blocks_symlink_escape_and_outside_paths` (including real-OS
  symlinks),
  `orchestrator_adversarial_sec6_prefix_collision_orphan_control_and_symlink_dir`;
  `scripts/e2e.sh` smoke check removes a real downloaded file with
  `DELETE ...?delete_files=true` (AT-8).
- **Residual risk:** a malicious torrent that writes an unexpected symlink
  inside the download directory is blocked on deletion, but files already
  written by `aria2c` during the download are limited by `aria2c`'s own
  path handling and the chosen writable directory.

### SEC-7 — Private file and data directory modes

- **Implementation:** `daemon/paths.blood` `ensure_secure_data_dir`
  creates the data directory with `0o700`; `daemon/store.blood`
  `ensure_data_dir` uses `0o700` and `write_atomic_state` uses
  `open_mode_os(..., 0o600)` for all state files; `daemon/aria2_supervisor.blood`
  `write_aria2_conf` uses `0o600`; `daemon/push_vapid.blood` persists keys
  through `Store.save_vapid`.
- **Tests:** `daemon/aria2_supervisor_tests.blood`
  `startup_writes_0600_conf_rotates_secret_and_becomes_running` exercises
  the `0600` write path on `MemFs` (asserts file existence/content, not
  POSIX mode bits); `daemon/store_tests.blood` `roundtrip_all_four_files`,
  `sequential_and_repeated_saves_leave_no_tmp_files`;
  `daemon/push_vapid_tests.blood`
  `vapid_load_or_create_persists_and_reloads_on_memfs`;
  `scripts/test-installer.sh` AT-13 step 3 asserts the real data directory
  mode is `700`.
- **Residual risk:** `MemFs` unit tests cannot assert POSIX permission
  bits, so `0600` file creation relies on the explicit `open_mode_os(0o600)`
  calls; the container installer smoke test checks only the `0700`
  directory mode. `docs/manual-acceptance.md` MT-1 checks the data directory
  layout during manual acceptance. File modes protect files at rest, not
  the unauthenticated loopback API: any local account or process able to
  reach `127.0.0.1:7264` can read state through the API as the host user
  (see SEC-1 residual risk).

### SEC-8 — Secrets never logged or returned by the API

- **Implementation:** `daemon/aria2_rpc.blood` reads the secret from the
  shared mutex per call and `redact_message`/`rpc_error` strip it from
  RPC-level returned errors; `daemon/aria2_supervisor.blood` writes the
  secret only to the `0600` aria2 config and memory; `daemon/push_vapid.blood`,
  `daemon/push_ece.blood` and `daemon/push_sender.blood` never include VAPID
  private key or subscription keys in errors or API responses;
  `daemon/api_downloads.blood`/`daemon/api_locations.blood` return only
  public server info and public key.
- **Tests:** `daemon/aria2_rpc_tests.blood`
  `rpc_error_and_malformed_numbers_never_trap_and_never_leak_secret`
  (rotated secret too); `daemon/push_vapid_tests.blood`
  `vapid_load_rejects_corrupt_or_mismatched_keys` asserts no key material in
  errors; `daemon/push_sender_tests.blood`
  `push_subscribe_cap_50_idempotent_unsubscribe_and_disabled` and
  `daemon/api_locations_tests.blood` `api_push_endpoints_and_disabled_mode`
  exercise push endpoints and disabled mode without exposing secrets;
  `daemon/contract_tests.blood` `contract fixtures decode and re-encode
  losslessly` pins the API object shapes (`public_key` only).
- **Residual risk:** no test captures every daemon log line across all
  paths; protection is centralised in redaction, generic error constructors
  and response models that never carry private key material. Redaction
  covers RPC-level errors; per-job `errorMessage` values mapped by
  `map_aria2_error` are not passed through `redact_message`.

### SEC-9 — Security headers and no third-party web assets

- **Implementation:** `daemon/api_guard.blood` defines `SANGRIA_CSP` and
  `apply_security_headers` (`X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`,
  `Content-Security-Policy`); `daemon/api_routes.blood`
  `SangriaExchange.on_send` applies them to every response produced by the
  application exchange (JSON replies, static files, SSE heads and guard
  rejections that reach `on_send`); web app assets are bundled locally with
  no inline scripts or style attributes.
- **Tests:** `daemon/api_guard_tests.blood`
  `security_headers_present_on_all_responses`;
  `daemon/security_matrix_tests.blood` `security_matrix_security_headers`
  (200, 403, API 404, static 404 and `forbidden_origin`); web
  `web/tests/components.test.ts` `static security constraints (SEC-9)`
  (no inline style attributes; no inline script tags and local theme script
  ordering), `web/tests/detail.test.ts`
  `has zero inline style attributes and zero {@html} in owned Svelte files`,
  `web/tests/download_card.test.ts`
  `sets --progress only through CSSOM and has no inline style attributes`.
- **Residual risk:** CSP is enforced by the web app never emitting inline
  script/style/third-party asset URLs; the static tests cover the source
  tree, not a full browser network trace on every platform. Responses
  refused by the `http` server before `check_head`/`on_send` run are
  plain-text and do not carry the security headers: an invalid
  `Content-Length` or an HTTP/1.1 request with no `Host` returns `400`, and a
  chunked body over 256 KiB returns `413`.
- **Implementation/test note:** `web/tests/pwa.test.ts`
  `sw_never_intercepts_api_and_handles_cache_strategies` also confirms the
  service worker does not cache API responses.

### SEC-10 — 256 KiB body limit and no traps on malformed input

- **Implementation:** `daemon/api_guard.blood`
  `MAX_REQUEST_BODY_BYTES = 262_144`, fallible `Content-Length` parsing and
  `server_http_config` (`max_body`), plus fallible guard parsing;
  `daemon/api_downloads.blood` `api_parse_u64_id` and `api_decode_json`;
  `daemon/api_locations.blood` `parse_location_id`, `parse_fs_query` and
  `json_body`; `daemon/fsbrowse.blood` and `daemon/links.blood` fallible
  parsers and checked slicing.
- **Tests:** `daemon/api_guard_tests.blood` `body_limit_256kib_enforced`;
  `daemon/security_matrix_tests.blood`
  `security_matrix_oversized_body_413_all_routes` (all 29 routes);
  `daemon/links_tests.blood` `no_trap_fuzz_arbitrary_inputs`;
  `daemon/api_guard_tests.blood`
  `orchestrator_adversarial_guard_and_static_checks`.
- **Residual risk:** tests exercise representative malformed inputs and the
  link fuzz corpus rather than a formal proof over every byte sequence. The
  `http` server performs transport-level refusals before `check_head` runs:
  an invalid `Content-Length` returns plain-text `400` (no JSON envelope or
  security headers) and a chunked body over the 256 KiB cap returns
  plain-text `413`. The declared `Content-Length` check in the guard
  produces the JSON `413 body_too_large` envelope only for requests that
  reach `check_head`.

### SEC-11 — Installer sudo scope, HTTPS-only downloads and checksums

- **Implementation:** `install.sh` is POSIX `sh` with `set -eu` and a single
  `main "$@"`; `sudo` is used only in package installation through
  `run_printed`, and in the printed `loginctl enable-linger` and
  `tailscale serve`/`tailscale serve off` commands; `download_https` uses
  `curl --proto '=https' --proto-redir '=https'`; `sha256_of_file` verifies
  the archive and refuses a checksum mismatch; no command pipes to
  `sudo sh`.
- **Tests:** `./scripts/check.sh installer` runs `shellcheck` over
  `install.sh` and `scripts/*.sh` and runs `scripts/test-installer.sh`;
  `scripts/test-installer.sh` AT-13 container steps verify checksum mismatch
  refusal, fresh install, idempotent update, uninstall with/without purge
  and stubbed `tailscale` selective Serve removal, and check the data
  directory mode.
- **Residual risk:** the exact sudo call sites are enforced by shellcode
  structure and review (`docs/STATUS.md` T-63) rather than a dedicated
  static grep test.

### SEC-12 — README trust model and pre-alpha crypto caveat

- **Implementation:** `README.md` "Security model" section states in plain
  words that any tailnet member with access can make the host fetch a URL
  and write into directories the host user can write to, and that Blood's
  TLS/cryptography is pre-alpha, not independently audited and used only for
  outbound Web Push; links to `SECURITY.md` and this threat model. `SECURITY.md` states
  the disclosure process and trust boundary summary.
- **Tests:** documentation review recorded in `docs/STATUS.md` (T-67) and
  this traceability matrix; no automated test parses prose. Outbound push
  cryptography is covered separately by `daemon/push_ece_tests.blood`
  `rfc8291_appendix_a_exact_vector` and `daemon/push_vapid_tests.blood`
  `vapid_jwt_sign_verify_and_claims`, and its TLS and SSRF behaviour by
  `daemon/push_sender_tests.blood`
  `push_client_verifies_certificates_in_a_real_tls_handshake`,
  `push_client_config_refuses_cleartext_and_private_addresses` and
  `push_deliver_classifies_errors_and_never_retries_permanent_ones`.
- **Residual risk:** Blood's TLS and cryptography are pre-alpha and not
  independently audited; only outbound Web Push uses them. See "Web Push TLS
  and cryptography review" in section 1 for the review scope. Setting
  `push.enabled = false` avoids that path. Inbound TLS is terminated by
  Tailscale and file transfers are handled by `aria2c`.

## 5. Future Hardening (`#18` and beyond)

- **Identity-aware access control:** issue `#18` plans `server.allowed_users`
  and Tailscale identity headers so deployments can restrict access beyond
  the current "any tailnet member with ACL access" boundary.
- **Narrower Host allow-list:** once identity is available, an optional
  strict mode that accepts only the host's own MagicDNS name and explicit
  `server.allowed_hosts` entries could be added without breaking
  zero-config installs by default.
- **Expanded log-leak regression tests:** add log-capture tests around all
  startup and error paths to complement the current redaction tests.
