<script lang="ts" module>
  export type MenuItem =
    | {
        kind: 'item';
        id: string;
        label: string;
        icon?: string;
        danger?: boolean;
        disabled?: boolean;
        hint?: string;
        onselect: () => void;
      }
    | { kind: 'separator' };
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import Icon from './Icon.svelte';

  interface Props {
    open: boolean;
    items: MenuItem[];
    onclose: () => void;
    label?: string;
  }

  let { open, items, onclose, label }: Props = $props();

  let menuEl: HTMLDivElement | undefined = $state();
  let restoreFocusOnClose = true;
  let typeaheadBuffer = '';
  let typeaheadTimer: ReturnType<typeof setTimeout> | undefined;

  function enabledButtons(): HTMLButtonElement[] {
    if (!menuEl) return [];
    return Array.from(
      menuEl.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([aria-disabled="true"])'),
    );
  }

  function focusEnabled(index: number) {
    const buttons = enabledButtons();
    if (!buttons.length) return;
    const wrapped = ((index % buttons.length) + buttons.length) % buttons.length;
    buttons[wrapped]?.focus();
  }

  function activateItem(item: Extract<MenuItem, { kind: 'item' }>) {
    if (item.disabled) return;
    restoreFocusOnClose = true;
    item.onselect();
    onclose();
  }

  function runTypeahead(letter: string) {
    typeaheadBuffer += letter.toLowerCase();
    if (typeaheadTimer) clearTimeout(typeaheadTimer);
    typeaheadTimer = setTimeout(() => {
      typeaheadBuffer = '';
    }, 500);
    const buttons = enabledButtons();
    if (!buttons.length) return;
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    for (let offset = 1; offset <= buttons.length; offset += 1) {
      const index = (current + offset + buttons.length) % buttons.length;
      const text = buttons[index]?.textContent?.trim().toLowerCase() ?? '';
      if (text.startsWith(typeaheadBuffer)) {
        buttons[index]?.focus();
        return;
      }
    }
  }

  function handleKeydown(event: KeyboardEvent) {
    const buttons = enabledButtons();
    if (!buttons.length) {
      if (event.key === 'Escape' || event.key === 'Tab') {
        if (event.key === 'Escape') event.preventDefault();
        event.stopPropagation();
        restoreFocusOnClose = true;
        onclose();
      }
      return;
    }
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusEnabled(current < 0 ? 0 : current + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusEnabled(current < 0 ? buttons.length - 1 : current - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusEnabled(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusEnabled(buttons.length - 1);
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      restoreFocusOnClose = true;
      onclose();
    } else if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !event.isComposing
    ) {
      event.preventDefault();
      runTypeahead(event.key);
    }
  }

  $effect(() => {
    if (!open) return;
    const menu = menuEl;
    if (!menu) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    restoreFocusOnClose = true;

    const handleOutside = (event: MouseEvent) => {
      if (!menu.contains(event.target as Node)) {
        restoreFocusOnClose = false;
        onclose();
      }
    };
    document.addEventListener('mousedown', handleOutside);

    tick().then(() => {
      if (open) focusEnabled(0);
    });

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      if (typeaheadTimer) clearTimeout(typeaheadTimer);
      if (restoreFocusOnClose && opener && opener.isConnected) opener.focus();
    };
  });
</script>

{#if open}
  <div
    class="menu"
    role="menu"
    aria-label={label}
    tabindex="-1"
    bind:this={menuEl}
    onkeydown={handleKeydown}
  >
    {#each items as item, index (item.kind === 'separator' ? `separator-${index}` : item.id)}
      {#if item.kind === 'separator'}
        <div class="menu__separator" role="separator"></div>
      {:else}
        <button
          class={`menu__item${item.danger ? ' menu__item--danger' : ''}`}
          type="button"
          role="menuitem"
          aria-disabled={item.disabled ? 'true' : undefined}
          tabindex="-1"
          onclick={() => activateItem(item)}
        >
          {#if item.icon}
            <Icon name={item.icon} />
          {/if}
          <span class="menu__item-text">
            <span>{item.label}</span>
            {#if item.hint}
              <span class="menu__hint">{item.hint}</span>
            {/if}
          </span>
        </button>
      {/if}
    {/each}
  </div>
{/if}

<style>
  .menu {
    position: absolute;
    z-index: var(--z-menu);
    right: 0;
    top: calc(100% + var(--space-1));
    min-width: 12rem;
    padding: var(--space-1);
    background: var(--color-surface-2);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-2);
  }
  .menu__item {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    min-height: var(--size-control);
    padding: var(--space-1) var(--space-2);
    border-radius: var(--radius-sm);
    text-align: left;
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .menu__item > :global(.icon) {
    color: var(--color-text-2);
  }
  .menu__item:active,
  .menu__item:focus-visible {
    background: var(--color-surface-3);
  }
  .menu__item:focus-visible {
    outline-offset: -2px;
  }
  .menu__item--danger,
  .menu__item--danger > :global(.icon) {
    color: var(--color-danger);
  }
  .menu__item[aria-disabled='true'] {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .menu__separator {
    height: 1px;
    margin: var(--space-1) 0;
    background: var(--color-border);
  }
  .menu__item-text {
    display: flex;
    flex: 1;
    min-width: 0;
    flex-direction: column;
  }
  .menu__hint {
    font-size: var(--text-xs);
    line-height: var(--leading-xs);
    color: var(--color-text-2);
  }
  @media (hover: hover) {
    .menu__item:not([aria-disabled='true']):hover {
      background: var(--color-surface-3);
    }
  }
</style>
