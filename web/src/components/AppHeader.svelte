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
  const speedCap = $derived(serverStore.max_overall_download_limit_bps);
  const capText = $derived(
    speedCap > 0 ? t('header.speedCap', { speed: formatSpeed(speedCap) }) : '',
  );
  const activeText = $derived(t('header.active', { count: downloadingCount }));
  const addIsDisabled = $derived(addDisabled || offline || engineDown || engineState !== 'running');
  const headerClass = $derived(
    [
      'app-header',
      variant === 'list' ? 'app-header--list' : '',
      variant === 'list' && speedCap > 0 ? 'app-header--capped' : '',
      className ?? '',
    ]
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
        <img class="app-header__logo" src="/icon.svg" alt="" width="20" height="20" />
        <span class="app-header__wordmark">{t('app.name')}</span>
      </a>
      <div class="app-header__spacer"></div>
      <div class="header-meta">
        {#if offline}
          <div class="header-stats header-stats--quiet">{t('header.offline')}</div>
        {:else if engineDown}
          <div class="header-stats header-stats--quiet">{t('header.engineDown')}</div>
        {:else if showRunning}
          <div class="header-stats">
            <span class="header-stats__speed num" aria-label={t('header.speedLabel')}>
              {speedText}
            </span>
            <span class="header-stats__active num">{activeText}</span>
          </div>
        {:else}
          <div class="header-stats header-stats--quiet">{t('header.idle')}</div>
        {/if}
        {#if speedCap > 0}
          <a
            class="header-cap"
            href="/settings"
            onclick={(event) => handleInternalClick(event, '/settings')}
          >
            <span class="header-cap__text">{capText}</span>
          </a>
        {/if}
      </div>
      <Button
        variant="primary"
        icon="plus"
        class="app-header__add"
        ariaKeyshortcuts="N"
        title={t('header.addShortcut')}
        disabled={addIsDisabled}
        onclick={onAddClick}
      >
        <span class="app-header__add-label">{t('header.add')}</span>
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
  /* Standalone PWA (iOS 26+): pin the opaque full-width header with
     position: fixed at y=0 so WebKit's fixedContainerEdges suppresses the
     system top scroll-edge progressive blur over header controls. */
  @media (display-mode: standalone) {
    .app-header {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
    }
  }
  .app-header__inner {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    max-width: calc(var(--size-content) + 2 * var(--space-4));
    height: var(--size-header);
    margin: 0 auto;
    padding: 0 var(--space-1) 0 var(--space-4);
  }
  .app-header__brand {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--size-control);
    border-radius: var(--radius-sm);
    font-size: var(--text-md);
    font-weight: var(--weight-semibold);
  }
  .app-header__logo {
    width: 1.25rem;
    height: 1.25rem;
    display: block;
  }
  .app-header__spacer {
    flex: 1;
  }
  .app-header__title {
    font-size: var(--text-md);
    line-height: var(--leading-md);
    font-weight: var(--weight-semibold);
  }
  .app-header__inner--page {
    max-width: calc(var(--size-reading) + 2 * var(--space-4));
    padding-left: var(--space-1);
    gap: var(--space-1);
  }
  /* Narrow: two short lines of figures, and an add button with its icon only,
     so that everything fits from 320px */
  .header-meta {
    display: flex;
    align-items: center;
    flex: 0 1 auto;
    gap: var(--space-2);
    min-width: 0;
    overflow: hidden;
  }
  .header-stats {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    flex: none;
    color: var(--color-text-2);
    font-size: var(--text-xs);
    line-height: var(--leading-xs);
    white-space: nowrap;
  }
  .header-cap {
    display: inline-flex;
    align-items: center;
    flex: 0 1 auto;
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    min-height: var(--size-control-sm);
    padding: 0 var(--space-2);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface-2);
    color: var(--color-text-2);
    font-size: var(--text-xs);
    line-height: var(--leading-xs);
    font-weight: var(--weight-medium);
    white-space: nowrap;
    transition:
      background-color var(--duration-fast) var(--ease-out),
      color var(--duration-fast) var(--ease-out);
  }
  .header-cap__text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  @media (hover: hover) {
    .header-cap:hover {
      background: var(--color-surface-3);
      color: var(--color-text);
    }
  }
  .app-header__inner :global(.app-header__add) {
    flex: none;
    width: var(--size-control-sm);
    min-height: var(--size-control-sm);
    padding: 0;
  }
  @media (max-width: 639.98px) {
    .app-header__add-label {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .app-header--capped .app-header__inner {
      gap: var(--space-1);
      padding-left: var(--space-3);
    }
    .app-header--capped .header-meta {
      gap: var(--space-1);
    }
    .app-header--capped .app-header__wordmark {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .app-header--capped .header-cap {
      padding: 0 var(--space-1);
    }
  }
  /* Touch: a 44px target that looks 32px */
  @media (max-width: 639.98px) and (pointer: coarse) {
    .app-header__inner :global(.app-header__add) {
      border-width: 6px;
      border-radius: calc(var(--radius-md) + 6px);
      background-clip: padding-box;
      margin: 0 calc(-1 * var(--space-1));
    }
    .app-header--capped .app-header__inner :global(.app-header__add) {
      margin-left: 0;
    }
  }
  @media (min-width: 640px) {
    .app-header__inner {
      gap: var(--space-3);
      padding: 0 var(--space-4);
    }
    .header-stats {
      flex-direction: row;
      font-size: var(--text-sm);
      line-height: var(--leading-sm);
    }
    .header-stats__active::before {
      content: '·';
      display: inline-block;
      width: var(--space-4);
      text-align: center;
      color: var(--color-text-3);
    }
    .app-header__inner :global(.app-header__add) {
      width: auto;
      padding: var(--space-1) var(--space-3);
    }
    .app-header__inner--page {
      padding-left: var(--space-2);
    }
  }
</style>
