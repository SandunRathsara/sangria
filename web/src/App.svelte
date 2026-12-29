<script lang="ts">
  import { onMount } from 'svelte';
  import AppHeader from './components/AppHeader.svelte';
  import ConnectionBanner from './components/ConnectionBanner.svelte';
  import Icon from './components/Icon.svelte';
  import ListToolbar from './components/ListToolbar.svelte';
  import ToastRegion from './components/ToastRegion.svelte';
  import DevComponents from './routes/DevComponents.svelte';
  import { eventsClient } from './lib/api/events';
  import type { Download } from './lib/api/types';
  import { formatBytes } from './lib/format';
  import { router } from './lib/router.svelte';
  import type { FilterCounts, FilterKind } from './lib/router.svelte';
  import { t } from './lib/strings';
  import type { StringKey } from './lib/strings';
  import { connectionStore } from './lib/stores/connection.svelte';
  import { downloadsStore } from './lib/stores/downloads.svelte';
  import { serverStore } from './lib/stores/server.svelte';
  import { toastsStore } from './lib/stores/toasts.svelte';

  const STATUS_KEYS: Record<Download['status'], StringKey> = {
    queued: 'status.queued',
    preparing: 'status.preparing',
    downloading: 'status.downloading',
    paused: 'status.paused',
    completed: 'status.completed',
    failed: 'status.failed',
  };

  const route = $derived(router.route);
  const isDevComponents = $derived(route.name === 'dev-components');
  const isDetail = $derived(route.name === 'detail');
  const detailRoute = $derived(route.name === 'detail' ? route : null);
  const shareRoute = $derived(route.name === 'share' ? route : null);
  const filter = $derived(
    route.name === 'downloads' || route.name === 'detail' ? route.filter : 'all',
  );
  const hostName = $derived(serverStore.info?.host_name ?? '');
  let searchQuery = $state('');

  function isActiveStatus(status: Download['status']): boolean {
    return (
      status === 'queued' ||
      status === 'preparing' ||
      status === 'downloading' ||
      status === 'paused'
    );
  }

  function matchesFilter(status: Download['status'], value: FilterKind): boolean {
    if (value === 'all') return true;
    if (value === 'active') return isActiveStatus(status);
    if (value === 'completed') return status === 'completed';
    return status === 'failed';
  }

  const activeCount = $derived(
    downloadsStore.hasLoaded
      ? downloadsStore.items.filter((item) => isActiveStatus(item.status)).length
      : 0,
  );

  const counts = $derived.by((): FilterCounts => {
    if (!downloadsStore.hasLoaded) {
      return { all: '', active: '', completed: '', failed: '' };
    }
    const completed = serverStore.info?.completed_total ?? 0;
    const failed = serverStore.info?.failed_total ?? 0;
    return {
      all: activeCount + completed + failed,
      active: activeCount,
      completed,
      failed,
    };
  });

  const filteredDownloads = $derived.by(() => {
    if (!downloadsStore.hasLoaded) return [];
    const query = searchQuery.trim().toLowerCase();
    return downloadsStore.items.filter((item) => {
      if (!matchesFilter(item.status, filter)) return false;
      if (query !== '' && !item.name.toLowerCase().includes(query)) return false;
      return true;
    });
  });

  const resultCount = $derived(downloadsStore.hasLoaded ? filteredDownloads.length : undefined);

  const detailDownload = $derived.by(() => {
    if (!detailRoute) return null;
    return downloadsStore.items.find((item) => item.id === detailRoute.id) ?? null;
  });

  const shareValue = $derived.by(() => {
    if (!shareRoute) return '';
    return shareRoute.url || shareRoute.text || shareRoute.title;
  });

  function statusLabel(status: Download['status']): string {
    return t(STATUS_KEYS[status]);
  }

  function navigate(path: string): void {
    router.navigate(path);
  }

  function handleAddClick(): void {
    if (route.name === 'downloads') router.openAdd();
    else router.navigate('/?add=1');
  }

  function handleFilterChange(next: FilterKind): void {
    router.setFilter(next);
  }

  function handleSearchChange(next: string): void {
    searchQuery = next;
  }

  function handleDocumentClick(event: MouseEvent): void {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest('a[href]');
    if (!(anchor instanceof HTMLAnchorElement)) return;
    const href = anchor.getAttribute('href');
    if (!href || !href.startsWith('/') || href.startsWith('//')) return;
    if (anchor.target && anchor.target !== '_self') return;
    if (anchor.hasAttribute('download')) return;
    event.preventDefault();
    router.navigate(href);
  }

  onMount(() => {
    let eventsStarted = false;
    if (!isDevComponents) {
      eventsClient.start();
      eventsStarted = true;
    }
    document.addEventListener('click', handleDocumentClick);
    return () => {
      document.removeEventListener('click', handleDocumentClick);
      if (eventsStarted) eventsClient.stop();
    };
  });

  $effect(() => {
    if (typeof document === 'undefined') return;
    const current = route;
    if (current.name === 'detail') {
      const item = downloadsStore.items.find((entry) => entry.id === current.id);
      document.title = item ? item.name : t('detail.title');
      return;
    }
    if (current.name === 'locations') {
      document.title = t('loc.title');
      return;
    }
    if (current.name === 'settings') {
      document.title = t('header.settings');
      return;
    }
    if (current.name === 'dev-components') {
      document.title = t('app.name');
      return;
    }
    const downloading = downloadsStore.items.filter(
      (entry) => entry.status === 'downloading',
    ).length;
    document.title = downloading > 0 ? t('app.titleActive', { count: downloading }) : t('app.name');
  });
