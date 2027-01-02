<script lang="ts" module>
  let dialogId = 0;
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import type { Snippet } from 'svelte';
  import { t } from '../lib/strings';
  import IconButton from './IconButton.svelte';

  interface Props {
    open: boolean;
    title: string;
    size?: 'sm' | 'md' | 'lg';
    onback?: () => void;
    onclose: () => void;
    backdropClosable?: boolean;
    role?: 'dialog' | 'alertdialog';
    describedBy?: string;
    hideClose?: boolean;
    children?: Snippet;
    footer?: Snippet;
  }

  let {
    open,
    title,
    size = 'md',
    onback,
    onclose,
    backdropClosable = false,
    role = 'dialog',
    describedBy,
    hideClose = false,
    children,
    footer,
  }: Props = $props();

  const titleId = `dialog-title-${++dialogId}`;
  const dialogClass = $derived(
    `dialog${size === 'sm' ? ' dialog--confirm' : size === 'lg' ? ' dialog--folder' : ''}`,
  );
  const headerClass = $derived(`dialog__header${onback ? ' dialog__header--back' : ''}`);

  let layerEl: HTMLDivElement | undefined = $state();
  let dialogEl: HTMLElement | undefined = $state();

  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return () => node.remove();
  }

  function focusInside() {
    if (!dialogEl) return;
    const coarse =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (coarse) {
      dialogEl.focus();
      return;
    }
    const auto = dialogEl.querySelector<HTMLElement>('[data-autofocus]');
    if (auto) {
      auto.focus();
      return;
    }
    const field = dialogEl.querySelector<HTMLElement>(
      '.dialog__body input:not([type="hidden"]):not(:disabled), .dialog__body textarea:not(:disabled), .dialog__body select:not(:disabled)',
    );
    if (field) {
      field.focus();
      return;
    }
    dialogEl.focus();
  }

  $effect(() => {
    if (!open) return;
    const layer = layerEl;
    const dialog = dialogEl;
    if (!layer || !dialog) return;

    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const hadLock = document.body.classList.contains('dialog-open');
    const app = document.querySelector<HTMLElement>('.app');
    const appHadInert = app?.hasAttribute('inert') ?? false;
    let cancelled = false;

    document.body.classList.add('dialog-open');
    if (app && !appHadInert) app.setAttribute('inert', '');

    const handleKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        onclose();
      }
    };
    document.addEventListener('keydown', handleKeydown);

    const handleLayerClick = (event: MouseEvent) => {
      if (event.target === layer && backdropClosable) onclose();
    };
    layer.addEventListener('click', handleLayerClick);

    const updateKeyboardInset = () => {
      const viewport = window.visualViewport;
      if (!viewport) return;
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      if (inset > 0) layer.style.paddingBottom = `${inset}px`;
      else layer.style.removeProperty('padding-bottom');
    };
    updateKeyboardInset();
    window.visualViewport?.addEventListener('resize', updateKeyboardInset);
    window.visualViewport?.addEventListener('scroll', updateKeyboardInset);
    window.addEventListener('resize', updateKeyboardInset);

    tick().then(() => {
      if (!cancelled) focusInside();
    });

    return () => {
      cancelled = true;
      document.removeEventListener('keydown', handleKeydown);
      layer.removeEventListener('click', handleLayerClick);
      window.visualViewport?.removeEventListener('resize', updateKeyboardInset);
      window.visualViewport?.removeEventListener('scroll', updateKeyboardInset);
      window.removeEventListener('resize', updateKeyboardInset);
      layer.style.removeProperty('padding-bottom');
      if (!hadLock) document.body.classList.remove('dialog-open');
      if (app && !appHadInert) app.removeAttribute('inert');
      if (opener && opener.isConnected) opener.focus();
    };
  });
</script>

{#if open}
  <div class="dialog-layer" bind:this={layerEl} {@attach portal}>
    <section
      class={dialogClass}
      {role}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      tabindex="-1"
      bind:this={dialogEl}
    >
      <header class={headerClass}>
        {#if onback}
          <IconButton icon="back" label={t('common.back')} onclick={onback} />
        {/if}
        <h2 class="dialog__title" id={titleId}>{title}</h2>
        {#if !hideClose}
          <IconButton icon="close" label={t('common.close')} onclick={onclose} />
        {/if}
      </header>
      <div class="dialog__body">
        {@render children?.()}
      </div>
      {#if footer}
        <footer class="dialog__footer">
          {@render footer()}
        </footer>
      {/if}
    </section>
  </div>
{/if}

<style>
  :global(body.dialog-open) {
    overflow: hidden;
  }
  .dialog-layer {
    position: fixed;
    inset: 0;
    z-index: var(--z-dialog);
    display: flex;
    align-items: flex-end;
    justify-content: center;
    background: var(--color-backdrop);
  }
  .dialog {
    display: flex;
    flex-direction: column;
    width: 100%;
    max-height: calc(100dvh - var(--safe-top) - var(--space-6) - var(--toast-dialog-offset, 0px));
    background: var(--color-surface);
    border-radius: var(--radius-xl) var(--radius-xl) 0 0;
    box-shadow: var(--shadow-3);
    overflow: hidden;
    padding-bottom: var(--safe-bottom);
  }
  .dialog:focus {
    outline: none;
  }
  .dialog__header {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    min-height: calc(var(--size-control) + var(--space-4));
    padding: var(--space-2) var(--space-3) var(--space-1) var(--space-5);
  }
  .dialog__header--back {
    padding-left: var(--space-2);
  }
  .dialog__title {
    flex: 1;
    font-size: var(--text-lg);
    line-height: var(--leading-md);
    font-weight: var(--weight-semibold);
    overflow-wrap: anywhere;
  }
  .dialog__body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: var(--space-2) var(--space-5) var(--space-5);
  }
  .dialog__footer {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-5);
    border-top: 1px solid var(--color-border);
  }
  .dialog__footer > :global(.button) {
    flex: 1;
  }
  :global(.dialog__footer-text) {
    flex: 1;
    font-size: var(--text-sm);
    color: var(--color-text-2);
    font-variant-numeric: tabular-nums;
  }
  .dialog--confirm .dialog__header {
    padding-top: var(--space-3);
    padding-right: var(--space-5);
  }
  .dialog--confirm .dialog__footer {
    border-top: 0;
    padding-top: 0;
    padding-bottom: var(--space-4);
  }
  .dialog--confirm .dialog__body {
    color: var(--color-text-2);
  }
  @media (max-width: 639.98px) {
    .dialog--confirm .dialog__footer {
      flex-direction: column-reverse;
      align-items: stretch;
    }
    .dialog--confirm .dialog__footer > :global(.button) {
      flex: none;
    }
  }
  @media (min-width: 640px) {
    .dialog-layer {
      align-items: center;
      padding: max(
          var(--space-6),
          calc(var(--safe-top) + var(--space-4) + var(--toast-dialog-offset, 0px))
        )
        var(--space-6) var(--space-6);
    }
    .dialog {
      width: var(--size-dialog);
      max-height: min(100%, 47.5rem);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-xl);
      padding-bottom: 0;
    }
    .dialog--confirm {
      width: var(--size-dialog-sm);
    }
    .dialog--folder {
      width: var(--size-dialog-lg);
    }
    .dialog__footer {
      justify-content: flex-end;
    }
    .dialog__footer > :global(.button) {
      flex: none;
    }
  }
</style>
