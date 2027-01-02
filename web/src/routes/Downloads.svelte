<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import BulkActionsMenu from '../components/BulkActionsMenu.svelte';
  import Button from '../components/Button.svelte';
  import ConfirmDialog from '../components/ConfirmDialog.svelte';
  import DownloadCardSkeleton from '../components/DownloadCardSkeleton.svelte';
  import DownloadGroup from '../components/DownloadGroup.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import ListToolbar from '../components/ListToolbar.svelte';
  import {
    ApiError,
    clearFinishedDownloads,
    deleteDownload,
    listDownloadHistory,
    pauseAllDownloads,
    pauseDownload,
    reorderQueue,
    resumeAllDownloads,
    resumeDownload,
    retryDownload,
  } from '../lib/api/client';
  import type { Download, QueueAction } from '../lib/api/types';
  import { formatBytes, formatDayHeading } from '../lib/format';
  import { router } from '../lib/router.svelte';
  import type { FilterCounts, FilterKind } from '../lib/router.svelte';
  import { t } from '../lib/strings';
  import { connectionStore } from '../lib/stores/connection.svelte';
  import { downloadsStore } from '../lib/stores/downloads.svelte';
  import { serverStore } from '../lib/stores/server.svelte';
  import { toastsStore } from '../lib/stores/toasts.svelte';

  interface Props {
    filter: FilterKind;
    selectedId?: number | null;
    onFilterChange: (next: FilterKind) => void;
    onOpenDetail: (id: number) => void;
    onAddClick: () => void;
  }

  type BusyAction = 'pause' | 'resume' | 'retry';

  interface DownloadGroupView {
    key: string;
    id: string;
    heading: string;
    downloads: Download[];
    queued: boolean;
  }

  const EMPTY_COUNTS: FilterCounts = { all: '', active: '', completed: '', failed: '' };

  let { filter, selectedId = null, onFilterChange, onOpenDetail, onAddClick }: Props = $props();

  let search = $state('');
  let timedOut = $state(false);
  let busyMap = $state<Record<number, BusyAction>>({});
  let loadingHistory = $state(false);
  let removeTarget = $state<Download | null>(null);
  let removeDeleteChecked = $state(false);
  let clearConfirmOpen = $state(false);
  let justChangedIds = $state<number[]>([]);

  let neverTimer: ReturnType<typeof setTimeout> | undefined;
  const changedTimers: Record<number, ReturnType<typeof setTimeout>> = {};

  const hostName = $derived(serverStore.info?.host_name ?? '');
  const actionsDisabled = $derived(connectionStore.status !== 'connected');

  function isActiveStatus(status: Download['status']): boolean {
    return (
      status === 'queued' ||
      status === 'preparing' ||
      status === 'downloading' ||
      status === 'paused'
    );
  }

  function isFinishedStatus(status: Download['status']): boolean {
    return status === 'completed' || status === 'failed';
  }

  function matchesFilter(status: Download['status'], value: FilterKind): boolean {
    if (value === 'all') return true;
    if (value === 'active') return isActiveStatus(status);
    if (value === 'completed') return status === 'completed';
    return status === 'failed';
  }

  function sortUnfinished(list: Download[]): Download[] {
    return [...list].sort((a, b) => {
      if (a.added_at_ms !== b.added_at_ms) return b.added_at_ms - a.added_at_ms;
      return b.id - a.id;
    });
  }

  function sortQueued(list: Download[]): Download[] {
    return [...list].sort((a, b) => {
      const aPos = a.queue_position;
      const bPos = b.queue_position;
      if (aPos != null && bPos != null && aPos !== bPos) return aPos - bPos;
      if (aPos != null && bPos == null) return -1;
      if (aPos == null && bPos != null) return 1;
      if (a.added_at_ms !== b.added_at_ms) return a.added_at_ms - b.added_at_ms;
      return a.id - b.id;
    });
  }

  function sortFinished(list: Download[]): Download[] {
    return [...list].sort((a, b) => {
      const af = a.finished_at_ms ?? 0;
      const bf = b.finished_at_ms ?? 0;
      if (af !== bf) return bf - af;
      return b.id - a.id;
    });
  }

  function dayKey(ms: number): string {
    const date = new Date(ms);
    return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  }

  function oldestFinishedId(list: Download[]): number | null {
    let oldest: Download | null = null;
    for (const item of list) {
      if (!isFinishedStatus(item.status)) continue;
      if (!oldest) {
        oldest = item;
        continue;
      }
      const itemMs = item.finished_at_ms ?? 0;
      const oldestMs = oldest.finished_at_ms ?? 0;
      if (itemMs < oldestMs || (itemMs === oldestMs && item.id < oldest.id)) {
        oldest = item;
      }
    }
    return oldest ? oldest.id : null;
  }

  const activeCount = $derived(
    downloadsStore.hasLoaded
      ? downloadsStore.items.filter((item) => isActiveStatus(item.status)).length
      : 0,
  );
  const totalFinished = $derived(
    (serverStore.info?.completed_total ?? 0) + (serverStore.info?.failed_total ?? 0),
  );
  const loadedFinished = $derived(
    downloadsStore.hasLoaded
      ? downloadsStore.items.filter((item) => isFinishedStatus(item.status)).length
      : 0,
  );
  const totalDownloads = $derived(downloadsStore.hasLoaded ? activeCount + totalFinished : 0);

  const counts = $derived.by((): FilterCounts => {
    if (!downloadsStore.hasLoaded) return EMPTY_COUNTS;
    const completed = serverStore.info?.completed_total ?? 0;
    const failed = serverStore.info?.failed_total ?? 0;
    return {
      all: activeCount + completed + failed,
      active: activeCount,
      completed,
      failed,
    };
  });

  const canPauseAll = $derived(
    downloadsStore.items.some(
      (item) =>
        item.status === 'queued' || item.status === 'preparing' || item.status === 'downloading',
    ),
  );
  const canResumeAll = $derived(downloadsStore.items.some((item) => item.status === 'paused'));
  const canClearFinished = $derived(totalFinished > 0);

  const filtered = $derived.by(() => {
    if (!downloadsStore.hasLoaded) return [];
    const query = search.trim().toLowerCase();
    return downloadsStore.items.filter((item) => {
      if (!matchesFilter(item.status, filter)) return false;
      if (query !== '' && !item.name.toLowerCase().includes(query)) return false;
      return true;
    });
  });

  const resultCount = $derived(downloadsStore.hasLoaded ? filtered.length : undefined);
  const allQueuedIds = $derived(
    downloadsStore.hasLoaded
      ? sortQueued(downloadsStore.items.filter((item) => item.status === 'queued')).map(
          (item) => item.id,
        )
      : [],
  );

  const groups = $derived.by((): DownloadGroupView[] => {
    const result: DownloadGroupView[] = [];
    if (!downloadsStore.hasLoaded) return result;

    const unfinished = sortUnfinished(
      filtered.filter((item) => isActiveStatus(item.status) && item.status !== 'queued'),
    );
    if (unfinished.length > 0) {
      result.push({
        key: 'in-progress',
        id: 'group-in-progress',
        heading: t('list.unfinished'),
        downloads: unfinished,
        queued: false,
      });
    }

    const queued = sortQueued(filtered.filter((item) => item.status === 'queued'));
    if (queued.length > 0) {
      result.push({
        key: 'queued',
        id: 'group-queued',
        heading: t('list.queued'),
        downloads: queued,
        queued: true,
      });
    }

    const finished = sortFinished(filtered.filter((item) => isFinishedStatus(item.status)));
    const dayOrder: string[] = [];
    const byDay: Record<string, Download[]> = {};
    for (const item of finished) {
      const ms = item.finished_at_ms ?? item.added_at_ms;
      const key = dayKey(ms);
      const list = byDay[key];
      if (list) list.push(item);
      else {
        byDay[key] = [item];
        dayOrder.push(key);
      }
    }
    for (const key of dayOrder) {
      const list = byDay[key] ?? [];
      if (list.length === 0) continue;
      const first = list[0];
      const ms = first.finished_at_ms ?? first.added_at_ms;
      result.push({
        key,
        id: `group-${key}`,
        heading: formatDayHeading(ms),
        downloads: list,
        queued: false,
      });
    }
    return result;
  });

  const filterEmptyView = $derived.by(() => {
    if (filter === 'active') {
      return {
        icon: 'loc-download',
        title: t('empty.activeTitle'),
      };
    }
    if (filter === 'completed') {
      return {
        icon: 'completed',
        title: t('empty.completedTitle'),
      };
    }
    if (filter === 'failed') {
      return {
        icon: 'completed',
        title: t('empty.failedTitle'),
      };
    }
    return null;
  });

  const hasMoreHistory = $derived(
    downloadsStore.hasLoaded &&
      (loadedFinished > 0 || totalFinished > 0) &&
      (loadedFinished < totalFinished || downloadsStore.hasMoreHistory),
  );

  const showNeverConnected = $derived(
    !downloadsStore.hasLoaded && timedOut && !connectionStore.hasConnectedOnce,
  );

  const removeCheckbox = $derived.by(() => {
    const download = removeTarget;
    if (!download) return undefined;
    if (download.status === 'failed' && download.completed_bytes === 0) return undefined;
    const unfinishedOrFailed = download.status !== 'completed';
    const sizeBytes = unfinishedOrFailed
      ? download.completed_bytes
      : (download.total_bytes ?? download.completed_bytes);
    return {
      label: t(unfinishedOrFailed ? 'remove.deletePartial' : 'remove.deleteFiles'),
      checked: removeDeleteChecked,
      hintChecked: t('remove.deleteHint', {
        size: formatBytes(sizeBytes),
        path: download.dir,
      }),
      hintUnchecked: t('remove.keepHint', { path: download.dir }),
      onChange: (checked: boolean) => {
        removeDeleteChecked = checked;
      },
    };
  });

  const removeBody = $derived.by(() => {
    const download = removeTarget;
    if (!download) return '';
    const unfinishedOrFailed = download.status !== 'completed';
    return t(unfinishedOrFailed ? 'remove.bodyUnfinished' : 'remove.bodyCompleted', {
      name: download.name,
    });
  });

  const removeConfirmLabel = $derived(
    removeDeleteChecked ? t('remove.confirmDelete') : t('action.remove'),
  );

  const clearBody = $derived(
    totalFinished === 1
      ? t('bulk.clearBodyOne', { host: hostName })
      : t('bulk.clearBody', { count: totalFinished, host: hostName }),
  );

  function reportActionError(error: unknown): void {
    if (error instanceof ApiError && error.code === 'bad_status') return;
    toastsStore.push({ tone: 'danger', title: t('toast.actionFailed') });
  }

  function clearBusy(id: number): void {
    if (!(id in busyMap)) return;
    const next = { ...busyMap };
    delete next[id];
    busyMap = next;
  }

  async function runCardAction(
    id: number,
    action: BusyAction,
    call: (downloadId: number) => Promise<Download>,
  ): Promise<void> {
    if (actionsDisabled) return;
    busyMap = { ...busyMap, [id]: action };
    try {
      const updated = await call(id);
      downloadsStore.upsert(updated);
    } catch (error) {
      reportActionError(error);
    } finally {
      clearBusy(id);
    }
  }

  function handlePause(id: number): void {
    void runCardAction(id, 'pause', pauseDownload);
  }

  function handleResume(id: number): void {
    void runCardAction(id, 'resume', resumeDownload);
  }

  function handleRetry(id: number): void {
    void runCardAction(id, 'retry', retryDownload);
  }

  async function handleReorder(id: number, action: QueueAction): Promise<void> {
    if (actionsDisabled) return;
    try {
      const updated = await reorderQueue(id, action);
      const current = sortQueued(downloadsStore.items.filter((item) => item.status === 'queued'));
      const fromIndex = current.findIndex((item) => item.id === id);
      if (
        fromIndex < 0 ||
        updated.queue_position === null ||
        updated.queue_position === undefined
      ) {
        downloadsStore.upsert(updated);
      } else {
        const targetIndex = Math.max(0, Math.min(current.length - 1, updated.queue_position));
        const reordered = [...current];
        const [moved] = reordered.splice(fromIndex, 1);
        if (moved) reordered.splice(targetIndex, 0, moved);
        reordered.forEach((item, index) => {
          const next =
            item.id === id
              ? { ...updated, queue_position: index }
              : { ...item, queue_position: index };
          downloadsStore.upsert(next);
        });
      }
      await tick();
      if (typeof document !== 'undefined') {
        const row = document.querySelector<HTMLElement>(`.download-card[data-download-id="${id}"]`);
        const active = document.activeElement;
        const canRestoreFocus =
          active === null ||
          active === document.body ||
          active === document.documentElement ||
          Boolean(row?.contains(active));
        if (canRestoreFocus) {
          const target =
            row?.querySelector<HTMLElement>('.download-card__queue-menu button') ??
            row?.querySelector<HTMLElement>('a.download-card__link');
          target?.focus();
        }
      }
    } catch (error) {
      reportActionError(error);
    }
  }

  function handleRemove(download: Download): void {
    if (actionsDisabled) return;
    removeTarget = download;
    removeDeleteChecked = download.status !== 'completed';
  }

  function cancelRemove(): void {
    removeTarget = null;
  }

  async function confirmRemove(): Promise<void> {
    const target = removeTarget;
    if (!target) return;
    const noBytesFailed = target.status === 'failed' && target.completed_bytes === 0;
    const deleteFiles = noBytesFailed ? true : removeDeleteChecked;
    removeTarget = null;
    try {
      await deleteDownload(target.id, deleteFiles);
      downloadsStore.remove(target.id);
      clearBusy(target.id);
      if (selectedId === target.id) router.navigate('/');
      toastsStore.push({
        tone: 'info',
        title: t(deleteFiles ? 'toast.removedFiles' : 'toast.removed'),
      });
    } catch (error) {
      reportActionError(error);
    }
  }

  async function handlePauseAll(): Promise<void> {
    if (actionsDisabled) return;
    try {
      await pauseAllDownloads();
    } catch (error) {
      reportActionError(error);
    }
  }

  async function handleResumeAll(): Promise<void> {
    if (actionsDisabled) return;
    try {
      await resumeAllDownloads();
    } catch (error) {
      reportActionError(error);
    }
  }

  function handleClearFinished(): void {
    if (actionsDisabled) return;
    clearConfirmOpen = true;
  }

  function cancelClearFinished(): void {
    clearConfirmOpen = false;
  }

  async function confirmClearFinished(): Promise<void> {
    clearConfirmOpen = false;
    try {
      const result = await clearFinishedDownloads();
      for (const item of [...downloadsStore.items]) {
        if (isFinishedStatus(item.status)) downloadsStore.remove(item.id);
      }
      downloadsStore.hasMoreHistory = false;
      if (result.affected > 0) {
        toastsStore.push({
          tone: 'info',
          title: t('toast.cleared', { count: result.affected }),
        });
      }
    } catch (error) {
      reportActionError(error);
    }
  }

  async function handleLoadOlder(): Promise<void> {
    if (loadingHistory || actionsDisabled) return;
    const beforeId = oldestFinishedId(downloadsStore.items);
    if (beforeId === null) return;
    loadingHistory = true;
    try {
      const page = await listDownloadHistory({ before_id: beforeId, limit: 100 });
      downloadsStore.appendHistory(page.downloads, page.has_more);
    } catch (error) {
      reportActionError(error);
    } finally {
      loadingHistory = false;
    }
  }

  onMount(() => {
    neverTimer = setTimeout(() => {
      neverTimer = undefined;
      if (!downloadsStore.hasLoaded && !connectionStore.hasConnectedOnce) timedOut = true;
    }, 3000);
  });

  $effect(() => {
    if (downloadsStore.hasLoaded && neverTimer !== undefined) {
      clearTimeout(neverTimer);
      neverTimer = undefined;
    }
    for (const id of downloadsStore.justCompletedIds) {
      if (changedTimers[id] !== undefined) continue;
      const item = downloadsStore.items.find((entry) => entry.id === id);
      if (!item || item.status !== 'completed') continue;
      justChangedIds = [...justChangedIds, id];
      changedTimers[id] = setTimeout(() => {
        delete changedTimers[id];
        justChangedIds = justChangedIds.filter((value) => value !== id);
      }, 2400);
    }
  });

  onDestroy(() => {
    if (neverTimer !== undefined) clearTimeout(neverTimer);
    for (const timer of Object.values(changedTimers)) clearTimeout(timer);
  });
