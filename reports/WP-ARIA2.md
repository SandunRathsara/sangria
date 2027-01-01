# WP-ARIA2 — Issue #5, round 2

## STATUS

done

## COMMIT

- Round 2 fixes and regression tests — `234a6abfa2e11fbadccbee81d0f1aa2c9135220c`
- Starting report — `9edb49f289193ce80497256b19f520998c9dd254`
- Round 1 fixes — `570e8c81881648832dba1724106c00ee4ed09fb7`
- Initial implementation — `da88860e02ede5107aa7878b55ddf8adf204ea93`

## FILES CHANGED

Round 2 on `v0.3.0/wp-aria2` changed these files.

- `daemon/config.blood` and `daemon/config_tests.blood` reject `dns-timeout`
  and report one-based indexes and escaped keys without echoing values.
- `daemon/aria2_supervisor.blood` and `daemon/aria2_supervisor_tests.blood`
  scan only while a child handle exists, flush a partial line once on exit,
  omit URI lines and strip ANSI CSI sequences. The supervisor tracks raw byte
  offsets across ticks, resets on spawn or truncation and retries incomplete
  lines on the next read.
- `daemon/doctor.blood` uses a private staging file for the option probe.
  The process stub in `daemon/config_tests.blood` checks argv, file contents
  and cleanup after success and launch failure.
- `daemon/aria2_rpc_tests.blood` verifies that five stale object responses
  after the initial multicall produce the expected option error.
- `docs/api-contract.md` documents error labels and the rendered order of
  overridable defaults, extra options and managed directives.
- `reports/WP-ARIA2.md` records this verification.

## ACCEPTANCE OUTPUT

`./scripts/check.sh daemon` exited 0 in a Linux arm64 container on wolfden
using the pinned Blood release, Clang 16 and an unprivileged account.
The complete gate output fits within 30 lines.

```text
==> [check] daemon
ok: check
ok: 0 lint findings
ok listed=0 picked=121 executed=121 passed=121 failed=0 skipped=0 refused=0
/usr/bin/ld: warning: -z pack-relative-relocs ignored
ok: built sangria.main -> sangria
==> [check] daemon OK
```

The three focused suites on macOS and the real aria2c probe produced the
following output. The probe extracted every allowlisted key from the source,
wrote one option at a time to a temporary config and compared stdout, stderr
and exit status with an empty config. No download URL was supplied.

```text
ok listed=0 picked=36 executed=31 passed=36 failed=0 skipped=0 refused=0 cached=5
aria2c 1.37.0 --conf-path: 84/84 matched empty-config output and exit status. Negative control dns-timeout=5 warned.
```

Real `./daemon/sangria doctor` on wolfden with sample credentials and a
temporary data directory produced the following output.

```text
OK aria2c: version 1.37.0 (/opt/homebrew/bin/aria2c)
OK aria2_options: extra options accepted by aria2c
OK aria2_log: no aria2 log yet
OK data_dir: /var/folders/gb/j8pkyq8j0rd50dzkps44xgh40000gn/T/tmp7esltyvj/data is writable
OK default_dir: /var/folders/gb/j8pkyq8j0rd50dzkps44xgh40000gn/T/tmp7esltyvj is writable
OK port: 127.0.0.1:7264 is free
OK tailscale: installed and logged in
FAIL tailscale_serve: no tailscale serve entry pointing to 127.0.0.1:7264
```

A temporary wrapper inspected argv and permissions before executing real
aria2c. It confirmed a single `--conf-path` argument, mode 0600 and cleanup
for both `max-tries=3` (accepted) and `max-tries=invalid` (parse error).
A separate run with real aria2c and a Tailscale CLI fixture exited 0.

## DEVIATIONS FROM THE BRIEF

- The native macOS gate passed check and lint but failed three existing
  filesystem assertions. All three also failed on the untouched starting
  commit at `locations_tests.blood:512` and `engine_actions_tests.blood:1008`
  and `:1044`. The tests use literal `/tmp` paths, which resolve under
  `/private/tmp` on macOS. The native build passed separately. The full
  Linux gate ran unchanged, without skipping any tests.
- The live doctor command exited 1 solely because Tailscale Serve has no
  mapping for port 7264. Host settings were left unchanged.

## QUESTIONS

None.

## NOTES ADDED TO blood-notes.md

None.
