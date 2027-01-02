import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test, type Browser, type Page } from '@playwright/test';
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

/** A phone: touch pointer, so the 44px sizes apply. */
async function phonePage(browser: Browser, width: number, height: number): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
  });
  return await context.newPage();
}

async function expectNoOverflow(page: Page, width: number, where: string): Promise<void> {
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth, where).toBeLessThanOrEqual(width);
}

/** Visible controls whose own box, or that of their label, is below 44 x 44. */
async function smallTargets(page: Page): Promise<string[]> {
  return await page.evaluate(() => {
    const found: string[] = [];
    const controls = document.querySelectorAll<HTMLElement>(
      'button, a[href], input, textarea, [role="menuitem"]',
    );
    for (const control of Array.from(controls)) {
      if (control.closest('[inert]') || control.matches('.skip-link')) continue;
      const box =
        (control.matches('input[type="checkbox"]') && control.closest('label')) || control;
      let { width, height } = box.getBoundingClientRect();
      if (width === 0 || height === 0) continue;
      // The link of a row covers the whole row with ::after.
      if (control.matches('.download-card__link')) {
        ({ width, height } = control.closest('.download-card')!.getBoundingClientRect());
      }
      if (width < 43.99 || height < 43.99) {
        const name = control.getAttribute('aria-label') ?? control.textContent?.trim() ?? '';
        found.push(`${control.className} "${name}" ${width.toFixed(1)}x${height.toFixed(1)}`);
      }
    }
    return found;
  });
}

