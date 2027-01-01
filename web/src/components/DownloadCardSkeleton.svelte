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
      <span class="skeleton skeleton--glyph"></span>
      <div class="download-card__main">
        <span class="skeleton skeleton--wide"></span>
        <span class="skeleton skeleton--half"></span>
      </div>
    </div>
  {/each}
</div>

<style>
  .download-list {
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }
  .download-card {
    display: grid;
    grid-template-columns: var(--size-icon) minmax(0, 1fr);
    column-gap: var(--space-3);
    align-items: center;
    min-height: var(--size-row);
    padding: 0 var(--space-3);
  }
  .download-card + .download-card {
    border-top: 1px solid var(--color-border);
  }
  .download-card .skeleton--wide {
    width: 38%;
  }
  .download-card .skeleton--half {
    width: 22%;
  }
</style>
