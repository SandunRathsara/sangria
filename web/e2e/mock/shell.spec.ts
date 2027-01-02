import fs from 'node:fs';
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
const TEST_RESULTS = path.join(WEB_ROOT, 'test-results');

let mock: MockServer;
let vite: ViteDevServer;
let baseUrl = '';

function screenshotPath(name: string): string {
  fs.mkdirSync(TEST_RESULTS, { recursive: true });
  return path.join(TEST_RESULTS, name);
}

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

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const result = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth,
  }));
  expect(result.scrollWidth).toBeLessThanOrEqual(result.viewportWidth);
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

async function waitForConnected(page: Page): Promise<void> {
  await expect(page.locator('.header-stats__active')).toHaveText('1 downloading');
  await expect(page.locator('.header-stats__speed')).toContainText('MiB/s');
  await expect(
    page.locator('.filter-tabs__tab', { hasText: 'Completed' }).locator('.filter-tabs__count'),
  ).toHaveText('131');
  await expect(
    page.locator('.filter-tabs__tab', { hasText: 'Failed' }).locator('.filter-tabs__count'),
  ).toHaveText('6');
  await expect(
    page.locator('.filter-tabs__tab', { hasText: 'Active' }).locator('.filter-tabs__count'),
  ).toHaveText('4');
  await expect(
    page.locator('.filter-tabs__tab', { hasText: 'All' }).locator('.filter-tabs__count'),
  ).toHaveText('141');
}

test.describe.configure({ mode: 'serial' });

