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
    expect(await headings.count()).toBeGreaterThan(2);
    await expect(headings.nth(1)).toHaveText(expectedDayHeading(1798550002000));

    const firstGroup = page.locator('.download-group').first();
    await expect(firstGroup.locator('.download-card')).toHaveCount(4);
    const activeNames = await firstGroup.locator('.download-card__name').allTextContents();
    expect(activeNames).toEqual([
      'tool-2.4.1-linux-x86_64.tar.gz',
      'Ubuntu Desktop',
      'queued-archive.tar.xz',
      'dataset.tar',
    ]);
    const activeStatuses = await firstGroup
      .locator('.download-card')
      .evaluateAll((elements) => elements.map((element) => element.getAttribute('data-status')));
    expect(activeStatuses).toEqual(['downloading', 'preparing', 'queued', 'paused']);

    const todayGroup = page.locator('.download-group').nth(1);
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
    await expect(page.locator('.empty-state__body')).toHaveText(
      'Check the spelling or search in all downloads.',
    );
    await page.locator('.empty-state').getByRole('button', { name: 'Clear search' }).click();
    await expect(search).toHaveValue('');
    await expect(page.locator('.download-card')).toHaveCount(141);

    await resetMock('empty');
    await page.reload();
    await expect(page.locator('.list-toolbar')).toHaveCount(0);
    await expect(page.locator('.empty-state__title')).toHaveText('No downloads yet');
    await expect(page.locator('.empty-state__body')).toHaveText(
      'Paste a link and Sangria downloads the file to homeserver, even after you close this app.',
    );
    await expect(page.locator('.empty-state__add')).toBeVisible();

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
    await expect(dialog).toContainText('137 completed and failed downloads');
    await expect(dialog).toContainText('homeserver');
    await dialog.getByRole('button', { name: 'Clear finished' }).click();
    await expect(dialog).toBeHidden();

    await expect(tab(page, 'Completed').locator('.filter-tabs__count')).toHaveText('0');
    await expect(tab(page, 'Failed').locator('.filter-tabs__count')).toHaveText('0');
    await expect(tab(page, 'All').locator('.filter-tabs__count')).toHaveText('4');
    await expect(page.locator('.download-card')).toHaveCount(4);

    await tab(page, 'Failed').click();
    await expect(page.locator('.empty-state__title')).toHaveText('No failed downloads');
    await page.locator('.empty-state').getByRole('button', { name: 'Show all downloads' }).click();
    await expect(tab(page, 'All')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.download-card')).toHaveCount(4);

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
