<script lang="ts">
  import { t } from '../lib/strings';

  interface Props {
    count?: number;
  }

  let { count = 4 }: Props = $props();

  const items = $derived(
    Array.from({ length: Math.max(0, Math.floor(count)) }, (_, index) => index),
  );
</script>

<div class="download-list" role="status">
  <span class="visually-hidden">{t('common.loading')}</span>
  {#each items as index (index)}
    <div class="download-card">
      <span class="skeleton skeleton--tile"></span>
      <div class="download-card__main">
        <span class="skeleton skeleton--wide"></span>
        <span class="skeleton skeleton--half"></span>
      </div>
    </div>
  {/each}
</div>

<style>
  .download-list {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-2);
  }
  .download-card {
    position: relative;
    display: grid;
    grid-template-columns: var(--size-tile) minmax(0, 1fr) auto;
    column-gap: var(--space-3);
    padding: var(--space-3) var(--space-1) var(--space-3) var(--space-3);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-1);
    content-visibility: auto;
    contain-intrinsic-size: auto 5rem;
  }
  .download-card__main {
    min-width: 0;
    padding-top: 1px;
  }
  @media (min-width: 640px) {
    .download-card {
      padding-left: var(--space-4);
      padding-right: var(--space-2);
    }
  }
  @media (max-width: 359.98px) {
    .download-card {
      column-gap: var(--space-2);
      --size-tile: 2rem;
    }
  }
</style>
