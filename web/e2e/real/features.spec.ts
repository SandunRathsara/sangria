import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test as base, type Page } from '@playwright/test';
import type { Download, Probe, StateSnapshot } from '../../src/lib/api/types';
import {
  collectErrors,
  downloadCard,
  e2eEnv,
  expectFileAbsent,
  expectFileMatchesPattern,
  expectNoPageErrors,
  fillLinks,
  openAddDialog,
  resetFixture,
  showPreview,
  silenceClipboard,
  spawnIsolatedDaemon,
  startDaemonInWorkspace,
  startSinglePreview,
  stopIsolatedDaemon,
  waitForCardStatus,
  type IsolatedWorkspace,
} from './helpers';

type Host = IsolatedWorkspace & { restart: () => Promise<void> };

const test = base.extend<{ host: Host }>({
  host: async ({ page }, use) => {
    await silenceClipboard(page);
    let daemon = await spawnIsolatedDaemon('features', {
      maxConcurrentDownloads: 1,
      stallTimeoutSeconds: 2,
    });
    const { workspace } = daemon;
    // Close the EventSource before SIGTERM. stopIsolatedDaemon also checks
    // that no aria2 process remains in this workspace.
    async function stop() {
      try {
        if (!page.isClosed()) await page.goto('about:blank');
      } finally {
        expect((await stopIsolatedDaemon(daemon)).code).toBe(0);
      }
    }
    async function restart() {
      await stop();
      daemon = await startDaemonInWorkspace(workspace);
    }
    try {
      await use({ ...workspace, restart });
    } finally {
      await stop();
    }
  },
});

test.setTimeout(60_000);

async function getJson(url: string) {
  const response = await fetch(url, { headers: { Connection: 'close' } });
  expect(response.status, url).toBe(200);
  return response.json();
}

function state(host: Host): Promise<StateSnapshot> {
  return getJson(`${host.url}/api/state`);
}

function mutation(page: Page, url: string, method = 'POST') {
  return page.waitForResponse((r) => r.url() === url && r.request().method() === method);
}

async function previewFile(page: Page, host: Host, filename: string) {
  const dialog = await openAddDialog(page, host.url);
  await fillLinks(dialog, `${e2eEnv().fixtureUrl}/files/${filename}`);
  const card = await showPreview(dialog);
  await expect(card).toHaveAttribute('data-state', 'ready', { timeout: 20_000 });
  return dialog;
}

type BValue = string | Buffer | number | BValue[] | { [key: string]: BValue };

function bencode(value: BValue): Buffer {
  if (typeof value === 'number') return Buffer.from(`i${value}e`);
  if (typeof value === 'string' || Buffer.isBuffer(value)) {
    const bytes = Buffer.from(value);
    return Buffer.concat([Buffer.from(`${bytes.length}:`), bytes]);
  }
  const list = Array.isArray(value);
  const items = list
    ? value
    : Object.keys(value)
        .sort()
        .flatMap((key) => [key, value[key]]);
  return Buffer.concat([Buffer.from(list ? 'l' : 'd'), ...items.map(bencode), Buffer.from('e')]);
}

function torrent() {
  // One piece per file. Private, with no trackers, web seeds or peer sources.
  const length = 16_384;
  const files = ['first.bin', 'second.bin'].map((name) => ({ length, path: [name] }));
  const hashes = files.map((_, i) => createHash('sha1').update(Buffer.alloc(length, i)).digest());
  return bencode({
    info: {
      name: 'Bundle',
      'piece length': length,
      pieces: Buffer.concat(hashes),
      files,
      private: 1,
    },
  });
}

