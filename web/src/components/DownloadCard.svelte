<script lang="ts">
  import type { Download, DownloadKind, DownloadStatus, QueueAction } from '../lib/api/types';
  import {
    formatBytes,
    formatFinishTime,
    formatPercent,
    formatSpeed,
    formatTimeLeft,
  } from '../lib/format';
  import { STRINGS, t, type StringKey } from '../lib/strings';
  import Icon from './Icon.svelte';
  import IconButton from './IconButton.svelte';
  import Menu, { type MenuItem } from './Menu.svelte';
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
    queueIndex?: number | null;
    queueCount?: number;
    onOpen?: (id: number) => void;
    onPause?: (id: number) => void;
    onResume?: (id: number) => void;
    onRetry?: (id: number) => void;
    onRemove?: (id: number) => void;
    onReorder?: (id: number, action: QueueAction) => void;
  }

  const KIND_META: Record<DownloadKind, { icon: string; labelKey: StringKey }> = {
    http: { icon: 'http', labelKey: 'kind.http' },
    ftp: { icon: 'ftp', labelKey: 'kind.ftp' },
    magnet: { icon: 'magnet', labelKey: 'kind.magnet' },
    torrent: { icon: 'magnet', labelKey: 'kind.torrent' },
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
    queueIndex = null,
    queueCount = 0,
    onOpen,
    onPause,
    onResume,
    onRetry,
    onRemove,
    onReorder,
  }: Props = $props();

  let trackedId: number | null = null;
  let trackedStatus: DownloadStatus | null = null;
  let trackedHighWater = 0;
  let queueMenuOpen = $state(false);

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
  const linkHref = $derived(href ?? `/downloads/${download.id}`);
  const progressLabel = $derived(t('progress.label', { name: download.name }));
  const queueIndexValue = $derived(queueIndex ?? 0);
  const queueCountValue = $derived(queueCount > 0 ? queueCount : 1);
  const queuePositionText = $derived(
    t('action.queuePosition', { pos: (download.queue_position ?? queueIndexValue) + 1 }),
  );
  const queueMenuLabel = $derived(`${t('common.more')}: ${download.name}`);
  const queueMenuItems = $derived.by<MenuItem[]>(() => {
    const atTop = queueIndexValue <= 0;
    const atBottom = queueIndexValue >= queueCountValue - 1;
    return [
      {
        kind: 'item',
        id: 'top',
        label: t('action.moveTop'),
        icon: 'up-level',
        disabled: disabled || atTop,
        onselect: () => handleQueueAction('top'),
      },
      {
        kind: 'item',
        id: 'up',
        label: t('action.moveUp'),
        icon: 'up',
        disabled: disabled || atTop,
        onselect: () => handleQueueAction('up'),
      },
      {
        kind: 'item',
        id: 'down',
        label: t('action.moveDown'),
        icon: 'down',
        disabled: disabled || atBottom,
        onselect: () => handleQueueAction('down'),
      },
    ];
  });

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
      download.stalled === true
        ? t('progress.stalled')
        : download.speed_bps === 0
          ? t('progress.connecting')
          : download.eta_seconds === null
            ? t('progress.etaUnknown')
            : formatTimeLeft(download.eta_seconds);
    const stalledNoPeers =
      download.stalled === true &&
      (download.kind === 'magnet' || download.kind === 'torrent') &&
      download.connections === 0;
    const unknownEtaText =
      download.stalled === true
        ? t('progress.stalled')
        : download.speed_bps === 0
          ? t('progress.connecting')
          : t('size.unknown');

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
        valueText = '';
        break;
    }

    const showProgress =
      status === 'completed'
        ? justChanged
        : status === 'failed'
          ? completed > 0
          : status === 'queued'
            ? totalBytes !== null
            : true;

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
        actions = [];
        if (download.stalled === true) {
          actions.push({
            kind: 'retry',
            icon: 'retry',
            label: t('action.retryNamed', { name }),
            busy: busyAction === 'retry',
          });
        }
        actions.push({
          kind: 'pause',
          icon: 'pause',
          label: t('action.pauseNamed', { name }),
          busy: busyAction === 'pause',
        });
        actions.push(remove);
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
      etaText,
      barValue,
      valueText,
      showProgress,
      actions,
      reason,
      stalledNoPeers,
      unknownEtaText,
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

  function handleQueueAction(action: QueueAction) {
    if (disabled) return;
    onReorder?.(download.id, action);
  }
