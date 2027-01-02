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

type ClipboardMode = 'value' | 'deny' | 'missing';

interface ClipboardConfig {
  mode: ClipboardMode;
  text?: string;
}

interface ClipboardWindow extends Window {
  __clipboardMode?: ClipboardMode;
  __clipboardText?: string;
  __clipboardCalls?: number;
}

interface ProbePayload {
  probes: Array<{ id: number }>;
  rejected: Array<{ line: number; text: string; reason: string }>;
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

async function installClipboard(page: Page, config: ClipboardConfig): Promise<void> {
  await page.addInitScript((initial: ClipboardConfig) => {
    const w = window as ClipboardWindow;
    w.__clipboardMode = initial.mode;
    w.__clipboardText = initial.text ?? '';
    w.__clipboardCalls = 0;
    Object.defineProperty(Navigator.prototype, 'clipboard', {
      configurable: true,
      get() {
        const win = window as ClipboardWindow;
        if (win.__clipboardMode === 'missing') return undefined;
        return {
          readText: async () => {
            win.__clipboardCalls = (win.__clipboardCalls ?? 0) + 1;
            if (win.__clipboardMode === 'deny') {
              throw new DOMException('Clipboard access denied', 'NotAllowedError');
            }
            return win.__clipboardText ?? '';
          },
        };
      },
    });
  }, config);
}

async function updateClipboard(
  page: Page,
  update: { mode?: ClipboardMode; text?: string },
): Promise<void> {
  await page.evaluate((next: { mode?: ClipboardMode; text?: string }) => {
    const w = window as ClipboardWindow;
    if (next.mode !== undefined) w.__clipboardMode = next.mode;
    if (next.text !== undefined) w.__clipboardText = next.text;
  }, update);
}

async function clipboardCalls(page: Page): Promise<number> {
  return await page.evaluate(() => (window as ClipboardWindow).__clipboardCalls ?? 0);
}

async function mockProbeIds(): Promise<number[]> {
  const response = await fetch(`${mock.url}/api/state`);
  if (!response.ok) throw new Error(`mock state failed: ${response.status}`);
  const state = (await response.json()) as { probes: Array<{ id: number }> };
  return state.probes.map((probe) => probe.id);
}

function bencodedTorrent(name: string): Buffer {
  const info = `d4:name${Buffer.byteLength(name)}:${name}e`;
  return Buffer.from(`d4:info${info}e`, 'utf8');
}

test.describe.configure({ mode: 'serial' });

test.describe('add dialog with mock daemon', () => {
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
          name: 'mock-add-favicon',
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

  test('at6_clipboard_granted_valid_link_prefills_and_clears_badge_on_edit', async ({ page }) => {
    const errors = collectErrors(page);
    await installClipboard(page, { mode: 'value', text: 'https://example.com/ubuntu.iso' });
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(`${baseUrl}/`);

    const search = page.getByRole('searchbox', { name: 'Search downloads' });
    await expect(search).toBeVisible();
    await expect(page.locator('.app-header__add')).toBeVisible();

    await search.focus();
    await page.keyboard.press('n');
    await expect(search).toHaveValue('n');
    await expect(page.locator('.dialog-layer')).toHaveCount(0);

    await search.fill('');
    await search.evaluate((element) => (element as HTMLElement).blur());
    expect(await clipboardCalls(page)).toBe(0);

    await page.keyboard.press('n');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const textarea = dialog.getByLabel('Links');
    await expect(textarea).toHaveValue('https://example.com/ubuntu.iso');
    await expect(dialog.locator('.badge')).toContainText('From clipboard');
    await expect(dialog.getByRole('button', { name: 'Clear' })).toBeVisible();

    await textarea.fill('https://example.com/other.iso');
    await expect(dialog.locator('.badge')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Clear' })).toHaveCount(0);
    await expect(textarea).toHaveValue('https://example.com/other.iso');

    await updateClipboard(page, { text: 'just some plain text, not a link' });
    const callsBefore = await clipboardCalls(page);
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(page.locator('.dialog-layer')).toHaveCount(0);

    await page.keyboard.press('n');
    await expect(dialog).toBeVisible();
    await expect.poll(() => clipboardCalls(page)).toBeGreaterThan(callsBefore);
    await page.waitForTimeout(100);
    await expect(textarea).toHaveValue('');
    await expect(dialog.locator('.badge')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Paste' })).toHaveCount(0);
    await expect(dialog.locator('.field__error')).toHaveCount(0);
    await expect(dialog.locator('.link-input__summary')).toHaveCount(0);
    await expect(dialog.locator('.invalid-list')).toHaveCount(0);
    await expect(page.locator('.toast')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('at6_clipboard_denied_shows_paste_fallback_without_error', async ({ page }) => {
    const errors = collectErrors(page);
    await installClipboard(page, { mode: 'deny' });
    await page.goto(`${baseUrl}/?add=1`);

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect.poll(() => clipboardCalls(page)).toBeGreaterThan(0);
    const paste = dialog.getByRole('button', { name: 'Paste' });
    await expect(paste).toBeVisible();
    await expect(page.locator('.toast')).toHaveCount(0);
    await expect(dialog.locator('.field__error, .notice, [role="alert"]')).toHaveCount(0);

    const textarea = dialog.getByLabel('Links');
    await expect(textarea).toHaveValue('');

    await paste.click();
    await expect(textarea).toBeFocused();
    await expect(textarea).toHaveValue('');
    await expect(paste).toBeVisible();
    await expect(page.locator('.toast')).toHaveCount(0);

    await updateClipboard(page, { mode: 'value', text: 'https://example.com/pasted.iso' });
    await paste.click();
    await expect(textarea).toHaveValue('https://example.com/pasted.iso');
    await expect(textarea).toBeFocused();
    await expect(dialog.getByRole('button', { name: 'Paste' })).toHaveCount(0);
    await expect(dialog.locator('.badge')).toHaveCount(0);
    await expect(dialog.locator('.field__error, .notice, [role="alert"]')).toHaveCount(0);
    await expect(page.locator('.toast')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('at5_batch_with_invalid_lines_and_probe_step_cancel_on_close', async ({ page }) => {
    const errors = collectErrors(page);
    await installClipboard(page, { mode: 'value', text: 'not a link' });
    await page.setViewportSize({ width: 768, height: 1024 });
    const deleteRequests: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'DELETE' && request.url().includes('/api/probes/')) {
        deleteRequests.push(request.url());
      }
    });

    await page.goto(`${baseUrl}/?add=1`);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const textarea = dialog.getByLabel('Links');
    const batch = [
      'https://example.com/one.zip',
      'see attached notes',
      'https://example.com/two.zip',
    ].join('\n');
    await textarea.fill(batch);

    await expect(dialog.locator('.link-input__summary')).toHaveText('2 valid, 1 not valid');
    const invalid = dialog.locator('.invalid-list__item');
    await expect(invalid).toHaveCount(1);
    await expect(invalid).toContainText('Line 2: Not a link');
    await expect(invalid).toContainText('see attached notes');
    const showPreview = dialog.getByRole('button', { name: 'Show preview' });
    await expect(showPreview).toBeEnabled();

    const firstPost = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/probes') && response.request().method() === 'POST',
    );
    await showPreview.click();
    const firstPayload = (await (await firstPost).json()) as ProbePayload;
    expect(firstPayload.probes).toHaveLength(2);
    expect(firstPayload.rejected).toHaveLength(1);
    const firstIds = firstPayload.probes.map((probe) => probe.id);

    await expect(dialog.getByRole('heading', { name: 'Add download' })).toBeVisible();
    await expect(dialog.locator('.add-preview__probe')).toHaveCount(2);
    await expect(dialog).toContainText('one.zip');
    await expect(dialog).toContainText('two.zip');
    const skipped = dialog.locator('.add-preview__skipped');
    await expect(skipped).toContainText('Not added');
    await expect(skipped.locator('.invalid-list__item')).toContainText('Line 2: Not a link');
    await expect(skipped.locator('.invalid-list__item')).toContainText('see attached notes');

    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect(dialog.getByRole('heading', { name: 'Add download' })).toBeVisible();
    await expect(textarea).toHaveValue(batch);
    await expect
      .poll(async () => {
        const ids = await mockProbeIds();
        return firstIds.every((id) => !ids.includes(id));
      })
      .toBe(true);
    for (const id of firstIds) {
      expect(deleteRequests.some((url) => url.endsWith(`/api/probes/${id}`))).toBe(true);
    }

    const secondPost = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/probes') && response.request().method() === 'POST',
    );
    await dialog.getByRole('button', { name: 'Show preview' }).click();
    const secondPayload = (await (await secondPost).json()) as ProbePayload;
    expect(secondPayload.probes).toHaveLength(2);
    const secondIds = secondPayload.probes.map((probe) => probe.id);
    await expect(dialog.getByRole('heading', { name: 'Add download' })).toBeVisible();
    await expect(dialog.locator('.add-preview__probe')).toHaveCount(2);

    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(page.locator('.dialog-layer')).toHaveCount(0);
    await expect
      .poll(async () => {
        const ids = await mockProbeIds();
        return secondIds.every((id) => !ids.includes(id));
      })
      .toBe(true);
    for (const id of secondIds) {
      expect(deleteRequests.some((url) => url.endsWith(`/api/probes/${id}`))).toBe(true);
    }
    await expect(page).toHaveURL(`${baseUrl}/`);

    expect(errors).toEqual([]);
  });

  test('add_51_lines_disables_submit_and_share_route_prefills', async ({ page }) => {
    const errors = collectErrors(page);
    await installClipboard(page, { mode: 'value', text: 'plain clipboard text' });
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(`${baseUrl}/?add=1`);

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const textarea = dialog.getByLabel('Links');
    const lines = Array.from(
      { length: 51 },
      (_, index) => `https://example.com/file-${index + 1}.zip`,
    );
    await textarea.fill(lines.join('\n'));
    await expect(dialog.locator('.field__error')).toHaveText('Add up to 50 links at once');
    await expect(textarea).toHaveAttribute('aria-invalid', 'true');
    await expect(dialog.getByRole('button', { name: 'Show preview' })).toBeDisabled();
    await expect(page.locator('.toast')).toHaveCount(0);

    const sharedUrl = 'https://example.com/shared.iso';
    await page.goto(`${baseUrl}/share?url=${encodeURIComponent(sharedUrl)}`);
    await expect(page).toHaveURL(`${baseUrl}/?add=1`);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Add download' })).toBeVisible();
    const shareTextarea = dialog.getByLabel('Links');
    await expect(shareTextarea).toHaveValue(sharedUrl);
    await expect(dialog.locator('.badge')).toContainText('Shared');
    await expect(dialog.getByRole('button', { name: 'Clear' })).toBeVisible();
    expect(await clipboardCalls(page)).toBe(0);

    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(page.locator('.dialog-layer')).toHaveCount(0);

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`${baseUrl}/`);
    const add = page.getByRole('button', { name: 'Add download' });
    await expect(add).toBeVisible();
    await expect(add).toHaveAttribute('aria-keyshortcuts', 'N');
    await add.click();
    await expect(page.getByRole('dialog')).toBeVisible();

    expect(errors).toEqual([]);
  });
  test('torrent_upload_selective_files_and_start', async ({ page }) => {
    const errors = collectErrors(page);
    await installClipboard(page, { mode: 'value', text: '' });
    await page.setViewportSize({ width: 768, height: 1024 });
    const downloadRequests: Array<{
      probe_id: number;
      location_id: number | null;
      select_files?: number[] | null;
    }> = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().endsWith('/api/downloads')) {
        downloadRequests.push(
          request.postDataJSON() as {
            probe_id: number;
            location_id: number | null;
            select_files?: number[] | null;
          },
        );
      }
    });

    await page.goto(`${baseUrl}/?add=1`);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Choose .torrent files' })).toBeVisible();
    await expect(dialog).toContainText('Paste links or drop .torrent files here');
    const fileInput = dialog.locator('input[type="file"]');
    // Omit `accept` so iOS/iPadOS Files does not grey out .torrent files.
    await expect(fileInput).not.toHaveAttribute('accept', /.+/);
    await fileInput.setInputFiles({
      name: 'bundle.torrent',
      mimeType: 'application/x-bittorrent',
      buffer: bencodedTorrent('Bundle'),
    });

    const card = dialog.locator('.preview-card');
    await expect(card).toHaveCount(1);
    await expect(card).toContainText('Bundle');
    await expect(card).toContainText('Torrent');
    await expect(card).toContainText('3 files');
    const checkboxes = card.getByRole('checkbox');
    await expect(checkboxes).toHaveCount(3);
    for (let index = 0; index < 3; index += 1) {
      await expect(checkboxes.nth(index)).toBeChecked();
    }
    await expect(card).toContainText(/3 of 3 selected/);

    await card.getByRole('button', { name: 'Select none' }).click();
    for (let index = 0; index < 3; index += 1) {
      await expect(checkboxes.nth(index)).not.toBeChecked();
    }
    await expect(card).toContainText('Select at least one file to start.');
    await expect(card.getByRole('button', { name: 'Start download' })).toBeDisabled();

    await checkboxes.nth(0).click();
    await expect(checkboxes.nth(0)).toBeChecked();
    await expect(checkboxes.nth(1)).not.toBeChecked();
    await expect(checkboxes.nth(2)).not.toBeChecked();
    await expect(card).toContainText(/1 of 3 selected/);
    await expect(card.getByRole('button', { name: 'Start download' })).toBeEnabled();

    await card.getByRole('button', { name: 'Select all' }).click();
    for (let index = 0; index < 3; index += 1) {
      await expect(checkboxes.nth(index)).toBeChecked();
    }
    await checkboxes.nth(1).click();
    await expect(checkboxes.nth(0)).toBeChecked();
    await expect(checkboxes.nth(1)).not.toBeChecked();
    await expect(checkboxes.nth(2)).toBeChecked();
    await expect(card).toContainText(/2 of 3 selected/);

    const requestPromise = page.waitForRequest(
      (request) => request.method() === 'POST' && request.url().endsWith('/api/downloads'),
    );
    await card.getByRole('button', { name: 'Start download' }).click();
    const request = await requestPromise;
    const body = request.postDataJSON() as { probe_id: number; select_files?: number[] };
    expect(body.probe_id).toBeGreaterThan(0);
    expect(body.select_files).toEqual([1, 3]);
    await expect(page.locator('.dialog-layer')).toHaveCount(0);
    await expect(page.locator('.download-card').filter({ hasText: 'Bundle' })).toBeVisible();
    expect(downloadRequests).toHaveLength(1);
    expect(errors).toEqual([]);
  });
});
