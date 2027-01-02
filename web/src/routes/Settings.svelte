<script lang="ts">
  import { onMount, tick } from 'svelte';
  import Button from '../components/Button.svelte';
  import Field from '../components/Field.svelte';
  import Icon from '../components/Icon.svelte';
  import Input from '../components/Input.svelte';
  import Notice from '../components/Notice.svelte';
  import Segmented from '../components/Segmented.svelte';
  import Switch from '../components/Switch.svelte';
  import { api } from '../lib/api/client';
  import type { EngineState } from '../lib/api/types';
  import { formatSpeed } from '../lib/format';
  import {
    detectInstallPlatform,
    getInstallPrompt,
    isStandalone,
    triggerInstallPrompt,
  } from '../lib/pwa';
  import {
    detectPushSupport,
    disablePushNotifications,
    enablePushNotifications,
    getCurrentSubscription,
    sendTestNotification,
    type PushSupportState,
  } from '../lib/push';
  import { t } from '../lib/strings';
  import { connectionStore } from '../lib/stores/connection.svelte';
  import { locationsStore } from '../lib/stores/locations.svelte';
  import { serverStore } from '../lib/stores/server.svelte';
  import { settingsStore, type ThemeChoice } from '../lib/stores/settings.svelte';
  import { toastsStore } from '../lib/stores/toasts.svelte';

  interface Props {
    appVersion?: string;
    onNavigate?: (path: string) => void;
  }

  let { appVersion = '0.4.0', onNavigate }: Props = $props();

  const notificationsEnabled = $derived(serverStore.info?.push.enabled !== false);
  const detectedSupport = $derived(detectPushSupport(serverStore.info?.push.enabled !== false));
  let supportOverride = $state<PushSupportState | null>(null);
  const support = $derived(supportOverride ?? detectedSupport);
  const pushPublicKey = $derived(serverStore.info?.push.public_key ?? '');

  const standalone = isStandalone();
  const platform = detectInstallPlatform();
  let hasPrompt = $state(getInstallPrompt() !== null);

  let subscribed = $state(false);
  let waiting = $state(false);
  let busy = $state(false);
  let testBusy = $state(false);
  let subscribeError = $state(false);

  const staticSupport = $derived(
    support === 'ios_not_installed' || support === 'unsupported' || support === 'denied',
  );
  const switchChecked = $derived(waiting || (subscribed && support === 'ready'));
  const switchDisabled = $derived(busy || waiting || connectionStore.isStale || staticSupport);
  const showTestButton = $derived(subscribed && support === 'ready' && !waiting && !subscribeError);
  const notifyHint = $derived(waiting ? t('settings.notifyWaiting') : t('settings.notifyHint'));

  const locationCount = $derived(locationsStore.items.length);
  const daemonVersion = $derived(serverStore.info?.version ?? t('common.unknown'));
  const hostName = $derived(serverStore.info?.host_name ?? t('common.unknown'));
  const engine = $derived(serverStore.info?.engine ?? null);
  const engineStateLabel = $derived(engine ? engineStateText(engine.state) : t('common.unknown'));
  const engineValue = $derived(
    engine?.version
      ? `${t('settings.engineValue', { version: engine.version })} · ${engineStateLabel}`
      : engineStateLabel,
  );

  const themeOptions = [
    { value: 'system', label: t('settings.themeSystem') },
    { value: 'dark', label: t('settings.themeDark') },
    { value: 'light', label: t('settings.themeLight') },
  ];

  const MIB = 1024 * 1024;
  const DECIMAL_SPEED = /^(?:\d+(?:\.\d*)?|\.\d+)$/;
  const SPEED_PRESETS = [
    { bytes: 0, label: t('settings.bandwidthUnlimited') },
    { bytes: 1 * MIB, label: formatSpeed(1 * MIB) },
    { bytes: 2 * MIB, label: formatSpeed(2 * MIB) },
    { bytes: 10 * MIB, label: formatSpeed(10 * MIB) },
    { bytes: 25 * MIB, label: formatSpeed(25 * MIB) },
  ];

  let customSpeed = $state('');
  let customSpeedError = $state(false);
  let speedBusy = $state(false);
  let lastSyncedSpeed = $state<number | null>(null);

  const currentSpeedLimit = $derived(serverStore.max_overall_download_limit_bps);
  const defaultSpeedLimit = $derived(serverStore.default_download_limit_bps);
  const speedConnectionBlocked = $derived(connectionStore.isStale);
  const showResetSpeed = $derived(defaultSpeedLimit > 0 && currentSpeedLimit !== defaultSpeedLimit);

  function formatMibInput(bytes: number): string {
    const mib = bytes / MIB;
    return String(Math.round(mib * 1_000_000) / 1_000_000);
  }

  $effect(() => {
    const limit = currentSpeedLimit;
    if (limit === lastSyncedSpeed) return;
    lastSyncedSpeed = limit;
    const isPreset = SPEED_PRESETS.some((preset) => preset.bytes === limit);
    if (limit > 0 && !isPreset) {
      customSpeed = formatMibInput(limit);
      customSpeedError = false;
    } else {
      customSpeed = '';
      customSpeedError = false;
    }
  });

  function handleSpeedInput(event: Event & { currentTarget: HTMLInputElement }): void {
    customSpeed = event.currentTarget.value;
    if (customSpeedError) customSpeedError = false;
  }

  async function saveSpeedLimit(bps: number | null): Promise<void> {
    if (speedBusy || connectionStore.isStale) return;
    const resetFocused =
      bps === null &&
      typeof document !== 'undefined' &&
      Boolean(document.activeElement?.closest('.settings-bandwidth__reset'));
    speedBusy = true;
    try {
      const updated = await api.updateSettings({ max_overall_download_limit_bps: bps });
      serverStore.replace(updated);
      toastsStore.push({ tone: 'info', title: t('settings.bandwidthSaved') });
      if (resetFocused && typeof document !== 'undefined') {
        await tick();
        const active = document.activeElement;
        if (!active || active === document.body || active === document.documentElement) {
          const target =
            document.querySelector<HTMLElement>('.speed-preset[aria-pressed="true"]') ??
            document.querySelector<HTMLElement>('#settings-bandwidth-custom');
          target?.focus();
        }
      }
    } catch {
      toastsStore.push({ tone: 'danger', title: t('toast.actionFailed') });
    } finally {
      speedBusy = false;
    }
  }

  function applyCustomSpeed(): void {
    if (speedBusy || connectionStore.isStale) return;
    const raw = customSpeed.trim();
    if (!DECIMAL_SPEED.test(raw)) {
      customSpeedError = true;
      return;
    }
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) {
      customSpeedError = true;
      return;
    }
    const bps = Math.round(value * MIB);
    if (!Number.isFinite(bps) || !Number.isSafeInteger(bps)) {
      customSpeedError = true;
      return;
    }
    if (value > 0 && bps < 1) {
      customSpeedError = true;
      return;
    }
    customSpeedError = false;
    void saveSpeedLimit(bps);
  }

  function engineStateText(state: EngineState): string {
    if (state === 'running') return t('settings.engineRunning');
    if (state === 'starting') return t('settings.engineStarting');
    if (state === 'restarting') return t('settings.engineRestarting');
    if (state === 'unavailable') return t('settings.engineUnavailable');
    return t('common.unknown');
  }

  onMount(() => {
    let cancelled = false;
    if (notificationsEnabled && support === 'ready') {
      void getCurrentSubscription().then((subscription) => {
        if (!cancelled && subscription) subscribed = true;
      });
    }
    const onPrompt = () => {
      hasPrompt = true;
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => {
      cancelled = true;
      window.removeEventListener('beforeinstallprompt', onPrompt);
    };
  });

  async function handleToggle(next: boolean): Promise<void> {
    if (busy || switchDisabled) return;
    subscribeError = false;
    busy = true;
    if (next) {
      waiting = true;
      try {
        const result = await enablePushNotifications(pushPublicKey);
        if (result.status === 'subscribed') {
          subscribed = true;
          supportOverride = 'ready';
        } else if (result.status === 'denied') {
          subscribed = false;
          supportOverride = 'denied';
        } else if (result.status === 'dismissed') {
          subscribed = false;
        } else {
          subscribed = false;
          subscribeError = true;
        }
      } finally {
        waiting = false;
        busy = false;
      }
    } else {
      try {
        const ok = await disablePushNotifications();
        if (ok) {
          subscribed = false;
        } else {
          toastsStore.push({ tone: 'danger', title: t('toast.actionFailed') });
        }
      } finally {
        busy = false;
      }
    }
  }

  async function handleTest(): Promise<void> {
    if (testBusy) return;
    testBusy = true;
    try {
      const ok = await sendTestNotification();
      if (ok) {
        toastsStore.push({ tone: 'info', title: t('toast.testSent') });
      } else {
        toastsStore.push({ tone: 'danger', title: t('toast.actionFailed') });
      }
    } finally {
      testBusy = false;
    }
  }

  async function handleInstallClick(): Promise<void> {
    await triggerInstallPrompt();
    hasPrompt = getInstallPrompt() !== null;
  }

  function handleThemeChange(value: string): void {
    const next: ThemeChoice = value === 'dark' || value === 'light' ? value : 'system';
    settingsStore.setTheme(next);
  }

  function handleLocationsClick(event: MouseEvent): void {
    if (!onNavigate) return;
    event.preventDefault();
    onNavigate('/locations');
  }
</script>

<div class="settings">
  {#if notificationsEnabled}
    <section class="settings-section" aria-labelledby="settings-notifications">
      <h2 class="settings-section__title" id="settings-notifications">
        {t('settings.notifications')}
      </h2>
      <div class="settings-section__content">
        <Switch
          checked={switchChecked}
          disabled={switchDisabled}
          label={t('settings.notifyToggle')}
          hint={notifyHint}
          onchange={(checked) => void handleToggle(checked)}
        />
        {#if support === 'ios_not_installed'}
          <Notice tone="info" detail={t('settings.notifyIos')} />
        {:else if support === 'unsupported'}
          <Notice tone="info" detail={t('settings.notifyUnsupported')} />
        {:else if support === 'denied'}
          <Notice tone="warning" detail={t('settings.notifyBlocked')} />
        {/if}
        {#if subscribeError}
          <Notice tone="danger" detail={t('settings.notifyError')} />
        {/if}
        {#if showTestButton}
          <div class="settings-test">
            <Button
              variant="secondary"
              icon="bell"
              disabled={busy || testBusy || connectionStore.isStale}
              onclick={() => void handleTest()}
            >
              {t('settings.notifyTest')}
            </Button>
          </div>
        {/if}
      </div>
    </section>
  {/if}

  {#if !standalone}
    <section class="settings-section" aria-labelledby="settings-install">
      <h2 class="settings-section__title" id="settings-install">{t('settings.install')}</h2>
      <div class="settings-section__content">
        {#if hasPrompt}
          <p class="settings-section__lead">{t('settings.installBody')}</p>
          <div class="settings-install-action">
            <Button variant="primary" icon="install" onclick={() => void handleInstallClick()}>
              {t('settings.install')}
            </Button>
          </div>
        {:else if platform === 'ios'}
          <div class="install-steps">
            <h3 class="install-steps__title">{t('install.iosTitle')}</h3>
            <ol>
              <li class="install-steps__item">
                <span>{t('install.ios1')}</span>
                <Icon name="share" />
              </li>
              <li class="install-steps__item">
                <span>{t('install.ios2')}</span>
                <Icon name="add-to-home" />
              </li>
              <li class="install-steps__item">
                <span>{t('install.ios3')}</span>
              </li>
            </ol>
          </div>
        {:else if platform === 'android'}
          <div class="install-steps">
            <h3 class="install-steps__title">{t('install.androidTitle')}</h3>
            <ol>
              <li class="install-steps__item">
                <span>{t('install.android1')}</span>
                <Icon name="more" />
              </li>
              <li class="install-steps__item">
                <span>{t('install.android2')}</span>
                <Icon name="add-to-home" />
              </li>
              <li class="install-steps__item">
                <span>{t('install.android3')}</span>
              </li>
            </ol>
          </div>
        {:else if platform === 'chrome'}
          <div class="install-steps">
            <h3 class="install-steps__title">{t('install.chromeTitle')}</h3>
            <ol>
              <li class="install-steps__item">
                <span>{t('install.chrome1')}</span>
                <Icon name="install" />
              </li>
              <li class="install-steps__item">
                <span>{t('install.chrome2')}</span>
              </li>
            </ol>
          </div>
        {:else if platform === 'mac'}
          <div class="install-steps">
            <h3 class="install-steps__title">{t('install.macTitle')}</h3>
            <ol>
              <li class="install-steps__item">
                <span>{t('install.mac1')}</span>
              </li>
              <li class="install-steps__item">
                <span>{t('install.mac2')}</span>
              </li>
            </ol>
          </div>
        {:else}
          <div class="install-steps">
            <h3 class="install-steps__title">{t('install.otherTitle')}</h3>
            <p class="settings-section__lead">{t('install.otherBody')}</p>
          </div>
        {/if}
      </div>
    </section>
  {/if}

  <section class="settings-section" aria-labelledby="settings-appearance">
    <h2 class="settings-section__title" id="settings-appearance">{t('settings.appearance')}</h2>
    <div class="settings-section__content">
      <Segmented
        label={t('settings.theme')}
        options={themeOptions}
        value={settingsStore.theme}
        onchange={handleThemeChange}
      />
    </div>
  </section>

  <section class="settings-section" aria-labelledby="settings-bandwidth">
    <h2 class="settings-section__title" id="settings-bandwidth">{t('settings.bandwidth')}</h2>
    <div class="settings-section__content settings-bandwidth">
      <p class="settings-bandwidth__hint">
        {t('settings.bandwidthHint', { host: hostName })}
      </p>
      <p class="settings-bandwidth__current num" aria-live="polite">
        {currentSpeedLimit > 0
          ? t('header.speedCap', { speed: formatSpeed(currentSpeedLimit) })
          : t('settings.bandwidthUnlimited')}
      </p>
      <div class="speed-presets" role="group" aria-label={t('settings.bandwidth')}>
        {#each SPEED_PRESETS as preset (preset.bytes)}
          <button
            class="speed-preset"
            type="button"
            data-bps={preset.bytes}
            aria-pressed={currentSpeedLimit === preset.bytes}
            aria-disabled={speedBusy ? 'true' : undefined}
            disabled={speedConnectionBlocked}
            onclick={() => void saveSpeedLimit(preset.bytes)}
          >
            {preset.label}
          </button>
        {/each}
      </div>
      <Field
        label={t('settings.bandwidthCustom')}
        forId="settings-bandwidth-custom"
        error={customSpeedError ? t('settings.bandwidthErr') : undefined}
      >
        {#snippet children(field)}
          <div class="settings-bandwidth__custom">
            <Input
              id="settings-bandwidth-custom"
              value={customSpeed}
              invalid={field.invalid}
              describedBy={field.describedBy}
              disabled={speedConnectionBlocked}
              oninput={handleSpeedInput}
              onkeydown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  applyCustomSpeed();
                }
              }}
            />
            <Button
              variant="secondary"
              busy={speedBusy}
              disabled={speedConnectionBlocked}
              onclick={applyCustomSpeed}
            >
              {t('settings.bandwidthApply')}
            </Button>
          </div>
        {/snippet}
      </Field>
      {#if showResetSpeed}
        <div class="settings-bandwidth__reset">
          <Button
            variant="ghost"
            disabled={speedConnectionBlocked}
            onclick={() => void saveSpeedLimit(null)}
          >
            {t('settings.bandwidthReset', { speed: formatSpeed(defaultSpeedLimit) })}
          </Button>
        </div>
      {/if}
    </div>
  </section>

  <section class="settings-section" aria-labelledby="settings-storage">
    <h2 class="settings-section__title" id="settings-storage">{t('settings.storage')}</h2>
    <div class="settings-section__content">
      <a class="settings-link" href="/locations" onclick={handleLocationsClick}>
        <Icon name="loc-folder" />
        <span>{t('loc.title')}</span>
        <span class="settings-link__value num">
          {t('settings.locationsCount', { count: locationCount })}
        </span>
        <Icon name="chevron-right" size="sm" />
      </a>
    </div>
  </section>

  <section class="settings-section" aria-labelledby="settings-about">
    <h2 class="settings-section__title" id="settings-about">{t('settings.about')}</h2>
    <div class="settings-section__content">
      <dl class="rows">
        <div class="rows__row">
          <dt class="rows__label">{t('settings.appVersion')}</dt>
          <dd class="rows__value">{appVersion}</dd>
        </div>
        <div class="rows__row">
          <dt class="rows__label">{t('settings.daemonVersion')}</dt>
          <dd class="rows__value">{daemonVersion}</dd>
        </div>
        <div class="rows__row">
          <dt class="rows__label">{t('settings.engine')}</dt>
          <dd class="rows__value">{engineValue}</dd>
        </div>
        <div class="rows__row">
          <dt class="rows__label">{t('settings.host')}</dt>
          <dd class="rows__value">{hostName}</dd>
        </div>
      </dl>
    </div>
  </section>
</div>

<style>
  /* One list: a hairline between sections, the heading beside the content */
  .settings-section {
    padding: var(--space-4) 0;
  }
  .settings-section:first-child {
    padding-top: 0;
  }
  .settings-section + .settings-section {
    border-top: 1px solid var(--color-border);
  }
  .settings-section__title {
    line-height: var(--size-control);
    font-weight: var(--weight-medium);
  }
  .settings-section__content {
    min-width: 0;
  }
  .settings-section :global(.notice),
  .settings-test {
    margin-top: var(--space-3);
  }
  .settings-link {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--size-control);
    border-radius: var(--radius-sm);
  }
  .settings-link__value {
    margin-left: auto;
    color: var(--color-text-2);
  }
  .settings-link > :global(.icon) {
    color: var(--color-text-2);
  }
  @media (hover: hover) {
    .settings-link:hover > span:first-of-type {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
  }
  .install-steps {
    counter-reset: step;
  }
  .install-steps__title {
    font-weight: var(--weight-regular);
    line-height: var(--size-control);
  }
  .install-steps__item {
    counter-increment: step;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) 0;
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .install-steps__item::before {
    content: counter(step) '.';
    flex: none;
    width: var(--space-4);
    color: var(--color-text-2);
    font-variant-numeric: tabular-nums;
  }
  .install-steps__item :global(.icon) {
    color: var(--color-text-2);
  }
  .settings-section__lead {
    color: var(--color-text-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    margin-bottom: var(--space-3);
  }
  .settings-bandwidth {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .settings-bandwidth__hint {
    color: var(--color-text-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .settings-bandwidth__current {
    color: var(--color-text);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-medium);
  }
  .speed-presets {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  .speed-preset {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--size-control);
    padding: 0 var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-bg);
    color: var(--color-text-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-medium);
    transition:
      background-color var(--duration-fast) var(--ease-out),
      border-color var(--duration-fast) var(--ease-out),
      color var(--duration-fast) var(--ease-out);
  }
  .speed-preset[aria-pressed='true'] {
    background: var(--color-surface-3);
    border-color: var(--color-border-strong);
    color: var(--color-text);
  }
  .speed-preset:disabled,
  .speed-preset[aria-disabled='true'] {
    opacity: 0.45;
    cursor: not-allowed;
  }
  @media (hover: hover) {
    .speed-preset:not(:disabled):hover {
      background: var(--color-surface-2);
    }
    .speed-preset[aria-pressed='true']:not(:disabled):hover {
      background: var(--color-surface-3);
    }
  }
  .settings-bandwidth__custom {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
  }
  .settings-bandwidth__custom :global(.input) {
    flex: 1;
    min-width: 0;
  }
  .settings-bandwidth__custom :global(.button) {
    flex: none;
  }
  .settings-bandwidth__reset {
    display: flex;
  }
  .rows {
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .rows__row {
    display: grid;
    grid-template-columns: 7.5rem minmax(0, 1fr);
    gap: var(--space-4);
    padding: var(--space-1) 0;
  }
  .rows__label {
    color: var(--color-text-2);
  }
  .rows__value {
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  @media (min-width: 640px) {
    .settings-section {
      display: grid;
      grid-template-columns: 11rem minmax(0, 1fr);
      gap: var(--space-4);
    }
    .settings-section .rows {
      padding-top: 3px;
    }
  }
</style>
