# WP-D1-ARIA2 — v0.4.0 aria2 RPC, Fake, and Supervisor extensions (#9, #10, #11)

## STATUS

done

## COMMIT

`7ad5d3e4ae1670740a81a9c5ff146c5c3cbb62c0`

## FILES CHANGED

- `daemon/aria2_rpc.blood`
  - Added `infoHash` to status keys and decoded `infoHash` and file `selected`.
  - Implemented `add_torrent`, `get_global_option`, verified
    `change_global_option`, and integer-parameter `change_position`.
  - Mapped invalid torrent RPC errors to `422 bad_torrent` and kept the RPC
    secret redacted from all errors.
- `daemon/aria2_fake.blood`
  - Implemented the four matching Aria2 methods, `select-file` parsing,
    waiting-queue reordering, global options, fixture helpers, and fake job
    `info_hash`.
- `daemon/aria2_supervisor.blood`
  - Emitted `max-overall-download-limit`, `bt-save-metadata`,
    `rpc-save-upload-metadata`, and `bt-remove-unselected-file`.
  - Added `render_aria2_config_with_limit` for an optional speed override while
    keeping the existing 4-argument helper compatible.
- `daemon/aria2_rpc_tests.blood`, `daemon/aria2_fake_tests.blood`,
  `daemon/aria2_supervisor_tests.blood`
  - Added tests for request encoding, error redaction, global option verify and
    silent-ignore failure, position reordering, selection state, `infoHash`,
    and rendered managed directives.

## ACCEPTANCE OUTPUT

```text
==> [check] daemon
ok: check
ok: 0 lint findings
ok listed=0 picked=172 executed=151 passed=172 failed=0 skipped=0 refused=0 cached=21
ok: built sangria.main -> sangria
==> [check] daemon OK
```

## DEVIATIONS FROM THE BRIEF

None. The optional speed-limit override is exposed as the new helper
`render_aria2_config_with_limit`; the existing `render_aria2_config` signature
is unchanged.

## QUESTIONS

None.

## NOTES ADDED TO blood-notes.md

None.
