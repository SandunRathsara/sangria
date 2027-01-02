<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import Button from '../components/Button.svelte';
  import CopyRow from '../components/CopyRow.svelte';
  import DetailRows, { type DetailRowItem } from '../components/DetailRows.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import FileList from '../components/FileList.svelte';
  import Icon from '../components/Icon.svelte';
  import IconButton from '../components/IconButton.svelte';
  import Menu, { type MenuItem } from '../components/Menu.svelte';
  import Notice from '../components/Notice.svelte';
  import ProgressBar from '../components/ProgressBar.svelte';
  import RemoveDownloadDialog from '../components/RemoveDownloadDialog.svelte';
  import StatusLabel from '../components/StatusLabel.svelte';
  import {
    ApiError,
    getDownloadDetail,
    pauseDownload,
    reorderQueue,
    retryDownload,
    resumeDownload,
  } from '../lib/api/client';
  import type {
    Download,
    DownloadDetail as DownloadDetailData,
    DownloadKind,
    DownloadStatus,
    QueueAction,
  } from '../lib/api/types';
  import {
    formatBytes,
    formatDetailDateTime,
    formatDuration,
    formatPercent,
    formatSpeed,
  } from '../lib/format';
  import { router } from '../lib/router.svelte';
  import { STRINGS, t, type StringKey } from '../lib/strings';
  import { downloadsStore } from '../lib/stores/downloads.svelte';
  import { toastsStore } from '../lib/stores/toasts.svelte';

  type BarState = 'preparing' | 'downloading' | 'unknown' | 'paused' | 'completed' | 'failed';

  interface HeroView {
    mode: 'phrase' | 'percent';
    percentText: string;
    bytesText: string;
    barState: BarState | null;
    barValue: number | null;
    barValueText: string;
    progressLabel: string;
  }

  interface FigureItem {
    label: string;
    value: string;
  }

  interface Props {
    downloadId: number;
    isPanel?: boolean;
    disabled?: boolean;
    hostName?: string;
    onClose?: () => void;
    onRequestRemove?: (download: Download) => void;
    onRemoved?: (id: number, deletedFiles: boolean) => void;
  }

  const KIND_META: Record<DownloadKind, { icon: string; labelKey: StringKey }> = {
    http: { icon: 'http', labelKey: 'kind.http' },
    ftp: { icon: 'ftp', labelKey: 'kind.ftp' },
    magnet: { icon: 'magnet', labelKey: 'kind.magnet' },
    torrent: { icon: 'magnet', labelKey: 'kind.torrent' },
  };

  let {
    downloadId,
    isPanel = false,
    disabled = false,
    hostName,
    onClose,
    onRequestRemove,
    onRemoved,
  }: Props = $props();

  let detail = $state<DownloadDetailData | null>(null);
  let notFound = $state(false);
  let seenLiveId = $state<number | null>(null);
  let busyAction = $state<'pause' | 'resume' | 'retry' | null>(null);
  let queueBusy = $state<QueueAction | null>(null);
  let queueMenuOpen = $state(false);
  let removeOpen = $state(false);
  let headingEl = $state<HTMLHeadingElement | undefined>();

  let alive = true;
  let requestToken = 0;
  let lastTrackedId = -1;
  let lastStatus: DownloadStatus | null = null;
  let focusedId = -1;

  const live = $derived(downloadsStore.items.find((item) => item.id === downloadId) ?? null);
  const currentDetail = $derived(detail && detail.id === downloadId ? detail : null);
  const dl = $derived(live ?? currentDetail);
  const gone = $derived(notFound || (seenLiveId === downloadId && live === null));
  const actionsDisabled = $derived(disabled || busyAction !== null || queueBusy !== null);

  function errorKey(code: string): StringKey {
    const candidate = `dlError.${code}`;
    return candidate in STRINGS ? (candidate as StringKey) : 'dlError.unknown';
  }

  function hintKey(code: string): StringKey {
    const candidate = `dlHint.${code}`;
    return candidate in STRINGS ? (candidate as StringKey) : 'dlHint.unknown';
  }

  function compareQueued(a: Download, b: Download): number {
    const aPos = a.queue_position;
    const bPos = b.queue_position;
    if (aPos != null && bPos != null && aPos !== bPos) return aPos - bPos;
    if (aPos != null && bPos == null) return -1;
    if (aPos == null && bPos != null) return 1;
    if (a.added_at_ms !== b.added_at_ms) return a.added_at_ms - b.added_at_ms;
    return a.id - b.id;
  }

  const queuedItems = $derived(
    downloadsStore.items.filter((item) => item.status === 'queued').sort(compareQueued),
  );
  const queueIndex = $derived.by(() => {
    if (!dl || dl.status !== 'queued') return 0;
    const index = queuedItems.findIndex((item) => item.id === dl.id);
    if (index >= 0) return index;
    return typeof dl.queue_position === 'number' ? dl.queue_position : 0;
  });
  const queueCount = $derived.by(() => {
    if (!dl || dl.status !== 'queued') return 1;
    const position = typeof dl.queue_position === 'number' ? dl.queue_position : 0;
    return Math.max(queuedItems.length, position + 1, 1);
  });

  function rawPercentOf(item: Download): number {
    const total = item.total_bytes;
    const done = item.completed_bytes;
    if (total === null || !Number.isFinite(total) || total <= 0) return 0;
    if (!Number.isFinite(done) || done <= 0) return 0;
    return Math.min(100, Math.max(0, (done * 100) / total));
  }

  async function fetchDetail(id: number): Promise<void> {
    const token = ++requestToken;
    try {
      const result = await getDownloadDetail(id);
      if (!alive || token !== requestToken || id !== downloadId) return;
      detail = result;
      notFound = false;
    } catch (error) {
      if (!alive || token !== requestToken || id !== downloadId) return;
      const status =
        error instanceof ApiError ? error.status : (error as { status?: number } | null)?.status;
      if (status === 404) {
        detail = null;
        notFound = true;
      }
    }
  }

  $effect(() => {
    if (live && live.id === downloadId) {
      seenLiveId = downloadId;
    }
  });

  $effect(() => {
    const id = downloadId;
    toastsStore.setActiveDetailId(id);
    return () => {
      toastsStore.setActiveDetailId(null);
    };
  });

  $effect(() => {
    const id = downloadId;
    const status = live?.status ?? null;
    if (id !== lastTrackedId) {
      lastTrackedId = id;
      lastStatus = status;
      detail = null;
      notFound = false;
      void fetchDetail(id);
      return;
    }
    if (status !== null && status !== lastStatus) {
      lastStatus = status;
      void fetchDetail(id);
    }
  });

  $effect(() => {
    const id = downloadId;
    if (!dl || id === focusedId) return;
    focusedId = id;
    void tick().then(() => {
      if (alive && downloadId === id) headingEl?.focus();
    });
  });

  $effect(() => {
    const id = downloadId;
    const status = live?.status ?? null;
    if (status !== 'downloading' || typeof document === 'undefined') return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const hidden = () => document.visibilityState === 'hidden';

    const schedule = () => {
      if (cancelled || hidden() || timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        if (cancelled) return;
        if (!hidden()) void fetchDetail(id);
        schedule();
      }, 2000);
    };

    const onVisibility = () => {
      if (cancelled) return;
      if (hidden()) {
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
      } else {
        schedule();
      }
    };

    schedule();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      if (timer !== null) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  });

  $effect(() => {
    if (!isPanel || typeof document === 'undefined') return;
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (removeOpen) return;
      if (document.querySelector('.dialog-layer')) return;
      event.preventDefault();
      onClose?.();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  });

  onDestroy(() => {
    alive = false;
    requestToken += 1;
    toastsStore.setActiveDetailId(null);
  });

  const kindMeta = $derived(dl ? (KIND_META[dl.kind] ?? KIND_META.http) : KIND_META.http);
  const kindLabel = $derived(t(kindMeta.labelKey));

  const hero = $derived.by<HeroView | null>(() => {
    if (!dl) return null;
    const status = dl.status;
    const total = dl.total_bytes;
    const totalKnown = total !== null && Number.isFinite(total) && total > 0;
    const completed = Number.isFinite(dl.completed_bytes) ? dl.completed_bytes : 0;
    const progressLabel = t('progress.label', { name: dl.name });

    if (status === 'preparing') {
      const text = t('progress.preparing');
      return {
        mode: 'phrase',
        percentText: text,
        bytesText: t('size.unknown'),
        barState: 'preparing',
        barValue: null,
        barValueText: text,
        progressLabel,
      };
    }

    if (status === 'downloading' && !totalKnown) {
      const text = t('progress.bytesUnknown', { done: formatBytes(completed) });
      return {
        mode: 'phrase',
        percentText: text,
        bytesText: t('size.unknown'),
        barState: 'unknown',
        barValue: null,
        barValueText: text,
        progressLabel,
      };
    }

    if (status === 'completed') {
      const full = total !== null && Number.isFinite(total) && total > 0 ? total : completed;
      const valueText = `${t('unit.percent', { value: '100' })}, ${t('progress.bytes', {
        done: formatBytes(full),
        total: formatBytes(full),
      })}`;
      return {
        mode: 'percent',
        percentText: '100',
        bytesText: formatBytes(full),
        barState: 'completed',
        barValue: 100,
        barValueText: valueText,
        progressLabel,
      };
    }

    if (status === 'queued' && completed === 0) {
      return {
        mode: 'phrase',
        percentText: t('progress.queued'),
        bytesText: totalKnown ? formatBytes(total) : t('size.unknown'),
        barState: null,
        barValue: null,
        barValueText: '',
        progressLabel,
      };
    }

    const percent = formatPercent(completed, total, status, true);
    const percentText = percent.endsWith('%') ? percent.slice(0, -1) : percent;
    const bytesText = totalKnown
      ? t('progress.bytes', {
          done: formatBytes(completed),
          total: formatBytes(total),
        })
      : t('progress.bytesUnknown', { done: formatBytes(completed) });
    const wholePercent = formatPercent(completed, total, status);
    let barState: BarState | null = 'downloading';
    if (status === 'failed') barState = 'failed';
    else if (status === 'paused') barState = 'paused';
    else if (status === 'queued') barState = null;
    return {
      mode: 'percent',
      percentText,
      bytesText,
      barState,
      barValue: rawPercentOf(dl),
      barValueText: `${wholePercent}, ${bytesText}`,
      progressLabel,
    };
  });

  const figures = $derived.by<FigureItem[]>(() => {
    if (!dl) return [];
    if (dl.status === 'downloading') {
      const timeLeft =
        dl.stalled === true
          ? t('progress.stalled')
          : dl.speed_bps === 0
            ? t('progress.connecting')
            : dl.eta_seconds === null
              ? t('progress.etaUnknown')
              : formatDuration(dl.eta_seconds);
      const items: FigureItem[] = [
        { label: t('detail.speed'), value: formatSpeed(dl.speed_bps) },
        { label: t('detail.timeLeft'), value: timeLeft },
      ];
      if (dl.kind === 'magnet' || dl.kind === 'torrent') {
        items.push({ label: t('detail.peers'), value: String(dl.connections) });
        items.push({ label: t('detail.seeders'), value: String(dl.seeders ?? 0) });
      } else {
        items.push({ label: t('detail.connections'), value: String(dl.connections) });
      }
      return items;
    }
    if (dl.status === 'preparing') {
      return [{ label: t('detail.peers'), value: String(dl.connections) }];
    }
    return [];
  });

  const stalledInfo = $derived.by(() => {
    if (!dl || dl.stalled !== true) return null;
    const noPeers = (dl.kind === 'magnet' || dl.kind === 'torrent') && dl.connections === 0;
    return { detail: t(noPeers ? 'progress.stalledNoPeers' : 'progress.stalledHint') };
  });

  const failure = $derived.by(() => {
    if (!dl || dl.status !== 'failed') return null;
    const code = dl.error?.code ?? 'unknown';
    const host = hostName ?? t('common.unknown');
    const title = t(errorKey(code), { host });
    const detailText = dl.error
      ? t('detail.errorCode', {
          code: dl.error.aria2_code ?? dl.error.code,
          message: dl.error.message,
        })
      : undefined;
    const hint = t(hintKey(dl.error?.code ?? 'unknown'), { host });
    return { title, detail: detailText, hint };
  });

  const queueMenuItems = $derived.by<MenuItem[]>(() => [
    {
      kind: 'item',
      id: 'top',
      label: t('action.moveTop'),
      icon: 'up-level',
      disabled: actionsDisabled || queueIndex <= 0,
      onselect: () => {
        void runQueueAction('top');
      },
    },
    {
      kind: 'item',
      id: 'up',
      label: t('action.moveUp'),
      icon: 'up',
      disabled: actionsDisabled || queueIndex <= 0,
      onselect: () => {
        void runQueueAction('up');
      },
    },
    {
      kind: 'item',
      id: 'down',
      label: t('action.moveDown'),
      icon: 'down',
      disabled: actionsDisabled || queueIndex >= queueCount - 1,
      onselect: () => {
        void runQueueAction('down');
      },
    },
  ]);

  const historyItems = $derived.by<DetailRowItem[]>(() => {
    if (!dl) return [];
    const items: DetailRowItem[] = [
      { label: t('detail.added'), value: formatDetailDateTime(dl.added_at_ms) },
      {
        label: t('detail.started'),
        value:
          dl.started_at_ms !== null ? formatDetailDateTime(dl.started_at_ms) : t('detail.notYet'),
      },
      {
        label: t('detail.finished'),
        value:
          dl.finished_at_ms !== null ? formatDetailDateTime(dl.finished_at_ms) : t('detail.notYet'),
      },
    ];
    const average = currentDetail?.average_speed_bps ?? 0;
    if (Number.isFinite(average) && average > 0) {
      items.push({ label: t('detail.averageSpeed'), value: formatSpeed(average) });
    }
    items.push({ label: t('detail.type'), value: kindLabel });
    items.push({ label: t('detail.location'), value: dl.location_name });
    return items;
  });

  async function runAction(action: 'pause' | 'resume' | 'retry', item: Download) {
    if (disabled || busyAction !== null) return;
    busyAction = action;
    try {
      let updated: Download;
      if (action === 'pause') updated = await pauseDownload(item.id);
      else if (action === 'resume') updated = await resumeDownload(item.id);
      else updated = await retryDownload(item.id);
      if (!alive) return;
      downloadsStore.upsert(updated);
    } catch {
      if (!alive) return;
      toastsStore.push({ tone: 'danger', title: t('toast.actionFailed') });
    } finally {
      if (alive) busyAction = null;
    }
  }

  async function runQueueAction(action: QueueAction) {
    if (disabled || busyAction !== null || queueBusy !== null || !dl) return;
    const id = dl.id;
    queueBusy = action;
    try {
      const updated = await reorderQueue(id, action);
      if (!alive) return;
      downloadsStore.upsert(updated);
    } catch (error) {
      if (!alive) return;
      if (!(error instanceof ApiError && error.code === 'bad_status')) {
        toastsStore.push({ tone: 'danger', title: t('toast.actionFailed') });
      }
    } finally {
      if (alive) queueBusy = null;
    }
  }

  function handleRemove(item: Download) {
    if (disabled || busyAction !== null) return;
    if (onRequestRemove) {
      onRequestRemove(item);
      return;
    }
    removeOpen = true;
  }

  function handleRemoved(id: number, deletedFiles: boolean) {
    removeOpen = false;
    onRemoved?.(id, deletedFiles);
  }

  function handleGoneAction() {
    if (onClose) onClose();
    else router.navigate('/');
  }
