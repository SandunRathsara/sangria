import { act, cleanup, fireEvent, render, screen, setup } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppHeader from '../src/components/AppHeader.svelte';
import ConnectionBanner from '../src/components/ConnectionBanner.svelte';
import FilterTabs from '../src/components/FilterTabs.svelte';
import SearchField from '../src/components/SearchField.svelte';
import type { Download, ServerInfo } from '../src/lib/api/types';
import { formatSpeed } from '../src/lib/format';
import { DURATION, motionDuration, prefersReducedMotion } from '../src/lib/motion';
import { RouterStore, parseRoute } from '../src/lib/router.svelte';
import { t } from '../src/lib/strings';
import { connectionStore } from '../src/lib/stores/connection.svelte';
import { downloadsStore } from '../src/lib/stores/downloads.svelte';
import { serverStore } from '../src/lib/stores/server.svelte';
import { settingsStore } from '../src/lib/stores/settings.svelte';

// Vitest resolves `svelte` to the server build under Node conditions. Use the
// client build and initialise DOM operations so components can mount in jsdom.
import '../node_modules/svelte/src/internal/init-operations.js';
// @ts-expect-error Svelte client entry has no published declaration file.
vi.mock('svelte', async () => await import('../node_modules/svelte/src/index-client.js'));

function makeDownload(overrides: Partial<Download> & Pick<Download, 'id'>): Download {
  return {
    kind: 'http',
    source: 'https://example.org/file.bin',
    name: 'file.bin',
    dir: '/home/sam/Downloads',
    path: '/home/sam/Downloads/file.bin',
    location_id: 1,
    location_name: 'Downloads',
    status: 'downloading',
    total_bytes: 1000,
    completed_bytes: 100,
    speed_bps: 0,
    eta_seconds: null,
    connections: 1,
    seeders: null,
    file_count: 1,
    error: null,
    added_at_ms: 1000,
    started_at_ms: 1500,
    finished_at_ms: null,
    ...overrides,
  };
}

function makeServerInfo(overrides: Partial<ServerInfo> = {}): ServerInfo {
  return {
    version: '0.1.0',
    host_name: 'homeserver',
    engine: { state: 'running', version: '1.37.0' },
    push: { enabled: true, public_key: null },
    home_dir: '/home/sam',
    speed_bps: 0,
    active_count: 0,
    completed_total: 0,
    failed_total: 0,
    ...overrides,
  };
}

function themeMeta(): HTMLMetaElement {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    meta.setAttribute('content', '#111113');
    document.head.appendChild(meta);
  }
  return meta;
}

function memoryStorage(): Storage {
  let data: Record<string, string> = {};
  return {
    get length() {
      return Object.keys(data).length;
    },
    clear() {
      data = {};
    },
    getItem(key: string) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    key(index: number) {
      return Object.keys(data)[index] ?? null;
    },
    removeItem(key: string) {
      delete data[key];
    },
    setItem(key: string, value: string) {
      data[key] = String(value);
    },
  };
}

beforeEach(async () => {
  await setup();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    writable: true,
    value: memoryStorage(),
  });
  connectionStore.reset();
  downloadsStore.reset();
  serverStore.reset();
  window.history.replaceState({}, '', '/');
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  themeMeta().setAttribute('content', '#111113');
  delete (window as unknown as { sangriaTheme?: unknown }).sangriaTheme;
});

afterEach(async () => {
  await act();
  cleanup();
  vi.useRealTimers();
  connectionStore.reset();
  downloadsStore.reset();
  serverStore.reset();
});