test('torrent selection and private metadata survive restart until removal', async ({
  page,
  host,
}) => {
  const errors = collectErrors(page);
  const dialog = await openAddDialog(page, host.url);
  const upload = mutation(page, `${host.url}/api/probes/torrent`);
  const bytes = torrent();
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'bundle.torrent',
    mimeType: 'application/x-bittorrent',
    buffer: bytes,
  });
  const response = await upload;
  expect(response.status()).toBe(200);
  const probe: Probe = await response.json();
  expect(probe).toMatchObject({ kind: 'torrent', status: 'ready', file_count: 2 });
  expect(probe.files.map((file) => file.index)).toEqual([1, 2]);
  const checks = dialog.getByRole('checkbox');
  await expect(checks).toHaveCount(2);
  await checks.nth(1).uncheck();
  await expect(checks.first()).toBeChecked();
  const start = mutation(page, `${host.url}/api/downloads`);
  await startSinglePreview(dialog);
  const created = await start;
  expect(created.status()).toBe(201);
  expect(created.request().postDataJSON()).toMatchObject({ probe_id: probe.id, select_files: [1] });
  const { id }: Download = await created.json();
  const url = `${host.url}/api/downloads/${id}`;
  const dir = path.join(host.dataDir, 'torrents');
  const file = path.join(dir, `${id}.torrent`);
  async function verifySelection() {
    await expect
      .poll(() => getJson(url))
      .toMatchObject({
        id,
        kind: 'torrent',
        files: [
          { index: 1, selected: true },
          { index: 2, selected: false },
        ],
      });
    expect(fs.statSync(dir).mode & 0o777).toBe(0o700);
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    expect(fs.readFileSync(file).equals(bytes)).toBe(true);
  }
  await verifySelection();
  await downloadCard(page, 'Bundle').locator('.download-card__link').click();
  const skipped = page.locator('.file-list__item[data-skipped=true]');
  await expect(skipped).toContainText('second.bin');
  await expect(skipped.locator('.file-list__skipped')).toHaveText('Skipped');
  await host.restart();
  await verifySelection();
  const removed = await page.request.delete(`${url}?delete_files=true`, { data: {} });
  expect(removed.status()).toBe(204);
  await expectFileAbsent(file);
  expectNoPageErrors(errors);
});

test('speed preset and custom cap update live and persist until Unlimited', async ({
  page,
  host,
}) => {
  const errors = collectErrors(page);
  const settings = `${host.url}/api/settings`;
  const cap = page.locator('.header-cap');
  const limit = async () => (await state(host)).server.max_overall_download_limit_bps;
  await page.goto(`${host.url}/settings`);
  const preset = page.locator('button[data-bps="10485760"]');
  const patch = mutation(page, settings, 'PATCH');
  await preset.click();
  expect((await patch).status()).toBe(200);
  await expect(preset).toHaveAttribute('aria-pressed', 'true');
  expect(await limit()).toBe(10 * 1024 ** 2);
  await page.getByLabel('Custom (MiB/s)').fill('3.5');
  const custom = mutation(page, settings, 'PATCH');
  await page.getByRole('button', { name: 'Apply' }).click();
  expect((await custom).status()).toBe(200);
  expect(await limit()).toBe(3.5 * 1024 ** 2);
  expect(fs.statSync(path.join(host.dataDir, 'settings.json')).mode & 0o777).toBe(0o600);
  await page.getByRole('link', { name: 'Back' }).click();
  await expect(cap).toContainText(/Cap 3\.5\s*MiB\/s/);
  await host.restart();
  expect(await limit()).toBe(3.5 * 1024 ** 2);
  await page.goto(host.url);
  await expect(cap).toContainText(/Cap 3\.5\s*MiB\/s/);
  // Change it outside the browser so only a live update can clear the badge.
  const reset = await page.request.patch(settings, { data: { max_overall_download_limit_bps: 0 } });
  expect(reset.status()).toBe(200);
  await expect(cap).toHaveCount(0);
  expect(await limit()).toBe(0);
  expectNoPageErrors(errors);
});

