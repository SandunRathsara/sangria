<script lang="ts">
  import type { Download } from '../lib/api/types';
  import DownloadCard from './DownloadCard.svelte';

  type BusyAction = 'pause' | 'resume' | 'retry';

  interface Props {
    id: string;
    heading: string;
    downloads: Download[];
    selectedId?: number | null;
    disabled?: boolean;
    justChangedIds?: number[];
    busyMap?: Record<number, BusyAction>;
    hostName?: string;
    onOpen?: (id: number) => void;
    onPause?: (id: number) => void;
    onResume?: (id: number) => void;
    onRetry?: (id: number) => void;
    onRemove?: (download: Download) => void;
  }

  let {
    id,
    heading,
    downloads,
    selectedId = null,
    disabled = false,
    justChangedIds = [],
    busyMap = {},
    hostName,
    onOpen,
    onPause,
    onResume,
    onRetry,
    onRemove,
  }: Props = $props();
</script>

{#if downloads.length > 0}
  <section class="download-group" aria-labelledby={id}>
    <h2 class="download-group__heading" {id}>{heading}</h2>
    <ul class="download-list">
      {#each downloads as download (download.id)}
        <DownloadCard
          {download}
          selected={selectedId === download.id}
          {disabled}
          justChanged={justChangedIds.includes(download.id)}
          busyAction={busyMap[download.id] ?? null}
          {hostName}
          href={`/downloads/${download.id}`}
          {onOpen}
          {onPause}
          {onResume}
          {onRetry}
          onRemove={() => onRemove?.(download)}
        />
      {/each}
    </ul>
  </section>
{/if}

<style>
  .download-group {
    margin-bottom: var(--space-6);
  }
  .download-group__heading {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0 0 var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-semibold);
    color: var(--color-text-2);
  }
  .download-list {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-2);
  }
</style>
