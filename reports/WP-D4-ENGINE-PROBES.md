# WP-D4-ENGINE-PROBES — torrent uploads, file selection, space check, speed limit, queue order, stall detection (#9–#13)

## STATUS

done

## COMMIT

- Strike 1 fixes: `05817567013fd3dc8d1e6ad7511b2d71918f4179`
- Original work: `44084c9ec0aee6ecaef79c0231788978cc58fbc8`

Each report update follows in its own commit.

## STRIKE 1 SUMMARY

All findings are fixed. B1-B3, B5, B6 and M1-M6 have regression tests that fail
when the fix is undone (21 such reversals were tried). B4 and N2 have tests too,
but were not checked that way. N1 changes no behaviour, so the existing validator
tests cover it.

- **B1, M1** Retry checks the saved torrent and its info-hash before it touches
  the old job. It adds a new job only after aria2 confirms the old one is gone
  (5 s limit, else `503` and nothing changes). If the new job then cannot be
  created, the download becomes `failed` with `interrupted`, is saved, and sends
  one event and one push. Recovery uses the same info-hash check.
- **B2, N2** The file selection is applied before every unpause: start, metadata
  arrival, Resume, Resume all and recovery. If aria2 refuses it, the job stays
  paused, the download shows `paused`, and Resume tries again. The handoff calls
  now run before the engine state is locked; a test layer locks that state during
  them.
- **B3** Any non-null `select_files` on `http` or `ftp` gives `422 bad_request`
  and keeps the preview.
- **B4** Settings without the key give `422 missing_parameter`. Invalid values
  give `422 bad_request`. Only an explicit `null` resets the limit.
- **B5, N1** One pass over the whole file rejects duplicate keys in every
  dictionary. Byte reads use `Vec.get_cloned`.
- **B6** Recovery clears speed and ETA of a download it gives up and sends its
  event and push exactly once.
- **M2** Cancel, expiry and a start in another folder also remove the real job
  aria2 made from a magnet. The metadata job is kept until the real one is stored.
- **M3** Only active and queued downloads reserve space.
- **M4** Positions after a move are read back from aria2.
- **M5** A failed limit change also puts the old limit back in aria2.
- **M6** The `.torrent` is saved before the preview is taken. If that fails,
  nothing starts. If aria2 refuses the job, the saved file is deleted.

Existing expectations changed: the two you named (M3, B4), one space test that
used a paused download, and recovery test data whose info-hash did not match its
torrent.

Behaviour to know about:

- Resume all continues past a download it cannot resume, then returns that error.
  Before, it stopped at the first one.
- If aria2 creates a job but its answer is lost, the daemon does not know that
  job. It is removed at the next recovery, but a Retry before then can start a
  second one. Choosing the GID ourselves would close this gap.
- Two simultaneous retries of one download: the later one removes its own job and
  returns `409 bad_status`. This path has no test.

## FILES CHANGED

- `daemon/bencode.blood`, `daemon/bencode_tests.blood` (new): `.torrent` validator.
- `daemon/probes.blood`, `daemon/probes_tests.blood`: `create_torrent`, `peek`,
  info-hash duplicates, up to 1,000 indexed files.
- `daemon/engine.blood`, `daemon/engine_tests.blood`: space preflight, selective
  start, saved torrents, queue positions, stall detection.
- `daemon/engine_actions.blood`, `daemon/engine_actions_tests.blood`: queue
  reordering, settings, retry of stalled and torrent downloads, cleanup.
- `daemon/engine_recovery.blood`, `daemon/engine_recovery_tests.blood`: speed
  limit and torrents restored after an aria2 restart.
- `daemon/api_downloads.blood`, `daemon/api_routes.blood`, `daemon/main.blood`,
  `daemon/api_downloads_tests.blood`: three routes, chunked body cap, wiring.
- `daemon/main_tests.blood`: `DiskSpace.Unlimited` wiring only (amendment).
- `daemon/compat_tests.blood`, `daemon/security_matrix_tests.blood`,
  `web/tests/contracts.test.ts`, `web/mock/verify-mock.mjs`.
- `fixtures/v1_api_snapshot.json`, `fixtures/server.json`, `docs/compatibility.md`.

`fixtures/v02_client_replay.json` is unchanged and its replay test passes.
`VERSION` is unchanged.

## ACCEPTANCE OUTPUT

`./scripts/check.sh daemon && ./scripts/check.sh web && node web/mock/verify-mock.mjs`
exited 0. The daemon part:

