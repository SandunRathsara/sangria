import fs from 'node:fs';
import path from 'node:path';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  setup,
  waitFor,
  within,
} from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Settings from '../src/routes/Settings.svelte';
import { api } from '../src/lib/api/client';
import type { Location, ServerInfo } from '../src/lib/api/types';
import { formatSpeed } from '../src/lib/format';
import { initPwa, type BeforeInstallPromptEvent } from '../src/lib/pwa';
import { urlBase64ToUint8Array } from '../src/lib/push';
import { t } from '../src/lib/strings';
import { connectionStore } from '../src/lib/stores/connection.svelte';
import { locationsStore } from '../src/lib/stores/locations.svelte';
import { serverStore } from '../src/lib/stores/server.svelte';
import { settingsStore } from '../src/lib/stores/settings.svelte';
import { toastsStore } from '../src/lib/stores/toasts.svelte';

// Vitest resolves `svelte` to the server build under Node conditions. Use the
// client build and initialise DOM operations so components can mount in jsdom.
import '../node_modules/svelte/src/internal/init-operations.js';
// @ts-expect-error Svelte client entry has no published declaration file.
vi.mock('svelte', async () => await import('../node_modules/svelte/src/index-client.js'));

const VAPID_KEY =
  'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 ' +
  '(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const MAC_SAFARI_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 ' +
  '(KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
const WINDOWS_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const LINUX_FIREFOX_UA = 'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0';

let restorers: Array<() => void> = [];

function setProp(target: object, key: string, value: unknown): void {
  const own = Object.getOwnPropertyDescriptor(target, key);
  Object.defineProperty(target, key, { configurable: true, writable: true, value });
  restorers.push(() => {
    if (own) Object.defineProperty(target, key, own);
    else Reflect.deleteProperty(target, key);
  });
}

function restoreAll(): void {
  for (const restore of restorers.splice(0).reverse()) restore();
}

async function resetView(): Promise<void> {
  await act();
  cleanup();
  restoreAll();
}

function makeServerInfo(overrides: Partial<ServerInfo> = {}): ServerInfo {
  return {
    version: '1.2.3',
    host_name: 'homeserver',
    engine: { state: 'running', version: '1.37.0' },
    push: { enabled: true, public_key: VAPID_KEY },
    home_dir: '/home/sam',
    speed_bps: 0,
    active_count: 0,
    completed_total: 0,
    failed_total: 0,
    ...overrides,
  };
}

function makeLocation(id: number, name: string): Location {
  return {
    id,
    name,
    path: `/home/sam/${name}`,
    icon: 'folder',
    is_default: id === 1,
    position: id,
    available: true,
  };
}

function setMatchMedia(matches: boolean): void {
  setProp(
    window,
    'matchMedia',
    vi.fn((query: string) => ({ matches, media: query })),
  );
}

function installNotification(
  permission: NotificationPermission,
  requestPermission?: () => Promise<NotificationPermission>,
): ReturnType<typeof vi.fn<() => Promise<NotificationPermission>>> {
  const request = vi.fn<() => Promise<NotificationPermission>>(
    requestPermission ?? (async () => permission),
  );
  class FakeNotification {
    static permission: NotificationPermission = permission;
    static requestPermission = request;
  }
  setProp(globalThis, 'Notification', FakeNotification);
  return request;
}

function installPushManagerGlobal(): void {
  setProp(globalThis, 'PushManager', class FakePushManager {});
}

function pushSwitch(): HTMLButtonElement {
  return screen.getByRole('switch', { name: t('settings.notifyToggle') }) as HTMLButtonElement;
}

beforeEach(async () => {
  await setup();
  restorers = [];
  serverStore.reset();
  serverStore.replace(makeServerInfo());
  locationsStore.reset();
  connectionStore.reset();
  toastsStore.clear();
  settingsStore.setTheme('system');
  document.documentElement.removeAttribute('data-theme');
  try {
    window.localStorage.clear();
  } catch {
    // Storage may be unavailable in some test environments.
  }
});

