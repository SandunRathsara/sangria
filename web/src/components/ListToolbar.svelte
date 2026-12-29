<script lang="ts">
  import type { Snippet } from 'svelte';
  import FilterTabs from './FilterTabs.svelte';
  import IconButton from './IconButton.svelte';
  import SearchField from './SearchField.svelte';
  import { t } from '../lib/strings';
  import type { FilterCounts, FilterKind } from '../lib/router.svelte';

  interface Props {
    filter: FilterKind;
    counts: FilterCounts;
    search: string;
    resultCount?: number;
    onFilterChange: (next: FilterKind) => void;
    onSearchChange: (next: string) => void;
    menuSlot?: Snippet;
    menuDisabled?: boolean;
  }

  let {
    filter,
    counts,
    search,
    resultCount,
    onFilterChange,
    onSearchChange,
    menuSlot,
    menuDisabled = false,
  }: Props = $props();
</script>

<div class="list-toolbar">
  <FilterTabs value={filter} {counts} onchange={onFilterChange} />
  <SearchField value={search} {resultCount} oninput={onSearchChange} />
  {#if menuSlot}
    {@render menuSlot()}
  {:else}
    <IconButton
      icon="more"
      label={t('bulk.open')}
      haspopup="menu"
      expanded={false}
      disabled={menuDisabled}
    />
  {/if}
</div>

<style>
  .list-toolbar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--space-3) var(--space-2);
    margin-bottom: var(--space-5);
    position: relative;
  }
  @media (min-width: 640px) {
    .list-toolbar {
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
    }
  }
</style>