</script>

<li
  class="download-card"
  data-download-id={download.id}
  data-status={download.status}
  data-selected={selected ? 'true' : undefined}
  data-stalled={download.stalled === true ? 'true' : undefined}
  data-has-note={view.stalledNoPeers ? 'true' : undefined}
  data-menu-open={queueMenuOpen ? 'true' : undefined}
>
  <span class="glyph" role="img" aria-label={kindLabel}>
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
          <span class="download-card__size num"
            >{formatBytes(download.total_bytes ?? download.completed_bytes)}</span
          >
        {/if}
        <span class="download-card__location">{download.location_name}</span>
        {#if download.finished_at_ms !== null}
          <time class="download-card__time num">{formatFinishTime(download.finished_at_ms)}</time>
        {/if}
      {:else if download.status === 'failed'}
        <span class="download-card__location">{download.location_name}</span>
        {#if download.finished_at_ms !== null}
          <time class="download-card__time num">{formatFinishTime(download.finished_at_ms)}</time>
        {/if}
      {:else}
        {#if download.status === 'queued'}
          <span class="download-card__queue-position num">{queuePositionText}</span>
        {/if}
        {#if download.stalled === true && download.status !== 'downloading'}
          <span class="download-card__stalled">{t('progress.stalled')}</span>
        {/if}
        <span class="download-card__location">{download.location_name}</span>
      {/if}
    </div>
    {#if download.status === 'failed' && view.reason !== null}
      <p class="download-card__reason">{view.reason}</p>
    {/if}
  </div>
  {#if view.stalledNoPeers}
    <p class="download-card__note">{t('progress.stalledNoPeers')}</p>
  {/if}
  <div class="download-card__actions" data-busy={busyAction !== null ? 'true' : undefined}>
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
    {#if download.status === 'queued' && queueCountValue > 1}
      <div class="download-card__queue-menu">
        <IconButton
          icon="more"
          label={queueMenuLabel}
          expanded={queueMenuOpen}
          haspopup="menu"
          {disabled}
          onclick={() => {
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
  {#if view.showProgress}
    <div class="download-card__progress">
      {#if download.status === 'queued'}
        <div class="download-card__figures">
          {#if view.queuedHasProgress}
            <span class="download-card__percent">{view.percentText}</span>
            <span class="download-card__bytes">{view.bytesKnownText}</span>
          {:else if download.total_bytes !== null}
            <span class="download-card__bytes">{formatBytes(download.total_bytes)}</span>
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
          <span class="download-card__eta">{view.unknownEtaText}</span>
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
  /* Narrow list: name and actions, then a status line and a figures line.
     The wrappers are display: contents, so all parts share one grid. */
  .download-card {
    position: relative;
    display: grid;
    grid-template-columns: var(--size-icon) minmax(0, 1fr) auto;
    column-gap: var(--space-3);
    align-items: center;
    padding: var(--space-2) var(--space-2) var(--space-3) var(--space-4);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-text-2);
    transition: background-color var(--duration-fast) var(--ease-out);
    content-visibility: auto;
    contain-intrinsic-size: auto 5.5rem;
  }
  .download-card + :global(.download-card) {
    border-top: 1px solid var(--color-border);
  }
  /* The reorder menu is a popup inside the row; keep queued rows out of paint
     containment so the menu can extend past the row, and lift it while open. */
  .download-card[data-status='queued'] {
    content-visibility: visible;
  }
  .download-card[data-menu-open='true'] {
    z-index: calc(var(--z-header) - 1);
  }
  .download-card[data-menu-open='true'] > .download-card__actions {
    z-index: var(--z-menu);
  }
  .download-card__main,
  .download-card__progress,
  .download-card__figures {
    display: contents;
  }
  .download-card > .glyph {
    grid-area: 1 / 1;
  }
  .download-card__link {
    grid-area: 1 / 2;
    min-width: 0;
  }
  /* Above the text, below the buttons, which come later at the same level */
  .download-card__link::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: var(--z-card-action);
  }
  .download-card__link:focus-visible {
    outline: none;
  }
  .download-card__link:focus-visible::after {
    outline: 2px solid var(--color-focus);
    outline-offset: -2px;
  }
  .download-card__name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
    font-size: var(--text-md);
    line-height: var(--leading-md);
    font-weight: var(--weight-medium);
    color: var(--color-text);
  }
  .download-card__meta {
    grid-area: 2 / 2;
    min-width: 0;
  }
  /* Finished rows show the status by icon only; the word is for screen readers */
  .download-card[data-status='completed'] :global(.status-label__text) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .download-card[data-status='completed'] .download-card__size {
    padding-left: var(--space-2);
  }
  .download-card[data-status='completed'] .download-card__size::before {
    content: none;
  }
  .download-card__reason {
    grid-area: 3 / 2 / auto / -1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .download-card__note {
    grid-area: 4 / 2 / auto / -1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .download-card__actions {
    grid-area: 1 / 3;
    position: relative;
    z-index: var(--z-card-action);
    display: flex;
    justify-content: flex-end;
    margin: calc(-1 * var(--space-1)) 0 calc(-1 * var(--space-2));
  }
  .download-card__queue-menu {
    position: relative;
    display: flex;
  }
  .download-card__progress :global(.progress) {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
  }
  .download-card__percent,
  .download-card__bytes,
  .download-card__speed,
  .download-card__eta {
    font-variant-numeric: tabular-nums;
  }
  .download-card__percent {
    grid-area: 3 / 2;
    color: var(--color-text);
  }
  .download-card__bytes {
    grid-area: 3 / 2;
  }
  .download-card__percent + .download-card__bytes {
    margin-left: var(--space-10);
  }
  .download-card__speed {
    grid-area: 2 / 3;
    padding-right: var(--space-2);
    text-align: right;
    color: var(--color-text);
  }
  .download-card__eta {
    grid-area: 3 / 3;
    padding-right: var(--space-2);
    text-align: right;
  }

  @container downloads (max-width: 679.98px) {
    .download-card[data-status='completed'] .download-card__actions,
    .download-card[data-status='failed'] .download-card__actions {
      grid-row: 1 / span 2;
    }
    .download-card[data-status='queued'] .download-card__bytes:first-child {
      grid-area: 2 / 3;
      padding-right: var(--space-2);
      text-align: right;
    }
    .download-card[data-status='failed'] .download-card__percent,
    .download-card[data-status='failed'] .download-card__bytes {
      grid-row: 4;
    }
  }

  /* Wide list: one aligned row per download */
  @container downloads (min-width: 680px) {
    .download-card {
      grid-template-columns: var(--size-icon) minmax(0, 1fr) auto auto;
      min-height: var(--size-row);
      padding: 0 var(--space-3);
      contain-intrinsic-size: auto var(--size-row);
    }
    .download-card__name {
      -webkit-line-clamp: 1;
      line-clamp: 1;
    }
    .download-card__main {
      grid-area: 1 / 2;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      min-width: 0;
    }
    .download-card__link {
      grid-area: 1 / 1;
    }
    .download-card__meta {
      grid-area: 2 / 1;
    }
    .download-card__figures {
      grid-area: 1 / 3;
      display: grid;
      grid-template-columns: 2.5rem 10rem 5.5rem 6.5rem;
      column-gap: var(--space-3);
      text-align: right;
      white-space: nowrap;
    }
    .download-card__figures > .download-card__percent {
      grid-area: 1 / 1;
    }
    .download-card__figures > .download-card__bytes {
      grid-area: 1 / 2;
      margin: 0;
    }
    .download-card__figures > .download-card__speed {
      grid-area: 1 / 3;
      padding: 0;
    }
    .download-card__figures > .download-card__eta {
      grid-area: 1 / 4;
      padding: 0;
    }
    .download-card > .download-card__actions {
      grid-area: 1 / 4;
      margin: 0;
      width: calc(3 * var(--size-control-sm));
    }
    .download-card[data-has-note='true'] {
      padding-top: var(--space-2);
      padding-bottom: var(--space-2);
    }
    .download-card__note {
      grid-area: 2 / 2 / auto / -1;
      padding: var(--space-2) 0 0;
    }

    /* A failed row has a line of its own for the reason, which may wrap */
    .download-card[data-status='failed'] {
      padding-top: var(--space-2);
      padding-bottom: var(--space-2);
    }
    .download-card[data-status='failed'] .download-card__main {
      display: contents;
    }
    .download-card[data-status='failed'] .download-card__link {
      grid-area: 1 / 2;
    }
    .download-card[data-status='failed'] .download-card__meta {
      grid-area: 2 / 2;
    }
    .download-card[data-status='failed'] .download-card__reason {
      grid-area: 3 / 2 / auto / 4;
    }
    .download-card[data-status='failed'] > .glyph {
      grid-row: 1 / span 2;
    }
    .download-card[data-status='failed'] .download-card__figures {
      grid-area: 1 / 3 / span 2;
      align-items: center;
    }
    .download-card[data-status='failed'] > .download-card__actions {
      grid-area: 1 / 4 / span 2;
    }

    /* Finished rows fit on one line */
    .download-card[data-status='completed'] {
      min-height: var(--size-row-sm);
      contain-intrinsic-size: auto var(--size-row-sm);
    }
    .download-card[data-status='completed'] .download-card__main {
      grid-column: 2 / span 2;
      grid-template-columns: minmax(0, 1fr) auto;
      column-gap: var(--space-4);
      align-items: center;
    }
    .download-card[data-status='completed'] .download-card__link {
      grid-area: 1 / 1;
    }
    .download-card[data-status='completed'] .download-card__meta {
      grid-area: 1 / 2;
      display: grid;
      grid-template-columns: var(--size-icon) 5.5rem 7rem 5rem;
      column-gap: var(--space-3);
      margin: 0;
      clip-path: none;
    }
    .download-card[data-status='completed'] .download-card__meta > :global(*) {
      padding: 0;
    }
    .download-card[data-status='completed'] .download-card__meta > :global(*)::before {
      content: none;
    }
    .download-card__meta > .download-card__size {
      grid-column: 2;
      text-align: right;
    }
    .download-card__meta > .download-card__time {
      text-align: right;
    }
    .download-card[data-status='completed'] .download-card__location {
      grid-column: 3;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .download-card[data-status='completed'] .download-card__time {
      grid-column: 4;
    }
  }

  /* Medium list (tablet, or beside the detail panel): figures on two lines, so
     that the name and the status line keep their room */
  @container downloads (min-width: 680px) and (max-width: 899.98px) {
    .download-card__figures {
      grid-template-columns: 5.5rem 10rem;
    }
    .download-card__figures > .download-card__speed {
      grid-area: 2 / 1;
    }
    .download-card__figures > .download-card__eta {
      grid-area: 2 / 2;
    }
  }

  /* With a mouse the actions appear on hover and focus. Their space is always
     reserved, so nothing moves. On touch they stay visible. */
  @media (hover: hover) and (pointer: fine) {
    .download-card__actions {
      opacity: 0;
      transition: opacity var(--duration-fast) var(--ease-out);
    }
    .download-card:hover .download-card__actions,
    .download-card:focus-within .download-card__actions,
    .download-card__actions[data-busy='true'] {
      opacity: 1;
    }
  }
  @media (hover: hover) {
    .download-card:hover {
      background: var(--color-surface-2);
    }
  }
  .download-card[data-selected='true'] {
    background: var(--color-surface-2);
    box-shadow: inset 2px 0 0 var(--color-text-2);
  }
</style>
