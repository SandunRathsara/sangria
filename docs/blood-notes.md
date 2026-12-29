# Sangria — Blood Notes & Verified Patterns

Maintained from Phase 0 spikes and throughout implementation. Workers may append entries under `## Known issues` (symptom, cause, fix) or spike findings where assigned.

## Verified Patterns

*(Populated in T-06 from Phase 0 spikes T-01…T-05.)*

## Spike Findings

*(T-05 magnet flow findings and T-04 push notes go here.)*

### T-05 — Magnet flow (aria2 1.37.0, verified 2026-12-29)

Tested with the official Ubuntu 24.04.5.1 desktop magnet and
`follow-torrent=false` per §9.1; full transcript in `spikes/magnet/findings.md`.

- **`follow-torrent=false` still follows magnet metadata.** Metadata job M
  (`pause-metadata=true`) goes active -> complete; complete has
  `followedBy` -> real job R, which is `paused` with `bittorrent.info.name`
  and `getFiles` entries. No payload files are in the probe dir.
- **`changeOption(R,{"dir":dir_b})` is not effective.** Returns `"OK"` and
  `tellStatus.dir` changes, but `getFiles[].path` stays in `dir_a`; after
  `unpause` aria2 writes into `dir_a`, not `dir_b`. Use Fallback B:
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

## Known issues

- **`BLOOD_DB` inside checkout refused (T-00):** Setting `BLOOD_DB=$PWD/.blood-db` fails with `cache directory ... is inside checkout`. Blood `0.0.26` already isolates stores per checkout path under `~/.cache/blood/v1/ws/`, verified with concurrent divergent builds. Leave `BLOOD_DB` unset.
- **`blood lint` rejects silent/empty catches (T-00):** `catch { _ => ... }` triggers `lint[silent_catch]` and `catch { _ => () }` triggers `lint[empty_catch_swallow]`. Name the expected error types explicitly (e.g. `std.Malformed { .. } => ...`) or log/handle errors explicitly.
- **Multi-error `catch` arms (T-00):** A catch-all arm covering multiple error types cannot inspect/print the bound variable (`err => ...`); split into per-error-type arms or ignore the error.
- **Untyped integer literals (T-00):** Blood rejects bare numeric literals without type context (e.g. `1 + 1 == 2`). Annotate the binding or suffix the literal (`1u64`, `200u16`, `0u8`).
- **Lint findings fail the gate (T-04):** `blood lint` exits non-zero on `lint[unwired_export]` when a public helper is only called by tests, and on `lint[unmarked_copy]` for a plain value struct without `@derive(Copy)`. Cause: the lint gate treats warnings as failures. Fix: keep test-only helpers `priv` (sibling `*_tests.blood` still calls them bare) and derive `Copy` on small value-only structs.