describe('parseRoute', () => {
  it('parses the downloads route filters and add state', () => {
    expect(parseRoute('/', '')).toEqual({ name: 'downloads', filter: 'all', addOpen: false });
    expect(parseRoute('/', '?filter=active')).toEqual({
      name: 'downloads',
      filter: 'active',
      addOpen: false,
    });
    expect(parseRoute('/', '?filter=completed')).toEqual({
      name: 'downloads',
      filter: 'completed',
      addOpen: false,
    });
    expect(parseRoute('/', '?filter=failed')).toEqual({
      name: 'downloads',
      filter: 'failed',
      addOpen: false,
    });
    expect(parseRoute('/', '?filter=all')).toEqual({
      name: 'downloads',
      filter: 'all',
      addOpen: false,
    });
    expect(parseRoute('/', '?filter=bogus')).toEqual({
      name: 'downloads',
      filter: 'all',
      addOpen: false,
    });
    expect(parseRoute('/', '?add=1')).toEqual({
      name: 'downloads',
      filter: 'all',
      addOpen: true,
    });
    expect(parseRoute('/', '?filter=failed&add=1')).toEqual({
      name: 'downloads',
      filter: 'failed',
      addOpen: true,
    });
    expect(parseRoute('/', '?add=0')).toEqual({
      name: 'downloads',
      filter: 'all',
      addOpen: false,
    });
  });

  it('parses detail routes and rejects invalid ids', () => {
    expect(parseRoute('/downloads/42', '')).toEqual({
      name: 'detail',
      id: 42,
      filter: 'all',
    });
    expect(parseRoute('/downloads/42', '?filter=active')).toEqual({
      name: 'detail',
      id: 42,
      filter: 'active',
    });
    expect(parseRoute('/downloads/42/', '')).toEqual({
      name: 'detail',
      id: 42,
      filter: 'all',
    });
    for (const path of [
      '/downloads/',
      '/downloads/abc',
      '/downloads/0',
      '/downloads/-1',
      '/downloads/1.5',
      '/downloads/042',
      '/downloads/42/extra',
      '/downloads/999999999999999999999',
    ]) {
      expect(parseRoute(path, ''), path).toEqual({
        name: 'downloads',
        filter: 'all',
        addOpen: false,
      });
    }
  });

  it('parses pages, share parameters, dev gallery and unknown paths', () => {
    expect(parseRoute('/locations', '')).toEqual({ name: 'locations' });
    expect(parseRoute('/settings', '')).toEqual({ name: 'settings' });
    expect(parseRoute('/settings/', '')).toEqual({ name: 'settings' });
    expect(parseRoute('/dev/components', '')).toEqual({ name: 'dev-components' });
    expect(parseRoute('/share', '')).toEqual({
      name: 'share',
      title: '',
      text: '',
      url: '',
    });
    expect(
      parseRoute(
        '/share',
        '?title=Holiday&text=Some+link&url=https%3A%2F%2Fexample.org%2Ffile.zip',
      ),
    ).toEqual({
      name: 'share',
      title: 'Holiday',
      text: 'Some link',
      url: 'https://example.org/file.zip',
    });
    expect(parseRoute('/does-not-exist', '?filter=active')).toEqual({
      name: 'downloads',
      filter: 'all',
      addOpen: false,
    });
  });
});

describe('RouterStore', () => {
  it('updates filters through replaceState and toggles add state', () => {
    window.history.replaceState({}, '', '/');
    const store = new RouterStore();

    store.navigate('/?filter=completed');
    expect(window.location.search).toBe('?filter=completed');
    expect(store.route).toEqual({
      name: 'downloads',
      filter: 'completed',
      addOpen: false,
    });

    store.setFilter('failed');
    expect(window.location.search).toBe('?filter=failed');
    expect(store.route).toEqual({
      name: 'downloads',
      filter: 'failed',
      addOpen: false,
    });

    store.setFilter('all');
    expect(window.location.search).toBe('');
    expect(store.route).toEqual({ name: 'downloads', filter: 'all', addOpen: false });

    store.openAdd();
    expect(window.location.search).toBe('?add=1');
    expect(store.route).toEqual({ name: 'downloads', filter: 'all', addOpen: true });
    store.closeAdd();
    expect(window.location.search).toBe('');
    expect(store.route).toEqual({ name: 'downloads', filter: 'all', addOpen: false });

    store.navigate('/settings');
    expect(store.route).toEqual({ name: 'settings' });
    expect(window.location.pathname).toBe('/settings');
    store.destroy();
  });
});

