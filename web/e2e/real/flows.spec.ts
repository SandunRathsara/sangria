import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  collectErrors,
  downloadCard,
  e2eEnv,
  expectFileAbsent,
  expectFileMatchesPattern,
  expectNoPageErrors,
  fetchHealth,
  fillLinks,
  fixtureControl,
  killProcesses,
  listAria2Pids,
  openAddDialog,
  resetFixture,
  showPreview,
  silenceClipboard,
  spawnIsolatedDaemon,
  startDaemonInWorkspace,
  startSinglePreview,
  stopIsolatedDaemon,
  stopIsolatedDaemonQuietly,
  waitForCardStatus,
  waitForEngineState,
  waitForNewAria2Pid,
  type IsolatedDaemon,
} from './helpers';

test.describe.configure({ mode: 'serial' });

// Stopping the isolated daemon mid-download intentionally resets the browser's
// /api/events stream; Chromium logs that expected network failure as a console
// error. Any other page or console error still fails AT-3.
const EXPECTED_RESTART_CONSOLE_ERROR = new RegExp(
  'Failed to load resource: net::ERR_CONNECTION_(RESET|REFUSED) ' +
    '\\(http://127\\.0\\.0\\.1:\\d+/api/(events|state)\\)',
);

test('at2_paste_preview_start_progress_complete_and_detail', async ({ page }) => {
  test.setTimeout(60_000);
  const env = e2eEnv();
  const errors = collectErrors(page);
  await silenceClipboard(page);
  await page.setViewportSize({ width: 1280, height: 900 });

  const dialog = await openAddDialog(page, env.daemonUrl);
  const source = `${env.fixtureUrl}/files/small.bin`;
  await fillLinks(dialog, source);
  const preview = await showPreview(dialog);
  await expect(preview).toHaveAttribute('data-state', 'ready', { timeout: 20_000 });
  await expect(preview.locator('.preview-card__name')).toHaveText('small.bin');
  await expect(preview.locator('.preview-card__size')).toContainText(/64\.0\s*KiB/);
  const target = path.join(env.downloadDir, 'small.bin');
  expect(fs.existsSync(target)).toBe(false);

  await startSinglePreview(dialog);
  const card = await waitForCardStatus(page, 'small.bin', 'completed', 20_000);
  await expect(card.locator('.status-label')).toContainText('Completed');
  await expectFileMatchesPattern(target, 65_536);

  await card.locator('.download-card__link').click();
  await expect(page).toHaveURL(/\/downloads\/\d+$/);
  const detail = page.locator('article.detail');
  await expect(detail).toBeVisible();
  await expect(detail.locator('.detail__name')).toHaveText('small.bin');
  await expect(detail.locator('.status-label')).toContainText('Completed');
  await expect(detail.locator('.detail__percent')).toHaveText('100%');
  await expect(detail.getByRole('heading', { name: 'Source link' })).toBeVisible();
  await expect(detail.getByRole('heading', { name: 'Saved to' })).toBeVisible();
  const rows = detail.locator('.copy-row__value');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveText(source);
  await expect(rows.nth(1)).toHaveText(target);
  expectNoPageErrors(errors);
});

