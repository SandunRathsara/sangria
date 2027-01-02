# WP-D4-ENGINE-PROBES — round 2 review fixes

## STATUS

done

All three review blockers have regression coverage. The first runs reproduced
the incorrect selection flags, a live replacement after a lost reply, and
a drop from 300 completed bytes to zero while queued.

- Removal intersects aria2 and cached selection flags with the stored
  one-based indexes. A stale primary path cannot authorize a file deletion.
  Tests cover a refused metadata handoff with live, stale, and missing lists,
  including an unselected file's control file.
- Retry checks for matching jobs before adding and after an add error. It
  waits for confirmed removal of unclaimed matches. It protects downloads,
  previews, and their metadata children. Overlapping retries of one ID return
  409. An unavailable job list or uncertain ownership blocks a replacement.
- Queued, preparing, and downloading ticks keep the previous byte count
  until the replacement catches up. The handoff test verifies that progress
  advances again at 301 bytes.

## COMMIT

- Round 2 fixes and tests `c029d35c1a226d62bc7e29c79054f7b4b60ca08b`
- Base `dccc117` on `origin/v0.4.0/wp-d4-engine-probes`

The report follows in a separate commit on
`v0.4.0/wp-d4-engine-probes-retry`. The base retains the earlier report,
including the original implementation, first review, and manual checks.

## FILES CHANGED

- `daemon/engine.blood` handles file selection, partial progress, retry
  state, the optional aria2 GID, and saved torrent hash validation.
- `daemon/engine_actions.blood` reconciles replacements and limits removal
  to selected files.
- `daemon/probes.blood` exposes dry-run ownership to internal preview lookup.
  Taking a dry run still does not hand its job to a download.
- `daemon/engine_tests.blood` extends the fault layer to honor requested
  URI GIDs and simulate a lost response followed by an outage.
- `daemon/engine_actions_tests.blood` adds five tests and provides the
  preview service to existing Retry tests.
- `reports/WP-D4-ENGINE-PROBES.md` records the round 2 results.

## ACCEPTANCE OUTPUT

`./scripts/check.sh daemon && ./scripts/check.sh web && node web/mock/verify-mock.mjs`
exited 0.

Blood check and build passed with zero lint findings. All 254 daemon tests
passed, including 39 cached results. Blood warned that the installed Clang
23.1.5 has a known loop-vectorization miscompile at -O2 and -O3. It recommends
Clang 23.1.8 or later, or another supported Clang driver.

Last 30 lines

```text
 Test Files  11 passed (11)
      Tests  186 passed (186)
   Start at  12:58:16
   Duration  6.00s (transform 4.49s, setup 0ms, collect 14.41s, tests 9.02s, environment 9.30s, prepare 1.67s)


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
✓ built in 1.84s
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

## DEVIATIONS FROM THE BRIEF

No scope changes. The local aria2 job model omits source URIs. Retry requests
a stable 16-digit hexadecimal GID derived from the source and download ID.
It also checks the directory and available info-hash, including a hash from
saved torrent bytes or a hex magnet link. An unrecognized job with only a
matching output path is left alone and Retry returns 503 pending recovery.

The tests use the offline fake and fault layer. They cover HTTP, FTP, magnets,
and saved torrents, including repeated stalls, unavailable snapshots, and
refused cleanup. No live aria2 integration run was performed for this revision.

## QUESTIONS

None for this revision.

## NOTES ADDED TO blood-notes.md

None.
