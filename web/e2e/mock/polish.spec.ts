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
const SHOT_DIR = path.join(WEB_ROOT, 'test-results', 'polish');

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

async function auditAccessibilityAndLayout(page: Page): Promise<string[]> {
  return await page.evaluate(() => {
    const issues: string[] = [];

    if (document.documentElement.lang !== 'en') {
      issues.push(`html[lang] expected "en", got "${document.documentElement.lang}"`);
    }
    if (!document.title.trim()) {
      issues.push('document.title is empty');
    }
    if (!document.querySelector('main')) {
      issues.push('missing <main> landmark');
    }
    if (!document.querySelector('h1')) {
      issues.push('missing <h1> heading');
    }
    if (document.documentElement.scrollWidth > window.innerWidth + 1) {
      issues.push(
        `horizontal overflow: scrollWidth=${document.documentElement.scrollWidth} > innerWidth=${window.innerWidth}`,
      );
    }

    for (const script of Array.from(document.querySelectorAll('script'))) {
      if (!script.getAttribute('src') && (script.textContent ?? '').trim().length > 0) {
        issues.push('inline <script> found (CSP violation)');
      }
    }

    for (const el of Array.from(document.querySelectorAll<HTMLElement>('[style]'))) {
      const raw = (el.getAttribute('style') ?? '').trim();
      if (raw === '') continue;
      // Only ProgressBar CSSOM --progress custom property is allowed on live elements.
      if (!/^--progress\s*:\s*[0-9.]+;?$/.test(raw)) {
        issues.push(`disallowed inline style="${raw}" on <${el.tagName.toLowerCase()}>`);
      }
    }

    const visible = (el: Element): boolean => {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const hasAccessibleName = (el: Element): boolean => {
      const ariaLabel = el.getAttribute('aria-label')?.trim();
      if (ariaLabel) return true;
      const labelledBy = el.getAttribute('aria-labelledby')?.trim();
      if (labelledBy) {
        const ids = labelledBy.split(/\s+/);
        for (const id of ids) {
          const target = document.getElementById(id);
          if (target && (target.textContent ?? '').trim()) return true;
        }
      }
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        if (el.id) {
          const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
          if (label && (label.textContent ?? '').trim()) return true;
        }
        if (el.closest('label') && (el.closest('label')?.textContent ?? '').trim()) return true;
      }
      if ((el.textContent ?? '').trim().length > 0) return true;
      return false;
    };

    const controls = document.querySelectorAll(
      'button, a[href], input, textarea, [role="switch"], [role="radio"], [role="tab"]',
    );
    for (const el of Array.from(controls)) {
      if (el.closest('[inert]') || el.closest('[aria-hidden="true"]')) continue;
      if (!visible(el)) continue;
      if (!hasAccessibleName(el)) {
        issues.push(`control missing accessible name: ${el.outerHTML.slice(0, 120)}`);
      }
    }

    for (const img of Array.from(document.querySelectorAll('img'))) {
      if (!img.hasAttribute('alt')) {
        issues.push(`<img> missing alt attribute: ${img.outerHTML.slice(0, 100)}`);
      }
    }

    for (const dlg of Array.from(
      document.querySelectorAll('[role="dialog"], [role="alertdialog"]'),
    )) {
      if (dlg.getAttribute('aria-modal') !== 'true') {
        issues.push('dialog missing aria-modal="true"');
      }
      const labelledBy = dlg.getAttribute('aria-labelledby');
      if (!labelledBy || !document.getElementById(labelledBy)) {
        issues.push('dialog missing valid aria-labelledby target');
      }
    }

    for (const bar of Array.from(document.querySelectorAll('[role="progressbar"]'))) {
      if (!bar.getAttribute('aria-label')) {
        issues.push('progressbar missing aria-label');
      }
      if (!bar.getAttribute('aria-valuetext')) {
        issues.push('progressbar missing aria-valuetext');
      }
    }

    return issues;
  });
}

test.describe.configure({ mode: 'serial' });

test.describe('T-52 web polish gate (routes, themes, breakpoints, a11y, screenshots)', () => {
  test.beforeAll(async () => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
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
          name: 'mock-polish-favicon',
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

  const routes = [
    { slug: 'downloads', path: '/', ready: '.download-card' },
    { slug: 'detail', path: '/downloads/42', ready: '.detail' },
    { slug: 'locations', path: '/locations', ready: '.location-row' },
    { slug: 'settings', path: '/settings', ready: '.settings' },
    { slug: 'add-dialog', path: '/?add=1', ready: '[role="dialog"]' },
  ] as const;

  const viewports = [
    { name: 'mobile', width: 390, height: 844 },
    { name: 'desktop', width: 1280, height: 800 },
  ] as const;

  for (const theme of ['dark', 'light'] as const) {
    test(`audit_and_screenshots_${theme}_theme`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.addInitScript((chosen: string) => {
        window.localStorage.setItem('sangria.theme', chosen);
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            readText: async () => '',
            writeText: async () => {},
          },
        });
      }, theme);

      for (const vp of viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        for (const route of routes) {
          await page.goto(`${baseUrl}${route.path}`);
          await expect(page.locator(route.ready).first()).toBeVisible({ timeout: 8000 });
          const issues = await auditAccessibilityAndLayout(page);
          expect(issues, `${theme} ${vp.name} ${route.slug}`).toEqual([]);
          await page.screenshot({
            path: path.join(SHOT_DIR, `${route.slug}-${vp.name}-${theme}.png`),
            fullPage: false,
          });
        }
      }
      expect(errors).toEqual([]);
    });
  }
});
