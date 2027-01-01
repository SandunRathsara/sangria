<!-- The N key opens the add dialog on every route. The visible button is in AppHeader. -->
<script lang="ts">
  import { onMount } from 'svelte';

  interface Props {
    disabled?: boolean;
    onclick: () => void;
  }

  let { disabled = false, onclick }: Props = $props();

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
