<script lang="ts">
  import DevComponents from './routes/DevComponents.svelte';
  import { t } from './lib/strings';

  const showDevComponents =
    typeof window !== 'undefined' && window.location.pathname === '/dev/components';
</script>

{#if showDevComponents}
  <DevComponents />
{:else}
  <main class="page">
    <h1>{t('app.name')}</h1>
  </main>
{/if}
