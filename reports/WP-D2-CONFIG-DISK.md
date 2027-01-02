# WP-D2-CONFIG-DISK — Config keys, settings/torrent store, DiskSpace, doctor

## STATUS

done

## COMMIT

- Initial implementation — `486432374f0e231ea402d3093b8f56ec99a1cc35`
- Review fixes (localized `df` headers, spaced sources, timeout, checked
  multiplication) — `dff4bff2dbebfa2b40d4c5c3726391fd47c89f01`

## FILES CHANGED

- `daemon/config.blood`
- `daemon/config_tests.blood`
- `daemon/store.blood`
- `daemon/store_tests.blood`
- `daemon/disk_space.blood`
- `daemon/disk_space_tests.blood`
- `daemon/doctor.blood`
- `reports/WP-D2-CONFIG-DISK.md`

## ACCEPTANCE OUTPUT (last 30 lines, pasted)

```
==> [check] daemon
ok: check
ok: 0 lint findings
ok listed=0 picked=181 executed=153 passed=181 failed=0 skipped=0 refused=0 cached=28
ok: built sangria.main -> sangria
==> [check] daemon OK
```

## DEVIATIONS FROM THE BRIEF

None functional. `doctor_check_disk_space` obtains the live `DiskSpace.Live`
layer and formats free space with the existing `push_format_bytes` helper
(`700.0 MiB`). `settings.json` requires both `schema` and
`max_overall_download_limit_bps` on disk, matching the required-field
quarantine rule used for the other state files; additive unknown fields are
ignored.

Review follow-ups: `df` parsing now treats the first non-empty line as an
unspecified-locale header and locates the numeric columns after any spaced
filesystem source name; wrapped filesystem names may contain spaces. The
`df` invocation has a 3-second timeout and byte conversion uses
overflow-checked multiplication.

## QUESTIONS

None.

## NOTES ADDED TO blood-notes.md

None.
