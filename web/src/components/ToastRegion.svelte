<script lang="ts" module>
  export interface ToastItem {
    id: string;
    tone?: 'info' | 'success' | 'danger';
    title: string;
    detail?: string;
    actionLabel?: string;
    onaction?: () => void;
    ondismiss: () => void;
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import Toast from './Toast.svelte';

  interface Props {
    toasts?: ToastItem[];
    children?: Snippet;
  }

  let { toasts = [], children }: Props = $props();
</script>

<div class="toast-region">
  {#each toasts as toast (toast.id)}
    <Toast
      tone={toast.tone}
      title={toast.title}
      detail={toast.detail}
      actionLabel={toast.actionLabel}
      onaction={toast.onaction}
      ondismiss={toast.ondismiss}
    />
  {/each}
  {@render children?.()}
</div>

<style>
  .toast-region {
    position: fixed;
    z-index: var(--z-toast);
    top: calc(var(--size-header) + var(--safe-top) + var(--space-3));
    left: calc(var(--space-4) + var(--safe-left));
    right: calc(var(--space-4) + var(--safe-right));
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    pointer-events: none;
  }
  @media (min-width: 640px) {
    .toast-region {
      top: calc(var(--size-header) + var(--safe-top) + var(--space-4));
      left: auto;
      right: calc(var(--space-6) + var(--safe-right));
      width: min(24rem, calc(100% - 2 * var(--space-6) - var(--safe-left) - var(--safe-right)));
    }
  }
</style>
