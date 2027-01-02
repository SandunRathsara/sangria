<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  type NoticeTone = 'info' | 'warning' | 'danger';

  interface Props {
    tone?: NoticeTone;
    title?: string;
    detail?: string;
    children?: Snippet;
  }

  let { tone = 'info', title, detail, children }: Props = $props();

  const icon = $derived(tone === 'danger' ? 'error' : tone === 'warning' ? 'warning' : 'info');
</script>

<div class="notice" data-tone={tone} role={tone === 'danger' ? 'alert' : undefined}>
  <Icon name={icon} />
  <div>
    {#if title}
      <p class="notice__title">{title}</p>
    {/if}
    {#if detail}
      <p class="notice__detail">{detail}</p>
    {/if}
    {@render children?.()}
  </div>
</div>

<style>
  .notice {
    display: flex;
    gap: var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .notice > :global(.icon) {
    margin-top: 1px;
    color: var(--color-text-2);
  }
  .notice[data-tone='danger'] > :global(.icon) {
    color: var(--color-danger);
  }
  .notice[data-tone='warning'] > :global(.icon) {
    color: var(--color-warning);
  }
  .notice__title {
    font-weight: var(--weight-medium);
    color: var(--color-text);
  }
  .notice__detail {
    color: var(--color-text-2);
    overflow-wrap: anywhere;
  }
</style>
