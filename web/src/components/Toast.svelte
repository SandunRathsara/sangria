<script lang="ts" module>
  export type ToastTone = 'info' | 'success' | 'danger';
</script>

<script lang="ts">
  import { t } from '../lib/strings';
  import Button from './Button.svelte';
  import Icon from './Icon.svelte';
  import IconButton from './IconButton.svelte';

  interface Props {
    tone?: ToastTone;
    title: string;
    detail?: string;
    actionLabel?: string;
    onaction?: () => void;
    ondismiss: () => void;
  }

  let { tone = 'info', title, detail, actionLabel, onaction, ondismiss }: Props = $props();

  const icon = $derived(tone === 'success' ? 'completed' : tone === 'danger' ? 'error' : 'info');
</script>

<div class="toast" data-tone={tone} role={tone === 'danger' ? 'alert' : 'status'}>
  <Icon name={icon} />
  <div class="toast__text">
    <p class="toast__title">{title}</p>
    {#if detail}
      <p class="toast__detail">{detail}</p>
    {/if}
  </div>
  <div class="toast__actions">
    {#if actionLabel}
      <Button variant="ghost" onclick={onaction}>{actionLabel}</Button>
    {/if}
    <IconButton icon="close" label={t('toast.dismiss')} onclick={ondismiss} />
  </div>
</div>

<style>
  .toast {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--size-header);
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
    background: var(--color-surface-2);
    border: 1px solid var(--color-border);
    border-color: color-mix(in srgb, var(--color-text) 14%, var(--color-border));
    border-radius: var(--radius-xl);
    box-shadow: var(--shadow-2);
  }
  .toast > * {
    transition: opacity var(--duration-fast) var(--ease-out);
  }
  .toast > :global(.icon) {
    color: var(--color-text-2);
  }
  .toast[data-tone='success'] > :global(.icon) {
    color: var(--color-success);
  }
  .toast[data-tone='danger'] > :global(.icon) {
    color: var(--color-danger);
  }
  .toast__text {
    flex: 1;
    min-width: 0;
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .toast__title {
    font-weight: var(--weight-medium);
  }
  .toast__detail {
    color: var(--color-text-2);
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .toast__actions {
    display: flex;
    align-items: center;
  }
</style>
