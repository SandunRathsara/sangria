import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { act, cleanup, fireEvent, render, screen, setup, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import UpdatePrompt from '../src/components/UpdatePrompt.svelte';
import {
  applyUpdate,
  detectInstallPlatform,
  dismissUpdate,
  getInstallPrompt,
  initPwa,
  isStandalone,
  triggerInstallPrompt,
  type BeforeInstallPromptEvent,
} from '../src/lib/pwa';
import { settingsStore } from '../src/lib/stores/settings.svelte';
import { buildPwa, validateFontLicenses } from '../scripts/build-pwa.mjs';

// Vitest resolves `svelte` to the server build under Node conditions. Use the
// client build and initialise DOM operations so components can mount in jsdom.
import '../node_modules/svelte/src/internal/init-operations.js';
// @ts-expect-error Svelte client entry has no published declaration file.
vi.mock('svelte', async () => await import('../node_modules/svelte/src/index-client.js'));

const webRoot = path.resolve(import.meta.dirname, '..');
const swSource = fs.readFileSync(path.join(webRoot, 'public', 'sw.js'), 'utf8');
const DEV_CACHE = 'sangria-shell-__SANGRIA_BUILD_ID__';

beforeEach(async () => {
  await setup();
  settingsStore.updateAvailable = false;
});

afterEach(async () => {
  await act();
  cleanup();
  settingsStore.updateAvailable = false;
});

describe('manifest_valid_and_matches_spec', () => {
  it('has required metadata, icons and share target', () => {
    const manifestPath = path.join(webRoot, 'public', 'manifest.webmanifest');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
    expect(manifest.name).toBe('Sangria');
    expect(manifest.short_name).toBe('Sangria');
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.background_color).toBe('#111113');
    expect(manifest.theme_color).toBe('#111113');
    expect(manifest.icons).toEqual([
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ]);
    expect(manifest.share_target).toEqual({
      action: '/share',
      method: 'GET',
      params: { title: 'title', text: 'text', url: 'url' },
    });
  });
});

describe('build_pwa_generates_valid_pngs_and_injects_sw_precache', () => {
  it('writes three valid PNGs and rewrites dist/sw.js deterministically', () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sangria-pwa-'));
    try {
      const tempWeb = path.join(tempRoot, 'web');
      const distDir = path.join(tempWeb, 'dist');
      fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });
      fs.writeFileSync(path.join(distDir, 'assets', 'index-abc.js'), 'export const ok = true;\n');

      const result = buildPwa({ webRoot: tempWeb, distDir });
      const expectedIcons: Array<[string, number]> = [
        ['icon-192.png', 192],
        ['icon-512.png', 512],
        ['icon-maskable-512.png', 512],
      ];
      for (const [file, size] of expectedIcons) {
        const iconPath = path.join(distDir, 'icons', file);
        expect(fs.existsSync(iconPath), file).toBe(true);
        const buf = fs.readFileSync(iconPath);
        expect(buf.length).toBeGreaterThan(100);
        expect(buf.length).toBeLessThan(100 * 1024);
        expect([...buf.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        expect(buf.toString('ascii', 12, 16)).toBe('IHDR');
        expect(buf.readUInt32BE(16)).toBe(size);
        expect(buf.readUInt32BE(20)).toBe(size);
      }

      expect(result.buildId).toMatch(/^[0-9a-f]{12}$/);
      const sw = fs.readFileSync(path.join(distDir, 'sw.js'), 'utf8');
      expect(sw).not.toContain('__SANGRIA_BUILD_ID__');
      expect(sw).toContain(`const BUILD_ID = '${result.buildId}';`);
      expect(sw).toContain("'/assets/index-abc.js'");
      expect(sw).toContain("'/icons/icon-192.png'");
      expect(sw).toContain("'/icons/icon-512.png'");
      expect(sw).toContain("'/icons/icon-maskable-512.png'");
      expect(() => new vm.Script(sw, { filename: 'dist/sw.js' })).not.toThrow();

      const second = buildPwa({ webRoot: tempWeb, distDir });
      expect(second.buildId).toBe(result.buildId);
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });
});

interface FakeResponse {
  ok: boolean;
  status: number;
  body: string;
  type: string;
  clone(): FakeResponse;
  text(): Promise<string>;
}

