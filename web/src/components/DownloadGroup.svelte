<script lang="ts">
  import type { Download, QueueAction } from '../lib/api/types';
  import DownloadCard from './DownloadCard.svelte';

  type BusyAction = 'pause' | 'resume' | 'retry';

  interface Props {
    id: string;
    heading: string;
    downloads: Download[];
    queued?: boolean;
    queueOrder?: number[];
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
    onReorder?: (id: number, action: QueueAction) => void;
  }

  let {
    id,
    heading,
    downloads,
    queued = false,
    queueOrder = [],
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
    onReorder,
  }: Props = $props();

  const queuedTotal = $derived(
    queued && queueOrder.length > 0 ? queueOrder.length : downloads.length,
  );

  function queueIndexFor(id: number, fallback: number): number | null {
    if (!queued) return null;
    const index = queueOrder.indexOf(id);
    return index >= 0 ? index : fallback;
  }
</script>

{#if downloads.length > 0}
  <section class="download-group" aria-labelledby={id}>
    <h2 class="download-group__heading" {id}>{heading}</h2>
    <ul class="download-list">
      {#each downloads as download, index (download.id)}
        <DownloadCard
          {download}
          selected={selectedId === download.id}
          {disabled}
          justChanged={justChangedIds.includes(download.id)}
          busyAction={busyMap[download.id] ?? null}
          {hostName}
          queueIndex={queueIndexFor(download.id, index)}
          queueCount={queued ? queuedTotal : 0}
          href={`/downloads/${download.id}`}
          {onOpen}
          {onPause}
          {onResume}
          {onRetry}
          onRemove={() => onRemove?.(download)}
          {onReorder}
        />
      {/each}
    </ul>
  </section>
{/if}

<style>
  .download-group + :global(.download-group) {
    border-top: 1px solid var(--color-border);
  }
  .download-group__heading {
    padding: var(--space-2) var(--space-4) var(--space-1);
    font-size: var(--text-xs);
    line-height: var(--leading-xs);
    font-weight: var(--weight-medium);
    color: var(--color-text-2);
  }
  @container downloads (min-width: 680px) {
    .download-group__heading {
      padding-left: var(--space-3);
      padding-right: var(--space-3);
    }
  }
</style>
