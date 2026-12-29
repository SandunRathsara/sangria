# Sangria — Blood Notes & Verified Patterns

Every snippet below is copied from compiling, tested code in `spikes/` on Blood `0.0.26`.
Workers may append new entries under `## Known issues` (symptom, cause, fix).

---

## Verified Patterns

### 1. Route + JSON (path param & request body)

Source: `spikes/server/main.blood`.
Functions: `http.RouterBuilder.add`, `http.unmatched_response`, `http.Request.param`,
`http.Request.body_bytes`, `std.text.from_utf8_slice`, `std.json.decode`, `http.Response.json`.

```blood
fn routes(mut b: http.RouterBuilder) fails { http.RouteConflict } {
    b.add(http.Method.Post, "/api/items/{id}", ROUTE_POST_ITEM)?
}

// Inside Exchange.handle:
if http.unmatched_response(req) is .Some(resp) {
    return http.Outcome.Reply(resp)
}
if req.route_id == ROUTE_POST_ITEM {
    let id: str = req.param(0u64) ?? ""
    let raw_body: str = std.text.from_utf8_slice(req.body_bytes()) catch {
        std.Malformed { .. } => {
            return http.Outcome.Reply(error_response(400u16, "bad_json", "Bad UTF-8."))
        },
    }
    let parsed: ItemBody = std.json.decode<ItemBody>(raw_body) catch {
        std.json.Bad { .. } => {
            return http.Outcome.Reply(error_response(400u16, "bad_json", "Bad JSON."))
        },
    }
    return http.Outcome.Reply(http.Response.json(201u16, ItemReply { id, title: parsed.title, counter }))
}
```

### 2. Server-Sent Events (snapshot to caller + broadcast + cleanup)

Source: `spikes/server/main.blood`.
Functions: `http.SseHub.Memory`, `http.SseHubConfig`, `http.SseHub.subscribe`,
`http.SseHub.push_to`, `http.SseHub.publish`, `http.SseHub.unsubscribe_all`,
`http.SseFrame`, `http.SseConfig`, `http.Outcome.Sse`.

```blood
// Inside Exchange.handle for GET /api/events:
let _ = http.SseHub.subscribe(meta.conn_id, SSE_TOPIC)
let _ = http.SseHub.push_to(
    meta.conn_id,
    http.SseFrame { event: "state", id: "", data: snap_json },
)
return http.Outcome.Sse {
    head: http.ResponseHead { status: 200u16, headers: http.ClientHeaders.new() },
    config: http.SseConfig { heartbeat_ms: 15_000u64 },
}

// Inside Exchange.on_close:
fn on_close(meta: http.RequestMeta, _reason: http.StreamCloseReason) {
    http.SseHub.unsubscribe_all(meta.conn_id)
}
```

### 3. Periodic Tick + Clean SIGTERM Shutdown

Source: `spikes/server/main.blood`.
Functions: `http.Ticker`, `http.TickAction`, `http.ServeOptions`, `http.serve_exchange_on`,
`std.sys.Signals.open`, `std.sys.Signals.try_recv`, `std.sys.Signals.close`.

```blood
pub layer SpikeTicker(
    state: std.sync.Shared<std.sync.Mutex<ServerState>>,
    signals: std.sys.SignalWatcher,
): http.Ticker needs { http.SseHub, std.sys.Signals } {
    fn on_tick(now_ms: u64) -> http.TickAction {
        let sig: Option<std.sys.Signal> = std.sys.Signals.try_recv(signals) catch {
            std.sys.IoError { .. } => .None,
        }
        if sig is .Some(_) {
            return http.TickAction.Stop
        }
        // Check elapsed ms to run 1 s work while polling signals every 200 ms.
        let publish_val: Option<u64> = std.sync.Shared.with_mutex<ServerState, Option<u64>>(
            state,
            |mut st: ServerState| {
                if st.last_tick_ms == 0u64 || now_ms >= st.last_tick_ms + 1000u64 {
                    st.last_tick_ms = now_ms
                    st.counter = st.counter + 1u64
                    .Some(st.counter)
                } else {
                    .None
                }
            },
        )
        if publish_val is .Some(n) {
            let payload: str = std.json.encode(TickPayload { counter: n, kind: "tick" })
            let _ = http.SseHub.publish(SSE_TOPIC, http.SseFrame { event: "tick", id: "", data: payload })
        }
        http.TickAction.Continue
    }
}
```

