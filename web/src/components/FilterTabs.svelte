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
    gap: var(--space-5);
    overflow-x: auto;
    scrollbar-width: none;
  }
  .filter-tabs__tab {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    flex: none;
    min-width: var(--size-control);
    min-height: var(--size-control);
    border-bottom: 2px solid transparent;
    border-top: 2px solid transparent;
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
    color: var(--color-text-2);
    white-space: nowrap;
    transition: color var(--duration-fast) var(--ease-out);
  }
  .filter-tabs__tab:focus-visible {
    outline-offset: -2px;
  }
  .filter-tabs__count {
    font-weight: var(--weight-regular);
    color: var(--color-text-2);
    font-variant-numeric: tabular-nums;
  }
  .filter-tabs__tab[aria-pressed='true'] {
    border-bottom-color: var(--color-text);
    color: var(--color-text);
  }
  @media (hover: hover) {
    .filter-tabs__tab:hover {
      color: var(--color-text);
    }
  }
  @media (max-width: 399.98px) {
    .filter-tabs {
      gap: var(--space-4);
    }
  }
  @media (min-width: 640px) {
    .list-toolbar__filters {
      grid-column: 1;
      grid-row: 1;
    }
  }
</style>
