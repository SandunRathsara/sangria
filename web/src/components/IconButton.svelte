<script lang="ts">
  import Icon from './Icon.svelte';

  interface Props {
    icon: string;
    label: string;
    disabled?: boolean;
    expanded?: boolean;
    haspopup?: 'menu' | 'dialog' | 'true' | 'false';
    onclick?: (event: MouseEvent) => void;
    buttonEl?: HTMLButtonElement;
  }

  let {
    icon,
    label,
    disabled = false,
    expanded,
    haspopup,
    onclick,
    buttonEl = $bindable(),
  }: Props = $props();

  function handleClick(event: MouseEvent) {
    if (disabled) return;
    onclick?.(event);
  }
</script>

<button
  bind:this={buttonEl}
  class="icon-button"
  type="button"
  aria-label={label}
  {disabled}
  aria-expanded={expanded === undefined ? undefined : expanded}
  aria-haspopup={haspopup}
  onclick={handleClick}
>
  <Icon name={icon} />
</button>
