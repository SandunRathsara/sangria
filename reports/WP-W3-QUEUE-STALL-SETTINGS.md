# WP-W3-QUEUE-STALL-SETTINGS — Queue reordering, global speed limit UI, stalled indicator, error hints

## STATUS

done

## COMMIT

9a9c328689e76d198c92d452d4eb142ef2ad70b3

## FILES CHANGED

- `web/src/routes/Downloads.svelte`
- `web/src/routes/DownloadDetail.svelte`
- `web/src/routes/Settings.svelte`
- `web/src/components/DownloadGroup.svelte`
- `web/src/components/DownloadCard.svelte`
- `web/src/components/AppHeader.svelte`
- `web/tests/download_card.test.ts`
- `web/tests/detail.test.ts`
- `web/tests/settings.test.ts`
- `web/tests/shell.test.ts`
- `web/e2e/mock/downloads.spec.ts`
- `web/e2e/mock/shell.spec.ts`
- `reports/WP-W3-QUEUE-STALL-SETTINGS.md`

## ACCEPTANCE OUTPUT

`./scripts/check.sh web && (cd web && npx playwright test e2e/mock/downloads.spec.ts e2e/mock/shell.spec.ts)`
exited 0; last 30 lines:

```
Test Files  11 passed (11)
     Tests  198 passed (198)
  Duration  6.83s (transform 5.30s, setup 0ms, collect 16.38s, tests 12.57s, environment 9.10s, prepare 1.77s)

> sangria-web@0.3.0 build
> vite build && node scripts/build-pwa.mjs --check

vite v6.4.6 building for production...
transforming...
✓ 214 modules transformed.
dist/index.html                                               13.90 kB │ gzip:  3.33 kB
dist/assets/jetbrains-mono-latin-wght-normal-xHmpkLLx.woff2   39.54 kB
dist/assets/inter-latin-wght-normal-CKz6SPC4.woff2            49.24 kB
dist/assets/index-BvB2_XfT.css                                66.51 kB │ gzip: 10.64 kB
dist/assets/index-DS4ZgV7O.js                                267.20 kB │ gzip: 83.81 kB
✓ built in 1.86s
build-pwa: 3 icons, BUILD_ID=9fe0116fb7eb, 12 precache URLs (verified)
  budget: assets/index-BvB2_XfT.css -> 10569 B gzip
  budget: assets/index-DS4ZgV7O.js -> 83709 B gzip
  budget: assets/inter-latin-wght-normal-CKz6SPC4.woff2 -> 49260 B gzip
  budget: assets/jetbrains-mono-latin-wght-normal-xHmpkLLx.woff2 -> 39573 B gzip
  budget: index.html -> 3276 B gzip
  budget: theme.js -> 930 B gzip
  budget total: 187317 / 307200 B (182.9 KiB)
==> [check] web OK

Running 12 tests using 1 worker

  ✓   1 populated_list_grouping_ordering_and_card_actions (2.7s)
  ✓   2 filters_search_and_empty_states (1.6s)
  ✓   3 bulk_actions_pause_all_resume_all_and_clear_finished (1.6s)
  ✓   4 queued_group_ordering_and_reorder_actions (1.0s)
  ✓   5 stalled_download_retry_and_failed_detail_next_step (1.6s)
  ✓   6 many_history_paging_and_2000_entry_responsiveness (14.9s)
  ✓   7 360x800: header stats, filter counts, narrow layout and screenshot (1.7s)
  ✓   8 768x1024: header add button and single-row toolbar (929ms)
  ✓   9 1280x800: detail route shows list and side panel (983ms)
  ✓  10 connection banner and stale list when the engine is unavailable (669ms)
  ✓  11 speed limit preset shows the Cap indicator in the header and persists (1.2s)
  ✓  12 light and dark themes apply from storage on reload (1.3s)

  12 passed (32.1s)
```

## DEVIATIONS FROM THE BRIEF

- Updated the existing populated-list Playwright expectations in `web/e2e/mock/downloads.spec.ts`
  because queued rows moved from `In progress` into the new `Queued` group.
- Removed `overflow: hidden` from the desktop `.download-groups` container and exempted queued
  rows from `content-visibility` paint containment, so the row reorder `Menu` popup can extend
  past its row and paint above neighbouring rows.
- Also showed the `Stalled` indicator in the meta line for a stalled `preparing` download
  (the brief's main stalled case is `downloading`, where the figure/time-left text shows it).
- Included `torrent` alongside `magnet` for the peers/seeders figures in `DownloadDetail`.
- Added a `preparing` retry action on `DownloadCard` whenever `stalled` is true, in addition
  to the downloading and failed cases.
- Confirmed the other mock E2E specs pass; one `many_history` timing assertion was flaky once
  under full-suite load (search 1348 ms vs 1000 ms) and passed in the acceptance run.

## QUESTIONS

None.

## NOTES ADDED TO blood-notes.md

None.
