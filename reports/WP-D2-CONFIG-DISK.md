# WP-D2-CONFIG-DISK — Config keys, settings/torrent store, DiskSpace, doctor

## STATUS

done

## COMMIT

486432374f0e231ea402d3093b8f56ec99a1cc35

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
ok listed=0 picked=179 executed=153 passed=179 failed=0 skipped=0 refused=0 cached=26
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

## QUESTIONS

None.

## NOTES ADDED TO blood-notes.md

None.