Wiring in `main` (note `WorkerLane.None` and `PipeLane.None` must be provided):

```blood
let opts: http.ServeOptions = http.ServeOptions { tick_ms: .Some(200u64), drain_ms: 1000u64 }
provide { http.SseHub.Memory(http.SseHubConfig {}) } {
    provide { http.WorkerLane.None, http.PipeLane.None } {
        provide { SpikeExchange(web_dir, state) } {
            provide { SpikeTicker(state_for_ticker, signals) } {
                http.serve_exchange_on(listener, opts)?
            }
        }
    }
}
```

### 4. Static Files + SPA Fallback + Cache Headers

Source: `spikes/server/main.blood`.
Functions: `std.path.OsPath.from_str`, `http.serve_file`, `http.FileOptions`, `http.Request.path`.

```blood
let root: std.path.OsPath = std.path.OsPath.from_str(web_dir)
let cache: str = if raw_path.starts_with("/assets/") {
    "public, max-age=31536000, immutable"
} else {
    "no-cache"
}
let opts: http.FileOptions = http.FileOptions {
    index: .Some("index.html"),
    cache_control: .Some(cache),
}
let resp: http.Response = http.serve_file(root, raw_path, req, opts)
if resp.status == 404u16 && !raw_path.starts_with("/api/") {
    let fallback_opts: http.FileOptions = http.FileOptions {
        index: .Some("index.html"),
        cache_control: .Some("no-cache"),
    }
    http.Outcome.Reply(http.serve_file(root, "/index.html", req, fallback_opts))
} else {
    http.Outcome.Reply(resp)
}
```

### 5. Pre-Body Guard (`check_head`) + Security Headers (`on_send`)

Source: `spikes/server/main.blood`.
Functions: `http.Exchange.check_head`, `http.ExchangeHeadVerdict`, `http.Request.header`,
`http.Exchange.on_send`, `http.ClientHeaders.set`.

```blood
fn check_head(_meta: http.RequestMeta, req: http.Request) -> http.ExchangeHeadVerdict {
    match req.header("host") {
        .Some(h) => {
            if host_allowed(h) { http.ExchangeHeadVerdict.Proceed }
            else { http.ExchangeHeadVerdict.Reply(error_response(403u16, "forbidden_host", "Host not allowed.")) }
        },
        .None => http.ExchangeHeadVerdict.Reply(error_response(403u16, "forbidden_host", "Missing Host header.")),
    }
}

fn on_send(_meta: http.RequestMeta, mut head: http.ResponseHead) {
    head.headers.set("X-Content-Type-Options", "nosniff") catch {
        err => std.sys.Stdio.eprintln("header error: $err"),
    }
    head.headers.set("Referrer-Policy", "no-referrer") catch {
        err => std.sys.Stdio.eprintln("header error: $err"),
    }
}
```

### 6. Outbound HTTP Client Call (Loopback Cleartext & HTTPS)

Source: `spikes/aria2/main.blood`.
Functions: `http.ClientFetch`, `http.ClientFetchConfig`, `http.DnsLookup`, `http.Call.FromClient`,
`http.Call.execute`, `http.ClientRequest.post`, `.with_header`, `.with_json_body`, `.with_timeout`,
`http.ClientResponse.text`.

```blood
let fetch_cfg: http.ClientFetchConfig = http.ClientFetchConfig {
    allow_http: true,
    allow_private_ips: true,
}
provide { http.DnsLookup, http.ClientFetch(fetch_cfg), http.Call.FromClient } {
    let base: http.ClientRequest = http.ClientRequest.post("http://127.0.0.1:$port/jsonrpc")
    let req: http.ClientRequest = base
        .with_header("Content-Type", "application/json")?
        .with_json_body(body)
        .with_timeout(http.ClientTimeout {
            connect_ms: 500u64, headers_ms: 2_000u64, idle_ms: 2_000u64, total_ms: 3_000u64,
        })
    let resp: http.ClientResponse = http.Call.execute(req)?
    let text: str = resp.text()?
}
```

