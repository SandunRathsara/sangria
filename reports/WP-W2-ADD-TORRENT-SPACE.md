# WP-W2-ADD-TORRENT-SPACE

STATUS: done

COMMIT: c5dc2adde808004c3adff05850ef6b0e3971f929

FILES CHANGED:
- `web/src/components/AddDialog.svelte`
- `web/src/components/LinkInput.svelte`
- `web/src/components/PreviewCard.svelte`
- `web/src/components/FileList.svelte`
- `web/tests/components.test.ts`
- `web/e2e/mock/add.spec.ts`
- `web/e2e/mock/previews.spec.ts`
- `reports/WP-W2-ADD-TORRENT-SPACE.md`

ACCEPTANCE OUTPUT:
```text
dist/assets/inter-latin-wght-normal-CKz6SPC4.woff2            49.24 kB
dist/assets/index-gWiSmBnw.css                                65.77 kB │ gzip: 10.59 kB
dist/assets/index-cRW1hziL.js                                266.97 kB │ gzip: 84.14 kB
✓ built in 2.94s
build-pwa: 3 icons, BUILD_ID=664fd690ff2b, 12 precache URLs (verified)
  budget: assets/index-cRW1hziL.js -> 84067 B gzip
  budget: assets/index-gWiSmBnw.css -> 10533 B gzip
  budget: assets/inter-latin-wght-normal-CKz6SPC4.woff2 -> 49260 B gzip
  budget: assets/jetbrains-mono-latin-wght-normal-xHmpkLLx.woff2 -> 39573 B gzip
  budget: index.html -> 3273 B gzip
  budget: theme.js -> 930 B gzip
  budget total: 187636 / 307200 B (183.2 KiB)
==> [check] web OK

Running 12 tests using 1 worker

  ✓   1 [chromium] › e2e/mock/add.spec.ts:181:3 › add dialog with mock daemon › at6_clipboard_granted_valid_link_prefills_and_clears_badge_on_edit (2.3s)
  ✓   2 [chromium] › e2e/mock/add.spec.ts:233:3 › add dialog with mock daemon › at6_clipboard_denied_shows_paste_fallback_without_error (713ms)
  ✓   3 [chromium] › e2e/mock/add.spec.ts:267:3 › add dialog with mock daemon › at5_batch_with_invalid_lines_and_probe_step_cancel_on_close (1.5s)
  ✓   4 [chromium] › e2e/mock/add.spec.ts:356:3 › add dialog with mock daemon › add_51_lines_disables_submit_and_share_route_prefills (2.1s)
  ✓   5 [chromium] › e2e/mock/add.spec.ts:399:3 › add dialog with mock daemon › torrent_upload_selective_files_and_start (951ms)
  ✓   6 [chromium] › e2e/mock/previews.spec.ts:175:3 › previews and location chips with mock daemon › http_preview_ready_rename_and_start (4.6s)
  ✓   7 [chromium] › e2e/mock/previews.spec.ts:247:3 › previews and location chips with mock daemon › magnet_probing_to_ready_files_and_duplicate_notice (4.4s)
  ✓   8 [chromium] › e2e/mock/previews.spec.ts:301:3 › previews and location chips with mock daemon › late_probe_responses_do_not_overwrite_newer_live_events (2.3s)
  ✓   9 [chromium] › e2e/mock/previews.spec.ts:330:3 › previews and location chips with mock daemon › failed_probe_retry_and_start_anyway_plus_start_error (1.4s)
  ✓  10 [chromium] › e2e/mock/previews.spec.ts:397:3 › previews and location chips with mock daemon › batch_save_all_override_one_off_folder_and_start_all (2.1s)
  ✓  11 [chromium] › e2e/mock/previews.spec.ts:515:3 › previews and location chips with mock daemon › insufficient_space_preflight_and_start_anyway (1.2s)
  ✓  12 [chromium] › e2e/mock/previews.spec.ts:558:3 › previews and location chips with mock daemon › batch_start_all_keeps_only_insufficient_space_preview_open (961ms)

  12 passed (26.5s)
```

DEVIATIONS FROM THE BRIEF:
- `Pick another location` expands compact batch chips and focuses the location
  selector (permitted alternative to opening the folder browser).
- Added an extra mock E2E test for batch `Start all` leaving only the
  `insufficient_space` preview open.
- Removed the hidden file input from the accessibility tree so the visible
  `Choose .torrent files` button is the sole named button.

QUESTIONS: None.

NOTES ADDED TO blood-notes.md: None.
