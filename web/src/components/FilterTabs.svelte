<script lang="ts">
  import { t } from '../lib/strings';
  import type { FilterCounts, FilterKind } from '../lib/router.svelte';

  interface Props {
    value: FilterKind;
    counts: FilterCounts;
    onchange: (next: FilterKind) => void;
  }

  let { value, counts, onchange }: Props = $props();

  const tabs: { key: FilterKind; label: string }[] = [
    { key: 'all', label: t('filter.all') },
    { key: 'active', label: t('filter.active') },
    { key: 'completed', label: t('filter.completed') },
    { key: 'failed', label: t('filter.failed') },
  ];
</script>

<div class="list-toolbar__filters filter-tabs" role="group" aria-label={t('filter.label')}>
  {#each tabs as tab (tab.key)}
    <button
      class="filter-tabs__tab"
      type="button"
      aria-pressed={value === tab.key}
      onclick={() => onchange(tab.key)}
    >
      {tab.label}
      <span class="filter-tabs__count">{counts[tab.key]}</span>
    </button>
  {/each}
</div>

<style>
  .list-toolbar__filters {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  .filter-tabs {
    display: flex;
    gap: var(--space-1);
    padding: var(--space-1);
    background: var(--color-surface-2);
    border-radius: var(--radius-lg);
  }
  .filter-tabs__tab {
    flex: 1 1 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-1);
    min-height: var(--size-touch);
    padding: 0 var(--space-1);
    border-radius: var(--radius-md);
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
    color: var(--color-text-2);
    white-space: nowrap;
    transition:
      background-color var(--duration-fast) var(--ease-out),
      color var(--duration-fast) var(--ease-out);
  }
  .filter-tabs__count {
    font-size: var(--text-xs);
    color: var(--color-text-3);
    font-variant-numeric: tabular-nums;
  }
  .filter-tabs__tab[aria-pressed='true'] {
    background: var(--color-accent);
    color: var(--color-on-accent);
    font-weight: var(--weight-semibold);
  }
  .filter-tabs__tab[aria-pressed='true'] .filter-tabs__count {
    color: inherit;
  }
  @media (hover: hover) {
    .filter-tabs__tab:not([aria-pressed='true']):hover {
      background: var(--color-surface-3);
      color: var(--color-text);
    }
    .filter-tabs__tab:not([aria-pressed='true']):hover .filter-tabs__count {
      color: var(--color-text-2);
    }
  }
  @media (max-width: 359.98px) {
    .filter-tabs {
      gap: 0;
    }
    .filter-tabs__tab {
      font-size: var(--text-xs);
    }
  }
  @media (min-width: 640px) {
    .list-toolbar__filters {
      grid-column: 1;
      grid-row: 1;
    }
    .filter-tabs__tab {
      padding: 0 var(--space-3);
    }
  }
</style>