### 7. Offline Unit Tests (`http.Client.Stub` & `http.TestServer`)

Source: `spikes/aria2/main_tests.blood` and `spikes/server/main_tests.blood`.
Functions: `http.Client.Stub`, `http.ClientStubConfig.empty`, `http.ClientStubCtrl.on_post`,
`http.ClientStubCtrl.on_get`, `http.ClientStubCtrl.clear_routes`, `http.ClientStubCtrl.requests`,
`http.TestServer.new`, `http.TestServer.call`, `http.TestReq.get`, `http.TestReq.post`,
`.host`, `.json`, `http.TestRes.json`, `http.TestRes.header`.

```blood
// Stubbed outbound client:
let stub_cfg: http.ClientStubConfig = http.ClientStubConfig.empty()
provide { http.Client.Stub(move stub_cfg), http.Call.FromClient } {
    http.ClientStubCtrl.on_post("/jsonrpc", 200u16, "{\"jsonrpc\":\"2.0\",\"id\":1,\"result\":\"OK\"}")
    // call code needing http.Call ...
}

// In-memory Exchange test:
provide { http.SseHub.None, std.sys.Stdio.Null } {
    provide { SpikeExchange("/web", state) } {
        let srv: http.TestServer = http.TestServer.new()?
        let res: http.TestRes = srv.call(http.TestReq.get("/api/items/42").host("localhost"))
        assert res.status == 200u16
    }
}
```

### 8. Spawn Child Process + Wait / Kill

Source: `spikes/aria2/main.blood`.
Functions: `std.sys.command`, `std.sys.arg`, `std.sys.SpawnOptions`, `std.sys.spawn_io`,
`std.sys.Process.pid`, `std.sys.Process.kill`, `std.sys.SIGKILL`, `std.sys.IoChild.pid`,
`std.sys.IoChild.wait_within`, `std.sys.IoChild.abort`.

```blood
let cmd: std.sys.Command = std.sys.command("aria2c")
std.sys.arg(mut cmd, "--conf-path=$conf_path")
let daemon_pid: u64 = std.sys.Process.pid().to_u64()
std.sys.arg(mut cmd, "--stop-with-process=$daemon_pid")
let opts: std.sys.SpawnOptions = std.sys.SpawnOptions {
    stdin: std.sys.StdinMode.Null,
    stdout: std.sys.Stream.Null,
    stderr: std.sys.Stream.Null,
    own_group: true,
    reset_sigpipe: false,
    detached: false,
}
let child: std.sys.IoChild = std.sys.spawn_io(cmd, opts)?

// Kill stuck child and reap:
let pid: u32 = child.pid()
if pid != 0u32 {
    let _ = try std.sys.Process.kill(pid.to_u64(), std.sys.SIGKILL)
}
let exit: Option<std.sys.Exit> = child.wait_within(grace_ns) catch {
    std.sys.IoError { .. } => .None,
}
child.abort()
```

### 9. Background Job Lane (`PoolTasks` + `Channel`/`Sink` + `Shared<Mutex<T>>`)

Source: `spikes/background/main.blood`.
Functions: `std.tasks.PoolTasks`, `scope`, `fork`, `std.tasks.Task.join_ok`,
`std.sync.Channel.new`, `std.sync.Channel.sink`, `std.sync.Channel.recv`, `std.sync.Channel.close`,
`std.sync.Channel.release`, `std.sync.Sink.try_send`, `std.sync.Sink.release`,
`std.sync.Shared.new_mutex`, `std.sync.Shared.share`, `std.sync.Shared.with_mutex`,
`std.sync.Shared.release_mutex`.

