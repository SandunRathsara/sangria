# WP-W2-ADD-TORRENT-SPACE

STATUS: done

COMMIT: fa0c12b99a012309a7631be3d08733f6e7f27f87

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
dist/assets/index-r0_9eh2D.css                                66.25 kB │ gzip: 10.63 kB
dist/assets/index-Bsz-V0fu.js                                269.63 kB │ gzip: 84.83 kB
✓ built in 1.94s
build-pwa: 3 icons, BUILD_ID=e64daea00d95, 12 precache URLs (verified)
  budget: assets/index-Bsz-V0fu.js -> 84750 B gzip
  budget: assets/index-r0_9eh2D.css -> 10576 B gzip
  budget: assets/inter-latin-wght-normal-CKz6SPC4.woff2 -> 49260 B gzip
  budget: assets/jetbrains-mono-latin-wght-normal-xHmpkLLx.woff2 -> 39573 B gzip
  budget: index.html -> 3271 B gzip
  budget: theme.js -> 930 B gzip
  budget total: 188360 / 307200 B (183.9 KiB)
==> [check] web OK

Running 13 tests using 1 worker

  ✓   1 [chromium] › e2e/mock/add.spec.ts:181:3 › add dialog with mock daemon › at6_clipboard_granted_valid_link_prefills_and_clears_badge_on_edit (2.4s)
  ✓   2 [chromium] › e2e/mock/add.spec.ts:233:3 › add dialog with mock daemon › at6_clipboard_denied_shows_paste_fallback_without_error (709ms)
  ✓   3 [chromium] › e2e/mock/add.spec.ts:267:3 › add dialog with mock daemon › at5_batch_with_invalid_lines_and_probe_step_cancel_on_close (1.5s)
  ✓   4 [chromium] › e2e/mock/add.spec.ts:356:3 › add dialog with mock daemon › add_51_lines_disables_submit_and_share_route_prefills (2.3s)
  ✓   5 [chromium] › e2e/mock/add.spec.ts:399:3 › add dialog with mock daemon › torrent_upload_selective_files_and_start (1.3s)
  ✓   6 [chromium] › e2e/mock/previews.spec.ts:175:3 › previews and location chips with mock daemon › http_preview_ready_rename_and_start (5.8s)
  ✓   7 [chromium] › e2e/mock/previews.spec.ts:247:3 › previews and location chips with mock daemon › magnet_probing_to_ready_files_and_duplicate_notice (5.1s)
  ✓   8 [chromium] › e2e/mock/previews.spec.ts:301:3 › previews and location chips with mock daemon › late_probe_responses_do_not_overwrite_newer_live_events (2.8s)
  ✓   9 [chromium] › e2e/mock/previews.spec.ts:330:3 › previews and location chips with mock daemon › failed_probe_retry_and_start_anyway_plus_start_error (1.7s)
  ✓  10 [chromium] › e2e/mock/previews.spec.ts:397:3 › previews and location chips with mock daemon › batch_save_all_override_one_off_folder_and_start_all (2.8s)
  ✓  11 [chromium] › e2e/mock/previews.spec.ts:515:3 › previews and location chips with mock daemon › insufficient_space_preflight_and_start_anyway (1.7s)
  ✓  12 [chromium] › e2e/mock/previews.spec.ts:558:3 › previews and location chips with mock daemon › folder_browser_round_trip_preserves_file_selection (2.5s)
  ✓  13 [chromium] › e2e/mock/previews.spec.ts:619:3 › previews and location chips with mock daemon › batch_start_all_keeps_only_insufficient_space_preview_open (1.2s)

  13 passed (33.8s)
```

DEVIATIONS FROM THE BRIEF:
- `Pick another location` expands compact batch chips and focuses the selected
  `[role="radio"][tabindex="0"]` chip (permitted alternative to opening the
  folder browser).
- Added mock E2E tests for batch `Start all` keeping the `insufficient_space`
  preview open and for the folder-browser round trip preserving selection.
- Removed the hidden file input from the accessibility tree so the visible
  `Choose .torrent files` button is the sole named button.
- Strike 1 review fixes: checkboxes use native click state (no preventDefault),
  file selection is controlled by `AddDialog` across remounts, mixed upload
  errors stay visible in step 2, in-flight uploads are session-bound and
  discarded on close/reopen, Show preview is disabled while uploading, filtered
  shift-ranges operate on visible rows, drops work across the full dialog,
  zero-selection cards do not count toward Start all, and the review nits are
  applied.

QUESTIONS: None.

NOTES ADDED TO blood-notes.md: None.
