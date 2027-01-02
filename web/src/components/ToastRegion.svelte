<script lang="ts" module>
  export interface ToastItem {
    id: string;
    tone?: 'info' | 'success' | 'danger';
    title: string;
    detail?: string;
    actionLabel?: string;
    onaction?: () => void;
    ondismiss: () => void;
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import Toast from './Toast.svelte';

  interface Props {
    toasts?: ToastItem[];
    onpause?: () => void;
    onresume?: () => void;
    children?: Snippet;
  }

  let { toasts = [], onpause, onresume, children }: Props = $props();

  let regionEl: HTMLDivElement | undefined = $state();
  let stackEl: HTMLDivElement | undefined = $state();
  let hovered = $state(false);
  let focused = $state(false);
  let tappedExpanded = $state(false);
  let pageHidden = $state(
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false,
  );

  const count = $derived(toasts.length);
  const expanded = $derived(count > 1 && (hovered || focused || tappedExpanded));
  const shouldPause = $derived(count > 0 && (hovered || focused || tappedExpanded || pageHidden));
  const stackedToasts = $derived(
    toasts.map((toast, index) => {
      const depth = count - 1 - index;
      return {
        toast,
        depth: Math.min(depth, 2),
        hiddenBehind: !expanded && depth > 0,
      };
    }),
  );

  $effect(() => {
    if (count <= 1) {
      tappedExpanded = false;
      if (count === 0) {
        hovered = false;
        focused = false;
      }
    }
  });

  $effect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => {
      pageHidden = document.visibilityState === 'hidden';
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  });

  let wasPaused = false;
  $effect(() => {
    if (shouldPause && !wasPaused) {
      wasPaused = true;
      onpause?.();
    } else if (!shouldPause && wasPaused) {
      wasPaused = false;
      onresume?.();
    }
  });

  $effect(() => {
    return () => {
      if (wasPaused) {
        wasPaused = false;
        onresume?.();
      }
    };
  });

  $effect(() => {
    if (!tappedExpanded || typeof document === 'undefined') return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && stackEl?.contains(target)) return;
      tappedExpanded = false;
    };
    const handleKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') tappedExpanded = false;
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeydown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeydown);
    };
  });

  function syncClearance(el: HTMLDivElement): void {
    if (typeof document === 'undefined') return;
    const height = Math.ceil(el.getBoundingClientRect().height);
    const root = document.documentElement.style;
    if (height > 0) {
      root.setProperty('--toast-dialog-offset', `${height + 12}px`);
      root.setProperty('--toast-page-clearance', `${height + 16}px`);
    } else {
      root.removeProperty('--toast-dialog-offset');
      root.removeProperty('--toast-page-clearance');
    }
  }

  $effect(() => {
    const el = regionEl;
    // Track reactive state so clearance updates whenever the stack changes.
    void count;
    void expanded;
    if (!el) return;
    syncClearance(el);
    if (typeof ResizeObserver === 'undefined') {
      return () => {
        if (typeof document !== 'undefined') {
          document.documentElement.style.removeProperty('--toast-dialog-offset');
          document.documentElement.style.removeProperty('--toast-page-clearance');
        }
      };
    }
    const observer = new ResizeObserver(() => syncClearance(el));
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (typeof document !== 'undefined') {
        document.documentElement.style.removeProperty('--toast-dialog-offset');
        document.documentElement.style.removeProperty('--toast-page-clearance');
      }
    };
  });

  function handlePointerEnter(event: PointerEvent): void {
    if (event.pointerType === 'mouse') hovered = true;
  }

  function handlePointerLeave(event: PointerEvent): void {
    if (event.pointerType === 'mouse') hovered = false;
  }

  function handleFocusIn(): void {
    focused = true;
  }

  function handleFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget;
    if (next instanceof Node && stackEl?.contains(next)) return;
    focused = false;
  }

  function handleStackClick(event: MouseEvent): void {
    if (count <= 1) return;
    const target = event.target;
    if (target instanceof Element && target.closest('button, a')) return;
    tappedExpanded = !tappedExpanded;
  }

  function syncInert(hidden: boolean) {
    return (node: HTMLElement) => {
      if (hidden) node.setAttribute('inert', '');
      else node.removeAttribute('inert');
    };
  }
</script>

