# WP-W1-CLIENT-MOCK — Web client, stores and mock daemon for v0.4.0

## STATUS

done

## COMMIT

fc49fc0c93226e4f495196d0ee685032af27740d

## FILES CHANGED

- `web/src/lib/api/client.ts`
- `web/src/lib/stores/downloads.svelte.ts`
- `web/src/lib/stores/server.svelte.ts`
- `web/mock/server.mjs`
- `web/tests/lib_and_stores.test.ts`
- `reports/WP-W1-CLIENT-MOCK.md`

## ACCEPTANCE OUTPUT

```
(node:26018) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
  ✓   1 [chromium] › e2e/mock/add.spec.ts:176:3 › add dialog with mock daemon › at6_clipboard_granted_valid_link_prefills_and_clears_badge_on_edit (1.3s)
  ✓   2 [chromium] › e2e/mock/add.spec.ts:228:3 › add dialog with mock daemon › at6_clipboard_denied_shows_paste_fallback_without_error (439ms)
  ✓   3 [chromium] › e2e/mock/add.spec.ts:262:3 › add dialog with mock daemon › at5_batch_with_invalid_lines_and_probe_step_cancel_on_close (1.1s)
  ✓   4 [chromium] › e2e/mock/add.spec.ts:351:3 › add dialog with mock daemon › add_51_lines_disables_submit_and_share_route_prefills (1.2s)
  ✓   5 [chromium] › e2e/mock/downloads.spec.ts:132:3 › downloads list with mock daemon › populated_list_grouping_ordering_and_card_actions (1.1s)
  ✓   6 [chromium] › e2e/mock/downloads.spec.ts:211:3 › downloads list with mock daemon › filters_search_and_empty_states (664ms)
  ✓   7 [chromium] › e2e/mock/downloads.spec.ts:263:3 › downloads list with mock daemon › bulk_actions_pause_all_resume_all_and_clear_finished (859ms)
  ✓   8 [chromium] › e2e/mock/downloads.spec.ts:322:3 › downloads list with mock daemon › many_history_paging_and_2000_entry_responsiveness (4.6s)
  ✓   9 [chromium] › e2e/mock/layout.spec.ts:137:3 › layout and touch targets with mock daemon › 320px_header_and_pages_do_not_overflow (1.2s)
  ✓  10 [chromium] › e2e/mock/layout.spec.ts:169:3 › layout and touch targets with mock daemon › 360x844_every_visible_row_action_receives_its_own_tap (565ms)
  ✓  11 [chromium] › e2e/mock/layout.spec.ts:212:3 › layout and touch targets with mock daemon › touch_targets_are_at_least_44px (1.2s)
  ✓  12 [chromium] › e2e/mock/layout.spec.ts:253:3 › layout and touch targets with mock daemon › failure_reason_is_legible_at_every_list_width (1.4s)
  ✓  13 [chromium] › e2e/mock/layout.spec.ts:345:3 › layout and touch targets with mock daemon › clicking_the_status_line_or_the_reason_opens_the_detail (1.3s)
  ✓  14 [chromium] › e2e/mock/polish.spec.ts:236:5 › T-52 web polish gate (routes, themes, breakpoints, a11y, screenshots) › audit_and_screenshots_dark_theme (1.9s)
  ✓  15 [chromium] › e2e/mock/polish.spec.ts:236:5 › T-52 web polish gate (routes, themes, breakpoints, a11y, screenshots) › audit_and_screenshots_light_theme (1.6s)
  ✓  16 [chromium] › e2e/mock/previews.spec.ts:173:3 › previews and location chips with mock daemon › http_preview_ready_rename_and_start (3.8s)
  ✓  17 [chromium] › e2e/mock/previews.spec.ts:245:3 › previews and location chips with mock daemon › magnet_probing_to_ready_files_and_duplicate_notice (4.0s)
  ✓  18 [chromium] › e2e/mock/previews.spec.ts:299:3 › previews and location chips with mock daemon › late_probe_responses_do_not_overwrite_newer_live_events (2.1s)
  ✓  19 [chromium] › e2e/mock/previews.spec.ts:328:3 › previews and location chips with mock daemon › failed_probe_retry_and_start_anyway_plus_start_error (1.0s)
  ✓  20 [chromium] › e2e/mock/previews.spec.ts:395:3 › previews and location chips with mock daemon › batch_save_all_override_one_off_folder_and_start_all (1.6s)
  ✓  21 [chromium] › e2e/mock/shell.spec.ts:144:3 › app shell with mock daemon › 360x800: header stats, filter counts, narrow layout and screenshot (781ms)
  ✓  22 [chromium] › e2e/mock/shell.spec.ts:168:3 › app shell with mock daemon › 768x1024: header add button and single-row toolbar (475ms)
  ✓  23 [chromium] › e2e/mock/shell.spec.ts:201:3 › app shell with mock daemon › 1280x800: detail route shows list and side panel (499ms)
  ✓  24 [chromium] › e2e/mock/shell.spec.ts:227:3 › app shell with mock daemon › connection banner and stale list when the engine is unavailable (322ms)
  ✓  25 [chromium] › e2e/mock/shell.spec.ts:253:3 › app shell with mock daemon › light and dark themes apply from storage on reload (482ms)

  25 passed (37.2s)
```

## DEVIATIONS FROM THE BRIEF

- `web/src/lib/stores/probes.svelte.ts` already had `upsert(probe)`; no change was needed, and the new store test covers it.
- `web/mock/verify-mock.mjs` is not part of the acceptance gate. Its
  `deepEqual(state.server, fixtures/server.json)` now fails because the mock
  server adds the required `max_overall_download_limit_bps` and
  `default_download_limit_bps` fields while the orchestrator-owned fixture
  does not have them yet.

## QUESTIONS

- Should `fixtures/server.json` gain the two speed-limit fields and
  `web/mock/verify-mock.mjs` be updated by the orchestrator when doing so?

## NOTES ADDED TO blood-notes.md

- None.