</script>

{#if isDevComponents}
  <DevComponents />
{:else}
  <a class="skip-link" href="#main-content">{t('common.skipToContent')}</a>
  <div class={isDetail ? 'app split' : 'app'}>
    {#if route.name === 'downloads' || route.name === 'detail' || route.name === 'share'}
      <AppHeader variant="list" onNavigate={navigate} onAddClick={handleAddClick} />
    {/if}
    {#if isDetail}
      <AppHeader
        variant="page"
        class="app-header--detail"
        title={t('detail.title')}
        backHref="/"
        backLabel={t('common.back')}
        onNavigate={navigate}
      />
    {:else if route.name === 'locations'}
      <AppHeader
        variant="page"
        title={t('loc.title')}
        backHref="/settings"
        backLabel={t('common.back')}
        onNavigate={navigate}
      />
    {:else if route.name === 'settings'}
      <AppHeader
        variant="page"
        title={t('header.settings')}
        backHref="/"
        backLabel={t('common.back')}
        onNavigate={navigate}
      />
    {/if}

    <ConnectionBanner />

    {#snippet listContent(contentId: string)}
      <main class="page" id={contentId}>
        <h1 class="visually-hidden">{t('app.name')}</h1>
        <div class="stale" data-stale={connectionStore.isStale ? 'true' : undefined}>
          <ListToolbar
            {filter}
            {counts}
            search={searchQuery}
            {resultCount}
            onFilterChange={handleFilterChange}
            onSearchChange={handleSearchChange}
            menuDisabled={connectionStore.isStale}
          />
          {#if !downloadsStore.hasLoaded}
            <p class="page__intro">{t('common.loading')}</p>
          {:else}
            <p class="page__intro">
              {t('header.active', { count: activeCount })}
              · {t('filter.completed')}: {counts.completed}
              · {t('filter.failed')}: {counts.failed}
            </p>
          {/if}
        </div>
      </main>
    {/snippet}

    {#if isDetail}
      <div class="split__columns" id="main-content">
        <div class="split__list">
          {@render listContent('downloads')}
        </div>
        <aside class="split__detail page page--detail" aria-label={t('detail.title')}>
          <div class="split__detail-header">
            <span>{t('detail.title')}</span>
            <a
              class="icon-button"
              href="/"
              aria-label={t('common.close')}
              onclick={(event) => {
                event.preventDefault();
                router.navigate('/');
              }}
            >
              <Icon name="close" />
            </a>
          </div>
          {#if !downloadsStore.hasLoaded}
            <p class="page__intro">{t('common.loading')}</p>
          {:else if detailDownload}
            <p class="shell-detail__name">{detailDownload.name}</p>
            <p class="page__intro">
              {statusLabel(detailDownload.status)}
              {#if detailDownload.total_bytes !== null}
                · {t('progress.bytes', {
                  done: formatBytes(detailDownload.completed_bytes),
                  total: formatBytes(detailDownload.total_bytes),
                })}
              {:else}
                · {t('progress.bytesUnknown', {
                  done: formatBytes(detailDownload.completed_bytes),
                })}
              {/if}
            </p>
          {:else}
            <p class="page__intro">{t('detail.goneTitle')}</p>
            <p class="page__intro">{t('detail.goneBody')}</p>
          {/if}
        </aside>
      </div>
    {:else if route.name === 'share'}
      <main class="page" id="main-content">
        <h1 class="visually-hidden">{t('app.name')}</h1>
        <div class="stale" data-stale={connectionStore.isStale ? 'true' : undefined}>
          <section class="shell-summary" aria-label={t('add.fromShare')}>
            <p class="page__intro">{t('add.fromShare')}</p>
            {#if shareValue !== ''}
              <p class="mono shell-summary__value">{shareValue}</p>
            {/if}
          </section>
        </div>
      </main>
    {:else if route.name === 'locations'}
      <main class="page page--reading" id="main-content">
        <p class="page__intro">{t('loc.intro', { host: hostName })}</p>
      </main>
    {:else if route.name === 'settings'}
      <main class="page page--reading" id="main-content">
        {#if serverStore.info}
          <p class="page__intro">
            {t('settings.daemonVersion')}
            {serverStore.info.version}
            · {t('settings.host')}
            {serverStore.info.host_name}
          </p>
        {:else}
          <p class="page__intro">{t('common.loading')}</p>
        {/if}
      </main>
    {:else}
      {@render listContent('main-content')}
    {/if}
  </div>
  <ToastRegion toasts={toastsStore.toasts} />
{/if}

<style>
  .page {
    max-width: calc(var(--size-content) + 2 * var(--space-4));
    margin: 0 auto;
    padding: var(--space-4) calc(var(--space-4) + var(--safe-right))
      calc(var(--size-fab) + var(--space-12) + var(--safe-bottom))
      calc(var(--space-4) + var(--safe-left));
  }
  .page--reading {
    max-width: calc(var(--size-reading) + 2 * var(--space-4));
    padding-bottom: calc(var(--space-8) + var(--safe-bottom));
  }
  .page--detail {
    max-width: calc(var(--size-reading) + 2 * var(--space-4));
    padding-bottom: calc(var(--space-8) + var(--safe-bottom));
  }
  .page__intro {
    color: var(--color-text-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    margin-bottom: var(--space-4);
  }
  .stale[data-stale='true'] {
    opacity: 0.78;
    --color-text-3: var(--color-text-2);
    filter: saturate(0.45);
  }
  .shell-detail__name {
    font-size: var(--text-lg);
    line-height: var(--leading-lg);
    font-weight: var(--weight-semibold);
    overflow-wrap: anywhere;
  }
  .shell-summary {
    padding: var(--space-4);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }
  .shell-summary__value {
    overflow-wrap: anywhere;
    color: var(--color-text-2);
  }
  .split__detail-header {
    display: none;
  }
  @media (min-width: 640px) {
    .page {
      padding-top: var(--space-6);
      padding-bottom: calc(var(--space-12) + var(--safe-bottom));
    }
  }
  @media (max-width: 1099.98px) {
    :global(.split .split__list),
    :global(.split .app-header--list) {
      display: none;
    }
  }
  @media (min-width: 1100px) {
    :global(.split .app-header--detail) {
      display: none;
    }
    :global(.split .app-header--list .app-header__inner) {
      max-width: calc(var(--size-content) + var(--size-panel) + 3 * var(--space-6));
      padding: 0 var(--space-6);
    }
    .split__columns {
      display: grid;
      grid-template-columns: minmax(0, var(--size-content)) var(--size-panel);
      gap: var(--space-6);
      justify-content: center;
      align-items: start;
      padding: 0 var(--space-6);
    }
    .split :global(.page) {
      max-width: none;
      width: 100%;
      margin: 0;
      padding-left: 0;
      padding-right: 0;
    }
    .split .split__detail {
      position: sticky;
      top: calc(var(--size-header) + var(--safe-top) + var(--space-6));
      max-height: calc(100dvh - var(--size-header) - var(--safe-top) - 2 * var(--space-6));
      overflow-y: auto;
      overscroll-behavior: contain;
      margin-top: var(--space-6);
      padding: 0 var(--space-5) var(--space-5);
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-2);
    }
    .split .split__detail-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      position: sticky;
      top: 0;
      z-index: var(--z-card-action);
      background: var(--color-surface);
      margin: 0 calc(-1 * var(--space-3)) var(--space-1) 0;
      padding: var(--space-2) 0;
      font-weight: var(--weight-semibold);
    }
  }
</style>
