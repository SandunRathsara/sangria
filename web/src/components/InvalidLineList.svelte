<script lang="ts">
  import type { RejectedLink } from '../lib/api/types';
  import { t } from '../lib/strings';
  import Icon from './Icon.svelte';

  interface Props {
    items: RejectedLink[];
  }

  let { items }: Props = $props();

  function reasonText(item: RejectedLink): string {
    if (item.reason === 'unsupported_scheme') return t('invalid.scheme');
    if (item.reason === 'bad_magnet') return t('invalid.magnet');
    return t('invalid.notALink');
  }
</script>

{#if items.length > 0}
  <ul class="invalid-list">
    {#each items as item (item.line)}
      <li class="invalid-list__item">
        <Icon name="error" />
        <span>{t('invalid.line', { line: item.line })}: {reasonText(item)}</span>
        <span class="invalid-list__text mono">{item.text}</span>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .invalid-list {
    margin-top: var(--space-2);
    display: grid;
    gap: var(--space-2);
  }
  .invalid-list__item {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 0 var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .invalid-list__item :global(.icon) {
    margin-top: 1px;
    color: var(--color-danger);
    grid-row: span 2;
  }
  .invalid-list__text {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--color-text-2);
  }
</style>