<div class="toast-region" bind:this={regionEl}>
  {#if count > 0}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div
      class="toast-stack"
      bind:this={stackEl}
      data-count={Math.min(count, 3)}
      data-expanded={expanded ? 'true' : undefined}
      onpointerenter={handlePointerEnter}
      onpointerleave={handlePointerLeave}
      onfocusin={handleFocusIn}
      onfocusout={handleFocusOut}
      onclick={handleStackClick}
    >
      <div class="toast-stack__cards">
        {#each stackedToasts as entry (entry.toast.id)}
          <div
            class="toast-stack__item"
            data-depth={entry.depth}
            {@attach syncInert(entry.hiddenBehind)}
          >
            <Toast
              tone={entry.toast.tone}
              title={entry.toast.title}
              detail={entry.toast.detail}
              actionLabel={entry.toast.actionLabel}
              onaction={entry.toast.onaction}
              ondismiss={entry.toast.ondismiss}
            />
          </div>
        {/each}
      </div>
    </div>
  {/if}
  {@render children?.()}
</div>

<style>
  .toast-region {
    position: fixed;
    z-index: var(--z-toast);
    bottom: calc(var(--space-4) + var(--safe-bottom));
    left: calc(var(--space-4) + var(--safe-left));
    right: calc(var(--space-4) + var(--safe-right));
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    pointer-events: none;
  }
  :global(body.dialog-open) .toast-region {
    top: calc(var(--safe-top) + var(--space-2));
    bottom: auto;
  }
  .toast-stack {
    pointer-events: none;
    transition: padding-bottom var(--duration-base) var(--ease-out);
  }
  .toast-stack[data-count='2']:not([data-expanded='true']) {
    padding-bottom: 8px;
  }
  .toast-stack[data-count='3']:not([data-expanded='true']) {
    padding-bottom: 16px;
  }
  .toast-stack__cards {
    position: relative;
    pointer-events: none;
  }
  .toast-stack__item {
    pointer-events: none;
    transform-origin: center bottom;
    transition:
      transform var(--duration-base) var(--ease-out),
      opacity var(--duration-base) var(--ease-out),
      filter var(--duration-base) var(--ease-out);
  }
  .toast-stack__item[data-depth='0'] {
    position: relative;
    z-index: 3;
    transform: translateY(0) scale(1);
    opacity: 1;
    animation: toast-in var(--duration-base) var(--ease-out);
  }
  .toast-stack:not([data-expanded='true']) .toast-stack__item[data-depth='1'] {
    position: absolute;
    inset: 0;
    z-index: 2;
    transform: translateY(8px) scale(0.95);
    filter: brightness(0.9);
  }
  .toast-stack:not([data-expanded='true']) .toast-stack__item[data-depth='2'] {
    position: absolute;
    inset: 0;
    z-index: 1;
    transform: translateY(16px) scale(0.9);
    filter: brightness(0.8);
  }
  .toast-stack:not([data-expanded='true']) .toast-stack__item[data-depth='1'] :global(.toast),
  .toast-stack:not([data-expanded='true']) .toast-stack__item[data-depth='2'] :global(.toast) {
    height: 100%;
    overflow: hidden;
    pointer-events: none;
  }
  .toast-stack:not([data-expanded='true']) .toast-stack__item[data-depth='1'] :global(.toast > *),
  .toast-stack:not([data-expanded='true']) .toast-stack__item[data-depth='2'] :global(.toast > *) {
    opacity: 0;
    pointer-events: none;
  }
  .toast-stack[data-expanded='true'] .toast-stack__cards {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  :global(body.dialog-open) .toast-stack[data-expanded='true'] .toast-stack__cards {
    flex-direction: column-reverse;
  }
  .toast-stack[data-expanded='true'] .toast-stack__item {
    position: relative;
    inset: auto;
    z-index: auto;
    transform: none;
    filter: none;
    opacity: 1;
  }
  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translateY(6px) scale(0.98);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }
  @media (min-width: 640px) {
    .toast-region {
      bottom: calc(var(--space-6) + var(--safe-bottom));
      left: auto;
      right: calc(var(--space-6) + var(--safe-right));
      width: min(22rem, calc(100% - 2 * var(--space-6) - var(--safe-left) - var(--safe-right)));
    }
    :global(body.dialog-open) .toast-region {
      top: calc(var(--safe-top) + var(--space-4));
      bottom: auto;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .toast-stack,
    .toast-stack__item {
      transition: none;
      animation: none;
    }
  }
</style>