function fakeResponse(body: string, status = 200): FakeResponse {
  const response: FakeResponse = {
    ok: status >= 200 && status < 300,
    status,
    body,
    type: 'basic',
    clone: () => fakeResponse(body, status),
    text: async () => body,
  };
  return response;
}

interface FakeRequest {
  url: string;
  method?: string;
  mode?: string;
}

type FetchImpl = (request: FakeRequest) => Promise<FakeResponse>;

interface FakeWindowClient {
  url: string;
  focus: ReturnType<typeof vi.fn>;
  navigate?: ReturnType<typeof vi.fn>;
  postMessage?: ReturnType<typeof vi.fn>;
}

function cacheKey(input: unknown): string {
  if (typeof input === 'string') return input;
  if (input && typeof input === 'object' && 'url' in input) {
    const raw = (input as { url: unknown }).url;
    if (typeof raw === 'string') {
      const parsed = new URL(raw, 'https://sangria.test');
      return parsed.pathname + parsed.search;
    }
  }
  return String(input);
}

class FakeCache {
  store: Map<string, FakeResponse>;
  fetchImpl: FetchImpl;

  constructor(store: Map<string, FakeResponse>, fetchImpl: FetchImpl) {
    this.store = store;
    this.fetchImpl = fetchImpl;
  }

  async match(input: unknown): Promise<FakeResponse | undefined> {
    return this.store.get(cacheKey(input));
  }

  async put(input: unknown, response: FakeResponse): Promise<void> {
    this.store.set(cacheKey(input), response);
  }

  async add(url: string): Promise<void> {
    const response = await this.fetchImpl({ url, method: 'GET', mode: 'cors' });
    if (!response.ok) throw new Error(`cache.add failed: ${url}`);
    this.store.set(cacheKey(url), response);
  }

  async addAll(urls: string[]): Promise<void> {
    for (const url of urls) await this.add(url);
  }
}

interface SwSandboxOptions {
  initialCaches?: Record<string, Record<string, FakeResponse>>;
  fetchImpl?: FetchImpl;
  windowClients?: FakeWindowClient[];
}

function createSwSandbox(options: SwSandboxOptions = {}) {
  const listeners = new Map<string, (event: unknown) => void>();
  const cacheStores = new Map<string, Map<string, FakeResponse>>();
  for (const [name, entries] of Object.entries(options.initialCaches ?? {})) {
    const store = new Map<string, FakeResponse>();
    for (const [key, value] of Object.entries(entries)) store.set(key, value);
    cacheStores.set(name, store);
  }
  const fetchImpl: FetchImpl =
    options.fetchImpl ?? (async (request) => fakeResponse(`network:${request.url}`));
  const fetchSpy = vi.fn(fetchImpl);
  const skipped = vi.fn(async () => undefined);
  const claimed = vi.fn(async () => undefined);
  const showNotification = vi.fn<
    (title: string, options: Record<string, unknown>) => Promise<undefined>
  >(async () => undefined);
  const openWindow = vi.fn(async (url: string) => ({ url }));
  const matchAll = vi.fn<(matchOptions?: Record<string, unknown>) => Promise<FakeWindowClient[]>>(
    async () => options.windowClients ?? [],
  );
  const caches = {
    async open(name: string) {
      let store = cacheStores.get(name);
      if (!store) {
        store = new Map<string, FakeResponse>();
        cacheStores.set(name, store);
      }
      return new FakeCache(store, fetchImpl);
    },
    async keys() {
      return [...cacheStores.keys()];
    },
    async delete(name: string) {
      return cacheStores.delete(name);
    },
    async match(input: unknown) {
      for (const store of cacheStores.values()) {
        const hit = store.get(cacheKey(input));
        if (hit) return hit;
      }
      return undefined;
    },
  };
  const self = {
    location: { origin: 'https://sangria.test', href: 'https://sangria.test/sw.js' },
    caches,
    clients: { matchAll, openWindow, claim: claimed },
    registration: { showNotification },
    skipWaiting: skipped,
    addEventListener(type: string, handler: (event: unknown) => void) {
      listeners.set(type, handler);
    },
    removeEventListener(type: string, handler: (event: unknown) => void) {
      if (listeners.get(type) === handler) listeners.delete(type);
    },
  };
  const sandbox = { self, fetch: fetchSpy, URL, console };
  vm.createContext(sandbox);
  vm.runInContext(swSource, sandbox, { filename: 'sw.js' });

  return {
    dispatch(type: string, event: unknown) {
      const handler = listeners.get(type);
      if (!handler) throw new Error(`missing ${type} handler`);
      handler(event);
    },
    fetchSpy,
    skipped,
    claimed,
    showNotification,
    openWindow,
    matchAll,
    cacheStores,
  };
}

