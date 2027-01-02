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

interface StartDownloadBody {
  probe_id: number;
  location_id: number | null;
  dir: string | null;
  name: string | null;
  select_files?: number[] | null;
  ignore_space_check?: boolean;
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

async function silenceClipboard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'clipboard', {
      configurable: true,
      get() {
        return {
          readText: async () => '',
        };
      },
    });
  });
}

async function bumpMagnetFileCount(page: Page, from: number, to: number): Promise<void> {
  await page.addInitScript(
    (options: { from: number; to: number }) => {
      const original = EventSource.prototype.addEventListener;
      EventSource.prototype.addEventListener = function (
        this: EventSource,
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        listenerOptions?: boolean | AddEventListenerOptions,
      ) {
        if (type !== 'probe' || typeof listener !== 'function') {
          if (listener !== null) original.call(this, type, listener, listenerOptions);
          return;
        }
        const wrapped = (event: Event) => {
          const message = event as MessageEvent<string>;
          try {
            const data = JSON.parse(message.data) as {
              kind?: string;
              status?: string;
              file_count?: number;
            };
            if (
              data.kind === 'magnet' &&
              data.status === 'ready' &&
              data.file_count === options.from
            ) {
              data.file_count = options.to;
              return listener(new MessageEvent('probe', { data: JSON.stringify(data) }));
            }
          } catch {
            // Fall through to the unmodified event.
          }
          return listener(event);
        };
        return original.call(this, type, wrapped, listenerOptions);
      } as EventSource['addEventListener'];
    },
    { from, to },
  );
}

test.describe.configure({ mode: 'serial' });

