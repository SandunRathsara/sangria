<script lang="ts">
  import type { DownloadFile, DownloadStatus } from '../lib/api/types';
  import { formatBytes, formatPercent } from '../lib/format';
  import { t } from '../lib/strings';
  import ProgressBar from './ProgressBar.svelte';

  type BarState = 'preparing' | 'downloading' | 'unknown' | 'paused' | 'completed' | 'failed';

  interface Props {
    files: DownloadFile[];
    downloadStatus?: DownloadStatus;
    totalCount?: number;
  }

  interface FileRow {
    key: string;
    dir: string;
    base: string;
    sizeText: string;
    finished: boolean;
    skipped: boolean;
    percentText: string;
    barState: BarState | null;
    barValue: number;
    valueText: string;
  }

  const PAGE_SIZE = 200;

  let { files, downloadStatus = 'downloading' }: Props = $props();

  let visibleCount = $state(PAGE_SIZE);
  let listEl = $state<HTMLUListElement | undefined>();
  let sentinelEl = $state<HTMLDivElement | undefined>();
  let lastFilesKey = '';

  const filesKey = $derived(
    files.length === 0
      ? ''
      : `${files.length}\u0000${files[0]?.path ?? ''}\u0000${files[files.length - 1]?.path ?? ''}`,
  );

  $effect(() => {
    const key = filesKey;
    if (key !== lastFilesKey) {
      lastFilesKey = key;
      visibleCount = PAGE_SIZE;
    }
  });

  const commonPrefix = $derived.by(() => {
    if (files.length === 0) return '';
    const firstPath = files[0]?.path ?? '';
    const slash = firstPath.indexOf('/');
    if (slash <= 0) return '';
    const prefix = firstPath.slice(0, slash + 1);
    const everyMatches = files.every(
      (file) => file.path.startsWith(prefix) && file.path.length > prefix.length,
    );
    return everyMatches ? prefix : '';
  });

  const rows = $derived.by<FileRow[]>(() => {
    const prefix = commonPrefix;
    return files.map((file, index) => {
      const relative =
        prefix && file.path.startsWith(prefix) ? file.path.slice(prefix.length) : file.path;
      const slash = relative.lastIndexOf('/');
      const dir = slash >= 0 ? relative.slice(0, slash + 1) : '';
      const base = slash >= 0 ? relative.slice(slash + 1) : relative;
      const skipped = file.selected === false;
      const finished =
        !skipped &&
        ((file.total_bytes > 0 && file.completed_bytes >= file.total_bytes) ||
          downloadStatus === 'completed');
      let barState: BarState | null;
      if (skipped || downloadStatus === 'queued') {
        barState = null;
      } else if (finished) {
        barState = 'completed';
      } else if (downloadStatus === 'paused') {
        barState = 'paused';
      } else if (downloadStatus === 'failed') {
        barState = 'failed';
      } else if (downloadStatus === 'preparing') {
        barState = 'preparing';
      } else {
        barState = 'downloading';
      }
      const rawPercent =
        file.total_bytes > 0
          ? Math.min(100, Math.max(0, (file.completed_bytes * 100) / file.total_bytes))
          : 0;
      const wholePercent = formatPercent(file.completed_bytes, file.total_bytes, 'downloading');
      const bytesText =
        file.total_bytes > 0
          ? t('progress.bytes', {
              done: formatBytes(file.completed_bytes),
              total: formatBytes(file.total_bytes),
            })
          : t('progress.bytesUnknown', { done: formatBytes(file.completed_bytes) });
      const valueText = finished
        ? `${t('unit.percent', { value: '100' })}, ${t('progress.bytes', {
            done: formatBytes(file.total_bytes),
            total: formatBytes(file.total_bytes),
          })}`
        : `${wholePercent}, ${bytesText}`;
      return {
        key: `${index}\u0000${file.path}`,
        dir,
        base,
        sizeText: formatBytes(file.total_bytes),
        finished,
        skipped,
        percentText: wholePercent,
        barState,
        barValue: finished ? 100 : rawPercent,
        valueText,
      };
    });
  });

  const visibleRows = $derived(rows.slice(0, visibleCount));

  function loadMore() {
    if (visibleCount < files.length) {
      visibleCount = Math.min(files.length, visibleCount + PAGE_SIZE);
    }
  }

  function handleListScroll() {
    if (!listEl) return;
    if (listEl.scrollTop + listEl.clientHeight >= listEl.scrollHeight - 200) {
      loadMore();
    }
  }

  function checkSentinel() {
    if (!sentinelEl || typeof window === 'undefined') return;
    const rect = sentinelEl.getBoundingClientRect();
    if (rect.top <= (window.innerHeight || 0) + 200) {
      loadMore();
    }
  }

  $effect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => checkSentinel();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  });

  $effect(() => {
    const el = sentinelEl;
    if (!el || visibleCount >= files.length) return;
    if (typeof IntersectionObserver !== 'function') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) loadMore();
    });
    observer.observe(el);
    return () => observer.disconnect();
  });
</script>

<ul class="file-list" bind:this={listEl} onscroll={handleListScroll}>
  {#each visibleRows as row (row.key)}
    <li
      class={row.skipped ? 'file-list__item file-list__item--skipped' : 'file-list__item'}
      data-skipped={row.skipped ? 'true' : undefined}
    >
      <div class="file-list__line">
        <span class="file-list__path">
          {#if row.dir}<span>{row.dir}</span>{/if}{row.base}
        </span>
        <span class="file-list__size">{row.sizeText}</span>
      </div>
      <div class="file-list__progress">
        {#if row.skipped}
          <span class="badge file-list__skipped">{t('detail.fileSkipped')}</span>
        {:else}
          {#if row.barState !== null}
            <ProgressBar
              state={row.barState}
              value={row.barValue}
              size="sm"
              label={t('progress.label', { name: row.base })}
              valueText={row.valueText}
            />
          {/if}
          <span class="file-list__percent"
            >{row.finished ? t('detail.fileDone') : row.percentText}</span
          >
        {/if}
      </div>
    </li>
  {/each}
</ul>
{#if visibleCount < files.length}
  <div class="file-list__sentinel" bind:this={sentinelEl} aria-hidden="true"></div>
{/if}

<style>
  .file-list__item {
    padding: var(--space-2) 0;
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .file-list__item + .file-list__item {
    border-top: 1px solid var(--color-border);
  }
  .file-list__line {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
  }
  .file-list__path {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .file-list__path span {
    color: var(--color-text-2);
  }
  .file-list__size {
    color: var(--color-text-2);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .file-list__progress {
    display: grid;
    grid-template-columns: 1fr 4.5ch;
    align-items: center;
    gap: var(--space-3);
    margin-top: var(--space-1);
    font-size: var(--text-xs);
    line-height: var(--leading-xs);
    color: var(--color-text-2);
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .file-list__percent {
    grid-column: 2;
  }
  .file-list__item--skipped {
    color: var(--color-text-2);
    opacity: 0.65;
  }
  .file-list__skipped {
    grid-column: 1 / -1;
    justify-self: end;
  }
  .file-list__sentinel {
    height: 1px;
  }
</style>
