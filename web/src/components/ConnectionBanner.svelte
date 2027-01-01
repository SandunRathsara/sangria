<script lang="ts">
  import Icon from './Icon.svelte';
  import { t } from '../lib/strings';
  import { connectionStore } from '../lib/stores/connection.svelte';
  import { serverStore } from '../lib/stores/server.svelte';

  interface BannerInfo {
    icon: string;
    spin: boolean;
    title: string;
    body: string;
  }

  const banner = $derived.by((): BannerInfo | null => {
    if (!connectionStore.bannerVisible) return null;
    if (connectionStore.status === 'reconnecting') {
      return {
        icon: 'offline',
        spin: false,
        title: t('conn.disconnected'),
        body: t('conn.disconnectedBody'),
      };
    }
    if (connectionStore.status === 'engine_restarting') {
      return {
        icon: 'spinner',
        spin: true,
        title: t('conn.engine'),
        body: t('conn.engineBody'),
      };
    }
    if (connectionStore.status === 'engine_unavailable') {
      return {
        icon: 'warning',
        spin: false,
        title: t('conn.engineUnavailable'),
        body: t('conn.engineUnavailableBody', {
          host: serverStore.info?.host_name ?? '',
        }),
      };
    }
    return null;
  });
</script>

{#if banner}
  <div class="connection-banner" role="status">
    <div class="connection-banner__inner">
      <Icon name={banner.icon} spin={banner.spin} />
      <div>
        <p class="connection-banner__title">{banner.title}</p>
        <p class="connection-banner__body">{banner.body}</p>
      </div>
    </div>
  </div>
{/if}

<style>
  .connection-banner {
    background: var(--color-surface-2);
    border-bottom: 1px solid var(--color-border);
  }
  .connection-banner__inner {
    display: flex;
    gap: var(--space-2);
    max-width: calc(var(--size-content) + 2 * var(--space-4));
    margin: 0 auto;
    padding: var(--space-2) var(--space-4);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .connection-banner :global(.icon) {
    margin-top: 1px;
    color: var(--color-warning);
  }
  .connection-banner__title {
    font-weight: var(--weight-medium);
  }
  .connection-banner__body {
    color: var(--color-text-2);
  }
  @media (min-width: 640px) {
    .connection-banner__inner > div {
      display: flex;
      flex-wrap: wrap;
      gap: 0 var(--space-2);
    }
  }
</style>