interface FakeFetchEvent {
  request: FakeRequest;
  respondWithCalled: boolean;
  response: Promise<unknown> | undefined;
  waits: Promise<unknown>[];
  respondWith(promise: Promise<unknown>): void;
  waitUntil(promise: Promise<unknown>): void;
}

function makeFetchEvent(request: FakeRequest): FakeFetchEvent {
  const event: FakeFetchEvent = {
    request,
    respondWithCalled: false,
    response: undefined,
    waits: [],
    respondWith(promise: Promise<unknown>) {
      event.respondWithCalled = true;
      event.response = Promise.resolve(promise);
    },
    waitUntil(promise: Promise<unknown>) {
      event.waits.push(Promise.resolve(promise));
    },
  };
  return event;
}

describe('font_licences_ship_with_the_fonts', () => {
  it('accepts the real licence files and rejects a missing one or an unknown font', () => {
    const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'sangria-fonts-'));
    try {
      const publicDir = path.resolve(import.meta.dirname, '..', 'public');
      const fontDir = path.resolve(import.meta.dirname, '..', 'src', 'assets', 'fonts');
      const fonts = fs.readdirSync(fontDir);
      expect(fonts).toHaveLength(2);
      fs.cpSync(path.join(publicDir, 'licenses'), path.join(dist, 'licenses'), { recursive: true });
      fs.cpSync(fontDir, path.join(dist, 'assets'), { recursive: true });
      expect(() => validateFontLicenses(dist)).not.toThrow();

      fs.rmSync(path.join(dist, 'licenses', 'LICENSE-Inter.txt'));
      expect(() => validateFontLicenses(dist)).toThrow(/LICENSE-Inter\.txt/);

      fs.writeFileSync(path.join(dist, 'assets', 'another.woff2'), '');
      expect(() => validateFontLicenses(dist)).toThrow(/another\.woff2/);
    } finally {
      fs.rmSync(dist, { recursive: true, force: true });
    }
  });
});

