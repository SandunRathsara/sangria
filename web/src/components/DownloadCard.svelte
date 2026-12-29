<script lang="ts">
  import type { Download, DownloadKind, DownloadStatus } from '../lib/api/types';
  import {
    formatBytes,
    formatFinishTime,
    formatPercent,
    formatSpeed,
    formatTimeLeft,
  } from '../lib/format';
  import { STRINGS, t, type StringKey } from '../lib/strings';
  import Icon from './Icon.svelte';
  import ProgressBar from './ProgressBar.svelte';
  import StatusLabel from './StatusLabel.svelte';

  type CardAction = 'pause' | 'resume' | 'retry' | 'remove';
  type BusyAction = 'pause' | 'resume' | 'retry';

  interface ActionView {
    kind: CardAction;
    icon: string;
    label: string;
    busy: boolean;
  }

  interface Props {
    download: Download;
    selected?: boolean;
    disabled?: boolean;
    justChanged?: boolean;
    instant?: boolean;
    busyAction?: BusyAction | null;
    hostName?: string;
    href?: string;
    onOpen?: (id: number) => void;
    onPause?: (id: number) => void;
    onResume?: (id: number) => void;
    onRetry?: (id: number) => void;
    onRemove?: (id: number) => void;
  }

  const KIND_META: Record<DownloadKind, { icon: string; labelKey: StringKey }> = {
    http: { icon: 'http', labelKey: 'kind.http' },
    ftp: { icon: 'ftp', labelKey: 'kind.ftp' },
    magnet: { icon: 'magnet', labelKey: 'kind.magnet' },
  };

  let {
    download,
    selected = false,
    disabled = false,
    justChanged = false,
    instant = false,
    busyAction = null,
    hostName,
    href,
    onOpen,
    onPause,
    onResume,
    onRetry,
    onRemove,
  }: Props = $props();

  let trackedId: number | null = null;
  let trackedStatus: DownloadStatus | null = null;
  let trackedHighWater = 0;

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

  const kindMeta = $derived(KIND_META[download.kind] ?? KIND_META.http);
  const kindLabel = $derived(t(kindMeta.labelKey));
  const tileTone = $derived(
    download.status === 'downloading' || download.status === 'preparing' ? 'accent' : undefined,
  );
  const linkHref = $derived(href ?? `/downloads/${download.id}`);
  const progressLabel = $derived(t('progress.label', { name: download.name }));

  const view = $derived.by(() => {
    const status = download.status;
    const totalBytes = download.total_bytes;
    const completed = Number.isFinite(download.completed_bytes) ? download.completed_bytes : 0;
    const knownSize = totalBytes !== null && Number.isFinite(totalBytes) && totalBytes > 0;
    const rawPercent = rawPercentOf(download);

    let displayPercent = rawPercent;
    if (status === 'downloading') {
      if (trackedId !== download.id || trackedStatus !== 'downloading') {
        trackedId = download.id;
        trackedStatus = status;
        trackedHighWater = rawPercent;
      } else {
        trackedHighWater = Math.max(trackedHighWater, rawPercent);
      }
      displayPercent = trackedHighWater;
    } else {
      trackedId = download.id;
      trackedStatus = status;
      trackedHighWater = rawPercent;
    }

    const queuedHasProgress =
      completed > 0 && totalBytes !== null && Number.isFinite(totalBytes) && totalBytes > 0;
    const percentText =
      status === 'downloading' && knownSize
        ? t('unit.percent', {
            value: Math.min(99, Math.max(0, Math.floor(displayPercent))),
          })
        : formatPercent(completed, totalBytes, status);
    const bytesKnownText = knownSize
      ? t('progress.bytes', { done: formatBytes(completed), total: formatBytes(totalBytes) })
      : '';
    const bytesUnknownText = t('progress.bytesUnknown', { done: formatBytes(completed) });
    const pausedBytesText =
      totalBytes !== null && Number.isFinite(totalBytes)
        ? t('progress.bytes', { done: formatBytes(completed), total: formatBytes(totalBytes) })
        : bytesUnknownText;
    const failedBytesText = knownSize ? bytesKnownText : bytesUnknownText;
    const fullSize = totalBytes !== null && Number.isFinite(totalBytes) ? totalBytes : completed;
    const completedBytesText = t('progress.bytes', {
      done: formatBytes(fullSize),
      total: formatBytes(fullSize),
    });

    const etaText =
      download.speed_bps === 0
        ? t('progress.stalled')
        : download.eta_seconds === null
          ? t('progress.etaUnknown')
          : formatTimeLeft(download.eta_seconds);

    const barValue = status === 'downloading' && knownSize ? displayPercent : rawPercent;

    let valueText: string;
    switch (status) {
      case 'preparing':
        valueText = t('progress.preparing');
        break;
      case 'downloading':
        valueText = knownSize ? `${percentText}, ${bytesKnownText}` : bytesUnknownText;
        break;
      case 'paused':
        valueText = t('progress.pausedAt', { percent: percentText });
        break;
      case 'completed':
        valueText = `${percentText}, ${completedBytesText}`;
        break;
      case 'failed':
        valueText = `${percentText}, ${failedBytesText}`;
        break;
      case 'queued':
        if (totalBytes !== null && Number.isFinite(totalBytes) && totalBytes > 0) {
          valueText = `${percentText}, ${t('progress.bytes', {
            done: formatBytes(completed),
            total: formatBytes(totalBytes),
          })}`;
        } else {
          valueText = t('progress.queued');
        }
        break;
    }

    const showProgress =
      status === 'completed' ? justChanged : status === 'failed' ? completed > 0 : true;

    const name = download.name;
    const remove: ActionView = {
      kind: 'remove',
      icon: 'trash',
      label: t('action.removeNamed', { name }),
      busy: false,
    };
    let actions: ActionView[];
    switch (status) {
      case 'paused':
        actions = [
          {
            kind: 'resume',
            icon: 'play',
            label: t('action.resumeNamed', { name }),
            busy: busyAction === 'resume',
          },
          remove,
        ];
        break;
      case 'completed':
        actions = [remove];
        break;
      case 'failed':
        actions = [
          {
            kind: 'retry',
            icon: 'retry',
            label: t('action.retryNamed', { name }),
            busy: busyAction === 'retry',
          },
          remove,
        ];
        break;
      default:
        actions = [
          {
            kind: 'pause',
            icon: 'pause',
            label: t('action.pauseNamed', { name }),
            busy: busyAction === 'pause',
          },
          remove,
        ];
        break;
    }

    const reason = download.error
      ? t(errorKey(download.error.code), { host: hostName ?? t('common.unknown') })
      : null;

    return {
      knownSize,
      queuedHasProgress,
      percentText,
      bytesKnownText,
      bytesUnknownText,
      pausedBytesText,
      failedBytesText,
      completedBytesText,
      etaText,
      barValue,
      valueText,
      showProgress,
      actions,
      reason,
    };
  });

  function handleLinkClick(event: MouseEvent) {
    if (!onOpen) return;
    if (event.defaultPrevented) return;
    if (event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onOpen(download.id);
  }

  function handleAction(kind: CardAction) {
    if (disabled) return;
    if (kind !== 'remove' && busyAction === kind) return;
    switch (kind) {
      case 'pause':
        onPause?.(download.id);
        break;
      case 'resume':
        onResume?.(download.id);
        break;
      case 'retry':
        onRetry?.(download.id);
        break;
      case 'remove':
        onRemove?.(download.id);
        break;
    }
  }
</script>

<li
  class="download-card"
  data-status={download.status}
  data-selected={selected ? 'true' : undefined}
>
  <span class="tile" data-tone={tileTone} role="img" aria-label={kindLabel}>
    <Icon name={kindMeta.icon} />
  </span>
  <div class="download-card__main">
    <a
      class="download-card__link"
      href={linkHref}
      aria-current={selected ? 'true' : undefined}
      onclick={handleLinkClick}
    >
      <span class="download-card__name">{download.name}</span>
    </a>
    <div class="download-card__meta dot-line">
      <StatusLabel status={download.status} {justChanged} />
      {#if download.status === 'completed'}
        {#if download.total_bytes !== null || download.completed_bytes > 0}
          <span class="num">{formatBytes(download.total_bytes ?? download.completed_bytes)}</span>
        {/if}
        <span>{download.location_name}</span>
        {#if download.finished_at_ms !== null}
          <time class="num">{formatFinishTime(download.finished_at_ms)}</time>
        {/if}
      {:else if download.status === 'failed'}
        <span>{download.location_name}</span>
        {#if download.finished_at_ms !== null}
          <time class="num">{formatFinishTime(download.finished_at_ms)}</time>
        {/if}
      {:else}
        <span>{download.location_name}</span>
      {/if}
    </div>
    {#if download.status === 'failed' && view.reason !== null}
      <p class="download-card__reason">{view.reason}</p>
    {/if}
  </div>
  <div class="download-card__actions">
    {#each view.actions as action (action.kind)}
      <button
        class="icon-button"
        type="button"
        aria-label={action.label}
        aria-busy={action.busy ? 'true' : undefined}
        {disabled}
        onclick={() => handleAction(action.kind)}
      >
        <Icon name={action.busy ? 'spinner' : action.icon} spin={action.busy} />
      </button>
    {/each}
  </div>
  {#if view.showProgress}
    <div class="download-card__progress">
      {#if download.status === 'queued'}
        <ProgressBar
          state="queued"
          value={view.barValue}
          size="md"
          label={progressLabel}
          valueText={view.valueText}
          {justChanged}
          {instant}
        />
        <div class="download-card__figures">
          {#if view.queuedHasProgress}
            <span class="download-card__percent">{view.percentText}</span>
            <span class="download-card__bytes">{view.bytesKnownText}</span>
          {:else}
            <span class="download-card__bytes">{t('progress.queued')}</span>
            {#if download.total_bytes !== null}
              <span class="download-card__eta">{formatBytes(download.total_bytes)}</span>
            {/if}
          {/if}
        </div>
      {:else if download.status === 'preparing'}
        <ProgressBar
          state="preparing"
          value={null}
          size="md"
          label={progressLabel}
          valueText={view.valueText}
          {justChanged}
          {instant}
        />
        <div class="download-card__figures">
          <span class="download-card__bytes">{t('progress.preparing')}</span>
          <span class="download-card__eta">
            {t('progress.preparingPeers', { count: download.connections })}
          </span>
        </div>
      {:else if download.status === 'downloading' && view.knownSize}
        <ProgressBar
          state="downloading"
          value={view.barValue}
          size="md"
          label={progressLabel}
          valueText={view.valueText}
          {justChanged}
          {instant}
        />
        <div class="download-card__figures">
          <span class="download-card__percent">{view.percentText}</span>
          <span class="download-card__bytes">{view.bytesKnownText}</span>
          <span class="download-card__speed">{formatSpeed(download.speed_bps)}</span>
          <span class="download-card__eta">{view.etaText}</span>
        </div>
      {:else if download.status === 'downloading'}
        <ProgressBar
          state="unknown"
          value={null}
          size="md"
          label={progressLabel}
          valueText={view.valueText}
          {justChanged}
          {instant}
        />
        <div class="download-card__figures">
          <span class="download-card__bytes">{view.bytesUnknownText}</span>
          <span class="download-card__speed">{formatSpeed(download.speed_bps)}</span>
          <span class="download-card__eta">{t('size.unknown')}</span>
        </div>
      {:else if download.status === 'paused'}
        <ProgressBar
          state="paused"
          value={view.barValue}
          size="md"
          label={progressLabel}
          valueText={view.valueText}
          {justChanged}
          {instant}
        />
        <div class="download-card__figures">
          <span class="download-card__percent">{view.percentText}</span>
          <span class="download-card__bytes">{view.pausedBytesText}</span>
        </div>
      {:else if download.status === 'completed'}
        <ProgressBar
          state="completed"
          value={100}
          size="md"
          label={progressLabel}
          valueText={view.valueText}
          {justChanged}
          {instant}
        />
        <div class="download-card__figures">
          <span class="download-card__percent">{view.percentText}</span>
          <span class="download-card__bytes">{view.completedBytesText}</span>
        </div>
      {:else if download.status === 'failed'}
        <ProgressBar
          state="failed"
          value={view.barValue}
          size="md"
          label={progressLabel}
          valueText={view.valueText}
          {justChanged}
          {instant}
        />
        <div class="download-card__figures">
          <span class="download-card__percent">{view.percentText}</span>
          <span class="download-card__bytes">{view.failedBytesText}</span>
        </div>
      {/if}
    </div>
  {/if}
</li>

<style>
  .download-card {
    position: relative;
    display: grid;
    grid-template-columns: var(--size-tile) minmax(0, 1fr) auto;
    column-gap: var(--space-3);
    padding: var(--space-3) var(--space-1) var(--space-3) var(--space-3);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-1);
    transition:
      background-color var(--duration-fast) var(--ease-out),
      border-color var(--duration-fast) var(--ease-out);
    content-visibility: auto;
    contain-intrinsic-size: auto 5rem;
  }
  .download-card__main {
    min-width: 0;
    padding-top: 1px;
  }
  .download-card__name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
    font-size: var(--text-md);
    line-height: var(--leading-sm);
    font-weight: var(--weight-semibold);
  }
  .download-card__link::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }
  .download-card__link:focus-visible {
    outline: none;
  }
  .download-card__link:focus-visible::after {
    outline: 2px solid var(--color-focus);
    outline-offset: -3px;
    border-radius: var(--radius-lg);
  }
  .download-card__meta {
    margin-top: var(--space-1);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-text-2);
  }
  .download-card__reason {
    margin-top: var(--space-1);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-danger);
  }
  .download-card__actions {
    position: relative;
    z-index: var(--z-card-action);
    display: flex;
    margin: calc(-1 * var(--space-1)) 0 0 calc(-1 * var(--space-3));
  }
  .download-card__progress {
    grid-column: 1 / -1;
    padding: var(--space-3) var(--space-2) 0 0;
  }
  .download-card__figures {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: baseline;
    gap: 0 var(--space-3);
    margin-top: var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-text-2);
    font-variant-numeric: tabular-nums;
  }
  .download-card__percent {
    font-size: var(--text-lg);
    line-height: var(--leading-lg);
    font-weight: var(--weight-bold);
    color: var(--color-text);
    min-width: 4ch;
  }
  .download-card__speed {
    color: var(--color-text);
    font-weight: var(--weight-semibold);
    text-align: right;
    min-width: 10ch;
  }
  .download-card__eta {
    text-align: right;
  }
  .download-card__bytes {
    min-width: 0;
  }
  @media (max-width: 639.98px) {
    .download-card__figures {
      grid-template-columns: 1fr auto;
    }
    .download-card__percent {
      grid-area: 1 / 1;
    }
    .download-card__speed {
      grid-area: 1 / 2;
      align-self: center;
    }
    .download-card__bytes {
      grid-area: 2 / 1;
    }
    .download-card__eta {
      grid-area: 2 / 2;
    }
  }
  @media (min-width: 640px) {
    .download-card {
      padding-left: var(--space-4);
      padding-right: var(--space-2);
    }
    .download-card__figures {
      display: flex;
    }
    .download-card__bytes {
      flex: 1;
    }
    .download-card__speed + .download-card__eta {
      min-width: 15ch;
    }
  }
  @media (max-width: 359.98px) {
    .download-card {
      column-gap: var(--space-2);
      --size-tile: 2rem;
    }
  }
  @media (hover: hover) {
    .download-card:hover {
      background: var(--color-surface-2);
    }
  }
  .download-card[data-selected='true'] {
    border-color: var(--color-accent-text);
    background: var(--color-surface-2);
  }
</style>