afterEach(async () => {
  await act();
  cleanup();
  vi.restoreAllMocks();
  restoreAll();
  toastsStore.clear();
  connectionStore.reset();
  locationsStore.reset();
  serverStore.reset();
  settingsStore.setTheme('system');
});

describe('Settings', () => {
  it('push_disabled_hides_notifications_section', () => {
    serverStore.replace(makeServerInfo({ push: { enabled: false, public_key: null } }));
    render(Settings);
    expect(screen.queryByRole('heading', { name: t('settings.notifications') })).toBeNull();
    expect(screen.queryByText(t('settings.notifyToggle'))).toBeNull();
    expect(screen.getByRole('heading', { name: t('settings.appearance') })).toBeTruthy();
    expect(screen.getByRole('heading', { name: t('settings.about') })).toBeTruthy();
  });

  it('notification_states_ios_unsupported_and_denied', async () => {
    setProp(navigator, 'userAgent', IPHONE_UA);
    setProp(navigator, 'maxTouchPoints', 5);
    let view = render(Settings);
    let toggle = pushSwitch();
    expect(toggle.disabled).toBe(true);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText(t('settings.notifyIos'))).toBeTruthy();
    expect(view.container.querySelector('.notice')?.getAttribute('data-tone')).toBe('info');
    await resetView();

    view = render(Settings);
    toggle = pushSwitch();
    expect(toggle.disabled).toBe(true);
    expect(screen.getByText(t('settings.notifyUnsupported'))).toBeTruthy();
    await resetView();

    installNotification('granted');
    view = render(Settings);
    toggle = pushSwitch();
    expect(toggle.disabled).toBe(true);
    expect(screen.getByText(t('settings.notifyUnsupported'))).toBeTruthy();
    await resetView();

    installNotification('denied');
    installPushManagerGlobal();
    setProp(navigator, 'serviceWorker', { ready: Promise.resolve({}) });
    view = render(Settings);
    toggle = pushSwitch();
    expect(toggle.disabled).toBe(true);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText(t('settings.notifyBlocked'))).toBeTruthy();
    expect(view.container.querySelector('.notice')?.getAttribute('data-tone')).toBe('warning');
    expect(screen.queryByText(t('settings.notifyUnsupported'))).toBeNull();
  });

  it('notification_enable_subscribe_test_and_disable_flow', async () => {
    const endpoint = 'https://push.example.com/subscriptions/abc';
    let current: PushSubscription | null = null;
    const fakeSubscription = {
      endpoint,
      toJSON: () => ({
        endpoint,
        keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
      }),
      unsubscribe: vi.fn(async () => {
        current = null;
        return true;
      }),
    } as unknown as PushSubscription;
    const getSubscription = vi.fn<() => Promise<PushSubscription | null>>(async () => current);
    const subscribe = vi.fn<(options: PushSubscriptionOptionsInit) => Promise<PushSubscription>>(
      async () => {
        current = fakeSubscription;
        return fakeSubscription;
      },
    );
    const registration = { pushManager: { getSubscription, subscribe } };
    setProp(navigator, 'serviceWorker', { ready: Promise.resolve(registration) });

    let resolvePermission!: (value: NotificationPermission) => void;
    const pendingPermission = new Promise<NotificationPermission>((resolve) => {
      resolvePermission = resolve;
    });
    const requestPermission = installNotification('default', () => pendingPermission);
    installPushManagerGlobal();

    const subscribePush = vi.spyOn(api, 'subscribePush').mockResolvedValue(undefined);
    const unsubscribePush = vi.spyOn(api, 'unsubscribePush').mockResolvedValue(undefined);
    const sendTestPush = vi.spyOn(api, 'sendTestPush').mockResolvedValue(undefined);

    render(Settings);
    await waitFor(() => expect(getSubscription).toHaveBeenCalled());
    const initialSwitch = pushSwitch();
    expect(initialSwitch.disabled).toBe(false);
    expect(initialSwitch.getAttribute('aria-checked')).toBe('false');

    await fireEvent.click(initialSwitch);
    await waitFor(() => expect(requestPermission).toHaveBeenCalledTimes(1));
    const waitingSwitch = pushSwitch();
    expect(waitingSwitch.disabled).toBe(true);
    expect(waitingSwitch.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(t('settings.notifyWaiting'))).toBeTruthy();

    resolvePermission('granted');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: t('settings.notifyTest') })).toBeTruthy(),
    );
    expect(subscribePush).toHaveBeenCalledWith({
      endpoint,
      keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
    });
    expect(subscribe).toHaveBeenCalledTimes(1);
    const options = subscribe.mock.calls[0]?.[0];
    expect(options?.userVisibleOnly).toBe(true);
    expect(options?.applicationServerKey).toBeInstanceOf(Uint8Array);
    expect((options?.applicationServerKey as Uint8Array).length).toBe(65);
    const onSwitch = pushSwitch();
    expect(onSwitch.getAttribute('aria-checked')).toBe('true');
    expect(onSwitch.disabled).toBe(false);

    await fireEvent.click(screen.getByRole('button', { name: t('settings.notifyTest') }));
    await waitFor(() =>
      expect(
        toastsStore.toasts.some(
          (toast) => toast.title === t('toast.testSent') && toast.tone === 'info',
        ),
      ).toBe(true),
    );
    expect(sendTestPush).toHaveBeenCalledWith({ endpoint });

    await fireEvent.click(pushSwitch());
    await waitFor(() => expect(unsubscribePush).toHaveBeenCalledWith({ endpoint }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: t('settings.notifyTest') })).toBeNull(),
    );
    expect(fakeSubscription.unsubscribe).toHaveBeenCalledTimes(1);
    const offSwitch = pushSwitch();
    expect(offSwitch.getAttribute('aria-checked')).toBe('false');
    expect(offSwitch.disabled).toBe(false);
  });

  it('dismissed_permission_leaves_switch_off_without_error', async () => {
    setProp(navigator, 'serviceWorker', {
      ready: Promise.resolve({
        pushManager: {
          getSubscription: vi.fn(async () => null),
          subscribe: vi.fn(),
        },
      }),
    });
    const requestPermission = installNotification('default', async () => 'default');
    installPushManagerGlobal();
    const subscribePush = vi.spyOn(api, 'subscribePush').mockResolvedValue(undefined);
    const unsubscribePush = vi.spyOn(api, 'unsubscribePush').mockResolvedValue(undefined);

    const { container } = render(Settings);
    await fireEvent.click(pushSwitch());
    await waitFor(() => expect(requestPermission).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(pushSwitch().disabled).toBe(false));
    expect(pushSwitch().getAttribute('aria-checked')).toBe('false');
    expect(container.querySelector('.notice')).toBeNull();
    expect(screen.queryByText(t('settings.notifyError'))).toBeNull();
    expect(screen.queryByRole('button', { name: t('settings.notifyTest') })).toBeNull();
    expect(subscribePush).not.toHaveBeenCalled();
    expect(unsubscribePush).not.toHaveBeenCalled();
  });

  it('subscribe_failure_shows_error_notice', async () => {
    const endpoint = 'https://push.example.com/subscriptions/fail';
    const fakeSubscription = {
      endpoint,
      toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }),
      unsubscribe: vi.fn(async () => true),
    } as unknown as PushSubscription;
    const subscribe = vi.fn(async () => fakeSubscription);
    setProp(navigator, 'serviceWorker', {
      ready: Promise.resolve({
        pushManager: {
          getSubscription: vi.fn(async () => null),
          subscribe,
        },
      }),
    });
    installNotification('granted');
    installPushManagerGlobal();
    const subscribePush = vi
      .spyOn(api, 'subscribePush')
      .mockRejectedValue(new Error('server unavailable'));

    const { container } = render(Settings);
    await fireEvent.click(pushSwitch());
    await waitFor(() => expect(screen.getByText(t('settings.notifyError'))).toBeTruthy());
    expect(container.querySelector('.notice')?.getAttribute('data-tone')).toBe('danger');
    expect(pushSwitch().getAttribute('aria-checked')).toBe('false');
    expect(pushSwitch().disabled).toBe(false);
    expect(screen.queryByRole('button', { name: t('settings.notifyTest') })).toBeNull();
    expect(subscribePush).toHaveBeenCalledWith({
      endpoint,
      keys: { p256dh: 'p', auth: 'a' },
    });
  });

  it('install_section_standalone_prompt_and_platform_guides', async () => {
    setMatchMedia(true);
    render(Settings);
    expect(screen.queryByRole('heading', { name: t('settings.install') })).toBeNull();
    await resetView();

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

      const { container } = render(Settings);
      expect(screen.getByText(t('settings.installBody'))).toBeTruthy();
      const installButton = screen.getByRole('button', { name: t('settings.install') });
      await fireEvent.click(installButton);
      await waitFor(() => expect(prompt).toHaveBeenCalledTimes(1));
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: t('settings.install') })).toBeNull(),
      );
      expect(
        within(container).getByRole('heading', { name: t('install.otherTitle') }),
      ).toBeTruthy();
      await resetView();
    } finally {
      cleanupPwa();
    }

    const cases: Array<{
      ua: string;
      touch: number;
      title: string;
      steps: string[];
      ordered: boolean;
    }> = [
      {
        ua: IPHONE_UA,
        touch: 5,
        title: t('install.iosTitle'),
        steps: [t('install.ios1'), t('install.ios2'), t('install.ios3')],
        ordered: true,
      },
      {
        ua: ANDROID_UA,
        touch: 5,
        title: t('install.androidTitle'),
        steps: [t('install.android1'), t('install.android2'), t('install.android3')],
        ordered: true,
      },
      {
        ua: WINDOWS_CHROME_UA,
        touch: 0,
        title: t('install.chromeTitle'),
        steps: [t('install.chrome1'), t('install.chrome2')],
        ordered: true,
      },
      {
        ua: MAC_SAFARI_UA,
        touch: 0,
        title: t('install.macTitle'),
        steps: [t('install.mac1'), t('install.mac2')],
        ordered: true,
      },
      {
        ua: LINUX_FIREFOX_UA,
        touch: 0,
        title: t('install.otherTitle'),
        steps: [t('install.otherBody')],
        ordered: false,
      },
    ];

    for (const entry of cases) {
      setProp(navigator, 'userAgent', entry.ua);
      setProp(navigator, 'maxTouchPoints', entry.touch);
      const { container } = render(Settings);
      expect(within(container).getByRole('heading', { name: entry.title })).toBeTruthy();
      for (const step of entry.steps) {
        expect(within(container).getByText(step)).toBeTruthy();
      }
      expect(Boolean(container.querySelector('.install-steps ol'))).toBe(entry.ordered);
      await resetView();
    }
  });

  it('theme_storage_link_and_about_rows', async () => {
    serverStore.replace(
      makeServerInfo({
        version: '1.2.3',
        host_name: 'homeserver',
        engine: { state: 'running', version: '1.37.0' },
      }),
    );
    locationsStore.replaceAll([
      makeLocation(1, 'Downloads'),
      makeLocation(2, 'Movies'),
      makeLocation(3, 'Music'),
      makeLocation(4, 'Archive'),
    ]);
    const onNavigate = vi.fn();
    const { container } = render(Settings, {
      props: { appVersion: '1.0.0', onNavigate },
    });

    const dark = screen.getByRole('radio', { name: t('settings.themeDark') });
    await fireEvent.click(dark);
    expect(settingsStore.theme).toBe('dark');
    expect(
      screen.getByRole('radio', { name: t('settings.themeDark') }).getAttribute('aria-checked'),
    ).toBe('true');

    await fireEvent.click(screen.getByRole('radio', { name: t('settings.themeLight') }));
    expect(settingsStore.theme).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');

    await fireEvent.click(screen.getByRole('radio', { name: t('settings.themeSystem') }));
    expect(settingsStore.theme).toBe('system');
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);

    const link = screen.getByRole('link', { name: new RegExp(t('loc.title')) });
    expect(link.getAttribute('href')).toBe('/locations');
    expect(link.textContent).toContain(t('settings.locationsCount', { count: 4 }));
    const icons = [...link.querySelectorAll('use')].map((use) => use.getAttribute('href'));
    expect(icons).toContain('#i-chevron-right');
    await fireEvent.click(link);
    expect(onNavigate).toHaveBeenCalledWith('/locations');

    const rows = [...container.querySelectorAll('.rows__row')].map((row) => ({
      label: row.querySelector('.rows__label')?.textContent?.trim(),
      value: row.querySelector('.rows__value')?.textContent?.trim(),
    }));
    expect(rows).toEqual([
      { label: t('settings.appVersion'), value: '1.0.0' },
      { label: t('settings.daemonVersion'), value: '1.2.3' },
      { label: t('settings.engine'), value: 'aria2 1.37.0 · Running' },
      { label: t('settings.host'), value: 'homeserver' },
    ]);

    const source = fs.readFileSync(
      path.resolve(import.meta.dirname, '../src/routes/Settings.svelte'),
      'utf8',
    );
    expect(source).not.toMatch(/\sstyle\s*=/);
    expect(source).not.toContain('{@html');
  });

  it('about_defaults_and_engine_fallbacks', async () => {
    serverStore.replace(
      makeServerInfo({
        version: '1.2.3',
        host_name: 'homeserver',
        engine: { state: 'unavailable', version: null },
      }),
    );
    const first = render(Settings);
    let rows = [...first.container.querySelectorAll('.rows__row')].map((row) => ({
      label: row.querySelector('.rows__label')?.textContent?.trim(),
      value: row.querySelector('.rows__value')?.textContent?.trim(),
    }));
    expect(rows[0]).toEqual({ label: t('settings.appVersion'), value: '0.4.0' });
    expect(rows[2]).toEqual({
      label: t('settings.engine'),
      value: t('settings.engineUnavailable'),
    });
    await resetView();

    serverStore.reset();
    const second = render(Settings);
    rows = [...second.container.querySelectorAll('.rows__row')].map((row) => ({
      label: row.querySelector('.rows__label')?.textContent?.trim(),
      value: row.querySelector('.rows__value')?.textContent?.trim(),
    }));
    expect(rows).toEqual([
      { label: t('settings.appVersion'), value: '0.4.0' },
      { label: t('settings.daemonVersion'), value: t('common.unknown') },
      { label: t('settings.engine'), value: t('common.unknown') },
      { label: t('settings.host'), value: t('common.unknown') },
    ]);
  });

  it('speed_limits_presets_call_update_settings_with_binary_bytes', async () => {
    const updateSettings = vi.spyOn(api, 'updateSettings').mockImplementation(async (body) =>
      makeServerInfo({
        max_overall_download_limit_bps: body.max_overall_download_limit_bps ?? 0,
        default_download_limit_bps: 0,
      }),
    );
    const { container } = render(Settings);
    expect(screen.getByRole('heading', { name: t('settings.bandwidth') })).toBeTruthy();
    expect(screen.getByText(t('settings.bandwidthHint', { host: 'homeserver' }))).toBeTruthy();
    const values = [0, 1048576, 2097152, 10485760, 26214400];
    for (const bytes of values) {
      const button = container.querySelector(`[data-bps="${bytes}"]`) as HTMLButtonElement;
      expect(button, `preset ${bytes}`).toBeTruthy();
      await fireEvent.click(button);
      await waitFor(() =>
        expect(updateSettings).toHaveBeenLastCalledWith({
          max_overall_download_limit_bps: bytes,
        }),
      );
      await waitFor(() =>
        expect(
          (container.querySelector(`[data-bps="${bytes}"]`) as HTMLButtonElement).getAttribute(
            'aria-pressed',
          ),
        ).toBe('true'),
      );
      expect(
        toastsStore.toasts.some(
          (toast) => toast.title === t('settings.bandwidthSaved') && toast.tone === 'info',
        ),
      ).toBe(true);
    }
    expect(updateSettings).toHaveBeenCalledTimes(values.length);
    expect(container.querySelector('[data-bps="0"]')?.textContent?.trim()).toBe(
      t('settings.bandwidthUnlimited'),
    );
    expect(container.querySelector('[data-bps="1048576"]')?.textContent?.trim()).toBe(
      formatSpeed(1048576),
    );
  });

  it('speed_limits_custom_input_validates_and_applies', async () => {
    const updateSettings = vi.spyOn(api, 'updateSettings').mockImplementation(async (body) =>
      makeServerInfo({
        max_overall_download_limit_bps: body.max_overall_download_limit_bps ?? 0,
        default_download_limit_bps: 0,
      }),
    );
    const { container } = render(Settings);
    const input = screen.getByLabelText(t('settings.bandwidthCustom')) as HTMLInputElement;
    const apply = screen.getByRole('button', { name: t('settings.bandwidthApply') });
    expect(container.querySelector('.field__error')).toBeNull();

    await fireEvent.input(input, { target: { value: '-1' } });
    await fireEvent.click(apply);
    expect(screen.getByText(t('settings.bandwidthErr'))).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(updateSettings).not.toHaveBeenCalled();

    for (const invalid of ['abc', '0x10', '1e3', '0.0000001', '']) {
      await fireEvent.input(input, { target: { value: invalid } });
      await fireEvent.click(apply);
      expect(screen.getByText(t('settings.bandwidthErr')), invalid).toBeTruthy();
      expect(updateSettings).not.toHaveBeenCalled();
    }

    await fireEvent.input(input, { target: { value: '1.5' } });
    expect(screen.queryByText(t('settings.bandwidthErr'))).toBeNull();
    await fireEvent.click(apply);
    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith({
        max_overall_download_limit_bps: Math.round(1.5 * 1048576),
      }),
    );
    await waitFor(() =>
      expect(toastsStore.toasts.some((toast) => toast.title === t('settings.bandwidthSaved'))).toBe(
        true,
      ),
    );
    expect(container.querySelector('.field__error')).toBeNull();
  });

  it('speed_limits_custom_limit_prefills_the_input_and_shows_the_active_cap', async () => {
    const bytes = Math.round(3.3 * 1048576);
    serverStore.replace(
      makeServerInfo({
        max_overall_download_limit_bps: bytes,
        default_download_limit_bps: 0,
      }),
    );
    const { container } = render(Settings);
    const input = screen.getByLabelText(t('settings.bandwidthCustom')) as HTMLInputElement;
    await waitFor(() => expect(input.value).toBe('3.3'));
    expect(container.querySelector('.settings-bandwidth__current')?.textContent?.trim()).toBe(
      t('header.speedCap', { speed: formatSpeed(bytes) }),
    );
    for (const preset of [0, 1048576, 2097152, 10485760, 26214400]) {
      expect(container.querySelector(`[data-bps="${preset}"]`)?.getAttribute('aria-pressed')).toBe(
        'false',
      );
    }
  });

  it('speed_limits_controls_keep_keyboard_focus_while_saving', async () => {
    let resolvePreset!: (info: ServerInfo) => void;
    const presetPromise = new Promise<ServerInfo>((resolve) => {
      resolvePreset = resolve;
    });
    const updateSettings = vi.spyOn(api, 'updateSettings').mockReturnValue(presetPromise);
    const { container } = render(Settings);
    const preset = container.querySelector('[data-bps="10485760"]') as HTMLButtonElement;
    preset.focus();
    await fireEvent.click(preset);
    expect(document.activeElement).toBe(preset);
    expect(preset.disabled).toBe(false);
    expect(preset.getAttribute('aria-disabled')).toBe('true');
    resolvePreset(
      makeServerInfo({
        max_overall_download_limit_bps: 10485760,
        default_download_limit_bps: 0,
      }),
    );
    await waitFor(() => expect(preset.getAttribute('aria-disabled')).toBeNull());
    expect(document.activeElement).toBe(preset);

    let resolveCustom!: (info: ServerInfo) => void;
    const customPromise = new Promise<ServerInfo>((resolve) => {
      resolveCustom = resolve;
    });
    updateSettings.mockReturnValueOnce(customPromise);
    const input = screen.getByLabelText(t('settings.bandwidthCustom')) as HTMLInputElement;
    await fireEvent.input(input, { target: { value: '2' } });
    const apply = screen.getByRole('button', {
      name: t('settings.bandwidthApply'),
    }) as HTMLButtonElement;
    apply.focus();
    await fireEvent.click(apply);
    expect(document.activeElement).toBe(apply);
    expect(apply.disabled).toBe(false);
    expect(apply.getAttribute('aria-busy')).toBe('true');
    resolveCustom(
      makeServerInfo({
        max_overall_download_limit_bps: 2 * 1048576,
        default_download_limit_bps: 0,
      }),
    );
    await waitFor(() => expect(apply.getAttribute('aria-busy')).toBeNull());
    expect(document.activeElement).toBe(apply);
  });

  it('speed_limits_reset_to_config_default_sends_null', async () => {
    serverStore.replace(
      makeServerInfo({
        max_overall_download_limit_bps: 2 * 1048576,
        default_download_limit_bps: 1048576,
      }),
    );
    const updateSettings = vi.spyOn(api, 'updateSettings').mockImplementation(async (body) => {
      const next =
        body.max_overall_download_limit_bps === null
          ? 1048576
          : body.max_overall_download_limit_bps;
      return makeServerInfo({
        max_overall_download_limit_bps: next,
        default_download_limit_bps: 1048576,
      });
    });
    const { container } = render(Settings);
    const label = t('settings.bandwidthReset', { speed: formatSpeed(1048576) });
    const resetButton = screen.getByRole('button', { name: label });
    resetButton.focus();
    await fireEvent.click(resetButton);
    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith({ max_overall_download_limit_bps: null }),
    );
    await waitFor(() => expect(screen.queryByRole('button', { name: label })).toBeNull());
    expect(serverStore.max_overall_download_limit_bps).toBe(1048576);
    await waitFor(() =>
      expect(document.activeElement).toBe(container.querySelector('[data-bps="1048576"]')),
    );

    await resetView();
    const customDefault = Math.round(3.5 * 1048576);
    serverStore.replace(
      makeServerInfo({
        max_overall_download_limit_bps: 2 * 1048576,
        default_download_limit_bps: customDefault,
      }),
    );
    updateSettings.mockImplementation(async () =>
      makeServerInfo({
        max_overall_download_limit_bps: customDefault,
        default_download_limit_bps: customDefault,
      }),
    );
    render(Settings);
    const customLabel = t('settings.bandwidthReset', { speed: formatSpeed(customDefault) });
    const customReset = screen.getByRole('button', { name: customLabel });
    customReset.focus();
    await fireEvent.click(customReset);
    await waitFor(() => expect(screen.queryByRole('button', { name: customLabel })).toBeNull());
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText(t('settings.bandwidthCustom'))),
    );
  });

  it('speed_limits_reset_hidden_without_config_default_or_when_equal', async () => {
    render(Settings);
    expect(screen.queryByRole('button', { name: /Reset to config default/ })).toBeNull();
    await resetView();
    serverStore.replace(
      makeServerInfo({
        max_overall_download_limit_bps: 1048576,
        default_download_limit_bps: 1048576,
      }),
    );
    render(Settings);
    expect(screen.queryByRole('button', { name: /Reset to config default/ })).toBeNull();
  });

  it('urlBase64ToUint8Array_decodes_vapid_public_key', () => {
    const bytes = urlBase64ToUint8Array(VAPID_KEY);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBe(65);
    expect(bytes[0]).toBe(0x04);
    const padded = Buffer.from(bytes).toString('base64');
    expect(Array.from(urlBase64ToUint8Array(padded))).toEqual(Array.from(bytes));
  });
});
