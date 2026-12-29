<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '../lib/strings';
  import Icon from './Icon.svelte';

  interface Props {
    visible?: boolean;
    disabled?: boolean;
    onclick: () => void;
  }

  let { visible = true, disabled = false, onclick }: Props = $props();

  function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (target.isContentEditable) return true;
    const editable = target.getAttribute('contenteditable');
    return editable !== null && editable !== 'false';
  }

  function modalOpen(): boolean {
    return (
      document.querySelector(
        '.dialog-layer, [role="dialog"], [role="alertdialog"], dialog[open]',
      ) !== null
    );
  }

  onMount(() => {
    const handleKeydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key.toLowerCase() !== 'n') return;
      if (disabled) return;
      if (isEditableTarget(event.target)) return;
      if (isEditableTarget(document.activeElement)) return;
      if (modalOpen()) return;
      event.preventDefault();
      onclick();
    };
    window.addEventListener('keydown', handleKeydown);
    return () => window.removeEventListener('keydown', handleKeydown);
  });
</script>

{#if visible}
  <button class="fab" type="button" aria-keyshortcuts="N" {disabled} {onclick}>
    <Icon name="plus" />
    {t('header.add')}
  </button>
{/if}

<style>
  .fab {
    position: fixed;
    z-index: var(--z-fab);
    right: calc(var(--space-4) + var(--safe-right));
    bottom: calc(var(--space-4) + var(--safe-bottom));
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    height: var(--size-fab);
    padding: 0 var(--space-6) 0 var(--space-5);
    border-radius: var(--radius-full);
    background: var(--color-accent);
    color: var(--color-on-accent);
    box-shadow: var(--shadow-accent);
    font-weight: var(--weight-semibold);
  }
  .fab:active {
    background: var(--color-accent-active);
  }
  .fab:disabled {
    background: var(--color-surface-3);
    color: var(--color-text-2);
    box-shadow: none;
    cursor: not-allowed;
  }
  @media (min-width: 640px) {
    .fab {
      display: none;
    }
  }
</style>