describe('sw_never_intercepts_api_and_handles_cache_strategies', () => {
  it('never calls respondWith for /api requests', () => {
    const sw = createSwSandbox();
    for (const url of [
      'https://sangria.test/api/events',
      'https://sangria.test/api/state',
      '/api/health',
    ]) {
      const event = makeFetchEvent({ url, method: 'GET', mode: 'cors' });
      sw.dispatch('fetch', event);
      expect(event.respondWithCalled, url).toBe(false);
    }
    const post = makeFetchEvent({
      url: 'https://sangria.test/api/state',
      method: 'POST',
      mode: 'cors',
    });
    sw.dispatch('fetch', post);
    expect(post.respondWithCalled).toBe(false);
    const crossOrigin = makeFetchEvent({
      url: 'https://cdn.example/app.js',
      method: 'GET',
      mode: 'cors',
    });
    sw.dispatch('fetch', crossOrigin);
    expect(crossOrigin.respondWithCalled).toBe(false);
    expect(sw.fetchSpy).not.toHaveBeenCalled();
  });

  it('does not skipWaiting during install', async () => {
    const sw = createSwSandbox();
    const waits: Promise<unknown>[] = [];
    sw.dispatch('install', {
      waitUntil(promise: Promise<unknown>) {
        waits.push(promise);
      },
    });
    await Promise.all(waits);
    expect(sw.skipped).not.toHaveBeenCalled();
    expect(sw.cacheStores.get(DEV_CACHE)?.has('/index.html')).toBe(true);
  });

  it('uses cache-first for /assets and caches a network miss', async () => {
    const cachedAsset = fakeResponse('cached-asset');
    const sw = createSwSandbox({
      initialCaches: { [DEV_CACHE]: { '/assets/app.js': cachedAsset } },
    });
    const hit = makeFetchEvent({
      url: 'https://sangria.test/assets/app.js',
      method: 'GET',
      mode: 'cors',
    });
    sw.dispatch('fetch', hit);
    expect(hit.respondWithCalled).toBe(true);
    await expect(hit.response).resolves.toBe(cachedAsset);
    expect(sw.fetchSpy).not.toHaveBeenCalled();

    const miss = makeFetchEvent({
      url: 'https://sangria.test/assets/missing.js',
      method: 'GET',
      mode: 'cors',
    });
    sw.dispatch('fetch', miss);
    await expect(miss.response).resolves.toMatchObject({
      ok: true,
      status: 200,
      body: 'network:https://sangria.test/assets/missing.js',
    });
    expect(sw.fetchSpy).toHaveBeenCalledTimes(1);
    expect(sw.cacheStores.get(DEV_CACHE)?.get('/assets/missing.js')?.body).toBe(
      'network:https://sangria.test/assets/missing.js',
    );

    const again = makeFetchEvent({
      url: 'https://sangria.test/assets/missing.js',
      method: 'GET',
      mode: 'cors',
    });
    sw.dispatch('fetch', again);
    await expect(again.response).resolves.toMatchObject({
      body: 'network:https://sangria.test/assets/missing.js',
    });
    expect(sw.fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('uses stale-while-revalidate for navigation and serves the cached shell offline', async () => {
    const shell = fakeResponse('cached-shell');
    const sw = createSwSandbox({
      initialCaches: { [DEV_CACHE]: { '/index.html': shell } },
      fetchImpl: async () => {
        throw new Error('offline');
      },
    });
    const nav = makeFetchEvent({
      url: 'https://sangria.test/downloads/42',
      method: 'GET',
      mode: 'navigate',
    });
    sw.dispatch('fetch', nav);
    expect(nav.respondWithCalled).toBe(true);
    await expect(nav.response).resolves.toBe(shell);
    await Promise.allSettled(nav.waits);
    expect(sw.fetchSpy).toHaveBeenCalledTimes(1);

    const newShell = fakeResponse('new-shell');
    const online = createSwSandbox({
      initialCaches: { [DEV_CACHE]: { '/index.html': shell } },
      fetchImpl: async () => newShell,
    });
    const navOnline = makeFetchEvent({
      url: 'https://sangria.test/',
      method: 'GET',
      mode: 'navigate',
    });
    online.dispatch('fetch', navOnline);
    await expect(navOnline.response).resolves.toBe(shell);
    await Promise.all(navOnline.waits);
    expect(online.cacheStores.get(DEV_CACHE)?.get('/index.html')?.body).toBe('new-shell');
  });

  it('skips waiting on SKIP_WAITING and prunes old caches on activate', async () => {
    const sw = createSwSandbox({
      initialCaches: {
        [DEV_CACHE]: { '/index.html': fakeResponse('shell') },
        'sangria-shell-oldbuild': { '/index.html': fakeResponse('old') },
        'unrelated-cache': { '/x': fakeResponse('x') },
      },
    });
    sw.dispatch('message', { data: { type: 'SKIP_WAITING' } });
    expect(sw.skipped).toHaveBeenCalledTimes(1);
    sw.dispatch('message', { data: { type: 'OTHER' } });
    expect(sw.skipped).toHaveBeenCalledTimes(1);

    const waits: Promise<unknown>[] = [];
    sw.dispatch('activate', {
      waitUntil(promise: Promise<unknown>) {
        waits.push(promise);
      },
    });
    await Promise.all(waits);
    expect(sw.cacheStores.has('sangria-shell-oldbuild')).toBe(false);
    expect(sw.cacheStores.has(DEV_CACHE)).toBe(true);
    expect(sw.cacheStores.has('unrelated-cache')).toBe(true);
    expect(sw.claimed).toHaveBeenCalledTimes(1);
  });
});

interface FakePushEvent {
  data?: { json: () => unknown };
  waits: Promise<unknown>[];
  waitUntil(promise: Promise<unknown>): void;
}

function makePushEvent(payload: unknown, malformed = false): FakePushEvent {
  const waits: Promise<unknown>[] = [];
  return {
    data: {
      json: () => {
        if (malformed) throw new SyntaxError('bad json');
        return payload;
      },
    },
    waits,
    waitUntil(promise: Promise<unknown>) {
      waits.push(promise);
    },
  };
}

function makeClickEvent(
  data: Record<string, unknown> | undefined,
  close: ReturnType<typeof vi.fn>,
) {
  const waits: Promise<unknown>[] = [];
  return {
    close,
    waits,
    event: {
      notification: { data, close },
      waits,
      waitUntil(promise: Promise<unknown>) {
        waits.push(promise);
      },
    },
  };
}

describe('sw_push_and_notificationclick_handlers', () => {
  it('shows a download notification with tag, icon and relative data url', async () => {
    const sw = createSwSandbox();
    const event = makePushEvent({
      type: 'download_completed',
      download_id: 42,
      title: 'file.iso',
      body: 'Download complete · 700.0 MiB',
      url: '/downloads/42',
    });
    sw.dispatch('push', event);
    await Promise.all(event.waits);
    expect(sw.showNotification).toHaveBeenCalledTimes(1);
    const [title, options] = sw.showNotification.mock.calls[0];
    expect(title).toBe('file.iso');
    expect(options.body).toBe('Download complete · 700.0 MiB');
    expect(options.tag).toBe('download-42');
    expect(options.icon).toBe('/icons/icon-192.png');
    expect(options.badge).toBe('/icons/icon-192.png');
    expect(options.data).toEqual({ url: '/downloads/42' });
  });

  it('shows a fallback Sangria notification for malformed push data', async () => {
    const sw = createSwSandbox();
    const event = makePushEvent(undefined, true);
    sw.dispatch('push', event);
    const results = await Promise.allSettled(event.waits);
    expect(results.every((result) => result.status === 'fulfilled')).toBe(true);
    expect(sw.showNotification).toHaveBeenCalledTimes(1);
    const [title, options] = sw.showNotification.mock.calls[0];
    expect(title).toBe('Sangria');
    expect(options.body).toBe('');
    expect(options.tag).toBe('sangria-notice');
    expect(options.data).toEqual({ url: '/' });
  });

  it('sanitizes external push urls to /', async () => {
    const sw = createSwSandbox();
    for (const url of ['https://evil.example/phish', '//evil.example/x', 42]) {
      const event = makePushEvent({
        type: 'test',
        download_id: null,
        title: 'Sangria',
        body: 'Notifications are working.',
        url,
      });
      sw.dispatch('push', event);
      await Promise.all(event.waits);
      const [, options] = sw.showNotification.mock.calls.at(-1) ?? [];
      expect(options?.data).toEqual({ url: '/' });
      expect(options?.tag).toBe('sangria-notice');
    }
  });

  it('focuses an existing same-origin window and navigates it', async () => {
    const focus = vi.fn(async () => undefined);
    const navigate = vi.fn<(url: string) => Promise<undefined>>(async () => undefined);
    const otherFocus = vi.fn(async () => undefined);
    const sw = createSwSandbox({
      windowClients: [
        { url: 'https://other.example/', focus: otherFocus },
        { url: 'https://sangria.test/downloads', focus, navigate },
      ],
    });
    const close = vi.fn();
    const { event, waits } = makeClickEvent({ url: '/downloads/42' }, close);
    sw.dispatch('notificationclick', event);
    await Promise.all(waits);
    expect(close).toHaveBeenCalledTimes(1);
    expect(otherFocus).not.toHaveBeenCalled();
    expect(focus).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('/downloads/42');
    expect(sw.matchAll).toHaveBeenCalledWith({ type: 'window', includeUncontrolled: true });
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it('posts NAVIGATE when an existing window cannot navigate directly', async () => {
    const focus = vi.fn(async () => undefined);
    const postMessage = vi.fn();
    const sw = createSwSandbox({
      windowClients: [{ url: 'https://sangria.test/', focus, postMessage }],
    });
    const { event, waits } = makeClickEvent({ url: '/downloads/42' }, vi.fn());
    sw.dispatch('notificationclick', event);
    await Promise.all(waits);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith({ type: 'NAVIGATE', url: '/downloads/42' });
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it('opens a new window for the sanitized target when no app window exists', async () => {
    const sw = createSwSandbox({ windowClients: [] });
    const first = makeClickEvent({ url: 'https://evil.example/phish' }, vi.fn());
    sw.dispatch('notificationclick', first.event);
    await Promise.all(first.waits);
    expect(sw.openWindow).toHaveBeenLastCalledWith('/');

    const second = makeClickEvent({ url: '/downloads/42' }, vi.fn());
    sw.dispatch('notificationclick', second.event);
    await Promise.all(second.waits);
    expect(sw.openWindow).toHaveBeenLastCalledWith('/downloads/42');
  });
});

function withNavigator(userAgent: string, maxTouchPoints: number, run: () => void) {
  const ownUA = Object.getOwnPropertyDescriptor(navigator, 'userAgent');
  const ownTouch = Object.getOwnPropertyDescriptor(navigator, 'maxTouchPoints');
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: userAgent });
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: maxTouchPoints });
  try {
    run();
  } finally {
    if (ownUA) Object.defineProperty(navigator, 'userAgent', ownUA);
    else Reflect.deleteProperty(navigator, 'userAgent');
    if (ownTouch) Object.defineProperty(navigator, 'maxTouchPoints', ownTouch);
    else Reflect.deleteProperty(navigator, 'maxTouchPoints');
  }
}

describe('update_prompt_and_pwa_helpers', () => {
  it('renders UpdatePrompt when visible and fires the Reload and Later callbacks', async () => {
    const onReload = vi.fn();
    const onLater = vi.fn();
    const { container } = render(UpdatePrompt, {
      props: { visible: true, onReload, onLater },
    });
    const prompt = screen.getByRole('status');
    expect(prompt.classList.contains('update-prompt')).toBe(true);
    expect(prompt.querySelector('use')?.getAttribute('href')).toBe('#i-update');
    expect(screen.getByText('Update available')).toBeTruthy();
    expect(screen.getByText('Reload for the new version. Downloads keep running.')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(onReload).toHaveBeenCalledTimes(1);
    await fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(onLater).toHaveBeenCalledTimes(1);
    expect(container.querySelector('.update-prompt')).toBeTruthy();

    const hidden = render(UpdatePrompt, { props: { visible: false } });
    expect(hidden.container.querySelector('.update-prompt')).toBeNull();
  });

  it('defaults to settingsStore.updateAvailable and dismisses on Later', async () => {
    settingsStore.updateAvailable = true;
    const { container } = render(UpdatePrompt);
    expect(container.querySelector('.update-prompt')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(settingsStore.updateAvailable).toBe(false);
    await waitFor(() => expect(container.querySelector('.update-prompt')).toBeNull());
  });

  it('detects install platforms from the user agent', () => {
    const iPhone =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 ' +
      '(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
    const macSafari =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 ' +
      '(KHTML, like Gecko) Version/17.0 Safari/605.1.15';
    const android =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 ' +
      '(KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
    const windowsChrome =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
      '(KHTML, like Gecko) Chrome/126.0 Safari/537.36';
    const windowsEdge = `${windowsChrome} Edg/126.0`;
    const macChrome =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
      '(KHTML, like Gecko) Chrome/126.0 Safari/537.36';
    const linuxFirefox = 'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0';

    const cases: Array<[string, string, number, string]> = [
      [iPhone, 'iOS', 5, 'ios'],
      [macSafari, 'iPadOS', 5, 'ios'],
      [android, 'Android', 5, 'android'],
      [windowsChrome, 'Chrome', 0, 'chrome'],
      [windowsEdge, 'Edge', 0, 'chrome'],
      [macChrome, 'macOS Chrome', 0, 'chrome'],
      [macSafari, 'macOS Safari', 0, 'mac'],
      [linuxFirefox, 'Firefox', 0, 'other'],
    ];
    for (const [ua, label, touch, expected] of cases) {
      withNavigator(ua, touch, () => {
        expect(detectInstallPlatform(), label).toBe(expected);
      });
    }
  });

  it('checks standalone display mode and iOS navigator.standalone', () => {
    const originalMatchMedia = window.matchMedia;
    const ownStandalone = Object.getOwnPropertyDescriptor(navigator, 'standalone');
    try {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: vi.fn((query: string) => ({
          matches: query === '(display-mode: standalone)',
          media: query,
        })),
      });
      expect(isStandalone()).toBe(true);
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: vi.fn(() => ({ matches: false })),
      });
      expect(isStandalone()).toBe(false);
      Object.defineProperty(navigator, 'standalone', { configurable: true, value: true });
      expect(isStandalone()).toBe(true);
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: originalMatchMedia,
      });
      if (ownStandalone) Object.defineProperty(navigator, 'standalone', ownStandalone);
      else Reflect.deleteProperty(navigator, 'standalone');
    }
  });

  it('captures beforeinstallprompt and triggers the prompt once', async () => {
    const cleanupPwa = initPwa();
    try {
      const event = new Event('beforeinstallprompt', {
        cancelable: true,
      }) as unknown as BeforeInstallPromptEvent;
      const prompt = vi.fn(async () => undefined);
      const userChoice = Promise.resolve({ outcome: 'accepted' as const, platform: 'web' });
      Object.defineProperty(event, 'prompt', { value: prompt });
      Object.defineProperty(event, 'userChoice', { value: userChoice });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(getInstallPrompt()).toBe(event);
      await expect(triggerInstallPrompt()).resolves.toBe('accepted');
      expect(prompt).toHaveBeenCalledTimes(1);
      expect(getInstallPrompt()).toBeNull();
      await expect(triggerInstallPrompt()).resolves.toBe('unavailable');
    } finally {
      cleanupPwa();
    }
  });

  it('shows updateAvailable for a waiting worker and handles applyUpdate and NAVIGATE', async () => {
    const waiting = { postMessage: vi.fn() };
    const registration = {
      waiting,
      installing: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as ServiceWorkerRegistration;
    const listeners = new Map<string, Set<(event: unknown) => void>>();
    const container = {
      controller: { scriptURL: 'https://sangria.test/sw.js' },
      register: vi.fn(async (url: string) => {
        expect(url).toBe('/sw.js');
        return registration;
      }),
      getRegistration: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
      addEventListener: vi.fn((type: string, fn: (event: unknown) => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)?.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: (event: unknown) => void) => {
        listeners.get(type)?.delete(fn);
      }),
    };
    const emit = (type: string, event: unknown) => {
      for (const fn of listeners.get(type) ?? []) fn(event);
    };
    const ownSw = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: container });
    const navigated: string[] = [];
    const cleanupPwa = initPwa({ onNavigate: (url) => navigated.push(url) });
    try {
      await vi.waitFor(() => expect(settingsStore.updateAvailable).toBe(true));
      applyUpdate();
      expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
      emit('message', { data: { type: 'NAVIGATE', url: '/downloads/42' } });
      emit('message', { data: { type: 'NAVIGATE', url: 'https://evil.example/x' } });
      emit('message', { data: { type: 'NAVIGATE', url: '//evil.example/x' } });
      emit('message', { data: { type: 'OTHER', url: '/settings' } });
      expect(navigated).toEqual(['/downloads/42']);
      dismissUpdate();
      expect(settingsStore.updateAvailable).toBe(false);
    } finally {
      cleanupPwa();
      if (ownSw) Object.defineProperty(navigator, 'serviceWorker', ownSw);
      else Reflect.deleteProperty(navigator, 'serviceWorker');
    }
  });

  it('shows updateAvailable when a new worker installs on a controlled page', async () => {
    const registrationListeners = new Map<string, Set<() => void>>();
    const installingListeners = new Map<string, Set<() => void>>();
    const installing = {
      state: 'installing',
      addEventListener: vi.fn((type: string, fn: () => void) => {
        if (!installingListeners.has(type)) installingListeners.set(type, new Set());
        installingListeners.get(type)?.add(fn);
      }),
    };
    const registration = {
      waiting: null,
      installing,
      addEventListener: vi.fn((type: string, fn: () => void) => {
        if (!registrationListeners.has(type)) registrationListeners.set(type, new Set());
        registrationListeners.get(type)?.add(fn);
      }),
      removeEventListener: vi.fn(),
    } as unknown as ServiceWorkerRegistration;
    const container = {
      controller: { scriptURL: 'https://sangria.test/sw.js' },
      register: vi.fn(async () => registration),
      getRegistration: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const ownSw = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: container });
    const cleanupPwa = initPwa();
    try {
      await vi.waitFor(() => expect(container.register).toHaveBeenCalledTimes(1));
      await Promise.resolve();
      for (const fn of registrationListeners.get('updatefound') ?? []) fn();
      installing.state = 'installed';
      for (const fn of installingListeners.get('statechange') ?? []) fn();
      expect(settingsStore.updateAvailable).toBe(true);
    } finally {
      cleanupPwa();
      if (ownSw) Object.defineProperty(navigator, 'serviceWorker', ownSw);
      else Reflect.deleteProperty(navigator, 'serviceWorker');
    }
  });
});