test('queue menu changes aria2 positions and row order behind one active job', async ({
  page,
  host,
}) => {
  const errors = collectErrors(page);
  // Dry-run probes also need an aria2 slot. Resolve all three before
  // occupying the only slot with the throttled transfer.
  const files = ['slow.bin?rate=16384', 'sized/a.bin?rate=4096', 'sized/b.bin?rate=4096'];
  const text = files.map((name) => `${e2eEnv().fixtureUrl}/files/${name}`).join('\n');
  const result = await page.request.post(`${host.url}/api/probes`, { data: { text } });
  expect(result.status()).toBe(200);
  const { probes }: { probes: Probe[] } = await result.json();
  expect(probes).toHaveLength(3);
  await expect
    .poll(async () => (await state(host)).probes.map((p) => p.status), { timeout: 20_000 })
    .toEqual(['ready', 'ready', 'ready']);
  const location = (await state(host)).locations.find((item) => item.is_default);
  async function start(probe: Probe) {
    const response = await page.request.post(`${host.url}/api/downloads`, {
      data: { probe_id: probe.id, location_id: location?.id, dir: null, name: null },
    });
    expect(response.status()).toBe(201);
    return (await response.json()) as Download;
  }
  await page.goto(host.url);
  await start(probes[0]);
  await waitForCardStatus(page, 'slow.bin', 'downloading');
  const a = await start(probes[1]);
  await waitForCardStatus(page, a.name, 'queued');
  const b = await start(probes[2]);
  const group = page.locator('.download-group').filter({
    has: page.locator('.download-group__heading', { hasText: 'Queued' }),
  });

  async function order(first: Download, second: Download) {
    await expect
      .poll(async () => {
        const { downloads } = await state(host);
        return downloads
          .filter((d) => d.status === 'queued')
          .map((d) => [d.queue_position, d.id])
          .sort();
      })
      .toEqual([
        [0, first.id],
        [1, second.id],
      ]);
    await expect(group.locator('.download-card__name')).toHaveText([first.name, second.name]);
    await expect(group.locator('.download-card__queue-position')).toHaveText([
      '#1 in queue',
      '#2 in queue',
    ]);
  }

  async function move(item: Download, action: string, label: string) {
    await downloadCard(page, item.name)
      .getByRole('button', { name: /^More actions:/ })
      .click();
    const result = mutation(page, `${host.url}/api/downloads/${item.id}/queue`);
    await page.getByRole('menuitem', { name: label }).click();
    const response = await result;
    expect(response.status()).toBe(200);
    expect(response.request().postDataJSON()).toEqual({ action });
  }

  await order(a, b);
  await move(b, 'top', 'Move to top');
  await order(b, a);
  await move(a, 'up', 'Move up');
  await order(a, b);
  await move(a, 'down', 'Move down');
  await order(b, a);
  // Free the slot and verify aria2 actually starts the reordered head.
  await page.getByRole('button', { name: 'Pause slow.bin' }).click();
  await waitForCardStatus(page, b.name, 'downloading');
  await expect(downloadCard(page, a.name)).toHaveAttribute('data-status', 'queued');
  expectNoPageErrors(errors);
});