test.describe('app shell with mock daemon', () => {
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
          name: 'mock-shell-favicon',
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
    fs.mkdirSync(TEST_RESULTS, { recursive: true });
  });

  test.afterAll(async () => {
    if (vite) await vite.close();
    if (mock) await mock.close();
  });

  test.beforeEach(async () => {
    await resetMock('populated');
  });

  test('360x800: header stats, filter counts, narrow layout and screenshot', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const errors = collectErrors(page);
    await page.goto(`${baseUrl}/`);
    await waitForConnected(page);

    await expect(page.locator('.app-header__add')).toBeVisible();
    await expect(page.locator('.app-header__brand')).toBeVisible();
    await expect(page.locator('.header-stats__speed')).toBeVisible();

    const filterBox = await page.locator('.filter-tabs').boundingBox();
    const searchBox = await page.locator('.search-field').boundingBox();
    expect(filterBox).not.toBeNull();
    expect(searchBox).not.toBeNull();
    expect(filterBox!.y).toBeGreaterThan(searchBox!.y);

    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: screenshotPath('t43-shell-360.png'),
      fullPage: true,
    });
    expect(errors).toEqual([]);
  });

  test('768x1024: header add button and single-row toolbar', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    const errors = collectErrors(page);
    await page.goto(`${baseUrl}/`);
    await waitForConnected(page);

    const add = page.locator('.app-header__add');
    await expect(add).toBeVisible();
    const addBox = await add.boundingBox();
    expect(addBox).not.toBeNull();
    expect((addBox as { width: number }).width).toBeGreaterThan(0);

    const filterBox = await page.locator('.filter-tabs').boundingBox();
    const searchBox = await page.locator('.search-field').boundingBox();
    const menuBox = await page
      .locator('.list-toolbar button[aria-label="List actions"]')
      .boundingBox();
    expect(filterBox).not.toBeNull();
    expect(searchBox).not.toBeNull();
    expect(menuBox).not.toBeNull();
    expect(filterBox!.x).toBeLessThan(searchBox!.x);
    expect(searchBox!.x).toBeLessThan(menuBox!.x);
    const centers = [filterBox!, searchBox!, menuBox!].map((box) => box.y + box.height / 2);
    expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(6);

    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: screenshotPath('t43-shell-768.png'),
      fullPage: true,
    });
    expect(errors).toEqual([]);
  });

  test('1280x800: detail route shows list and side panel', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const errors = collectErrors(page);
    await page.goto(`${baseUrl}/downloads/42`);

    await expect(page.locator('.split__list')).toBeVisible();
    await expect(page.locator('.split__detail')).toBeVisible();
    await expect(page.locator('.split__detail')).toContainText('tool-2.4.1-linux-x86_64.tar.gz');
    await expect(page.locator('.app-header--list')).toBeVisible();
    await expect(page.locator('.app-header--detail')).toBeHidden();

    const listBox = await page.locator('.split__list').boundingBox();
    const detailBox = await page.locator('.split__detail').boundingBox();
    expect(listBox).not.toBeNull();
    expect(detailBox).not.toBeNull();
    expect(detailBox!.width).toBeGreaterThanOrEqual(400);
    expect(detailBox!.x).toBeGreaterThanOrEqual(listBox!.x + listBox!.width);

    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: screenshotPath('t43-shell-1280.png'),
      fullPage: true,
    });
    expect(errors).toEqual([]);
  });

  test('connection banner and stale list when the engine is unavailable', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    const errors = collectErrors(page);
    await page.goto(`${baseUrl}/`);
    await waitForConnected(page);
    await expect(page.locator('.connection-banner')).toHaveCount(0);

    const response = await fetch(`${mock.url}/__mock/engine`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: 'unavailable' }),
    });
    expect(response.ok).toBe(true);

    const banner = page.locator('.connection-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toHaveAttribute('role', 'status');
    await expect(banner).toContainText('Download engine not available');
    await expect(banner).toContainText('homeserver');
    await expect(banner.locator('use')).toHaveAttribute('href', '#i-warning');
    await expect(page.locator('.stale[data-stale="true"]')).toBeVisible();
    await expect(page.locator('.header-stats--quiet')).toHaveText('Engine down');
    await expect(page.locator('.app-header__add')).toBeDisabled();
    expect(errors).toEqual([]);
  });

  test('speed limit preset shows the Cap indicator in the header and persists', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    const errors = collectErrors(page);
    await page.goto(`${baseUrl}/settings`);
    await expect(page.getByRole('heading', { name: 'Download speed limit' })).toBeVisible();

    const preset = page.locator('button[data-bps="10485760"]');
    await expect(preset).toHaveAttribute('aria-pressed', 'false');
    await preset.click();
    await expect(page.locator('.toast')).toContainText('Speed limit updated');
    await expect(preset).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('link', { name: 'Back' }).click();
    await expect(page).toHaveURL(`${baseUrl}/`);
    const cap = page.locator('.header-cap');
    await expect(cap).toBeVisible();
    await expect(cap).toHaveAttribute('href', '/settings');
    await expect(cap).toContainText(/Cap 10\.0\s*MiB\/s/);

    await page.reload();
    await expect(page.locator('.header-cap')).toContainText(/Cap 10\.0\s*MiB\/s/);
    await page.locator('.header-cap').click();
    await expect(page).toHaveURL(`${baseUrl}/settings`);
    await expect(page.locator('button[data-bps="10485760"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(errors).toEqual([]);
  });

  test('narrow speed cap keeps header within the viewport and settings visible', async ({
    browser,
  }) => {
    const cases = [
      { width: 320, height: 700, mobile: true, cap: 524288 },
      { width: 320, height: 700, mobile: true, cap: 26214400 },
      { width: 320, height: 700, mobile: true, cap: 104857600 },
      { width: 360, height: 800, mobile: false, cap: 10485760 },
      { width: 390, height: 844, mobile: true, cap: 10485760 },
    ];
    for (const item of cases) {
      await resetMock('populated');
      const response = await fetch(`${mock.url}/api/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ max_overall_download_limit_bps: item.cap }),
      });
      expect(response.ok).toBe(true);
      const context = await browser.newContext({
        viewport: { width: item.width, height: item.height },
        isMobile: item.mobile,
        hasTouch: item.mobile,
      });
      const page = await context.newPage();
      const errors = collectErrors(page);
      await page.goto(`${baseUrl}/`);
      await expect(page.locator('.header-stats__active')).toBeVisible();
      const cap = page.locator('.header-cap');
      await expect(cap).toBeVisible();
      await expect(cap).toContainText(/Cap /);
      const add = page.locator('.app-header__add');
      await expect(add).toBeVisible();
      const settings = page.getByRole('link', { name: 'Settings' });
      await expect(settings).toBeVisible();
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(metrics.scrollWidth, `${item.width}px ${item.cap}`).toBeLessThanOrEqual(
        metrics.innerWidth,
      );
      const settingsBox = await settings.boundingBox();
      expect(settingsBox).not.toBeNull();
      expect(settingsBox!.x, `${item.width}px`).toBeGreaterThanOrEqual(0);
      expect(settingsBox!.x + settingsBox!.width, `${item.width}px`).toBeLessThanOrEqual(
        item.width,
      );
      if (item.mobile) expect(settingsBox!.height).toBeGreaterThanOrEqual(44);
      const addBox = await add.boundingBox();
      expect(addBox).not.toBeNull();
      const capBox = await cap.boundingBox();
      expect(capBox).not.toBeNull();
      expect(capBox!.x, `${item.width}px`).toBeGreaterThanOrEqual(0);
      expect(capBox!.x + capBox!.width, `${item.width}px ${item.cap}`).toBeLessThanOrEqual(
        addBox!.x + 0.5,
      );
      if (item.mobile)
        expect(capBox!.height, `${item.width}px cap target`).toBeGreaterThanOrEqual(44);
      expect(errors, `${item.width}px`).toEqual([]);
      await context.close();
    }
  });

  test('light and dark themes apply from storage on reload', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    const errors = collectErrors(page);
    await page.goto(`${baseUrl}/`);

    await page.evaluate(() => window.localStorage.setItem('sangria.theme', 'light'));
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#ffffff');
    const lightBg = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim(),
    );
    expect(lightBg.toLowerCase()).toBe('#ffffff');

    await page.evaluate(() => window.localStorage.setItem('sangria.theme', 'dark'));
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#111113');
    const darkBg = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim(),
    );
    expect(darkBg.toLowerCase()).toBe('#111113');
    expect(errors).toEqual([]);
  });
});