test.describe('layout and touch targets with mock daemon', () => {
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
          name: 'mock-layout-favicon',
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

  test('320px_header_and_pages_do_not_overflow', async ({ browser }) => {
    const page = await phonePage(browser, 320, 700);
    for (const scenario of ['populated', 'many_history']) {
      await resetMock(scenario);
      await page.goto(`${baseUrl}/`);
      await expect(page.locator('.header-stats__active')).toBeVisible();
      await expectNoOverflow(page, 320, scenario);
      for (const target of [
        page.getByRole('link', { name: 'Settings' }),
        page.getByRole('button', { name: 'Add download' }),
      ]) {
        const box = (await target.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(320);
      }
    }
    await resetMock('populated');
    for (const [route, ready] of [
      ['/downloads/42', '.detail'],
      ['/locations', '.location-row'],
      ['/settings', '.settings'],
      ['/?add=1', '[role="dialog"]'],
    ] as const) {
      await page.goto(`${baseUrl}${route}`);
      await expect(page.locator(ready).first()).toBeVisible();
      await expectNoOverflow(page, 320, route);
    }
    await page.context().close();
  });

  test('360x844_every_visible_row_action_receives_its_own_tap', async ({ browser }) => {
    const page = await phonePage(browser, 360, 844);
    await page.goto(`${baseUrl}/`);
    await expect(page.locator('.download-card').first()).toBeVisible();

    let checked = 0;
    for (const position of [0, 0.25, 0.5, 1]) {
      const result = await page.evaluate(async (ratio) => {
        const root = document.documentElement;
        window.scrollTo(0, (root.scrollHeight - window.innerHeight) * ratio);
        // Rows use content-visibility: auto, so let the new ones render first.
        for (let frame = 0; frame < 3; frame += 1) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
        }
        const top = document.querySelector('.app-header')!.getBoundingClientRect().bottom;
        const blocked: string[] = [];
        let count = 0;
        for (const button of Array.from(
          document.querySelectorAll('.download-card__actions button'),
        )) {
          const box = button.getBoundingClientRect();
          const x = box.x + box.width / 2;
          const y = box.y + box.height / 2;
          if (y < top || y >= window.innerHeight) continue;
          count += 1;
          const hit = document.elementFromPoint(x, y);
          if (!hit || !button.contains(hit)) {
            blocked.push(`${button.getAttribute('aria-label')} is under ${hit?.className}`);
          }
        }
        return { blocked, count };
      }, position);
      expect(result.blocked, `scrolled to ${position}`).toEqual([]);
      checked += result.count;
    }
    expect(checked).toBeGreaterThan(20);

    const row = page.locator('.download-card[data-status="completed"]').first();
    await row.getByRole('button', { name: /^Remove/ }).tap();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.context().close();
  });

  test('touch_targets_are_at_least_44px', async ({ browser }) => {
    const page = await phonePage(browser, 390, 844);
    const check = async (where: string) => {
      expect(await smallTargets(page), where).toEqual([]);
    };
    await page.goto(`${baseUrl}/`);
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    await expect(page.locator('.download-card').first()).toBeVisible();
    await check('list');
    await page.getByRole('searchbox').fill('iso');
    await check('search');
    await page.getByRole('searchbox').fill('');
    await page.getByRole('button', { name: 'List actions' }).tap();
    await check('list menu');

    await page.goto(`${baseUrl}/downloads/42`);
    await expect(page.locator('.detail')).toBeVisible();
    await check('detail');
    await page.goto(`${baseUrl}/settings`);
    await expect(page.locator('.settings')).toBeVisible();
    await check('settings');

    await page.goto(`${baseUrl}/locations`);
    await page.getByRole('button', { name: 'Add location' }).tap();
    await check('location form');
    await page.getByRole('button', { name: /^Browse/ }).tap();
    await expect(page.locator('.breadcrumbs__link').first()).toBeVisible();
    await page.getByLabel(/^Folder path/).fill('/mnt/media');
    await page.getByRole('button', { name: 'Go', exact: true }).tap();
    await expect(page.locator('.breadcrumbs__link', { hasText: 'mnt' })).toBeVisible();
    await check('folder browser');

    await page.goto(`${baseUrl}/?add=1`);
    await page.getByLabel('Links').fill('https://example.com/a.iso\nhttps://example.com/b.iso');
    await check('add, links');
    await page.getByRole('button', { name: 'Show preview' }).tap();
    await expect(page.locator('.preview-card').first()).toBeVisible();
    await check('add, previews');
    await page.context().close();
  });

  test('failure_reason_is_legible_at_every_list_width', async ({ page }) => {
    for (const [width, route] of [
      [360, '/?filter=failed'],
      [768, '/?filter=failed'],
      [1200, '/?filter=failed'],
      [1200, '/downloads/42?filter=failed'],
      [1100, '/downloads/42?filter=failed'],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${baseUrl}${route}`);
      const reasons = page.locator('.download-card__reason');
      await expect(reasons.first()).toBeVisible();
      const clipped = await reasons.evaluateAll((elements) =>
        elements
          .map((el) => ({
            text: el.textContent,
            width: el.clientWidth,
            fits: el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1,
          }))
          .filter((item) => item.width < 240 || !item.fits),
      );
      expect(clipped, `${route} at ${width}px`).toEqual([]);
    }

    // Long unbreakable hostnames in no_space reasons must wrap inside the row without clipping.
    const longHost =
      'media-storage-cluster-node-01.extremely-long-unbroken-tailnet-hostname-segment.example.ts.net';
    const baseState = await (await fetch(`${mock.url}/api/state`)).json();
    baseState.server.host_name = longHost;
    const failedItem = baseState.downloads.find((d: { status: string }) => d.status === 'failed');
    if (failedItem) {
      failedItem.error = { code: 'no_space', message: 'Not enough disk space.', aria2_code: 9 };
    }
    await page.route('**/api/state', async (route) => {
      await route.fulfill({ json: baseState });
    });
    await page.route('**/api/events', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: `event: state\ndata: ${JSON.stringify(baseState)}\n\n`,
      });
    });
    for (const [width, route] of [
      [320, '/?filter=failed'],
      [768, '/?filter=failed'],
      [1200, '/downloads/42?filter=failed'],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${baseUrl}${route}`);
      const reason = page.locator('.download-card__reason', { hasText: longHost }).first();
      await expect(reason).toBeVisible();
      const metrics = await reason.evaluate((el) => ({
        clientWidth: el.clientWidth,
        scrollWidth: el.scrollWidth,
        clientHeight: el.clientHeight,
        scrollHeight: el.scrollHeight,
      }));
      expect(metrics.scrollWidth, `${route} at ${width}px`).toBeLessThanOrEqual(
        metrics.clientWidth,
      );
      expect(metrics.scrollHeight, `${route} at ${width}px`).toBeLessThanOrEqual(
        metrics.clientHeight + 1,
      );
      await expectNoOverflow(page, width, `long hostname ${route} at ${width}px`);
    }
    await page.unroute('**/api/state');
    await page.unroute('**/api/events');

    // The status line of every other row stays on one line, with room for the name.
    for (const [width, route] of [
      [768, '/'],
      [1200, '/downloads/42'],
      [1280, '/'],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${baseUrl}${route}`);
      await expect(page.locator('.download-card').first()).toBeVisible();
      const cramped = await page
        .locator('.download-card:not([data-status="completed"])')
        .evaluateAll((cards) =>
          cards
            .map((card) => ({
              meta: card.querySelector('.download-card__meta')!.clientHeight,
              name: card.querySelector('.download-card__link')!.clientWidth,
            }))
            .filter((item) => item.meta > 24 || item.name < 240),
        );
      expect(cramped, `${route} at ${width}px`).toEqual([]);
    }
  });

  test('clicking_the_status_line_or_the_reason_opens_the_detail', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    for (const [status, part] of [
      ['downloading', '.status-label'],
      ['downloading', '.download-card__location'],
      ['downloading', '.download-card__bytes'],
      ['completed', '.download-card__time'],
      ['failed', '.download-card__reason'],
    ] as const) {
      await page.goto(`${baseUrl}/`);
      const target = page.locator(`.download-card[data-status="${status}"] ${part}`).first();
      const box = (await target.boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page, `${status} ${part}`).toHaveURL(/\/downloads\/\d+$/);
    }
    await page.goto(`${baseUrl}/`);
    await page.locator('.download-card').first().hover();
    await page
      .locator('.download-card')
      .first()
      .getByRole('button', { name: /^Remove/ })
      .click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
  });

  test('mobile_toast_stack_clears_top_items_and_bottom_sheet_modals', async ({ browser }) => {
    const page = await phonePage(browser, 390, 844);
    await page.goto(`${baseUrl}/`);
    await expect(page.locator('.download-card').first()).toBeVisible();

    // Remove three downloads in quick succession so the maximum stack of 3 toasts is visible.
    for (const [name, confirmLabel] of [
      ['queued-archive.tar.xz', 'Remove and delete files'],
      ['checksums.txt', 'Remove'],
      ['missing-file.iso', 'Remove and delete files'],
    ] as const) {
      await page.getByRole('button', { name: `Remove ${name}` }).tap();
      const confirm = page.getByRole('alertdialog');
      await expect(confirm).toBeVisible();
      await confirm.getByRole('button', { name: confirmLabel, exact: true }).tap();
      await expect(confirm).toBeHidden();
    }

    const toasts = page.locator('.toast-region .toast');
    await expect(toasts).toHaveCount(3);

    // 1. On the main page (no dialog): collapsed card deck sits at the bottom and never
    //    covers the header, toolbar, or the top download row.
    //    Wait for the 200ms stack transition to settle before reading deck geometry.
    await expect
      .poll(async () => {
        return await page.evaluate(() => {
          const front = document
            .querySelector('.toast-stack__item[data-depth="0"] .toast')
            ?.getBoundingClientRect();
          const back1 = document
            .querySelector('.toast-stack__item[data-depth="1"] .toast')
            ?.getBoundingClientRect();
          const back2 = document
            .querySelector('.toast-stack__item[data-depth="2"] .toast')
            ?.getBoundingClientRect();
          if (!front || !back1 || !back2) return false;
          return (
            back1.width < front.width - 1 &&
            back2.width < back1.width - 1 &&
            back1.bottom > front.bottom + 1 &&
            back2.bottom > back1.bottom + 1
          );
        });
      })
      .toBe(true);

    const mainGeometry = await page.evaluate(() => {
      const stack = document.querySelector('.toast-stack')!.getBoundingClientRect();
      const front = document
        .querySelector('.toast-stack__item[data-depth="0"] .toast')!
        .getBoundingClientRect();
      const header = document.querySelector('.app-header')!.getBoundingClientRect();
      const toolbar = document.querySelector('.list-toolbar')!.getBoundingClientRect();
      const firstRow = document.querySelector('.download-card')!.getBoundingClientRect();
      return {
        viewportHeight: window.innerHeight,
        stack: { top: stack.top, bottom: stack.bottom, height: stack.height },
        front: { width: front.width, height: front.height, bottom: front.bottom },
        topAreaBottom: Math.max(header.bottom, toolbar.bottom, firstRow.bottom),
      };
    });

    // Compact single-card footprint (not 3 full stacked cards).
    expect(mainGeometry.stack.height).toBeLessThan(mainGeometry.front.height + 24);
    // Seated near the bottom, completely clear of header, toolbar, and top download row.
    expect(mainGeometry.stack.top).toBeGreaterThan(mainGeometry.topAreaBottom);
    expect(mainGeometry.stack.bottom).toBeLessThanOrEqual(mainGeometry.viewportHeight);

    // 2. Open a bottom-sheet remove dialog while all 3 toasts are stacked:
    //    the stack moves above the dialog and overlaps nothing on the dialog.
    await page
      .locator('.download-card[data-status="paused"]')
      .first()
      .getByRole('button', { name: /^Remove / })
      .tap();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();

    const dialogGeometry = await page.evaluate(() => {
      const stack = document.querySelector('.toast-stack')!.getBoundingClientRect();
      const dialogBox = document.querySelector('[role="alertdialog"]')!.getBoundingClientRect();
      const footerButtons = Array.from(
        document.querySelectorAll<HTMLElement>('[role="alertdialog"] .dialog__footer button'),
      ).map((button) => {
        const box = button.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return {
          label: button.textContent?.trim() ?? '',
          tappable: Boolean(hit && button.contains(hit)),
          hitClass: hit?.className ?? '',
        };
      });
      return {
        stack: { top: stack.top, bottom: stack.bottom },
        dialogBox: { top: dialogBox.top, bottom: dialogBox.bottom },
        footerButtons,
      };
    });

    expect(dialogGeometry.stack.bottom).toBeLessThanOrEqual(dialogGeometry.dialogBox.top);
    expect(dialogGeometry.footerButtons.length).toBe(2);
    for (const button of dialogGeometry.footerButtons) {
      expect(button.tappable, `"${button.label}" blocked by ${button.hitClass}`).toBe(true);
    }

    // Verify the user can actually tap Cancel without hitting a toast.
    await dialog.getByRole('button', { name: 'Cancel' }).tap();
    await expect(dialog).toBeHidden();
    await page.context().close();
  });

  test('desktop_toast_stack_clears_top_items_and_dialog_actions', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${baseUrl}/`);
    await expect(page.locator('.download-card').first()).toBeVisible();

    for (const [name, confirmLabel] of [
      ['queued-archive.tar.xz', 'Remove and delete files'],
      ['checksums.txt', 'Remove'],
      ['missing-file.iso', 'Remove and delete files'],
    ] as const) {
      await page.getByRole('button', { name: `Remove ${name}` }).click();
      const confirm = page.getByRole('alertdialog');
      await expect(confirm).toBeVisible();
      await confirm.getByRole('button', { name: confirmLabel, exact: true }).click();
      await expect(confirm).toBeHidden();
    }

    await expect(page.locator('.toast-region .toast')).toHaveCount(3);

    // Main page: compact deck at bottom-right, clear of header/toolbar/first row.
    const mainBox = await page.evaluate(() => {
      const stack = document.querySelector('.toast-stack')!.getBoundingClientRect();
      const toolbar = document.querySelector('.list-toolbar')!.getBoundingClientRect();
      const firstRow = document.querySelector('.download-card')!.getBoundingClientRect();
      return {
        stackTop: stack.top,
        topAreaBottom: Math.max(toolbar.bottom, firstRow.bottom),
      };
    });
    expect(mainBox.stackTop).toBeGreaterThan(mainBox.topAreaBottom);

    // Open Add dialog: stack moves to top-right and does not overlap dialog or footer actions.
    await page.getByRole('button', { name: 'Add download' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const geometry = await page.evaluate(() => {
      const stack = document.querySelector('.toast-stack')!.getBoundingClientRect();
      const dialogBox = document.querySelector('[role="dialog"]')!.getBoundingClientRect();
      const footerButtons = Array.from(
        document.querySelectorAll<HTMLElement>('[role="dialog"] .dialog__footer button'),
      ).map((button) => {
        const box = button.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return {
          label: button.textContent?.trim() ?? '',
          tappable: Boolean(hit && button.contains(hit)),
        };
      });
      return {
        stack: { left: stack.left, top: stack.top, right: stack.right, bottom: stack.bottom },
        dialogBox: {
          left: dialogBox.left,
          top: dialogBox.top,
          right: dialogBox.right,
          bottom: dialogBox.bottom,
        },
        footerButtons,
      };
    });

    const overlapsDialog =
      geometry.stack.left < geometry.dialogBox.right &&
      geometry.stack.right > geometry.dialogBox.left &&
      geometry.stack.top < geometry.dialogBox.bottom &&
      geometry.stack.bottom > geometry.dialogBox.top;
    expect(overlapsDialog, 'desktop toast stack should not overlap dialog').toBe(false);
    for (const button of geometry.footerButtons) {
      expect(button.tappable, `"${button.label}" should not be blocked`).toBe(true);
    }
  });
});
