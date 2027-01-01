<script lang="ts">
  import Button from './Button.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    icon: string;
    title: string;
    body?: string;
    actionLabel?: string;
    onaction?: () => void;
    actionVariant?: 'primary' | 'secondary';
    actionIcon?: string;
  }

  let {
    icon,
    title,
    body,
    actionLabel,
    onaction,
    actionVariant = 'secondary',
    actionIcon,
  }: Props = $props();
</script>

<div class="empty-state">
  <div class="empty-state__art"><Icon name={icon} size="lg" /></div>
  <h2 class="empty-state__title">{title}</h2>
  {#if body}
    <p class="empty-state__body">{body}</p>
  {/if}
  {#if actionLabel}
    <Button variant={actionVariant} icon={actionIcon} onclick={onaction}>
      {actionLabel}
    </Button>
  {/if}
</div>

<style>
  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    max-width: 26rem;
    margin: 0 auto;
    padding: var(--space-16) var(--space-4);
    text-align: center;
  }
  .empty-state__art {
    margin-bottom: var(--space-3);
    color: var(--color-text-3);
  }
  .empty-state__title {
    font-size: var(--text-lg);
    line-height: var(--leading-lg);
    font-weight: var(--weight-semibold);
    overflow-wrap: anywhere;
  }
  .empty-state__body {
    margin-top: var(--space-1);
    color: var(--color-text-2);
  }
  .empty-state :global(.button) {
    margin-top: var(--space-4);
  }
</style>