```text
==> [check] daemon
ok: check
ok: 0 lint findings
ok listed=0 picked=249 executed=210 passed=249 failed=0 skipped=0 refused=0 cached=39
ok: built sangria.main -> sangria
==> [check] daemon OK
```

Last 30 lines:

```text
 Test Files  11 passed (11)
      Tests  186 passed (186)
   Start at  09:48:05
   Duration  7.61s (transform 5.32s, setup 0ms, collect 18.67s, tests 11.28s, environment 11.11s, prepare 2.52s)


> sangria-web@0.3.0 build
> vite build && node scripts/build-pwa.mjs --check

vite v6.4.6 building for production...
transforming...
✓ 214 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                               13.90 kB │ gzip:  3.33 kB
dist/assets/jetbrains-mono-latin-wght-normal-xHmpkLLx.woff2   39.54 kB
dist/assets/inter-latin-wght-normal-CKz6SPC4.woff2            49.24 kB
dist/assets/index-F6ZLnk2P.css                                63.16 kB │ gzip: 10.25 kB
dist/assets/index-B0E7mJab.js                                257.46 kB │ gzip: 81.06 kB
✓ built in 2.21s
build-pwa: 3 icons, BUILD_ID=721de8e09f80, 12 precache URLs (verified)
  budget: assets/index-B0E7mJab.js -> 80979 B gzip
  budget: assets/index-F6ZLnk2P.css -> 10190 B gzip
  budget: assets/inter-latin-wght-normal-CKz6SPC4.woff2 -> 49260 B gzip
  budget: assets/jetbrains-mono-latin-wght-normal-xHmpkLLx.woff2 -> 39573 B gzip
  budget: index.html -> 3273 B gzip
  budget: theme.js -> 930 B gzip
  budget total: 184205 / 307200 B (179.9 KiB)
==> [check] web OK
verify-mock: all checks passed
```

Also run once, not part of the gate: the built daemon against real aria2c 1.37.0
on private ports and folders, repeated after Strike 1. All 32 checks passed. They
cover upload, selection
in another folder, `piece length` 0 refused, `insufficient_space` with the probe
kept, stall and retry, queue moves over a paused item, the speed limit after
killing aria2 and after restarting the daemon, deletion, the settings errors, and
a refused retry that leaves the running job alone.

Magnets were also run against real aria2c with a local tracker and seeder in an
isolated network: a ready preview, start before the metadata arrived, pause and
resume while preparing, and start in another folder. All 7 checks passed; each
download fetched only the selected file. Refused selections, lost answers and
cancelled magnets were tested with the fake only.

## DEVIATIONS FROM THE BRIEF

1. `engine_start` resolves the folder and name before `Probes.peek`. An existing
   test pins that order. The probe is still only taken after all checks pass.
2. The validator also rejects duplicate keys and a `piece length` of 2^31 or
   more. In tests, aria2 1.37.0 crashed on a duplicate `piece length` and
   truncated files on the large values.
3. An upload over 4 MiB decoded returns `413 body_too_large`, as in the API
   contract and the mock. Other invalid uploads return `422 bad_torrent`.
4. `stalled` needs both no byte increase and zero speed. A torrent that has all
   its data and is seeding is never stalled.
5. `update_settings` restores the old setting when aria2 refuses the new one.
   Limits above 2^53-1 return `422 bad_request`, because aria2 or JSON clients
   cannot hold them.
6. `clear_finished` also deletes the saved torrents of the cleared downloads.
7. Snapshot fields and error pairs new in v0.4.0 carry `"since": "0.4.0"`. Live
   responses must contain them. Fixtures I do not own predate them and are
   checked against the snapshot without them; `server.json` is checked in full.

Behaviour to know about:

- `queue_position` is `null` from start or resume until the next tick.
- Deleting with files never deletes unselected files. aria2 may leave fragments
  of them where a piece spans two files.
- aria2 may leave `<info_hash>.torrent` files in the default download folder.

## QUESTIONS

For the orchestrator, all in files I do not own:

1. `docs/api-contract.md` section 5.1 does not list `bad_request` under 422,
   although section 3.3 uses it. Please add it.
2. `fixtures/errors.json`, `state.json`, `download*.json` and `probe*.json` lack
   the v0.4.0 fields and the three new 422 pairs. Should they be refreshed? The
   tests can then drop the baseline filter.
3. When `store.blood` trims old history it does not delete the matching
   `torrents/<id>.torrent`, so those files stay behind. Should it?

## NOTES ADDED TO blood-notes.md

None.
