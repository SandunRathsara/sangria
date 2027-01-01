<script lang="ts">
  import type { DownloadStatus } from '../lib/api/types';
  import { t } from '../lib/strings';
  import Icon from './Icon.svelte';

  interface Props {
    status: DownloadStatus;
    justChanged?: boolean;
  }

  const STATUS_ICONS: Record<DownloadStatus, string> = {
    queued: 'queued',
    preparing: 'spinner',
    downloading: 'loc-download',
    paused: 'pause',
    completed: 'completed',
    failed: 'error',
  };

  let { status, justChanged = false }: Props = $props();
</script>

<span
  class="status-label"
  data-status={status}
  data-just-changed={justChanged ? 'true' : undefined}
>
  <Icon name={STATUS_ICONS[status]} size="sm" spin={status === 'preparing'} />
  <span class="status-label__text">{t(`status.${status}`)}</span>
</span>

<style>
  .status-label {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    color: var(--color-text-2);
  }
  .status-label[data-status='paused'] :global(.icon) {
    color: var(--color-warning);
  }
  .status-label[data-status='completed'] :global(.icon) {
    color: var(--color-success);
  }
  .status-label[data-status='failed'] :global(.icon) {
    color: var(--color-danger);
  }
</style>
