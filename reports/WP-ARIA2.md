# WP-ARIA2 — aria2 configuration, stderr warnings, and RPC option verification

## STATUS

done

## COMMIT

570e8c81881648832dba1724106c00ee4ed09fb7

## FILES CHANGED

- `README.md`
- `daemon/aria2_rpc.blood`
- `daemon/aria2_rpc_tests.blood`
- `daemon/aria2_supervisor.blood`
- `daemon/aria2_supervisor_tests.blood`
- `daemon/config.blood`
- `daemon/config_tests.blood`
- `daemon/doctor.blood`
- `docs/api-contract.md`
- `reports/WP-ARIA2.md`

## ACCEPTANCE OUTPUT

```
==> [check] daemon
ok: check
ok: 0 lint findings
ok listed=0 picked=116 executed=98 passed=116 failed=0 skipped=0 refused=0 cached=18
ok: built sangria.main -> sangria
==> [check] daemon OK
```

## DEVIATIONS FROM THE BRIEF

Addressed all 5 blocking findings and all 3 small findings from review of
`da88860`:

- B1: both aria2c stdout and stderr now go to `<data>/aria2.log`, and the
  generated config renders `show-console-readout=false`.
- B2: warning tracking counts only newline-terminated lines while live, flushes
  a final partial line on process exit, and covers empty/append/partial cases.
- B3: warning detection is narrowed to option/config diagnostics only, with a
  negative 404 download-error test proving signed URLs are not flagged/logged.
- B4: `aria2.extra_options` now uses an explicit safe allowlist, keeps clear
  messages for Sangria-managed and unsafe/hook keys, and rejects unknown or
  misspelled options with `unknown or unsupported option '<key>'`.
- B5: RPC option verification normalizes integer/size values with checked
  arithmetic, rejects missing keys, and retries `aria2.getOption` in a bounded
  loop before failing on stale active-download readback.
- S1: doctor checks `timed_out` before inspecting aria2c option output.
- S2: log reads preserve `seen_lines` on error and use lossy UTF-8 decoding
  from raw bytes in both supervisor and doctor.
- S3: README updated for the validated allowlisted extra options.

## QUESTIONS

None.

## NOTES ADDED TO blood-notes.md

None.