```blood
let state: std.sync.Shared<std.sync.Mutex<AppState>> =
    std.sync.Shared.new_mutex<AppState>(AppState { next_id: 1u64, jobs: Vec.new<JobRecord>() })
let state_for_worker = state.share()
defer state.release_mutex()
defer state_for_worker.release_mutex()

let queue: std.sync.Channel<QueuedJob> = std.sync.Channel.new<QueuedJob>(256u64)
defer std.sync.Channel.release(move queue)
let sink: std.sync.Sink<QueuedJob> = queue.sink()

provide { std.tasks.PoolTasks, http.DnsLookup, http.ClientFetch(client_cfg) } {
    scope {
        let worker: std.tasks.Task<(), std.tasks.NoError> = fork {
            run_worker(queue, state_for_worker)
        }
        // Serve HTTP on main thread using `move sink` and `state` ...
        queue.close()
        let _ = worker.join_ok()
    }
}
```

### 10. Atomic Mode-0600 File Write

Source: `spikes/server/main_tests.blood` and `spikes/aria2/main.blood`.
Functions: `std.sys.Fs.create_dir_mode`, `std.sys.Fs.open_mode_os`, `std.sys.OpenHow.ReadWriteCreateNew`,
`std.sys.Fs.write_all`, `std.sys.Fs.sync`, `std.os.SyncMode.Ordered`, `std.sys.Fs.close`,
`std.sys.Fs.rename`, `std.sys.Fs.remove`.

```blood
priv fn write_file_atomic_0600(path: str, content: [u8]) needs { std.sys.Fs } fails { std.sys.IoError } {
    let tmp: str = "$path.tmp"
    let fd: std.os.Fd = std.sys.Fs.open_mode_os(
        std.path.OsPath.from_str(tmp),
        std.sys.OpenHow.ReadWriteCreateNew,
        0o600u32,
    )?
    let write_res: Result<(), std.sys.IoError> = try {
        std.sys.Fs.write_all(fd, content)?
        std.sys.Fs.sync(fd, std.os.SyncMode.Ordered)?
    }
    std.sys.Fs.close(move fd)?
    match write_res {
        .Ok(()) => (),
        .Err(err) => {
            let rm_res: Result<(), std.sys.IoError> = try std.sys.Fs.remove(tmp)
            match rm_res {
                .Ok(()) => (),
                .Err(_) => (),
            }
            fail err
        },
    }
    std.sys.Fs.rename(tmp, path)?
}
```

### 11. `std.sys.MemFs` Unit Test

Source: `spikes/server/main_tests.blood`.
Functions: `std.sys.MemFs`, `std.sys.Fs.create_dir_mode`, `std.sys.Fs.make_dir_all`,
`std.sys.write_text`, `std.sys.Fs.read_text`.

```blood
test "atomic 0600 file write and json option roundtrip on MemFs" {
    provide { std.sys.MemFs } {
        std.sys.Fs.create_dir_mode("/data", 0o700u32)?
        let bytes: Vec<u8> = std.bytes.of_str(encoded)
        write_file_atomic_0600("/data/state.json", bytes.view_of())?
        let raw: str = std.sys.Fs.read_text("/data/state.json")?
        let decoded: OptionalRecord = std.json.decode<OptionalRecord>(raw)?
        assert decoded == rec
    }
}
```

### 12. `@derive(std.Json)` with Optional/Nullable Fields & Field Renaming

Source: `spikes/server/main_tests.blood` and `spikes/aria2/main.blood`.
Notes: `Option<T>` encodes `.None` as JSON `null` (never omitted unless `@std.Json(omit_empty)` is used),
matching `docs/api-contract.md` §1. Use `@std.Json(rename: "camelCase")` for aria2 JSON-RPC fields.

```blood
@derive(std.Json, std.Eq)
priv struct OptionalRecord {
    pub schema: u64 = 1u64,
    pub name: str,
    pub total_bytes: Option<u64>,
    pub note: Option<str>,
}

@derive(std.Json)
pub struct TellStatusResult {
    pub gid: str = "",
    pub status: str = "",
    @std.Json(rename: "totalLength")
    pub total_length: str = "",
}
```

### 13. Fallible Parsing (Zero Traps on External Input)

Source: `spikes/aria2/main.blood` and `spikes/server/main.blood`.
Functions: `std.num.parse_u64`, `Vec.get_view`, `Vec.get_cloned`, `str.is_char_boundary`,
`std.text.from_utf8_slice`, `std.text.ascii_lower_str`.

