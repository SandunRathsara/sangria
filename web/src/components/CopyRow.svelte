<script lang="ts">
  import { t } from '../lib/strings';
  import { toastsStore } from '../lib/stores/toasts.svelte';
  import IconButton from './IconButton.svelte';

  interface Props {
    value: string;
    copyLabel: string;
    copiedToast: string;
    disabled?: boolean;
  }

  let { value, copyLabel, copiedToast, disabled = false }: Props = $props();

  async function handleCopy() {
    if (disabled) return;
    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.clipboard ||
        typeof navigator.clipboard.writeText !== 'function'
      ) {
        throw new Error('clipboard unavailable');
      }
      await navigator.clipboard.writeText(value);
      toastsStore.push({ tone: 'info', title: copiedToast });
    } catch {
      toastsStore.push({ tone: 'danger', title: t('toast.copyFailed') });
    }
  }
</script>

<div class="copy-row">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <span class="copy-row__value mono" tabindex="0">{value}</span>
  <IconButton icon="copy" label={copyLabel} {disabled} onclick={handleCopy} />
</div>

<style>
  .copy-row {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    padding-left: var(--space-3);
    background: var(--color-surface-2);
    border-radius: var(--radius-md);
  }
  .copy-row__value {
    flex: 1;
    min-width: 0;
    padding: var(--space-3) 0;
    overflow-wrap: anywhere;
    color: var(--color-text-2);
    user-select: all;
    max-height: 7.75rem;
    overflow-y: auto;
  }
</style>
