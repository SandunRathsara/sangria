<script lang="ts">
  import Button from './Button.svelte';
  import Icon from './Icon.svelte';
  import { formatSpeed } from '../lib/format';
  import { t } from '../lib/strings';
  import { connectionStore } from '../lib/stores/connection.svelte';
  import { downloadsStore } from '../lib/stores/downloads.svelte';
  import { serverStore } from '../lib/stores/server.svelte';

  interface Props {
    variant?: 'list' | 'page';
    title?: string;
    backHref?: string;
    backLabel?: string;
    onNavigate?: (path: string) => void;
    onAddClick?: () => void;
    addDisabled?: boolean;
    class?: string;
  }

  let {
    variant = 'list',
    title = '',
    backHref = '/',
    backLabel,
    onNavigate,
    onAddClick,
    addDisabled = false,
    class: className,
  }: Props = $props();

  const status = $derived(connectionStore.status);
  const info = $derived(serverStore.info);
  const downloadingCount = $derived(
    downloadsStore.items.filter((item) => item.status === 'downloading').length,
  );
  const offline = $derived(status === 'reconnecting');
  const engineState = $derived(info?.engine.state ?? null);
  const engineDown = $derived(
    status === 'engine_restarting' ||
      status === 'engine_unavailable' ||
      engineState === 'starting' ||
      engineState === 'restarting' ||
      engineState === 'unavailable',
  );
  const showRunning = $derived(!offline && !engineDown && downloadingCount > 0);
  const speedText = $derived(formatSpeed(info?.speed_bps ?? 0));
  const activeText = $derived(t('header.active', { count: downloadingCount }));
  const addIsDisabled = $derived(addDisabled || offline || engineDown || engineState !== 'running');
  const headerClass = $derived(
    ['app-header', variant === 'list' ? 'app-header--list' : '', className ?? '']
      .filter(Boolean)
      .join(' '),
  );

  function handleInternalClick(event: MouseEvent, path: string) {
    if (!onNavigate) return;
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(path);
  }
</script>

<header class={headerClass}>
  {#if variant === 'list'}
    <div class="app-header__inner">
      <a class="app-header__brand" href="/" onclick={(event) => handleInternalClick(event, '/')}>
        <img class="app-header__logo" src="/icon.svg" alt="" width="28" height="28" />
        {t('app.name')}
      </a>
      <div class="app-header__spacer"></div>
      {#if offline}
        <div class="header-stats header-stats--quiet">{t('header.offline')}</div>
      {:else if engineDown}
        <div class="header-stats header-stats--quiet">{t('header.engineDown')}</div>
      {:else if showRunning}
        <div class="header-stats">
          <span class="header-stats__speed num" aria-label={t('header.speedLabel')}>
            <Icon name="down" size="sm" />
            {speedText}
          </span>
          <span class="header-stats__active num">{activeText}</span>
        </div>
      {:else}
        <div class="header-stats header-stats--quiet">{t('header.idle')}</div>
      {/if}
      <Button
        variant="primary"
        icon="plus"
        class="app-header__add"
        ariaKeyshortcuts="N"
        title={t('header.addShortcut')}
        disabled={addIsDisabled}
        onclick={onAddClick}
      >
        {t('header.add')}
      </Button>
      <a
        class="icon-button"
        href="/settings"
        aria-label={t('header.settings')}
        onclick={(event) => handleInternalClick(event, '/settings')}
      >
        <Icon name="settings" />
      </a>
    </div>
  {:else}
    <div class="app-header__inner app-header__inner--page">
      <a
        class="icon-button"
        href={backHref}
        aria-label={backLabel ?? t('common.back')}
        onclick={(event) => handleInternalClick(event, backHref)}
      >
        <Icon name="back" />
      </a>
      <h1 class="app-header__title">{title}</h1>
    </div>
  {/if}
</header>

<style>
  .app-header {
    position: sticky;
    top: 0;
    z-index: var(--z-header);
    padding: var(--safe-top) var(--safe-right) 0 var(--safe-left);
    background: var(--color-bg);
    border-bottom: 1px solid var(--color-border);
  }
  .app-header__inner {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    max-width: calc(var(--size-content) + 2 * var(--space-4));
    height: var(--size-header);
    margin: 0 auto;
    padding: 0 var(--space-1) 0 var(--space-4);
  }
  .app-header__brand {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--size-touch);
    border-radius: var(--radius-sm);
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
    letter-spacing: -0.01em;
  }
  .app-header__logo {
    width: 1.75rem;
    height: 1.75rem;
    display: block;
  }
  .app-header__spacer {
    flex: 1;
  }
  .app-header__title {
    font-size: var(--text-lg);
    line-height: var(--leading-lg);
    font-weight: var(--weight-semibold);
  }
  .app-header__inner--page {
    max-width: calc(var(--size-reading) + 2 * var(--space-4));
    padding-left: var(--space-1);
    gap: var(--space-1);
  }
  :global(.app-header__add) {
    display: none;
  }
  .header-stats {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    text-align: right;
  }
  .header-stats__speed {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-semibold);
  }
  .header-stats__speed :global(.icon) {
    color: var(--color-accent-text);
  }
  .header-stats__active {
    font-size: var(--text-xs);
    line-height: var(--leading-xs);
    color: var(--color-text-2);
  }
  .header-stats--quiet {
    color: var(--color-text-2);
    font-size: var(--text-sm);
  }
  @media (min-width: 640px) {
    .app-header__inner {
      padding: 0 var(--space-4);
    }
    .app-header__inner--page {
      padding-left: var(--space-2);
    }
    :global(.app-header__add) {
      display: inline-flex;
    }
  }
</style>
