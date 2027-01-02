import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createServer, type ViteDevServer } from 'vite';

interface MockServer {
  port: number;
  url: string;
  start(): Promise<{ port: number; url: string }>;
  close(): Promise<void>;
}

const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

let mock: MockServer;
let vite: ViteDevServer;
let baseUrl = '';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      const location = message.location();
      const where = location.url ? ` (${location.url})` : '';
      errors.push(message.text() + where);
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

async function resetMock(scenario = 'populated'): Promise<void> {
  const response = await fetch(`${mock.url}/__mock/reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenario }),
  });
  if (!response.ok) throw new Error(`mock reset failed: ${response.status}`);
}

async function freePort(): Promise<number> {
  return await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

function tab(page: Page, label: string) {
  return page.locator('.filter-tabs__tab', { hasText: label });
}

function expectedDayHeading(ms: number, nowMs = Date.now()): string {
  const date = new Date(ms);
  const now = new Date(nowMs);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(date, now)) return 'Today';
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameDay(date, yesterday)) return 'Yesterday';
  const options: Intl.DateTimeFormatOptions =
    date.getFullYear() === now.getFullYear()
      ? { weekday: 'long', day: 'numeric', month: 'long' }
      : { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

test.describe.configure({ mode: 'serial' });

test.describe('downloads list with mock daemon', () => {
  test.beforeAll(async () => {
    const mockModuleUrl = pathToFileURL(path.join(WEB_ROOT, 'mock', 'server.mjs')).href;
    const mockModule = (await import(mockModuleUrl)) as {
      createMockServer: (options?: { port?: number }) => MockServer;
    };
    mock = mockModule.createMockServer({ port: 0 });
    const started = await mock.start();
    const vitePort = await freePort();
    vite = await createServer({
      root: WEB_ROOT,
      configFile: false,
      plugins: [
        svelte(),
        {
          name: 'mock-downloads-favicon',
          configureServer(server) {
            server.middlewares.use((req, _res, next) => {
              if (req.url === '/favicon.ico') req.url = '/icon.svg';
              next();
            });
          },
        },
      ],
      logLevel: 'silent',
      server: {
        host: '127.0.0.1',
        port: vitePort,
        strictPort: true,
        proxy: {
          '/api': {
            target: started.url,
            changeOrigin: false,
          },
        },
      },
    });
    await vite.listen();
    const address = vite.httpServer?.address();
    if (!address || typeof address === 'string') {
      throw new Error('Could not resolve the Vite dev server port');
    }
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  test.afterAll(async () => {
    if (vite) await vite.close();
    if (mock) await mock.close();
  });

  test.beforeEach(async () => {
    await resetMock('populated');
  });

  test('populated_list_grouping_ordering_and_card_actions', async ({ page }) => {
    const errors = collectErrors(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${baseUrl}/`);

    await expect(tab(page, 'All').locator('.filter-tabs__count')).toHaveText('141');
    await expect(tab(page, 'Active').locator('.filter-tabs__count')).toHaveText('4');
    await expect(tab(page, 'Completed').locator('.filter-tabs__count')).toHaveText('131');
    await expect(tab(page, 'Failed').locator('.filter-tabs__count')).toHaveText('6');

    const headings = page.locator('.download-group__heading');
    await expect(headings.first()).toHaveText('In progress');
    await expect(headings.nth(1)).toHaveText('Queued');
    expect(await headings.count()).toBeGreaterThan(2);
    await expect(headings.nth(2)).toHaveText(expectedDayHeading(1798550002000));

    const firstGroup = page.locator('.download-group').first();
    await expect(firstGroup.locator('.download-card')).toHaveCount(3);
    const activeNames = await firstGroup.locator('.download-card__name').allTextContents();
    expect(activeNames).toEqual([
      'tool-2.4.1-linux-x86_64.tar.gz',
      'Ubuntu Desktop',
      'dataset.tar',
    ]);
    const activeStatuses = await firstGroup
      .locator('.download-card')
      .evaluateAll((elements) => elements.map((element) => element.getAttribute('data-status')));
    expect(activeStatuses).toEqual(['downloading', 'preparing', 'paused']);

    const queuedGroup = page.locator('.download-group').nth(1);
    await expect(queuedGroup.locator('.download-card')).toHaveCount(1);
    await expect(queuedGroup.locator('.download-card__name')).toHaveText(['queued-archive.tar.xz']);
    await expect(queuedGroup.locator('.download-card__queue-position')).toHaveText('#1 in queue');
    await expect(queuedGroup.getByRole('button', { name: /^More actions:/ })).toHaveCount(0);
    const actionWidths = await page
      .locator('.download-card__actions')
      .evaluateAll((elements) =>
        Array.from(
          new Set(elements.map((element) => Math.round(element.getBoundingClientRect().width))),
        ),
      );
    expect(actionWidths).toHaveLength(1);

    const todayGroup = page.locator('.download-group').nth(2);
    const todayNames = await todayGroup.locator('.download-card__name').allTextContents();
    expect(todayNames.slice(0, 2)).toEqual(['checksums.txt', 'missing-file.iso']);
    await expect(
      todayGroup.locator('.download-card', { hasText: 'checksums.txt' }),
    ).toHaveAttribute('data-status', 'completed');
    await expect(
      todayGroup.locator('.download-card', { hasText: 'missing-file.iso' }),
    ).toHaveAttribute('data-status', 'failed');

    const downloadingCard = page.locator('.download-card', {
      hasText: 'tool-2.4.1-linux-x86_64.tar.gz',
    });
    await expect(downloadingCard).toHaveAttribute('data-status', 'downloading');
    await page.getByRole('button', { name: 'Pause tool-2.4.1-linux-x86_64.tar.gz' }).click();
    await expect(downloadingCard).toHaveAttribute('data-status', 'paused');
    await expect(downloadingCard.locator('.status-label')).toHaveText('Paused');
    await page.getByRole('button', { name: 'Resume tool-2.4.1-linux-x86_64.tar.gz' }).click();
    await expect(downloadingCard).toHaveAttribute('data-status', 'downloading');

    const failedCard = page.locator('.download-card', { hasText: 'missing-file.iso' });
    await expect(failedCard).toHaveAttribute('data-status', 'failed');
    await page.getByRole('button', { name: 'Retry missing-file.iso' }).click();
    await expect(failedCard).toHaveAttribute('data-status', 'downloading');

    const completedCard = page.locator('.download-card', { hasText: 'checksums.txt' });
    await page.getByRole('button', { name: 'Remove checksums.txt' }).click();
    let dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Remove download?');
    await expect(dialog.locator('input[type="checkbox"]')).not.toBeChecked();
    await expect(dialog.getByRole('button', { name: 'Remove', exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(completedCard).toHaveCount(1);

    const queuedCard = page.locator('.download-card', { hasText: 'queued-archive.tar.xz' });
    await page.getByRole('button', { name: 'Remove queued-archive.tar.xz' }).click();
    dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('input[type="checkbox"]')).toBeChecked();
    await expect(dialog.getByRole('button', { name: 'Remove and delete files' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Remove and delete files' }).click();
    await expect(dialog).toBeHidden();
    await expect(queuedCard).toHaveCount(0);
    await expect(page.locator('.toast')).toContainText('Download and files removed');

    expect(errors).toEqual([]);
  });

  test('filters_search_and_empty_states', async ({ page }) => {
    const errors = collectErrors(page);
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(`${baseUrl}/`);
    await expect(tab(page, 'All').locator('.filter-tabs__count')).toHaveText('141');
    await expect(page.locator('.download-group').first()).toBeVisible();

    await tab(page, 'Active').click();
    await expect(page).toHaveURL(`${baseUrl}/?filter=active`);
    await expect(page.locator('.download-card')).toHaveCount(4);

    await tab(page, 'Completed').click();
    await expect(page).toHaveURL(`${baseUrl}/?filter=completed`);
    await expect(page.locator('.download-card')).toHaveCount(131);

    await tab(page, 'Failed').click();
    await expect(page).toHaveURL(`${baseUrl}/?filter=failed`);
    await expect(page.locator('.download-card')).toHaveCount(6);

    await tab(page, 'All').click();
    await expect(page).toHaveURL(`${baseUrl}/`);
    await expect(page.locator('.download-card')).toHaveCount(141);

    const search = page.getByRole('searchbox', { name: 'Search downloads' });
    await search.fill('tool-2.4.1');
    await expect(page.locator('.download-card')).toHaveCount(1);
    await expect(page.locator('.download-card__name')).toHaveText('tool-2.4.1-linux-x86_64.tar.gz');

    await search.fill('zzzz-no-match');
    await expect(page.locator('.download-card')).toHaveCount(0);
    await expect(page.locator('.empty-state__title')).toHaveText(
      'No downloads match “zzzz-no-match”',
    );
    await expect(page.locator('.empty-state__body')).toHaveCount(0);
    await page.locator('.empty-state').getByRole('button', { name: 'Clear search' }).click();
    await expect(search).toHaveValue('');
    await expect(page.locator('.download-card')).toHaveCount(141);

    await resetMock('empty');
    await page.reload();
    await expect(page.locator('.list-toolbar')).toHaveCount(0);
    await expect(page.locator('.empty-state__title')).toHaveText('No downloads yet');
    await expect(page.locator('.empty-state__body')).toHaveText(
      'Paste a link to save a file to homeserver.',
    );
    await expect(
      page.locator('.empty-state').getByRole('button', { name: 'Add download' }),
    ).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('bulk_actions_pause_all_resume_all_and_clear_finished', async ({ page }) => {
    const errors = collectErrors(page);
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(`${baseUrl}/`);
    await expect(tab(page, 'All').locator('.filter-tabs__count')).toHaveText('141');
    await expect(page.locator('.download-group').first()).toBeVisible();

    const menuButton = page.getByRole('button', { name: 'List actions' });
    const activeGroup = page.locator('.download-group').first();

    await menuButton.click();
    await expect(page.getByRole('menu', { name: 'List actions' })).toBeVisible();
    await page.getByRole('menuitem', { name: 'Pause all' }).click();
    await expect
      .poll(async () =>
        activeGroup
          .locator('.download-card')
          .evaluateAll((elements) =>
            elements.map((element) => element.getAttribute('data-status')),
          ),
      )
      .toEqual(['paused', 'paused', 'paused', 'paused']);

    await menuButton.click();
    await page.getByRole('menuitem', { name: 'Resume all' }).click();
    await expect
      .poll(async () =>
        activeGroup
          .locator('.download-card')
          .evaluateAll((elements) =>
            elements.map((element) => element.getAttribute('data-status')),
          ),
      )
      .toEqual(['downloading', 'downloading', 'downloading', 'downloading']);

    await menuButton.click();
    await page.getByRole('menuitem', { name: 'Clear finished' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Clear finished downloads?');
    await expect(dialog).toContainText('137 finished downloads');
    await expect(dialog).toContainText('homeserver');
    await dialog.getByRole('button', { name: 'Clear finished' }).click();
    await expect(dialog).toBeHidden();

    await expect(tab(page, 'Completed').locator('.filter-tabs__count')).toHaveText('0');
    await expect(tab(page, 'Failed').locator('.filter-tabs__count')).toHaveText('0');
    await expect(tab(page, 'All').locator('.filter-tabs__count')).toHaveText('4');
    await expect(page.locator('.download-card')).toHaveCount(4);

    await tab(page, 'Failed').click();
    await expect(page.locator('.empty-state__title')).toHaveText('No failed downloads');
    await page.locator('.empty-state').getByRole('button', { name: 'Show all' }).click();
    await expect(tab(page, 'All')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.download-card')).toHaveCount(4);

    expect(errors).toEqual([]);
  });

  test('queued_group_ordering_and_reorder_actions', async ({ page }) => {
    const errors = collectErrors(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await resetMock('queued_many');
    await page.goto(`${baseUrl}/`);

    const groups = page.locator('.download-group');
    await expect(groups.nth(0).locator('.download-group__heading')).toHaveText('In progress');
    await expect(groups.nth(0).locator('.download-card')).toHaveCount(3);
    await expect(groups.nth(1).locator('.download-group__heading')).toHaveText('Queued');

    const queuedGroup = page.locator('.download-group').filter({
      has: page.locator('.download-group__heading', { hasText: 'Queued' }),
    });
    const names = queuedGroup.locator('.download-card__name');
    await expect(names).toHaveText([
      'queued-third.iso',
      'queued-second.iso',
      'queued-archive.tar.xz',
    ]);
    await expect(queuedGroup.locator('.download-card__queue-position')).toHaveText([
      '#1 in queue',
      '#2 in queue',
      '#3 in queue',
    ]);

    const openMenu = async (cardName: string) => {
      const card = queuedGroup.locator('.download-card', { hasText: cardName });
      await card.getByRole('button', { name: /^More actions:/ }).click();
      return page.getByRole('menu', { name: 'More actions' });
    };

    const search = page.getByRole('searchbox', { name: 'Search downloads' });
    await search.fill('queued-archive.tar.xz');
    await expect(queuedGroup.locator('.download-card')).toHaveCount(1);
    await expect(queuedGroup.locator('.download-card__queue-position')).toHaveText('#3 in queue');
    let menu = await openMenu('queued-archive.tar.xz');
    await expect(menu.getByRole('menuitem', { name: 'Move to top' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expect(menu.getByRole('menuitem', { name: 'Move up' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expect(menu.getByRole('menuitem', { name: 'Move down' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await search.fill('');
    await expect(names).toHaveText([
      'queued-third.iso',
      'queued-second.iso',
      'queued-archive.tar.xz',
    ]);

    menu = await openMenu('queued-third.iso');
    await expect(menu.getByRole('menuitem', { name: 'Move to top' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expect(menu.getByRole('menuitem', { name: 'Move up' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expect(menu.getByRole('menuitem', { name: 'Move down' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();

    menu = await openMenu('queued-second.iso');
    const zIndexes = await page.evaluate(() => {
      const card = document.querySelector<HTMLElement>('.download-card[data-menu-open="true"]');
      const header = document.querySelector<HTMLElement>('.app-header');
      return {
        card: Number(card ? getComputedStyle(card).zIndex : Number.NaN),
        header: Number(header ? getComputedStyle(header).zIndex : Number.NaN),
      };
    });
    expect(zIndexes.card).toBeGreaterThan(0);
    expect(zIndexes.card).toBeLessThan(zIndexes.header);
    await menu.getByRole('menuitem', { name: 'Move up' }).click();
    await expect(names).toHaveText([
      'queued-second.iso',
      'queued-third.iso',
      'queued-archive.tar.xz',
    ]);

    menu = await openMenu('queued-archive.tar.xz');
    await expect(menu.getByRole('menuitem', { name: 'Move down' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await menu.getByRole('menuitem', { name: 'Move up' }).click();
    await expect(names).toHaveText([
      'queued-second.iso',
      'queued-archive.tar.xz',
      'queued-third.iso',
    ]);
    const stateAfterUp = (await (await fetch(`${mock.url}/api/state`)).json()) as {
      downloads: Array<{ name: string; status: string; queue_position: number | null }>;
    };
    const serverAfterUp = stateAfterUp.downloads
      .filter((d) => d.status === 'queued')
      .sort((a, b) => (a.queue_position ?? 0) - (b.queue_position ?? 0))
      .map((d) => d.name);
    expect(serverAfterUp).toEqual([
      'queued-second.iso',
      'queued-archive.tar.xz',
      'queued-third.iso',
    ]);

    menu = await openMenu('queued-second.iso');
    await menu.getByRole('menuitem', { name: 'Move down' }).click();
    await expect(names).toHaveText([
      'queued-archive.tar.xz',
      'queued-second.iso',
      'queued-third.iso',
    ]);
    const stateAfterDown = (await (await fetch(`${mock.url}/api/state`)).json()) as {
      downloads: Array<{ name: string; status: string; queue_position: number | null }>;
    };
    const serverAfterDown = stateAfterDown.downloads
      .filter((d) => d.status === 'queued')
      .sort((a, b) => (a.queue_position ?? 0) - (b.queue_position ?? 0))
      .map((d) => d.name);
    expect(serverAfterDown).toEqual([
      'queued-archive.tar.xz',
      'queued-second.iso',
      'queued-third.iso',
    ]);

    menu = await openMenu('queued-third.iso');
    await menu.getByRole('menuitem', { name: 'Move to top' }).click();
    await expect(names).toHaveText([
      'queued-third.iso',
      'queued-archive.tar.xz',
      'queued-second.iso',
    ]);

    await tab(page, 'Active').click();
    await expect(page.locator('.download-group__heading').nth(0)).toHaveText('In progress');
    await expect(page.locator('.download-group__heading').nth(1)).toHaveText('Queued');
    await expect(page.locator('.download-card')).toHaveCount(6);

    expect(errors).toEqual([]);
  });

  test('stalled_download_retry_and_failed_detail_next_step', async ({ page }) => {
    const errors = collectErrors(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { readText: async () => '' },
      });
    });
    await page.goto(`${baseUrl}/`);

    await page.getByRole('button', { name: 'Add download' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Links').fill('https://stalled.test/slow.iso');
    await dialog.getByRole('button', { name: 'Show preview' }).click();
    await expect(dialog.locator('.preview-card')).toBeVisible();
    await dialog.getByRole('button', { name: 'Start download' }).click();
    await expect(dialog).toBeHidden();

    const stalledCard = page.locator('.download-card', { hasText: 'slow.iso' });
    await expect(stalledCard).toHaveAttribute('data-status', 'downloading');
    await expect(stalledCard).toHaveAttribute('data-stalled', 'true');
    await expect(stalledCard).toContainText('Stalled');
    const retry = stalledCard.getByRole('button', { name: 'Retry slow.iso' });
    await expect(retry).toBeVisible();
    await retry.click();
    await expect(stalledCard).not.toHaveAttribute('data-stalled', 'true');
    await expect(stalledCard).not.toContainText('Stalled');
    await expect(stalledCard.getByRole('button', { name: 'Retry slow.iso' })).toHaveCount(0);

    await page.goto(`${baseUrl}/downloads/45`);
    const detail = page.locator('.detail');
    await expect(detail).toBeVisible();
    await expect(detail.locator('.notice')).toContainText('File not found on the server.');
    await expect(detail.locator('.detail__next-step')).toContainText('Suggested next step');
    await expect(detail.locator('.detail__next-step')).toContainText(
      'Open the source link in a browser to check if the file moved or expired.',
    );

    expect(errors).toEqual([]);
  });

  test('many_history_paging_and_2000_entry_responsiveness', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = collectErrors(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await resetMock('many_history');
    const started = Date.now();
    await page.goto(`${baseUrl}/`);

    await expect(tab(page, 'Completed').locator('.filter-tabs__count')).toHaveText('1990');
    await expect(tab(page, 'Failed').locator('.filter-tabs__count')).toHaveText('10');
    await expect(tab(page, 'Active').locator('.filter-tabs__count')).toHaveText('20');
    await expect(tab(page, 'All').locator('.filter-tabs__count')).toHaveText('2020');
    await expect(page.locator('.download-card')).toHaveCount(220);
    expect(Date.now() - started).toBeLessThan(5000);

    const loadOlder = page.getByRole('button', { name: 'Load older downloads' });
    await loadOlder.click();
    await expect(page.locator('.download-card')).toHaveCount(320);
    await expect(tab(page, 'Completed').locator('.filter-tabs__count')).toHaveText('1990');
    await expect(tab(page, 'Failed').locator('.filter-tabs__count')).toHaveText('10');

    for (let expected = 420; expected <= 2020; expected += 100) {
      await loadOlder.click();
      await expect(page.locator('.download-card')).toHaveCount(expected);
    }
    await expect(loadOlder).toHaveCount(0);

    const search = page.getByRole('searchbox', { name: 'Search downloads' });
    const searchStart = Date.now();
    await search.fill('active-20');
    await expect(page.locator('.download-card')).toHaveCount(1);
    await expect(page.locator('.download-card__name')).toHaveText('active-20.bin');
    expect(Date.now() - searchStart).toBeLessThan(1000);
    await page.locator('.search-field').getByRole('button', { name: 'Clear search' }).click();

    const tabStart = Date.now();
    await tab(page, 'Completed').click();
    await expect(page.locator('.download-card')).toHaveCount(1990);
    expect(Date.now() - tabStart).toBeLessThan(2000);
    await tab(page, 'Failed').click();
    await expect(page.locator('.download-card')).toHaveCount(10);
    await tab(page, 'Active').click();
    await expect(page.locator('.download-card')).toHaveCount(20);

    expect(errors).toEqual([]);
  });
});
