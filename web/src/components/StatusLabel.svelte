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
  {t(`status.${status}`)}
</span>

<style>
  .status-label {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    font-weight: var(--weight-medium);
    color: var(--color-text-2);
  }
  .status-label[data-status='downloading'] {
    color: var(--color-accent-text);
  }
  .status-label[data-status='preparing'] {
    color: var(--color-preparing);
  }
  .status-label[data-status='paused'] {
    color: var(--color-warning);
  }
  .status-label[data-status='completed'] {
    color: var(--color-success);
  }
  .status-label[data-status='failed'] {
    color: var(--color-danger);
  }
  .status-label[data-just-changed='true'] :global(.icon) {
    animation: pop var(--duration-slow) var(--ease-pop);
  }
  @keyframes pop {
    from {
      transform: scale(0.4);
      opacity: 0;
    }
    to {
      transform: none;
      opacity: 1;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .status-label :global(.icon) {
      animation: none !important;
    }
  }
</style>
