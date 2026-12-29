<script lang="ts" module>
  export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-quiet';
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Icon from './Icon.svelte';

  interface Props extends Omit<
    HTMLButtonAttributes,
    'onclick' | 'type' | 'disabled' | 'title' | 'children' | 'aria-keyshortcuts'
  > {
    variant?: ButtonVariant;
    icon?: string;
    block?: boolean;
    disabled?: boolean;
    busy?: boolean;
    type?: 'button' | 'submit' | 'reset';
    title?: string;
    ariaKeyshortcuts?: string;
    onclick?: (event: MouseEvent) => void;
    children?: Snippet;
  }

  let {
    variant = 'secondary',
    icon,
    block = false,
    disabled = false,
    busy = false,
    type = 'button',
    title,
    ariaKeyshortcuts,
    onclick,
    children,
    class: className,
    ...rest
  }: Props = $props();

  const classes = $derived(
    `button button--${variant}${block ? ' button--block' : ''}${className ? ` ${className}` : ''}`,
  );

  function handleClick(event: MouseEvent) {
    if (busy || disabled) return;
    onclick?.(event);
  }
</script>

<button
  {...rest}
  class={classes}
  {type}
  {disabled}
  aria-busy={busy ? 'true' : undefined}
  {title}
  aria-keyshortcuts={ariaKeyshortcuts}
  onclick={handleClick}
>
  {#if busy}
    <Icon name="spinner" spin />
  {:else if icon}
    <Icon name={icon} />
  {/if}
  {@render children?.()}
</button>
