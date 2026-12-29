<script lang="ts">
  import Button from './Button.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    icon: string;
    title: string;
    body: string;
    actionLabel?: string;
    onaction?: () => void;
    actionVariant?: 'primary' | 'secondary';
    actionIcon?: string;
    actionClass?: string;
  }

  let {
    icon,
    title,
    body,
    actionLabel,
    onaction,
    actionVariant = 'secondary',
    actionIcon,
    actionClass = '',
  }: Props = $props();
</script>

<div class="empty-state">
  <div class="empty-state__art"><Icon name={icon} size="lg" /></div>
  <h2 class="empty-state__title">{title}</h2>
  <p class="empty-state__body">{body}</p>
  {#if actionLabel}
    <Button variant={actionVariant} icon={actionIcon} class={actionClass} onclick={onaction}>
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
    padding: var(--space-12) var(--space-4);
    text-align: center;
  }
  .empty-state__art {
    display: grid;
    place-items: center;
    width: 5rem;
    height: 5rem;
    margin-bottom: var(--space-5);
    border-radius: 50%;
    background: var(--color-surface-2);
    color: var(--color-accent-text);
  }
  .empty-state__title {
    font-size: var(--text-xl);
    line-height: var(--leading-xl);
    font-weight: var(--weight-semibold);
    overflow-wrap: anywhere;
  }
  .empty-state__body {
    margin-top: var(--space-2);
    color: var(--color-text-2);
  }
  .empty-state :global(.button) {
    margin-top: var(--space-6);
  }
  @media (max-width: 639.98px) {
    .empty-state :global(.empty-state__add) {
      display: none;
    }
  }
</style>