```blood
pub fn parse_total_length(raw: str) -> u64 fails { SpikeError } {
    let trimmed: str = raw.trim()
    if trimmed.is_empty() {
        fail SpikeError.BadNumber { raw: raw.clone() }
    }
    std.num.parse_u64(trimmed) catch {
        std.Malformed { .. } => fail SpikeError.BadNumber { raw: raw.clone() },
        std.Overflow { .. } => fail SpikeError.BadNumber { raw: raw.clone() },
    }
}

// Safe string slice at a searched index:
let host_only: str = try {
    let n: u64 = trimmed.find(":")?
    if trimmed.is_char_boundary(n) { trimmed[0u64..n].clone() } else { return false }
} catch {
    std.NotFound { .. } => trimmed.clone(),
}
```

### 14. Web Push Cryptography (RFC 8291 + ES256 VAPID)

Source: `spikes/push/main.blood` (verified byte-for-byte against RFC 8291 Appendix A).
Functions: `tls.p256_scalar_valid`, `tls.p256_public`, `tls.p256_shared`, `tls.ecdsa_p256_sign`
(returns ASN.1 DER — convert to raw 64-byte `r||s` for JWT), `tls.ecdsa_verify` (expects DER),
`std.crypto.sha256`, `std.crypto.hkdf_sha256_extract`, `std.crypto.hkdf_sha256_expand`,
`std.crypto.aes_gcm_seal`, `std.enc.base64_str(..., std.enc.Base64.UrlNoPad)`,
`std.enc.base64_decode_vec(..., std.enc.Base64.UrlNoPad)`.

---

## Spike Findings

### T-04 — Web Push cryptography (verified 2026-12-29)

- **Gate R-3: GO.** `spikes/push/` reproduced RFC 8291 Appendix A byte-for-byte across every
  intermediate (`as_public`, `ecdh_secret`, `PRK_key`, `IKM`, `PRK`, `CEK`, `NONCE`) and the
  final 144-byte `aes128gcm` output (86-byte header + 41-byte plaintext + 0x02 + 16-byte tag).
- `tls.ecdsa_p256_sign` returns strict ASN.1 DER; `der_to_raw_p256` converts to RFC 7515/8292
  64-byte `r||s`, and `raw_to_der_p256` converts back for `tls.ecdsa_verify`.

### T-05 — Magnet flow (aria2 1.37.0, verified 2026-12-29)

Tested with the official Ubuntu 24.04.5.1 desktop magnet and
`follow-torrent=false` per §9.1; full transcript in `spikes/magnet/findings.md`.

- **`follow-torrent=false` still follows magnet metadata.** Metadata job M
  (`pause-metadata=true`) goes active -> complete; complete has
  `followedBy` -> real job R, which is `paused` with `bittorrent.info.name`
  and `getFiles` entries. No payload files are in the probe dir.
- **`changeOption(R,{"dir":dir_b})` is not effective.** Returns `"OK"` and
  `tellStatus.dir` changes, but `getFiles[].path` stays in `dir_a`; after
  `unpause` aria2 writes into `dir_a`, not `dir_b`. Use Fallback B (R-4):
  `forceRemove(R)` + `removeDownloadResult(R)` + `addUri([magnet],{"dir":dir_b})`.
  Its M2 follows to R2 with all paths/files in `dir_b`; `dir_a` stays empty.
- **Paused `totalLength` is `"0"`.** `tellStatus(R).totalLength` is `"0"`
  while paused even though `getFiles(R)[0].length` is `"6250332160"`; after
  unpause `totalLength` becomes `"6250332160"`. Probe `total_bytes` from the
  sum of `getFiles` lengths.
- **RPC shape:** `["token:...",["magnet:..."],{"dir":"..."}]` (token,
  URI array, options).

Compact real snippets (token redacted, ids/paths shortened):

