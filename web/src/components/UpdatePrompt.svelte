<script lang="ts">
  import Button from './Button.svelte';
  import Icon from './Icon.svelte';
  import { applyUpdate, dismissUpdate } from '../lib/pwa';
  import { settingsStore } from '../lib/stores/settings.svelte';
  import { t } from '../lib/strings';

  interface Props {
    visible?: boolean;
    onReload?: () => void;
    onLater?: () => void;
  }

  let { visible, onReload, onLater }: Props = $props();

  const shown = $derived(visible ?? settingsStore.updateAvailable);

  function handleReload() {
    if (onReload) onReload();
    else applyUpdate();
  }

  function handleLater() {
    if (onLater) onLater();
    else dismissUpdate();
  }
</script>

{#if shown}
  <div class="update-prompt" role="status">
    <Icon name="update" />
    <div>
      <p class="update-prompt__title">{t('update.title')}</p>
      <p class="update-prompt__body">{t('update.body')}</p>
    </div>
    <div class="update-prompt__actions">
      <Button variant="ghost" onclick={handleLater}>{t('update.later')}</Button>
      <Button variant="primary" onclick={handleReload}>{t('update.reload')}</Button>
    </div>
  </div>
{/if}

<style>
  .update-prompt {
    pointer-events: auto;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: var(--space-1) var(--space-3);
    padding: var(--space-4) var(--space-4) var(--space-3);
    background: var(--color-surface-2);
    border: 1px solid var(--color-accent-text);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .update-prompt > :global(.icon) {
    color: var(--color-accent-text);
  }
  .update-prompt__title {
    font-weight: var(--weight-semibold);
  }
  .update-prompt__body {
    color: var(--color-text-2);
  }
  .update-prompt__actions {
    grid-column: 1 / -1;
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }
</style>