test.describe('previews and location chips with mock daemon', () => {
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
          name: 'mock-previews-favicon',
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

  test('http_preview_ready_rename_and_start', async ({ page }) => {
    const errors = collectErrors(page);
    await silenceClipboard(page);
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(`${baseUrl}/?add=1`);

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Links').fill('https://slow.test/original-name.iso');
    await dialog.getByRole('button', { name: 'Show preview' }).click();

    const card = dialog.locator('.preview-card');
    await expect(card).toHaveCount(1);
    await expect(card).toHaveAttribute('aria-busy', 'true');
    await expect(card).toContainText('Checking link…');
    await expect(card).toContainText('HTTP');
    await expect(card).toContainText('slow.test');

    await expect(card).not.toHaveAttribute('aria-busy', 'true', { timeout: 6000 });
    await expect(card).toContainText(/500\.0.MiB/);
    await expect(card).toContainText('original-name.iso');
    await expect(card.getByRole('button', { name: 'Edit file name' })).toBeVisible();

    await card.getByRole('button', { name: 'Edit file name' }).click();
    const nameInput = card.getByRole('textbox', { name: 'File name' });
    await expect(nameInput).toHaveValue('original-name.iso');
    const selection = await nameInput.evaluate((element) => {
      const input = element as HTMLInputElement;
      return { start: input.selectionStart, end: input.selectionEnd };
    });
    expect(selection).toEqual({ start: 0, end: 'original-name'.length });

    const startButton = card.getByRole('button', { name: 'Start download' });
    await nameInput.fill('bad/name.iso');
    await expect(card.locator('.field__error')).toContainText('A file name can’t contain / or \\');
    await expect(startButton).toBeDisabled();

    await nameInput.fill('renamed-file.iso');
    await expect(card.locator('.field__error')).toHaveCount(0);
    await expect(startButton).toBeEnabled();
    await nameInput.press('Enter');
    await expect(card.getByRole('textbox', { name: 'File name' })).toHaveCount(0);
    await expect(card.locator('.preview-card__name')).toHaveText('renamed-file.iso');

    await card.getByRole('radio', { name: 'Movies' }).click();
    await expect(card.getByRole('radio', { name: 'Movies' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(card.getByRole('radio', { name: 'Downloads' })).toHaveAttribute(
      'aria-checked',
      'false',
    );

    const requestPromise = page.waitForRequest(
      (request) => request.url().endsWith('/api/downloads') && request.method() === 'POST',
    );
    await startButton.click();
    const request = await requestPromise;
    const body = request.postDataJSON() as StartDownloadBody;
    expect(body.probe_id).toBeGreaterThan(0);
    expect(body.location_id).toBe(2);
    expect(body.dir).toBeNull();
    expect(body.name).toBe('renamed-file.iso');

    await expect(page.locator('.dialog-layer')).toHaveCount(0);
    await expect(
      page.locator('.download-card').filter({ hasText: 'renamed-file.iso' }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('magnet_probing_to_ready_files_and_duplicate_notice', async ({ page }) => {
    const errors = collectErrors(page);
    await silenceClipboard(page);
    await bumpMagnetFileCount(page, 3, 5);
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(`${baseUrl}/?add=1`);

    const dialog = page.getByRole('dialog');
    await dialog
      .getByLabel('Links')
      .fill(
        'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=SlowMagnet&xl=314572800',
      );
    await dialog.getByRole('button', { name: 'Show preview' }).click();

    const card = dialog.locator('.preview-card');
    await expect(card).toHaveCount(1);
    await expect(card).toHaveAttribute('aria-busy', 'true');
    await expect(card).toContainText('Magnet');
    await expect(card).toContainText(/300\.0.MiB/);

    const probeLine = card.locator('.preview-card__probe');
    await expect(probeLine).toContainText('3 peers found', { timeout: 2500 });
    await expect(probeLine).toContainText(/\d+:\d{2} elapsed/);
    await expect(probeLine.locator('span[aria-hidden="true"]')).toContainText('elapsed');
    await expect(card.locator('.preview-files .skeleton').first()).toBeVisible();

    await expect(card).not.toHaveAttribute('aria-busy', 'true', { timeout: 6000 });
    await expect(card).toContainText('5 files');
    await expect(card.locator('.preview-files__item')).toHaveCount(4);
    await expect(card).toContainText('SlowMagnet/01 - First.bin');
    await expect(card).toContainText('and 2 more files');
    await expect(card.getByRole('button', { name: 'Edit file name' })).toHaveCount(0);

    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(page.locator('.dialog-layer')).toHaveCount(0);

    await page.goto(`${baseUrl}/?add=1`);
    const duplicateDialog = page.getByRole('dialog');
    await expect(duplicateDialog).toBeVisible();
    await duplicateDialog
      .getByLabel('Links')
      .fill('magnet:?xt=urn:btih:43519d14444904f6015e1a0d92018068fb0a49fa&dn=Ubuntu+Desktop');
    await duplicateDialog.getByRole('button', { name: 'Show preview' }).click();

    const duplicateCard = duplicateDialog.locator('.preview-card');
    await expect(duplicateCard).not.toHaveAttribute('aria-busy', 'true', { timeout: 4000 });
    await expect(duplicateCard.locator('.notice[data-tone="warning"]')).toContainText(
      'Already in your list and not finished.',
    );
    await expect(duplicateCard.getByRole('button', { name: 'Start download' })).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('late_probe_responses_do_not_overwrite_newer_live_events', async ({ page }) => {
    const errors = collectErrors(page);
    await silenceClipboard(page);
    // Hold each response until well after the mock has streamed the result (150 ms).
    await page.route(/\/api\/probes(\/\d+\/retry)?$/, async (route) => {
      const response = await route.fetch();
      await new Promise((resolve) => setTimeout(resolve, 700));
      await route.fulfill({ response });
    });
    await page.goto(`${baseUrl}/?add=1`);
    const dialog = page.getByRole('dialog');
    await dialog
      .getByLabel('Links')
      .fill('https://files.test/quick.iso\nhttps://notfound.test/missing.zip');
    await dialog.getByRole('button', { name: 'Show preview' }).click();

    const cards = dialog.locator('.preview-card');
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toHaveAttribute('data-state', 'ready', { timeout: 2000 });
    await expect(cards.nth(1)).toHaveAttribute('data-state', 'failed', { timeout: 2000 });

    const retried = page.waitForResponse(/\/retry$/);
    await cards.nth(1).getByRole('button', { name: 'Retry' }).click();
    await retried;
    await page.waitForTimeout(200); // Let the page apply the late response.
    await expect(cards.nth(1)).toHaveAttribute('data-state', 'failed', { timeout: 2000 });
    expect(errors).toEqual([]);
  });

  test('failed_probe_retry_and_start_anyway_plus_start_error', async ({ page }) => {
    const errors = collectErrors(page);
    await silenceClipboard(page);
    await page.setViewportSize({ width: 768, height: 1024 });

    let failStart = true;
    await page.route('**/api/downloads', async (route) => {
      if (route.request().method() === 'POST' && failStart) {
        failStart = false;
        await route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({
            error: { code: 'dir_unavailable', message: 'The folder is not writable.' },
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto(`${baseUrl}/?add=1`);
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Links').fill('https://notfound.test/missing.zip');
    await dialog.getByRole('button', { name: 'Show preview' }).click();

    const card = dialog.locator('.preview-card');
    await expect(card).toHaveCount(1);
    await expect(card).not.toHaveAttribute('aria-busy', 'true', { timeout: 4000 });
    await expect(card).toHaveAttribute('data-state', 'failed');
    await expect(card.locator('.glyph[data-tone="danger"]')).toBeVisible();
    await expect(card.locator('.preview-card__link')).toHaveText(
      'https://notfound.test/missing.zip',
    );
    await expect(card.locator('.notice[data-tone="danger"]')).toContainText(
      'File not found. The link may be old or mistyped.',
    );
    await expect(card.getByRole('button', { name: 'Start anyway' })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Retry' })).toBeVisible();

    const retryResponsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        /\/api\/probes\/\d+\/retry$/.test(new URL(response.url()).pathname),
    );
    await card.getByRole('button', { name: 'Retry' }).click();
    const retryResponse = await retryResponsePromise;
    expect(retryResponse.status()).toBe(200);
    const retryPayload = (await retryResponse.json()) as { status: string };
    expect(retryPayload.status).toBe('probing');
    await expect(card).toHaveAttribute('data-state', 'probing', { timeout: 1000 });
    await expect(card).toHaveAttribute('data-state', 'failed', { timeout: 4000 });

    await card.getByRole('button', { name: 'Start anyway' }).click();
    await expect(
      card.locator('.notice[data-tone="danger"]').filter({ hasText: 'Can’t save to' }),
    ).toContainText(
      'Can’t save to /home/sam/Downloads. The folder is missing or not writable. Choose another location.',
    );
    await expect(dialog).toBeVisible();

    await card.getByRole('button', { name: 'Start anyway' }).click();
    await expect(page.locator('.dialog-layer')).toHaveCount(0);
    await expect(page.locator('.download-card').filter({ hasText: 'missing.zip' })).toBeVisible();
    expect(errors.filter((message) => !message.includes('status of 422'))).toEqual([]);
  });

  test('batch_save_all_override_one_off_folder_and_start_all', async ({ page }) => {
    const errors = collectErrors(page);
    await silenceClipboard(page);
    await page.setViewportSize({ width: 900, height: 1000 });
    const downloadRequests: StartDownloadBody[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().endsWith('/api/downloads')) {
        downloadRequests.push(request.postDataJSON() as StartDownloadBody);
      }
    });

    await page.goto(`${baseUrl}/?add=1`);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog
      .getByLabel('Links')
      .fill('https://example.com/one.zip\nnot a link\nhttps://example.com/two.zip');
    await expect(dialog.locator('.link-input__summary')).toHaveText('2 valid, 1 not valid');
    await expect(dialog.locator('.invalid-list__item')).toContainText('Line 2: Not a link');
    await dialog.getByRole('button', { name: 'Show preview' }).click();

    await expect(dialog.getByRole('heading', { name: 'Add download' })).toBeVisible();
    await expect(dialog.locator('.add-preview__probe')).toHaveCount(2);
    const skipped = dialog.locator('.add-preview__skipped');
    await expect(skipped).toContainText('Not added');
    await expect(skipped.locator('.invalid-list__item')).toContainText('Line 2: Not a link');
    await expect(dialog.locator('.dialog__footer-text')).toHaveText('2 of 2 ready');

    const shared = dialog.locator('.save-to--shared');
    await expect(shared).toContainText('Save all to');
    await expect(shared.getByRole('radio', { name: 'Downloads' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    const firstCard = dialog.locator('.preview-card').filter({ hasText: 'one.zip' });
    const secondCard = dialog.locator('.preview-card').filter({ hasText: 'two.zip' });
    await expect(firstCard).toContainText('Downloads');
    await firstCard.getByRole('button', { name: 'Change' }).click();
    await expect(firstCard.locator('.location-chips')).toBeVisible();
    await firstCard.getByRole('radio', { name: 'Movies' }).click();
    await expect(firstCard.getByRole('radio', { name: 'Movies' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(shared.getByRole('radio', { name: 'Downloads' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    await shared.getByRole('button', { name: 'Other…' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(page.locator('.dialog-layer')).toHaveCount(1);
    await expect(dialog.getByRole('heading', { name: 'Choose a folder' })).toBeVisible();
    let browser = dialog.locator('.folder-browser');
    await browser.getByRole('button', { name: 'Videos' }).click();
    await expect(dialog.locator('.folder-footer__path')).toHaveText('/home/sam/Videos');
    await dialog.getByRole('button', { name: 'Use this folder' }).click();

    await expect(dialog.getByRole('heading', { name: 'Add download' })).toBeVisible();
    await expect(page.locator('.folder-browser')).toHaveCount(0);
    const oneOffChip = shared.getByRole('radio', { name: '/home/sam/Videos' });
    await expect(oneOffChip).toBeVisible();
    await expect(oneOffChip).toHaveAttribute('aria-checked', 'true');
    await expect(secondCard).toContainText('/home/sam/Videos');
    await expect(firstCard.locator('.save-to--compact')).toHaveAttribute('data-overridden', 'true');

    await shared.getByRole('button', { name: 'Other…' }).click();
    await expect(page.locator('.dialog-layer')).toHaveCount(1);
    browser = dialog.locator('.folder-browser');
    await expect(browser).toBeVisible();
    await browser.getByRole('button', { name: 'Videos' }).click();
    await expect(dialog.locator('.folder-footer__path')).toHaveText('/home/sam/Videos');
    await dialog.getByLabel('Save as location').check();
    const locationName = dialog.getByLabel('Location name');
    await expect(locationName).toHaveValue('Videos');
    await locationName.fill('Videos 2026');

    const locationRequestPromise = page.waitForRequest(
      (request) => request.method() === 'POST' && request.url().endsWith('/api/locations'),
    );
    await dialog.getByRole('button', { name: 'Use this folder' }).click();
    const locationRequest = await locationRequestPromise;
    expect(locationRequest.postDataJSON()).toEqual({
      name: 'Videos 2026',
      path: '/home/sam/Videos',
      icon: 'folder',
      is_default: false,
    });
    await expect(
      page.locator('.toast').filter({ hasText: 'Location “Videos 2026” saved' }),
    ).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Add download' })).toBeVisible();
    const savedChip = shared.getByRole('radio', { name: 'Videos 2026' });
    await expect(savedChip).toHaveAttribute('aria-checked', 'true');
    await expect(secondCard).toContainText('Videos 2026');

    await expect(dialog.locator('.dialog__footer-text')).toHaveText('2 of 2 ready');
    const startAll = dialog.getByRole('button', { name: 'Start all' });
    await expect(startAll).toBeEnabled();
    await startAll.click();

    await expect(page.locator('.dialog-layer')).toHaveCount(0);
    await expect.poll(() => downloadRequests.length).toBe(2);
    expect(
      downloadRequests.map((request) => ({
        location_id: request.location_id,
        dir: request.dir,
        name: request.name,
      })),
    ).toEqual([
      { location_id: 2, dir: null, name: null },
      { location_id: 3, dir: null, name: null },
    ]);
    await expect(page.locator('.download-card').filter({ hasText: 'one.zip' })).toBeVisible();
    await expect(page.locator('.download-card').filter({ hasText: 'two.zip' })).toBeVisible();
    expect(errors).toEqual([]);
  });
  test('insufficient_space_preflight_and_start_anyway', async ({ page }) => {
    const errors = collectErrors(page);
    await silenceClipboard(page);
    await page.setViewportSize({ width: 768, height: 1024 });
    const downloadRequests: StartDownloadBody[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().endsWith('/api/downloads')) {
        downloadRequests.push(request.postDataJSON() as StartDownloadBody);
      }
    });

    await page.goto(`${baseUrl}/?add=1`);
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Links').fill('https://nospace.test/big.iso');
    await dialog.getByRole('button', { name: 'Show preview' }).click();

    const card = dialog.locator('.preview-card');
    await expect(card).toHaveCount(1);
    await expect(card).not.toHaveAttribute('aria-busy', 'true', { timeout: 4000 });
    await expect(card).toContainText('big.iso');
    await card.getByRole('button', { name: 'Start download' }).click();

    const notice = card.locator('.notice[data-tone="danger"]');
    await expect(notice).toContainText(/Needs 5\.0.GiB, but only 1\.0.GiB is free on this drive\./);
    await expect(notice.getByRole('button', { name: 'Pick another location' })).toBeVisible();
    const startAnyway = notice.getByRole('button', { name: 'Start anyway' });
    await expect(startAnyway).toBeVisible();
    await expect(dialog).toBeVisible();
    await expect(card).toBeVisible();

    await notice.getByRole('button', { name: 'Pick another location' }).click();
    await expect(card.getByRole('radio', { name: 'Downloads' })).toBeFocused();
    await expect(card).toBeVisible();

    await startAnyway.click();
    await expect(page.locator('.dialog-layer')).toHaveCount(0);
    await expect.poll(() => downloadRequests.length).toBe(2);
    expect(downloadRequests[0]?.ignore_space_check).toBeUndefined();
    expect(downloadRequests[1]?.ignore_space_check).toBe(true);
    await expect(page.locator('.download-card').filter({ hasText: 'big.iso' })).toBeVisible();
    expect(errors.filter((message) => !message.includes('status of 422'))).toEqual([]);
  });

  test('folder_browser_round_trip_preserves_file_selection', async ({ page }) => {
    const errors = collectErrors(page);
    await silenceClipboard(page);
    await page.setViewportSize({ width: 768, height: 1024 });
    const downloadRequests: StartDownloadBody[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().endsWith('/api/downloads')) {
        downloadRequests.push(request.postDataJSON() as StartDownloadBody);
      }
    });

    await page.goto(`${baseUrl}/?add=1`);
    const dialog = page.getByRole('dialog');
    await dialog
      .getByLabel('Links')
      .fill('magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=nospace');
    await dialog.getByRole('button', { name: 'Show preview' }).click();

    const card = dialog.locator('.preview-card');
    await expect(card).toHaveCount(1);
    await expect(card).not.toHaveAttribute('aria-busy', 'true', { timeout: 4000 });
    const checkboxes = card.getByRole('checkbox');
    await expect(checkboxes).toHaveCount(3);
    await checkboxes.nth(1).click();
    await expect(checkboxes.nth(0)).toBeChecked();
    await expect(checkboxes.nth(1)).not.toBeChecked();
    await expect(checkboxes.nth(2)).toBeChecked();
    await expect(card).toContainText(/2 of 3 selected/);

    await card.getByRole('button', { name: 'Start download' }).click();
    await expect(card.locator('.notice[data-tone="danger"]')).toContainText(/Needs/);
    await card.getByRole('button', { name: 'Pick another location' }).click();
    await card.getByRole('button', { name: 'Other…' }).click();
    await expect(dialog.getByRole('heading', { name: 'Choose a folder' })).toBeVisible();
    const browser = dialog.locator('.folder-browser');
    await browser.getByRole('button', { name: 'Videos' }).click();
    await expect(dialog.locator('.folder-footer__path')).toHaveText('/home/sam/Videos');
    await dialog.getByRole('button', { name: 'Use this folder' }).click();

    await expect(dialog.getByRole('heading', { name: 'Add download' })).toBeVisible();
    const restoredCard = dialog.locator('.preview-card');
    const restored = restoredCard.getByRole('checkbox');
    await expect(restored).toHaveCount(3);
    await expect(restored.nth(0)).toBeChecked();
    await expect(restored.nth(1)).not.toBeChecked();
    await expect(restored.nth(2)).toBeChecked();
    await expect(restoredCard).toContainText(/2 of 3 selected/);

    await restoredCard.getByRole('button', { name: 'Start download' }).click();
    await expect(restoredCard.locator('.notice[data-tone="danger"]')).toContainText(/Needs/);
    await restoredCard.getByRole('button', { name: 'Start anyway' }).click();
    await expect(page.locator('.dialog-layer')).toHaveCount(0);
    await expect.poll(() => downloadRequests.length).toBe(3);
    expect(downloadRequests[1]?.dir).toBe('/home/sam/Videos');
    expect(downloadRequests[1]?.select_files).toEqual([1, 3]);
    expect(downloadRequests[2]?.ignore_space_check).toBe(true);
    expect(downloadRequests[2]?.select_files).toEqual([1, 3]);
    await expect(page.locator('.download-card').filter({ hasText: 'nospace' })).toBeVisible();
    expect(errors.filter((message) => !message.includes('status of 422'))).toEqual([]);
  });

  test('batch_start_all_keeps_only_insufficient_space_preview_open', async ({ page }) => {
    const errors = collectErrors(page);
    await silenceClipboard(page);
    await page.setViewportSize({ width: 900, height: 1000 });

    await page.goto(`${baseUrl}/?add=1`);
    const dialog = page.getByRole('dialog');
    await dialog
      .getByLabel('Links')
      .fill('https://example.com/ok.zip\nhttps://nospace.test/big.iso');
    await dialog.getByRole('button', { name: 'Show preview' }).click();
    await expect(dialog.locator('.preview-card')).toHaveCount(2);
    const nospaceCard = dialog.locator('.preview-card').filter({ hasText: 'big.iso' });
    await expect(nospaceCard).not.toHaveAttribute('aria-busy', 'true', { timeout: 4000 });
    const okCard = dialog.locator('.preview-card').filter({ hasText: 'ok.zip' });
    await expect(okCard).toHaveAttribute('data-state', 'ready', { timeout: 4000 });

    await dialog.getByRole('button', { name: 'Start all' }).click();
    await expect(dialog.locator('.preview-card')).toHaveCount(1);
    await expect(nospaceCard).toBeVisible();
    await expect(page.locator('.download-card').filter({ hasText: 'ok.zip' })).toBeVisible();
    const notice = nospaceCard.locator('.notice[data-tone="danger"]');
    await expect(notice).toContainText(/Needs 5\.0.GiB, but only 1\.0.GiB is free on this drive\./);
    await notice.getByRole('button', { name: 'Start anyway' }).click();
    await expect(page.locator('.dialog-layer')).toHaveCount(0);
    await expect(page.locator('.download-card').filter({ hasText: 'big.iso' })).toBeVisible();
    expect(errors.filter((message) => !message.includes('status of 422'))).toEqual([]);
  });
});
