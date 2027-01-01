# WP-SEC — Security Documentation, Origin Guard and Route Matrix

## STATUS

done (Strike 1 review findings addressed)

## COMMIT

4262c12 (Strike 1 fixes; initial implementation was 114eb5e)

## FILES CHANGED

- `SECURITY.md`
- `docs/threat-model.md`
- `README.md`
- `docs/api-contract.md`
- `daemon/api_guard.blood`
- `daemon/api_guard_tests.blood`
- `daemon/security_matrix_tests.blood`
- `reports/WP-SEC.md`

## ACCEPTANCE OUTPUT

```
==> [check] daemon
ok: check
ok: 0 lint findings
ok listed=0 picked=110 executed=94 passed=110 failed=0 skipped=0 refused=0 cached=16
ok: built sangria.main -> sangria
==> [check] daemon OK
```

## DEVIATIONS FROM THE BRIEF

- Path UTF-8 decode fallback in `check_request_guard` uses `"/"` instead of
  `""` because `blood lint` rejects an empty-string catch fallback with
  `lint[empty_catch_swallow]`; behaviour for valid paths is unchanged.
- Strike 1 fixes:
  - B1: documented that the unauthenticated loopback API (`127.0.0.1:7264`)
    grants full API access as the host user to any local account/process
    able to reach it, including in `SECURITY.md`, the local-process and
    state-file sections of `docs/threat-model.md`, and SEC-1/SEC-7 residual
    risk notes. Corrected "ACLs are the only access-control boundary" to
    cover remote network clients only.
  - S1: `security_matrix_tests.blood` now cross-checks the matrix route
    count against `http.compile_exchange()` / `http.Router.len` (29) and
    rejects router-level unmatched 404/405 replies while still allowing
    handler-level JSON 404s such as `download_not_found`.
  - S2: `guard_origin_invalid` scans raw header bytes for every `Origin`
    line, fails closed on non-UTF-8 or malformed values, and rejects
    duplicate `Origin` headers. Added unit tests
    `origin_guard_rejects_non_utf8_and_duplicate_headers`.
  - S3: matrix adds cross-origin `HEAD` rejection (and same-origin pass)
    for every GET `/api/*` route.
  - S4: documented `http` transport-level plain-text refusals (invalid
    `Content-Length` 400, missing `Host` 400, chunked body over 256 KiB 413)
    in `docs/api-contract.md` §5 and SEC-9/SEC-10 residual limitations.
  - S5: narrowed aria2 redaction claim to RPC-level errors; noted per-job
    `errorMessage` through `map_aria2_error` is not passed through
    `redact_message`.
  - N1: noted Origin host matching ignores port and scheme.
  - N2: clarified `startup_writes_0600_conf_rotates_secret_and_becomes_running`
    exercises the 0600 write path on MemFs without asserting POSIX mode bits.
  - N3: left repeated test-harness setup in place (optional dedupe skipped to
    keep the strike diff focused).

## QUESTIONS

None.

## NOTES ADDED TO blood-notes.md

None.