```json
addUri req:  {"method":"aria2.addUri","params":["token:REDACTED",
  ["magnet:?xt=urn:btih:<hash>&dn=<name>&tr=<tracker>"],
  {"pause-metadata":"true","dir":"<dir_a>"}]}
addUri resp: {"result":"<M>"}
M active:    {"status":"active","connections":"1",
  "bittorrent":{"announceList":[["https://torrent.ubuntu.com/announce"]]},
  "files":[{"path":"[METADATA]ubuntu-24.04.5.1-desktop-amd64.iso",
  "length":"0"}]}
M complete:  {"status":"complete","connections":"0",
  "files":[{"path":"[METADATA]ubuntu-24.04.5.1-desktop-amd64.iso",
  "length":"476983"}],"followedBy":["<R>"]}
R paused:    {"status":"paused","dir":"<dir_a>","totalLength":"0",
  "bittorrent":{"info":{"name":"ubuntu-24.04.5.1-desktop-amd64.iso"}},
  "following":"<M>"}
getFiles(R): [{"length":"6250332160","path":"<dir_a>/ubuntu-...iso"}]
changeOption req:  ["<R>",{"dir":"<dir_b>"}]
changeOption resp: {"result":"OK"}
tellStatus(R) after: {"status":"paused","dir":"<dir_b>"}
getFiles(R) after:   [{"path":"<dir_a>/ubuntu-...iso"}]
unpause resp:        {"result":"<R>"}
R active +3s:        {"status":"active","dir":"<dir_b>",
  "files":[{"path":"<dir_a>/ubuntu-...iso"}],"totalLength":"6250332160"}
disk after unpause:  dir_a has iso + iso.aria2; dir_b empty
fallback forceRemove:         {"result":"<R>"}
fallback removeDownloadResult:{"result":"OK"}
fallback addUri resp:         {"result":"<M2>"}
M2 complete: {"status":"complete","followedBy":["<R2>"]}
R2 active +3s: {"status":"active","dir":"<dir_b>",
  "files":[{"path":"<dir_b>/ubuntu-...iso"}]}
disk after fallback: dir_a empty; dir_b has iso + iso.aria2
```

---

## Known issues

- **`BLOOD_DB` inside checkout refused (T-00):** Setting `BLOOD_DB=$PWD/.blood-db` fails with `cache directory ... is inside checkout`. Blood `0.0.26` already isolates stores per checkout path under `~/.cache/blood/v1/ws/`, verified with concurrent divergent builds. Leave `BLOOD_DB` unset.
- **`blood lint` rejects silent/empty catches (T-00):** `catch { _ => ... }` triggers `lint[silent_catch]` and `catch { _ => () }` triggers `lint[empty_catch_swallow]`. Name the expected error types explicitly (e.g. `std.Malformed { .. } => ...`) or log/handle errors explicitly.
- **Multi-error `catch` arms (T-00):** A catch-all arm covering multiple error types cannot inspect/print the bound variable (`err => ...`); split into per-error-type arms or ignore the error.
- **Untyped integer literals (T-00):** Blood rejects bare numeric literals without type context (e.g. `1 + 1 == 2`). Annotate the binding or suffix the literal (`1u64`, `200u16`, `0u8`).
- **Lint findings fail the gate (T-04, T-07):** `blood lint` exits non-zero on `lint[unwired_export]` when a public helper is only called by tests, and on `lint[unmarked_copy]` for a plain value struct without `@derive(Copy)`. `daemon/blood-lint.json` temporarily sets `{"allow": ["unwired_export"]}` during Phase 1 (before T-29 wires all modules into `main.blood`, when it will be re-enabled); still keep test-only helpers `priv` and derive `Copy` on value-only structs.
- **`http.serve_exchange_on` requires `WorkerLane` and `PipeLane` (T-01):** Even when not using worker/pipe outcomes, provide `http.WorkerLane.None, http.PipeLane.None` around `serve_exchange_on`.
- **Reading `Shared<Mutex<T>>` (T-01):** Use `std.sync.Shared.with_mutex<T, R>(s, |mut st: T| { ... })` (two explicit type arguments), not `s.with<R>`.
- **Service calls inside a `Shared.with_mutex` closure in a layer operation (T-15):**
  Blood `0.0.26` rejects the layer with `unsupported construct: unsigned_dep`
  when a layer operation's `with_mutex` closure calls another service directly
  (e.g. `Aria2.version()`, `Aria2Proc.kill()`). Cause: the closure does not
  inherit the enclosing layer's `needs` services. Fix: wrap each call in a
  top-level `priv fn ... needs { Service }` helper and call that helper from the closure.
