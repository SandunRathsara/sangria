# WP-W3-QUEUE-STALL-SETTINGS — Queue reordering, global speed limit UI, stalled indicator, error hints

## STATUS

done

## COMMIT

d2f03417d8b0a7939360777642aad8510f02be1a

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
dist/assets/index-DxpGzHZH.css                                66.91 kB │ gzip: 10.74 kB
dist/assets/index-C7E5a3fh.js                                268.65 kB │ gzip: 84.34 kB
✓ built in 1.96s
build-pwa: 3 icons, BUILD_ID=3058c3a3ec02, 12 precache URLs (verified)
  budget: assets/index-C7E5a3fh.js -> 84254 B gzip
  budget: assets/index-DxpGzHZH.css -> 10671 B gzip
  budget: assets/inter-latin-wght-normal-CKz6SPC4.woff2 -> 49260 B gzip
  budget: assets/jetbrains-mono-latin-wght-normal-xHmpkLLx.woff2 -> 39573 B gzip
  budget: index.html -> 3272 B gzip
  budget: theme.js -> 930 B gzip
  budget total: 187960 / 307200 B (183.6 KiB)
==> [check] web OK

Running 13 tests using 1 worker

  ✓   1 populated_list_grouping_ordering_and_card_actions (2.8s)
  ✓   2 filters_search_and_empty_states (1.6s)
  ✓   3 bulk_actions_pause_all_resume_all_and_clear_finished (1.6s)
  ✓   4 queued_group_ordering_and_reorder_actions (1.4s)
  ✓   5 stalled_download_retry_and_failed_detail_next_step (1.7s)
  ✓   6 many_history_paging_and_2000_entry_responsiveness (14.0s)
  ✓   7 360x800: header stats, filter counts, narrow layout and screenshot (1.7s)
  ✓   8 768x1024: header add button and single-row toolbar (939ms)
  ✓   9 1280x800: detail route shows list and side panel (1.0s)
  ✓  10 connection banner and stale list when the engine is unavailable (652ms)
  ✓  11 speed limit preset shows the Cap indicator in the header and persists (1.2s)
  ✓  12 narrow speed cap keeps header within the viewport and settings visible (2.1s)
  ✓  13 light and dark themes apply from storage on reload (1.3s)

  13 passed (33.8s)
```

Unit checks in the same run: 11 files, 204 tests passed.

## DEVIATIONS FROM THE BRIEF

- Updated the existing populated-list Playwright expectations in `web/e2e/mock/downloads.spec.ts`
  because queued rows moved from `In progress` into the new `Queued` group.
- Removed `overflow: hidden` from the desktop `.download-groups` container and exempted queued
  rows from `content-visibility` paint containment, so the row reorder `Menu` popup can extend
  past its row and paint above neighbouring rows.
- Narrow capped header hides the wordmark visually (keeping it as accessible text) and places
  the cap pill beside the stats so 320px touch and 360px narrow viewports fit without overflow.
- All wide rows reserve three action slots so numeric columns stay aligned (M6).
- Open row menus use `z-index: calc(var(--z-header) - 1)` so they stay below the sticky header (M4).
- `DownloadDetail` now uses the compact `…` menu for queue reordering (M7), matching `DownloadCard`.
- `DownloadCard` hides the queue `…` trigger when `queueCount <= 1` (M3), and `DownloadDetail`
  does the same.
- Settings custom speed validation accepts strict decimal notation only, rejects positive values
  that round below 1 B/s, prefills active custom limits, and shows the active cap (M1, M2).
- Settings speed controls keep keyboard focus while saving (M5), and queue reorder restores focus
  to the moved row's menu trigger while optimistically updating sibling positions (M5, N2).
- Failed downloads without an error object still show the unknown next-step hint (N1).
- Stalled note rows get wider top/bottom padding on wide list layouts (N3).
- Included `torrent` alongside `magnet` for the peers/seeders figures in `DownloadDetail`.
- Added a preparing retry action on `DownloadCard` whenever `stalled` is true.

## QUESTIONS

None.

## NOTES ADDED TO blood-notes.md

None.
