<script lang="ts" module>
  export interface DetailRowItem {
    label: string;
    value: string;
    mono?: boolean;
  }
</script>

<script lang="ts">
  interface Props {
    items: DetailRowItem[];
    class?: string;
  }

  let { items, class: className = '' }: Props = $props();
</script>

<dl class={`rows${className ? ` ${className}` : ''}`}>
  {#each items as item (item.label)}
    <div class="rows__row">
      <dt class="rows__label">{item.label}</dt>
      <dd class={`rows__value${item.mono ? ' mono' : ''}`}>{item.value}</dd>
    </div>
  {/each}
</dl>

<style>
  .rows {
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .rows__row {
    display: flex;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--space-2) 0;
  }
  .rows__label {
    color: var(--color-text-2);
  }
  .rows__value {
    text-align: right;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
</style>