describe('AppHeader', () => {
  it('shows the running speed and downloading count with an enabled add button', () => {
    serverStore.replace(
      makeServerInfo({ speed_bps: 5 * 1024 * 1024, active_count: 2, completed_total: 9 }),
    );
    downloadsStore.replaceAll([
      makeDownload({ id: 1, status: 'downloading' }),
      makeDownload({ id: 2, status: 'downloading' }),
      makeDownload({ id: 3, status: 'queued' }),
    ]);
    connectionStore.markConnected();
    connectionStore.updateEngineState('running');

    const { container } = render(AppHeader);
    const header = container.querySelector('header');
    expect(header?.classList.contains('app-header')).toBe(true);
    expect(header?.classList.contains('app-header--list')).toBe(true);

    const speed = container.querySelector('.header-stats__speed');
    expect(speed?.textContent).toContain(formatSpeed(5 * 1024 * 1024));
    expect(speed?.getAttribute('aria-label')).toBe(t('header.speedLabel'));
    expect(speed?.querySelector('svg')).toBeNull();
    expect(container.querySelector('.header-stats__active')?.textContent).toBe(
      t('header.active', { count: 2 }),
    );

    const add = screen.getByRole('button', { name: t('header.add') });
    expect(add.classList.contains('app-header__add')).toBe(true);
    expect(add.getAttribute('aria-keyshortcuts')).toBe('N');
    expect(add.getAttribute('title')).toBe(t('header.addShortcut'));
    expect((add as HTMLButtonElement).disabled).toBe(false);

    const brand = container.querySelector<HTMLAnchorElement>('.app-header__brand');
    expect(brand?.getAttribute('href')).toBe('/');
    expect(container.querySelector('img.app-header__logo')?.getAttribute('src')).toBe('/icon.svg');
    const settings = screen.getByRole('link', { name: t('header.settings') });
    expect(settings.getAttribute('href')).toBe('/settings');
    expect(settings.querySelector('use')?.getAttribute('href')).toBe('#i-settings');
  });

  it('shows a Cap link to settings when a global speed limit is active and hides it at zero', async () => {
    const onNavigate = vi.fn();
    serverStore.replace(makeServerInfo({ max_overall_download_limit_bps: 10 * 1024 * 1024 }));
    connectionStore.markConnected();
    connectionStore.updateEngineState('running');
    const view = render(AppHeader, { props: { onNavigate } });
    const label = t('header.speedCap', { speed: formatSpeed(10 * 1024 * 1024) });
    const cap = screen.getByRole('link', { name: label });
    expect(cap.getAttribute('href')).toBe('/settings');
    expect(cap.textContent?.trim()).toBe(label);
    await fireEvent.click(cap);
    expect(onNavigate).toHaveBeenCalledWith('/settings');
    view.unmount();
    await act();

    serverStore.replace(makeServerInfo({ max_overall_download_limit_bps: 0 }));
    render(AppHeader);
    expect(screen.queryByRole('link', { name: /^Cap / })).toBeNull();
  });

  it('shows idle when connected with no downloading items', () => {
    serverStore.replace(makeServerInfo({ speed_bps: 0, active_count: 0 }));
    downloadsStore.replaceAll([makeDownload({ id: 1, status: 'queued' })]);
    connectionStore.markConnected();

    const { container } = render(AppHeader);
    const quiet = container.querySelector('.header-stats--quiet');
    expect(quiet?.textContent).toBe(t('header.idle'));
    expect(container.querySelector('.header-stats__speed')).toBeNull();
    const add = screen.getByRole('button', { name: t('header.add') }) as HTMLButtonElement;
    expect(add.disabled).toBe(false);
  });

  it('shows offline and disables add when disconnected', () => {
    serverStore.replace(makeServerInfo({ speed_bps: 1024 }));
    downloadsStore.replaceAll([makeDownload({ id: 1, status: 'downloading' })]);
    connectionStore.markConnected();
    connectionStore.markDisconnected();
    expect(connectionStore.status).toBe('reconnecting');

    const { container } = render(AppHeader);
    expect(container.querySelector('.header-stats--quiet')?.textContent).toBe(t('header.offline'));
    expect(container.querySelector('.header-stats__speed')).toBeNull();
    const add = screen.getByRole('button', { name: t('header.add') }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
  });

  it('shows engine down and disables add for restarting and starting engines', () => {
    for (const state of ['starting', 'restarting'] as const) {
      serverStore.replace(makeServerInfo({ engine: { state, version: '1.37.0' } }));
      downloadsStore.replaceAll([makeDownload({ id: 1, status: 'downloading' })]);
      connectionStore.reset();
      connectionStore.markConnected();
      connectionStore.updateEngineState(state);
      expect(connectionStore.status).toBe('engine_restarting');

      const view = render(AppHeader);
      expect(view.container.querySelector('.header-stats--quiet')?.textContent).toBe(
        t('header.engineDown'),
      );
      const add = screen.getByRole('button', {
        name: t('header.add'),
      }) as HTMLButtonElement;
      expect(add.disabled).toBe(true);
      view.unmount();
      connectionStore.reset();
    }
  });

  it('shows engine down and disables add when the engine is unavailable', () => {
    serverStore.replace(makeServerInfo({ engine: { state: 'unavailable', version: null } }));
    connectionStore.markConnected();
    connectionStore.updateEngineState('unavailable');
    expect(connectionStore.status).toBe('engine_unavailable');

    const { container } = render(AppHeader);
    expect(container.querySelector('.header-stats--quiet')?.textContent).toBe(
      t('header.engineDown'),
    );
    const add = screen.getByRole('button', { name: t('header.add') }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
  });

  it('renders the page variant with a real back link and title', async () => {
    const onNavigate = vi.fn();
    const { container } = render(AppHeader, {
      props: {
        variant: 'page',
        title: 'Settings',
        backHref: '/',
        backLabel: t('common.back'),
        onNavigate,
        class: 'app-header--detail',
      },
    });
    const header = container.querySelector('header');
    expect(header?.classList.contains('app-header')).toBe(true);
    expect(header?.classList.contains('app-header--detail')).toBe(true);
    expect(header?.classList.contains('app-header--list')).toBe(false);
    expect(
      container.querySelector('.app-header__inner')?.classList.contains('app-header__inner--page'),
    ).toBe(true);

    const back = screen.getByRole('link', { name: t('common.back') });
    expect(back.getAttribute('href')).toBe('/');
    expect(back.querySelector('use')?.getAttribute('href')).toBe('#i-back');
    expect(screen.getByRole('heading', { name: 'Settings' }).className).toContain(
      'app-header__title',
    );
    await fireEvent.click(back);
    expect(onNavigate).toHaveBeenCalledWith('/');
  });
});

describe('ConnectionBanner', () => {
  it('is hidden while connected and when the banner is not visible', () => {
    connectionStore.markConnected();
    connectionStore.updateEngineState('running');
    const first = render(ConnectionBanner);
    expect(first.container.querySelector('.connection-banner')).toBeNull();
    first.unmount();

    connectionStore.status = 'reconnecting';
    connectionStore.bannerVisible = false;
    const second = render(ConnectionBanner);
    expect(second.container.querySelector('.connection-banner')).toBeNull();
  });

  it('renders the disconnected banner with offline icon and copy', () => {
    serverStore.replace(makeServerInfo());
    connectionStore.status = 'reconnecting';
    connectionStore.bannerVisible = true;

    const { container } = render(ConnectionBanner);
    const banner = container.querySelector('.connection-banner');
    expect(banner?.getAttribute('role')).toBe('status');
    expect(banner?.querySelector('use')?.getAttribute('href')).toBe('#i-offline');
    expect(banner?.querySelector('.connection-banner__title')?.textContent).toBe(
      t('conn.disconnected'),
    );
    expect(banner?.querySelector('.connection-banner__body')?.textContent).toBe(
      t('conn.disconnectedBody'),
    );
  });

  it('renders the engine restarting banner with a spinner', () => {
    serverStore.replace(makeServerInfo());
    connectionStore.status = 'engine_restarting';
    connectionStore.bannerVisible = true;

    const { container } = render(ConnectionBanner);
    const icon = container.querySelector('.connection-banner svg');
    expect(icon?.classList.contains('icon--spin')).toBe(true);
    expect(icon?.querySelector('use')?.getAttribute('href')).toBe('#i-spinner');
    expect(container.querySelector('.connection-banner__title')?.textContent).toBe(
      t('conn.engine'),
    );
    expect(container.querySelector('.connection-banner__body')?.textContent).toBe(
      t('conn.engineBody'),
    );
  });

  it('renders the engine unavailable banner with warning icon and host', () => {
    serverStore.replace(makeServerInfo({ host_name: 'homeserver' }));
    connectionStore.status = 'engine_unavailable';
    connectionStore.bannerVisible = true;

    const { container } = render(ConnectionBanner);
    expect(container.querySelector('.connection-banner use')?.getAttribute('href')).toBe(
      '#i-warning',
    );
    expect(container.querySelector('.connection-banner__title')?.textContent).toBe(
      t('conn.engineUnavailable'),
    );
    expect(container.querySelector('.connection-banner__body')?.textContent).toBe(
      t('conn.engineUnavailableBody', { host: 'homeserver' }),
    );
  });
});

describe('FilterTabs', () => {
  const counts = { all: 141, active: 4, completed: 131, failed: 6 };

  it('renders pressed state and counts and reports clicks', async () => {
    const onchange = vi.fn();
    const { container } = render(FilterTabs, {
      props: { value: 'active', counts, onchange },
    });
    const group = screen.getByRole('group', { name: t('filter.label') });
    expect(group.classList.contains('filter-tabs')).toBe(true);
    expect(group.classList.contains('list-toolbar__filters')).toBe(true);

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(4);
    const labels = [t('filter.all'), t('filter.active'), t('filter.completed'), t('filter.failed')];
    const values = ['all', 'active', 'completed', 'failed'] as const;
    buttons.forEach((button, index) => {
      expect(button.textContent).toContain(labels[index]);
      expect(button.textContent).toContain(String(counts[values[index]]));
      expect(button.getAttribute('aria-pressed')).toBe(
        values[index] === 'active' ? 'true' : 'false',
      );
    });
    expect(container.querySelectorAll('.filter-tabs__count')).toHaveLength(4);

    await fireEvent.click(buttons[2]);
    expect(onchange).toHaveBeenCalledWith('completed');
  });

  it('renders empty string counts while loading', () => {
    render(FilterTabs, {
      props: {
        value: 'all',
        counts: { all: '', active: '', completed: '', failed: '' },
        onchange: vi.fn(),
      },
    });
    for (const count of document.querySelectorAll('.filter-tabs__count')) {
      expect(count.textContent).toBe('');
    }
  });
});

describe('SearchField', () => {
  it('shows the clear button only with text and announces after 300ms', async () => {
    vi.useFakeTimers();
    const oninput = vi.fn();
    const { container, rerender } = render(SearchField, {
      props: { value: '', resultCount: 12, oninput },
    });
    const input = screen.getByRole('searchbox', { name: t('search.label') }) as HTMLInputElement;
    expect(input.getAttribute('placeholder')).toBe(t('search.placeholder'));
    expect(input.getAttribute('enterkeyhint')).toBe('search');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('spellcheck')).toBe('false');
    expect(screen.queryByRole('button', { name: t('search.clear') })).toBeNull();
    const live = container.querySelector('.visually-hidden[aria-live="polite"]');
    expect(live?.textContent).toBe('');

    await fireEvent.input(input, { target: { value: 'tool' } });
    expect(oninput).toHaveBeenCalledWith('tool');
    await rerender({ value: 'tool', resultCount: 12, oninput });
    expect(screen.getByRole('button', { name: t('search.clear') })).toBeTruthy();

    await act(async () => {
      vi.advanceTimersByTime(299);
    });
    expect(live?.textContent).toBe('');
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(live?.textContent).toBe(t('search.results', { count: 12 }));

    await fireEvent.input(input, { target: { value: 'tool-' } });
    await rerender({ value: 'tool-', resultCount: 2, oninput });
    await act(async () => {
      vi.advanceTimersByTime(299);
    });
    expect(live?.textContent).toBe(t('search.results', { count: 12 }));
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(live?.textContent).toBe(t('search.results', { count: 2 }));

    await fireEvent.click(screen.getByRole('button', { name: t('search.clear') }));
    expect(oninput).toHaveBeenLastCalledWith('');
    await rerender({ value: '', resultCount: 2, oninput });
    expect(screen.queryByRole('button', { name: t('search.clear') })).toBeNull();
    expect(live?.textContent).toBe('');
  });

  it('does not announce when resultCount is absent', async () => {
    vi.useFakeTimers();
    const oninput = vi.fn();
    const { container, rerender } = render(SearchField, {
      props: { value: '', oninput },
    });
    const input = screen.getByRole('searchbox', { name: t('search.label') });
    await fireEvent.input(input, { target: { value: 'abc' } });
    await rerender({ value: 'abc', oninput });
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    const live = container.querySelector('.visually-hidden[aria-live="polite"]');
    expect(live?.textContent).toBe('');
  });

  it('clears on Escape when non-empty and blurs when already empty', async () => {
    const oninput = vi.fn();
    const { rerender } = render(SearchField, {
      props: { value: 'iso', resultCount: 1, oninput },
    });
    const input = screen.getByRole('searchbox', { name: t('search.label') });
    input.focus();
    expect(document.activeElement).toBe(input);

    await fireEvent.keyDown(input, { key: 'Escape' });
    expect(oninput).toHaveBeenCalledWith('');
    expect(oninput).toHaveBeenCalledTimes(1);

    await rerender({ value: '', resultCount: 1, oninput });
    expect(document.activeElement).toBe(input);
    await fireEvent.keyDown(input, { key: 'Escape' });
    expect(oninput).toHaveBeenCalledTimes(1);
    expect(document.activeElement).not.toBe(input);
  });
});

describe('theme and motion helpers', () => {
  it('setTheme updates data-theme, theme-color and storage for every choice', () => {
    const meta = themeMeta();

    settingsStore.setTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(meta.getAttribute('content')).toBe('#ffffff');
    expect(window.localStorage.getItem('sangria.theme')).toBe('light');

    settingsStore.setTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(meta.getAttribute('content')).toBe('#111113');
    expect(window.localStorage.getItem('sangria.theme')).toBe('dark');

    settingsStore.setTheme('system');
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(meta.getAttribute('content')).toBe('#111113');
    expect(window.localStorage.getItem('sangria.theme')).toBeNull();
  });

  it('exposes motion durations and collapses them under reduced motion', () => {
    expect(DURATION).toEqual({ fast: 120, base: 200, slow: 320, progress: 1000 });
    const original = window.matchMedia;
    const stub = (matches: boolean) => {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: vi.fn().mockReturnValue({ matches }) as unknown as typeof window.matchMedia,
      });
    };
    try {
      stub(true);
      expect(prefersReducedMotion()).toBe(true);
      expect(motionDuration(320)).toBe(0);

      stub(false);
      expect(prefersReducedMotion()).toBe(false);
      expect(motionDuration(320)).toBe(320);
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: original,
      });
    }
  });
});