</script>

{#if gone}
  <EmptyState
    icon="missing"
    title={t('detail.goneTitle')}
    body={t('detail.goneBody')}
    actionLabel={t('detail.goneAction')}
    onaction={handleGoneAction}
  />
{:else if dl && hero}
  <article class="detail" data-status={dl.status}>
    <div class="detail__head">
      <span class="glyph" role="img" aria-label={kindLabel}>
        <Icon name={kindMeta.icon} />
      </span>
      <div>
        <h2 class="detail__name" tabindex="-1" bind:this={headingEl}>{dl.name}</h2>
        <p class="detail__status"><StatusLabel status={dl.status} /></p>
      </div>
    </div>

    <div class="detail__hero">
      <div class="detail__hero-line">
        {#if hero.mode === 'phrase'}
          <p class="detail__percent detail__hero-phrase">{hero.percentText}</p>
        {:else}
          <p class="detail__percent">{hero.percentText}%</p>
        {/if}
        <p class="detail__bytes">{hero.bytesText}</p>
      </div>
      {#if hero.barState !== null}
        <ProgressBar
          state={hero.barState}
          value={hero.barValue}
          size="lg"
          label={hero.progressLabel}
          valueText={hero.barValueText}
        />
      {/if}
    </div>

    {#if figures.length > 0}
      <dl class="figures">
        {#each figures as figure (figure.label)}
          <div>
            <dt class="figures__label">{figure.label}</dt>
            <dd class="figures__value">{figure.value}</dd>
          </div>
        {/each}
      </dl>
    {/if}

    {#if stalledInfo}
      <div class="detail__section">
        <Notice tone="info" title={t('progress.stalled')} detail={stalledInfo.detail} />
      </div>
    {/if}

    {#if failure}
      <div class="detail__section">
        <Notice tone="danger" title={failure.title} detail={failure.detail} />
        <div class="detail__next-step">
          <h3 class="detail__next-step-title">{t('detail.nextStep')}</h3>
          <p class="detail__next-step-body">{failure.hint}</p>
        </div>
      </div>
    {/if}

    <div class="detail__actions">
      {#if dl.status === 'completed'}
        <Button
          variant="danger-quiet"
          icon="trash"
          disabled={actionsDisabled}
          onclick={() => handleRemove(dl)}
        >
          {t('action.remove')}
        </Button>
      {:else if dl.status === 'paused'}
        <Button
          variant="secondary"
          icon="play"
          busy={busyAction === 'resume'}
          disabled={actionsDisabled}
          onclick={() => void runAction('resume', dl)}
        >
          {t('action.resume')}
        </Button>
        <Button
          variant="danger-quiet"
          icon="trash"
          disabled={actionsDisabled}
          onclick={() => handleRemove(dl)}
        >
          {t('action.remove')}
        </Button>
      {:else if dl.status === 'failed'}
        <Button
          variant="secondary"
          icon="retry"
          busy={busyAction === 'retry'}
          disabled={actionsDisabled}
          onclick={() => void runAction('retry', dl)}
        >
          {t('common.retry')}
        </Button>
        <Button
          variant="danger-quiet"
          icon="trash"
          disabled={actionsDisabled}
          onclick={() => handleRemove(dl)}
        >
          {t('action.remove')}
        </Button>
      {:else}
        {#if dl.stalled === true}
          <Button
            variant="secondary"
            icon="retry"
            busy={busyAction === 'retry'}
            disabled={actionsDisabled}
            onclick={() => void runAction('retry', dl)}
          >
            {t('common.retry')}
          </Button>
        {/if}
        <Button
          variant="secondary"
          icon="pause"
          busy={busyAction === 'pause'}
          disabled={actionsDisabled}
          onclick={() => void runAction('pause', dl)}
        >
          {t('action.pause')}
        </Button>
        <Button
          variant="danger-quiet"
          icon="trash"
          disabled={actionsDisabled}
          onclick={() => handleRemove(dl)}
        >
          {t('action.remove')}
        </Button>
      {/if}
      {#if dl.status === 'queued' && queueCount > 1}
        <div class="detail__queue-menu">
          <IconButton
            icon="more"
            label={`${t('common.more')}: ${dl.name}`}
            expanded={queueMenuOpen}
            haspopup="menu"
            {disabled}
            onclick={() => {
              if (busyAction !== null || queueBusy !== null) return;
              queueMenuOpen = !queueMenuOpen;
            }}
          />
          <Menu
            open={queueMenuOpen}
            items={queueMenuItems}
            label={t('common.more')}
            onclose={() => {
              queueMenuOpen = false;
            }}
          />
        </div>
      {/if}
    </div>

    {#if dl.file_count > 1}
      <section class="detail__section" aria-labelledby="detail-files">
        <h3 class="detail__section-title" id="detail-files">
          {t('detail.files')} ({dl.file_count})
        </h3>
        <FileList
          files={currentDetail?.files ?? []}
          downloadStatus={dl.status}
          totalCount={dl.file_count}
        />
      </section>
    {/if}

    <section class="detail__section">
      <h3 class="detail__section-title">{t('detail.link')}</h3>
      <CopyRow
        value={dl.source}
        copyLabel={t('detail.copyLink')}
        copiedToast={t('toast.linkCopied')}
      />
      <h3 class="detail__section-title">{t('detail.path')}</h3>
      <CopyRow
        value={dl.path ?? dl.dir}
        copyLabel={t('detail.copyPath')}
        copiedToast={t('toast.pathCopied')}
      />
    </section>

    <section class="detail__section" aria-labelledby="detail-history">
      <h3 class="detail__section-title" id="detail-history">{t('detail.history')}</h3>
      <DetailRows items={historyItems} />
    </section>
  </article>
{:else}
  <p class="page__intro">{t('common.loading')}</p>
{/if}

<RemoveDownloadDialog
  download={dl}
  open={removeOpen}
  {hostName}
  onClose={() => {
    removeOpen = false;
  }}
  onRemoved={handleRemoved}
/>

<style>
  .detail__head {
    display: flex;
    gap: var(--space-3);
    align-items: flex-start;
  }
  .detail__head > .glyph {
    margin-top: var(--space-1);
  }
  .detail__name {
    font-size: var(--text-lg);
    line-height: var(--leading-lg);
    font-weight: var(--weight-semibold);
    overflow-wrap: anywhere;
  }
  .detail__status {
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .detail__hero {
    margin-top: var(--space-4);
  }
  .detail__hero-line {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
    margin-bottom: var(--space-2);
    font-variant-numeric: tabular-nums;
  }
  .detail__percent {
    font-size: var(--text-xl);
    line-height: var(--leading-xl);
    font-weight: var(--weight-semibold);
  }
  .detail__hero-phrase {
    font-size: var(--text-md);
    line-height: var(--leading-md);
    font-weight: var(--weight-medium);
  }
  .detail__bytes {
    color: var(--color-text-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .figures {
    margin-top: var(--space-3);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .figures > div {
    display: grid;
    grid-template-columns: 7.5rem minmax(0, 1fr);
    gap: var(--space-4);
    padding: var(--space-1) 0;
  }
  .figures__label {
    color: var(--color-text-2);
  }
  .figures__value {
    font-variant-numeric: tabular-nums;
  }
  .detail__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-4);
  }
  .detail__queue-menu {
    position: relative;
    display: flex;
  }
  .detail__next-step {
    margin-top: var(--space-3);
  }
  .detail__next-step-title {
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-medium);
    color: var(--color-text);
  }
  .detail__next-step-body {
    margin-top: var(--space-1);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-text-2);
    overflow-wrap: anywhere;
  }
  .detail__section {
    margin-top: var(--space-4);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border);
  }
  .detail__section-title {
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-medium);
    color: var(--color-text-2);
  }
  :global(.copy-row + .detail__section-title) {
    margin-top: var(--space-2);
  }
</style>