</script>

<div class="stale" data-stale={connectionStore.isStale ? 'true' : undefined}>
  {#if !downloadsStore.hasLoaded}
    {#if showNeverConnected}
      <EmptyState icon="offline" title={t('conn.neverTitle')} body={t('conn.neverBody')} />
    {:else}
      <ListToolbar
        {filter}
        counts={EMPTY_COUNTS}
        {search}
        {onFilterChange}
        onSearchChange={(next) => {
          search = next;
        }}
        menuDisabled={true}
      />
      <DownloadCardSkeleton count={8} />
    {/if}
  {:else if totalDownloads === 0}
    <EmptyState
      icon="loc-download"
      title={t('empty.title')}
      body={t('empty.body', { host: hostName })}
      actionLabel={t('header.add')}
      actionIcon="plus"
      onaction={onAddClick}
    />
  {:else}
    <ListToolbar
      {filter}
      {counts}
      {search}
      {resultCount}
      {onFilterChange}
      onSearchChange={(next) => {
        search = next;
      }}
      menuDisabled={actionsDisabled}
    >
      {#snippet menuSlot()}
        <BulkActionsMenu
          disabled={actionsDisabled}
          {canPauseAll}
          {canResumeAll}
          {canClearFinished}
          onPauseAll={() => {
            void handlePauseAll();
          }}
          onResumeAll={() => {
            void handleResumeAll();
          }}
          onClearFinished={handleClearFinished}
        />
      {/snippet}
    </ListToolbar>

    {#if filtered.length === 0}
      {#if search.trim() !== ''}
        <EmptyState
          icon="no-results"
          title={t('empty.searchTitle', { query: search.trim() })}
          actionLabel={t('empty.searchAction')}
          onaction={() => {
            search = '';
          }}
        />
      {:else if filterEmptyView}
        <EmptyState
          icon={filterEmptyView.icon}
          title={filterEmptyView.title}
          actionLabel={t('empty.showAll')}
          onaction={() => onFilterChange('all')}
        />
      {/if}
    {:else}
      <div class="download-groups">
        {#each groups as group (group.id)}
          <DownloadGroup
            id={group.id}
            heading={group.heading}
            downloads={group.downloads}
            queued={group.queued}
            queueOrder={allQueuedIds}
            {selectedId}
            disabled={actionsDisabled}
            {justChangedIds}
            {busyMap}
            {hostName}
            onOpen={onOpenDetail}
            onPause={handlePause}
            onResume={handleResume}
            onRetry={handleRetry}
            onRemove={handleRemove}
            onReorder={(id, action) => {
              void handleReorder(id, action);
            }}
          />
        {/each}
      </div>
    {/if}

    {#if hasMoreHistory}
      <div class="list-more">
        <Button
          variant="secondary"
          busy={loadingHistory}
          disabled={actionsDisabled}
          onclick={() => {
            void handleLoadOlder();
          }}
        >
          Load older downloads
        </Button>
      </div>
    {/if}
  {/if}
</div>

<ConfirmDialog
  open={removeTarget !== null}
  title={t('remove.title')}
  body={removeBody}
  confirmLabel={removeConfirmLabel}
  checkbox={removeCheckbox}
  onconfirm={() => {
    void confirmRemove();
  }}
  oncancel={cancelRemove}
/>

<ConfirmDialog
  open={clearConfirmOpen}
  title={t('bulk.clearTitle')}
  body={clearBody}
  confirmLabel={t('bulk.clearFinished')}
  onconfirm={() => {
    void confirmClearFinished();
  }}
  oncancel={cancelClearFinished}
/>

<style>
  .stale[data-stale='true'] {
    opacity: 0.82;
    filter: saturate(0.45);
  }
  .download-groups {
    container: downloads / inline-size;
    margin: 0 calc(-1 * var(--space-4) - var(--safe-right)) 0
      calc(-1 * var(--space-4) - var(--safe-left));
    background: var(--color-surface);
    border: solid var(--color-border);
    border-width: 1px 0;
  }
  .list-more {
    display: flex;
    justify-content: center;
    margin-top: var(--space-4);
  }
  @media (min-width: 640px) {
    .download-groups {
      margin: 0;
      border-width: 1px;
      border-radius: var(--radius-lg);
    }
  }
</style>
