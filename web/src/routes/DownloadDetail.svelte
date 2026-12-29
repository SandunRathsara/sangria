<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import Button from '../components/Button.svelte';
  import CopyRow from '../components/CopyRow.svelte';
  import DetailRows, { type DetailRowItem } from '../components/DetailRows.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import FileList from '../components/FileList.svelte';
  import Icon from '../components/Icon.svelte';
  import Notice from '../components/Notice.svelte';
  import ProgressBar from '../components/ProgressBar.svelte';
  import RemoveDownloadDialog from '../components/RemoveDownloadDialog.svelte';
  import StatusLabel from '../components/StatusLabel.svelte';
  import {
    ApiError,
    getDownloadDetail,
    pauseDownload,
    retryDownload,
    resumeDownload,
  } from '../lib/api/client';
  import type {
    Download,
    DownloadDetail as DownloadDetailData,
    DownloadKind,
    DownloadStatus,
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

  type BarState =
    'queued' | 'preparing' | 'downloading' | 'unknown' | 'paused' | 'completed' | 'failed';

  interface HeroView {
    mode: 'phrase' | 'percent';
    percentText: string;
    bytesText: string;
    barState: BarState;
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
  const actionsDisabled = $derived(disabled || busyAction !== null);

  function errorKey(code: string): StringKey {
    const candidate = `dlError.${code}`;
    return candidate in STRINGS ? (candidate as StringKey) : 'dlError.unknown';
  }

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
  const tileTone = $derived(
    dl && (dl.status === 'downloading' || dl.status === 'preparing') ? 'accent' : undefined,
  );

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

    const percent = formatPercent(completed, total, status, true);
    const percentText = percent.endsWith('%') ? percent.slice(0, -1) : percent;
    const bytesText = totalKnown
      ? t('progress.bytes', {
          done: formatBytes(completed),
          total: formatBytes(total),
        })
      : t('progress.bytesUnknown', { done: formatBytes(completed) });
    const wholePercent = formatPercent(completed, total, status);
    let barState: BarState = 'downloading';
    if (status === 'failed') barState = 'failed';
    else if (status === 'paused') barState = 'paused';
    else if (status === 'queued') barState = 'queued';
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
        dl.speed_bps === 0
          ? t('progress.stalled')
          : dl.eta_seconds === null
            ? t('progress.etaUnknown')
            : formatDuration(dl.eta_seconds);
      const items: FigureItem[] = [
        { label: t('detail.speed'), value: formatSpeed(dl.speed_bps) },
        { label: t('detail.timeLeft'), value: timeLeft },
      ];
      if (dl.kind === 'magnet') {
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

  const failure = $derived.by(() => {
    if (!dl || dl.status !== 'failed') return null;
    const code = dl.error?.code ?? 'unknown';
    const title = t(errorKey(code), { host: hostName ?? t('common.unknown') });
    const detailText = dl.error
      ? t('detail.errorCode', {
          code: dl.error.aria2_code ?? dl.error.code,
          message: dl.error.message,
        })
      : undefined;
    return { title, detail: detailText };
  });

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
    items.push({ label: t('detail.type'), value: t(KIND_META[dl.kind].labelKey) });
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
      <span class="tile" data-tone={tileTone} role="img" aria-label={kindLabel}>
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
          <p class="detail__percent">{hero.percentText}<small>%</small></p>
        {/if}
        <p class="detail__bytes">{hero.bytesText}</p>
      </div>
      <ProgressBar
        state={hero.barState}
        value={hero.barValue}
        size="lg"
        label={hero.progressLabel}
        valueText={hero.barValueText}
      />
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

    {#if failure}
      <div class="detail__section">
        <Notice tone="danger" title={failure.title} detail={failure.detail} />
      </div>
    {/if}

    <div class={`detail__actions${dl.status === 'completed' ? ' detail__actions--single' : ''}`}>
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
          variant="primary"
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
  .detail__name {
    font-size: var(--text-lg);
    line-height: var(--leading-lg);
    font-weight: var(--weight-semibold);
    overflow-wrap: anywhere;
  }
  .detail__status {
    margin-top: var(--space-1);
    font-size: var(--text-sm);
  }
  .detail__hero {
    margin-top: var(--space-5);
  }
  .detail__hero-line {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
    margin-bottom: var(--space-3);
    font-variant-numeric: tabular-nums;
  }
  .detail__percent {
    font-size: var(--text-display);
    line-height: var(--leading-display);
    font-weight: var(--weight-bold);
    letter-spacing: -0.03em;
  }
  .detail__percent small {
    font-size: var(--text-xl);
    font-weight: var(--weight-semibold);
    letter-spacing: 0;
    color: var(--color-text-2);
    margin-left: 0.1em;
  }
  .detail__hero-phrase {
    font-size: var(--text-lg);
    line-height: var(--leading-lg);
    font-weight: var(--weight-semibold);
    letter-spacing: 0;
  }
  .detail__bytes {
    color: var(--color-text-2);
    font-size: var(--text-sm);
    text-align: right;
  }
  .figures {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(5rem, 1fr));
    gap: var(--space-3);
    margin-top: var(--space-5);
  }
  .figures__label {
    font-size: var(--text-xs);
    line-height: var(--leading-xs);
    color: var(--color-text-3);
  }
  .figures__value {
    white-space: nowrap;
    font-weight: var(--weight-semibold);
    font-variant-numeric: tabular-nums;
  }
  .detail__actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-2);
    margin-top: var(--space-5);
  }
  .detail__actions--single {
    grid-template-columns: 1fr;
  }
  .detail__section {
    margin-top: var(--space-5);
    padding-top: var(--space-5);
    border-top: 1px solid var(--color-border);
  }
  .detail__section-title {
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-semibold);
    margin-bottom: var(--space-2);
    color: var(--color-text);
  }
  :global(.copy-row + .detail__section-title) {
    margin-top: var(--space-4);
  }
</style>