test('space warning preserves the probe for Start anyway', async ({ page, host }) => {
  const errors = collectErrors(page);
  const dialog = await previewFile(page, host, 'huge-head.bin');
  const url = `${host.url}/api/downloads`;
  const huge = 100 * 1024 ** 4;
  const [probe] = (await state(host)).probes;
  expect(probe).toMatchObject({ status: 'ready', total_bytes: huge });
  const denied = mutation(page, url);
  await dialog.getByRole('button', { name: 'Start download' }).click();
  const response = await denied;
  expect(response.status()).toBe(422);
  expect(response.request().postDataJSON().probe_id).toBe(probe.id);
  const { error } = await response.json();
  expect(error.code).toBe('insufficient_space');
  expect(error.needed_bytes).toBe(huge);
  expect(error.available_bytes).toBeGreaterThanOrEqual(0);
  expect(error.available_bytes).toBeLessThan(huge);
  expect(await getJson(`${host.url}/api/probes/${probe.id}`)).toMatchObject({
    status: 'ready',
    total_bytes: huge,
  });
  expect((await state(host)).downloads).toHaveLength(0);
  const notice = dialog.locator('.notice[data-tone=danger]');
  await expect(notice).toContainText(/Needs .*but only .* is free on this drive/);
  const allowed = mutation(page, url);
  await notice.getByRole('button', { name: 'Start anyway' }).click();
  const created = await allowed;
  expect(created.status()).toBe(201);
  expect(created.request().postDataJSON()).toMatchObject({
    probe_id: probe.id,
    ignore_space_check: true,
  });
  await waitForCardStatus(page, 'huge-head.bin', 'completed');
  await expectFileMatchesPattern(path.join(host.downloadDir, 'huge-head.bin'), 65_536);
  expectNoPageErrors(errors, [/status of 422 .*\(http:\/\/127\.0\.0\.1:\d+\/api\/downloads\)$/]);
});

test('zero progress changes Connecting to Stalled and Retry reconnects', async ({ page, host }) => {
  const errors = collectErrors(page);
  const { fixtureUrl } = e2eEnv();
  await resetFixture(fixtureUrl);
  const dialog = await previewFile(page, host, 'stalled.bin');
  const start = mutation(page, `${host.url}/api/downloads`);
  await startSinglePreview(dialog);
  const { id }: Download = await (await start).json();
  const url = `${host.url}/api/downloads/${id}`;
  const card = await waitForCardStatus(page, 'stalled.bin', 'downloading');
  await expect(card).toContainText('Connecting…');
  await expect(card).not.toContainText('Stalled');
  expect(await getJson(url)).toMatchObject({
    stalled: false,
    stalled_since_ms: null,
    speed_bps: 0,
    completed_bytes: 0,
  });
  await expect(card).toHaveAttribute('data-stalled', 'true', { timeout: 10_000 });
  await expect(card).toContainText('Stalled');
  const stalled = await getJson(url);
  expect(stalled).toMatchObject({ stalled: true, speed_bps: 0, completed_bytes: 0 });
  expect(stalled.stalled_since_ms).toBeGreaterThan(0);
  const retry = card.getByRole('button', { name: 'Retry stalled.bin' });
  await expect(retry).toBeVisible();
  const release = await page.request.post(`${fixtureUrl}/__control/stall?retry`);
  expect(release.status()).toBe(200);
  expect((await release.json()).held).toBeGreaterThan(0);
  const retried = mutation(page, `${url}/retry`);
  await retry.click();
  expect((await retried).status()).toBe(200);
  await waitForCardStatus(page, 'stalled.bin', 'completed');
  expect(await getJson(url)).toMatchObject({
    status: 'completed',
    stalled: false,
    stalled_since_ms: null,
  });
  await expectFileMatchesPattern(path.join(host.downloadDir, 'stalled.bin'), 65_536);
  expectNoPageErrors(errors);
});

test('failed download detail suggests checking a missing source link', async ({ page, host }) => {
  const errors = collectErrors(page);
  const dialog = await openAddDialog(page, host.url);
  await fillLinks(dialog, `${e2eEnv().fixtureUrl}/files/404.bin`);
  const preview = await showPreview(dialog);
  await expect(preview).toHaveAttribute('data-state', 'failed', { timeout: 20_000 });
  await preview.getByRole('button', { name: 'Start anyway' }).click();
  const card = await waitForCardStatus(page, '404.bin', 'failed');
  await card.locator('.download-card__link').click();
  const detail = page.locator('article.detail');
  await expect(detail.locator('.notice')).toContainText('File not found on the server.');
  const hint = detail.locator('.detail__next-step');
  await expect(hint).toContainText('Suggested next step');
  await expect(hint).toContainText(
    'Open the source link in a browser to check if the file moved or expired.',
  );
  expectNoPageErrors(errors);
});