test('at8_remove_completed_keeps_files_and_remove_with_delete_removes_file', async ({ page }) => {
  test.setTimeout(60_000);
  const env = e2eEnv();
  const errors = collectErrors(page);
  await silenceClipboard(page);
  await page.setViewportSize({ width: 1280, height: 900 });

  async function downloadAndWait(name: string, size: number): Promise<string> {
    const dialog = await openAddDialog(page, env.daemonUrl);
    await fillLinks(dialog, `${env.fixtureUrl}/files/sized/${name}?size=${size}`);
    const preview = await showPreview(dialog);
    await expect(preview).toHaveAttribute('data-state', 'ready', { timeout: 20_000 });
    await expect(preview.locator('.preview-card__name')).toHaveText(name);
    await startSinglePreview(dialog);
    await waitForCardStatus(page, name, 'completed', 20_000);
    const target = path.join(env.downloadDir, name);
    await expectFileMatchesPattern(target, size);
    return target;
  }

  const keepPath = await downloadAndWait('small-keep.bin', 16_384);
  await page.getByRole('button', { name: 'Remove small-keep.bin' }).click();
  let dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Remove download?');
  await expect(dialog.locator('input[type="checkbox"]')).not.toBeChecked();
  await expect(dialog).toContainText('Also delete downloaded files');
  await expect(dialog.getByRole('button', { name: 'Remove', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(downloadCard(page, 'small-keep.bin')).toHaveCount(0);
  await expectFileMatchesPattern(keepPath, 16_384);

  const delPath = await downloadAndWait('small-del.bin', 16_384);
  await page.getByRole('button', { name: 'Remove small-del.bin' }).click();
  dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('input[type="checkbox"]')).not.toBeChecked();
  await dialog.locator('input[type="checkbox"]').check();
  await expect(dialog.getByRole('button', { name: 'Remove and delete files' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Remove and delete files' }).click();
  await expect(dialog).toBeHidden();
  await expect(downloadCard(page, 'small-del.bin')).toHaveCount(0);
  await expectFileAbsent(delPath);
  await expect(
    page.locator('.toast').filter({ hasText: 'Download and files removed' }),
  ).toBeVisible();
  expectNoPageErrors(errors);
});

test('at4_probe_and_download_failure_then_retry_succeeds', async ({ page }) => {
  test.setTimeout(90_000);
  const env = e2eEnv();
  const errors = collectErrors(page);
  await silenceClipboard(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await resetFixture(env.fixtureUrl);

  const dialog = await openAddDialog(page, env.daemonUrl);
  await fillLinks(dialog, `${env.fixtureUrl}/files/404.bin`);
  const missingPreview = await showPreview(dialog);
  await expect(missingPreview).toHaveAttribute('data-state', 'failed', { timeout: 20_000 });
  await expect(missingPreview.locator('.notice[data-tone="danger"]')).toContainText(
    'File not found',
  );
  await expect(missingPreview.getByRole('button', { name: 'Retry' })).toBeVisible();
  await expect(missingPreview.getByRole('button', { name: 'Start anyway' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('.dialog-layer')).toHaveCount(0);

  await fixtureControl(env.fixtureUrl, { fail: false, fail_head: false });
  const flakyDialog = await openAddDialog(page, env.daemonUrl);
  await fillLinks(flakyDialog, `${env.fixtureUrl}/files/flaky.bin`);
  const flakyPreview = await showPreview(flakyDialog);
  await expect(flakyPreview).toHaveAttribute('data-state', 'ready', { timeout: 20_000 });
  await expect(flakyPreview.locator('.preview-card__name')).toHaveText('flaky.bin');
  await fixtureControl(env.fixtureUrl, { fail: true, fail_head: false });

  await startSinglePreview(flakyDialog);
  const failedCard = await waitForCardStatus(page, 'flaky.bin', 'failed', 20_000);
  await expect(failedCard.locator('.status-label')).toContainText('Failed');
  const retryButton = page.getByRole('button', { name: 'Retry flaky.bin' });
  await expect(retryButton).toBeVisible();

  await fixtureControl(env.fixtureUrl, { fail: false, fail_head: false });
  await retryButton.click();
  const completedCard = await waitForCardStatus(page, 'flaky.bin', 'completed', 20_000);
  await expect(completedCard.locator('.status-label')).toContainText('Completed');
  await expectFileMatchesPattern(path.join(env.downloadDir, 'flaky.bin'), 65_536);
  expectNoPageErrors(errors);
});

test('at5_batch_paste_with_invalid_line_starts_valid_links', async ({ page }) => {
  test.setTimeout(60_000);
  const env = e2eEnv();
  const errors = collectErrors(page);
  await silenceClipboard(page);
  await page.setViewportSize({ width: 1280, height: 900 });

  const dialog = await openAddDialog(page, env.daemonUrl);
  const batch = [
    `${env.fixtureUrl}/files/sized/batch-a.bin?size=8192`,
    'not-a-valid-link',
    `${env.fixtureUrl}/files/sized/batch-b.bin?size=8192`,
  ].join('\n');
  await fillLinks(dialog, batch);
  await expect(dialog.locator('.link-input__summary')).toHaveText('2 valid, 1 not valid');
  const invalid = dialog.locator('.invalid-list__item');
  await expect(invalid).toHaveCount(1);
  await expect(invalid).toContainText('Line 2: Not a link');
  await expect(invalid).toContainText('not-a-valid-link');

  await dialog.getByRole('button', { name: 'Show preview' }).click();
  await expect(dialog.getByRole('heading', { name: 'Preview' })).toBeVisible();
  await expect(dialog.locator('.add-preview__probe')).toHaveCount(2);
  await expect(dialog.locator('.dialog__footer-text')).toHaveText('2 of 2 ready', {
    timeout: 20_000,
  });
  const skipped = dialog.locator('.add-preview__skipped');
  await expect(skipped).toContainText('Not added');
  await expect(skipped.locator('.invalid-list__item')).toContainText('Line 2: Not a link');
  await expect(skipped.locator('.invalid-list__item')).toContainText('not-a-valid-link');

  await dialog.getByRole('button', { name: 'Start all' }).click();
  await expect(page.locator('.dialog-layer')).toHaveCount(0);
  await waitForCardStatus(page, 'batch-a.bin', 'completed', 20_000);
  await waitForCardStatus(page, 'batch-b.bin', 'completed', 20_000);
  await expectFileMatchesPattern(path.join(env.downloadDir, 'batch-a.bin'), 8_192);
  await expectFileMatchesPattern(path.join(env.downloadDir, 'batch-b.bin'), 8_192);
  expectNoPageErrors(errors);
});

test('at7_locations_folder_browser_mkdir_save_and_download_into_new_location', async ({ page }) => {
  test.setTimeout(60_000);
  const env = e2eEnv();
  const errors = collectErrors(page);
  await silenceClipboard(page);
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.goto(`${env.daemonUrl}/locations`);
  await expect(page.getByRole('heading', { name: 'Download locations' })).toBeVisible();
  await page.getByRole('button', { name: 'Add location' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Add location' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Browse…' }).click();
  await expect(dialog.getByRole('heading', { name: 'Choose a folder' })).toBeVisible();

  const browser = dialog.locator('.folder-browser');
  await expect(browser).toBeVisible();
  await browser.locator('.folder-browser__path input').fill(env.downloadDir);
  const listResponse = page.waitForResponse(
    (response) => response.url().includes('/api/fs/list') && response.request().method() === 'GET',
  );
  await dialog.getByRole('button', { name: 'Go', exact: true }).click();
  await listResponse;
  await expect(dialog.locator('.folder-footer__path')).toHaveText(env.downloadDir);

  await dialog.getByRole('button', { name: 'New folder' }).click();
  await dialog.getByLabel('New folder name').fill('e2e-custom');
  const mkdirResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/api/fs/mkdir') && response.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Create' }).click();
  await mkdirResponse;
  const customDir = path.join(env.downloadDir, 'e2e-custom');
  await expect(dialog.locator('.folder-footer__path')).toHaveText(customDir);
  await expect.poll(() => fs.existsSync(customDir)).toBe(true);

  await dialog.getByRole('button', { name: 'Use this folder' }).click();
  await expect(dialog.getByRole('heading', { name: 'Add location' })).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Folder' })).toHaveValue(customDir);
  await dialog.getByRole('textbox', { name: 'Name' }).fill('E2E Custom');
  await dialog.getByRole('radio', { name: 'Movies' }).click();
  await expect(dialog.getByRole('radio', { name: 'Movies' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  const saveResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/locations') && response.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Save' }).click();
  await saveResponse;
  await expect(dialog).toBeHidden();
  const row = page.locator('.location-row').filter({ hasText: 'E2E Custom' });
  await expect(row).toBeVisible();
  await expect(row.locator('.location-row__path')).toHaveText(customDir);

  const addDialog = await openAddDialog(page, env.daemonUrl);
  await fillLinks(addDialog, `${env.fixtureUrl}/files/sized/in-custom.bin?size=8192`);
  const preview = await showPreview(addDialog);
  await expect(preview).toHaveAttribute('data-state', 'ready', { timeout: 20_000 });
  await expect(preview.locator('.preview-card__name')).toHaveText('in-custom.bin');
  const chip = addDialog.getByRole('radio', { name: 'E2E Custom' });
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(chip).toHaveAttribute('aria-checked', 'true');
  await startSinglePreview(addDialog);
  await waitForCardStatus(page, 'in-custom.bin', 'completed', 20_000);
  await expectFileMatchesPattern(path.join(customDir, 'in-custom.bin'), 8_192);
  expectNoPageErrors(errors);
});

test('at3_pause_resume_and_daemon_restart_mid_download_completes', async ({ page }) => {
  test.setTimeout(120_000);
  const env = e2eEnv();
  const errors = collectErrors(page);
  await silenceClipboard(page);
  await page.setViewportSize({ width: 1280, height: 900 });

  let daemon: IsolatedDaemon | null = await spawnIsolatedDaemon('at3');
  try {
    const workspace = daemon.workspace;
    await page.goto(`${workspace.url}/`);
    const addButton = page.locator('.app-header__add');
    await expect(addButton).toBeEnabled({ timeout: 15_000 });
    await addButton.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await fillLinks(dialog, `${env.fixtureUrl}/files/sized/resume-me.bin?size=1048576&rate=131072`);
    const preview = await showPreview(dialog);
    await expect(preview).toHaveAttribute('data-state', 'ready', { timeout: 20_000 });
    await expect(preview.locator('.preview-card__name')).toHaveText('resume-me.bin');
    await startSinglePreview(dialog);

    const card = downloadCard(page, 'resume-me.bin');
    await expect(card).toHaveAttribute('data-status', 'downloading', { timeout: 20_000 });
    await expect
      .poll(async () => {
        const value = await card.locator('.progress').getAttribute('aria-valuenow');
        return Number(value ?? '0');
      })
      .toBeGreaterThan(0);

    await page.getByRole('button', { name: 'Pause resume-me.bin' }).click();
    await expect(card).toHaveAttribute('data-status', 'paused', { timeout: 10_000 });
    await expect(card.locator('.status-label')).toContainText('Paused');
    await page.getByRole('button', { name: 'Resume resume-me.bin' }).click();
    await expect(card).toHaveAttribute('data-status', 'downloading', { timeout: 10_000 });
    await expect(card).not.toHaveAttribute('data-status', 'completed');

    const stopExit = await stopIsolatedDaemon(daemon);
    expect(stopExit.code).toBe(0);
    expect(listAria2Pids(workspace)).toEqual([]);

    daemon = await startDaemonInWorkspace(workspace);
    await expect(card).toHaveAttribute('data-status', 'completed', { timeout: 60_000 });
    await expectFileMatchesPattern(path.join(workspace.downloadDir, 'resume-me.bin'), 1_048_576);

    await page.close();
    expectNoPageErrors(errors, [EXPECTED_RESTART_CONSOLE_ERROR]);

    const finalExit = await stopIsolatedDaemon(daemon);
    expect(finalExit.code).toBe(0);
    expect(listAria2Pids(workspace)).toEqual([]);
    daemon = null;
  } finally {
    if (daemon !== null) {
      const leftover = daemon;
      await stopIsolatedDaemonQuietly(leftover);
    }
  }
});

test('at10_kill_aria2_shows_engine_restarting_and_recovers', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await silenceClipboard(page);
  await page.setViewportSize({ width: 1280, height: 900 });

  let daemon: IsolatedDaemon | null = await spawnIsolatedDaemon('at10');
  try {
    const workspace = daemon.workspace;
    await page.goto(`${workspace.url}/`);
    await expect(page.locator('.header-stats--quiet')).toContainText('Idle');
    expect((await fetchHealth(workspace.url)).engine_state).toBe('running');

    const originalPids = listAria2Pids(workspace);
    expect(originalPids.length).toBeGreaterThan(0);
    killProcesses(originalPids);
    const restartedPid = await waitForNewAria2Pid(workspace, originalPids, 5_000);
    // The single-kill restart window is about 2 s, the same as the banner's
    // delay; killing the restarted engine once more keeps the restarting state
    // long enough for the real UI banner to become observable.
    killProcesses([restartedPid]);

    const banner = page.locator('.connection-banner');
    await expect(banner).toContainText('Download engine restarting', { timeout: 10_000 });
    await expect(banner).toHaveCount(0, { timeout: 15_000 });
    await waitForEngineState(workspace.url, 'running', 15_000);
    expect((await fetchHealth(workspace.url)).engine_state).toBe('running');
    await expect(page.locator('.connection-banner')).toHaveCount(0);
    await expect(page.locator('.header-stats--quiet')).toContainText('Idle');

    await page.close();
    expectNoPageErrors(errors);

    const exit = await stopIsolatedDaemon(daemon);
    expect(exit.code).toBe(0);
    expect(listAria2Pids(workspace)).toEqual([]);
    daemon = null;
  } finally {
    if (daemon !== null) {
      const leftover = daemon;
      await stopIsolatedDaemonQuietly(leftover);
    }
  }
});

test('at14_magnet_probe_skips_when_offline_or_no_peers', async ({ page }) => {
  if (process.env.SANGRIA_E2E_MAGNET !== '1') {
    test.skip(true, 'Offline/CI default: set SANGRIA_E2E_MAGNET=1 to probe live magnet peers');
    return;
  }
  test.setTimeout(120_000);
  const env = e2eEnv();
  const errors = collectErrors(page);
  await silenceClipboard(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  const before = new Set(fs.existsSync(env.downloadDir) ? fs.readdirSync(env.downloadDir) : []);

  const dialog = await openAddDialog(page, env.daemonUrl);
  const magnet =
    'magnet:?xt=urn:btih:43519d14444904f6015e1a0d92018068fb0a49fa' +
    '&dn=ubuntu-24.04.5.1-desktop-amd64.iso&xl=6250332160';
  await fillLinks(dialog, magnet);
  const preview = await showPreview(dialog);
  await expect(preview).toContainText('Magnet');
  await expect(preview).toHaveAttribute('data-state', 'ready', { timeout: 90_000 });
  await expect(preview.locator('.preview-card__name')).toContainText('ubuntu-24.04');
  await expect(preview.locator('.preview-card__facts')).toContainText(/GiB|MiB/);
  await expect(preview.locator('.preview-files__item').first()).toBeVisible();
  await expect(preview).toContainText(/files?/);

  const after = new Set(fs.existsSync(env.downloadDir) ? fs.readdirSync(env.downloadDir) : []);
  expect([...after].sort()).toEqual([...before].sort());
  await preview.getByRole('button', { name: /^Cancel / }).click();
  await expect(page.locator('.dialog-layer')).toHaveCount(0);
  expectNoPageErrors(errors);
});
