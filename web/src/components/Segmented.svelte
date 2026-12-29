<script lang="ts">
  interface Option {
    value: string;
    label: string;
  }

  interface Props {
    label: string;
    options: Option[];
    value: string;
    disabled?: boolean;
    onchange: (value: string) => void;
  }

  let { label, options, value, disabled = false, onchange }: Props = $props();

  let root: HTMLDivElement | undefined = $state();

  function select(index: number) {
    if (disabled) return;
    const option = options[index];
    if (!option) return;
    if (option.value !== value) onchange(option.value);
    const buttons = root?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons?.[index]?.focus();
  }

  function handleKeydown(event: KeyboardEvent, index: number) {
    if (disabled) return;
    const last = options.length - 1;
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = index === last ? 0 : index + 1;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = index === 0 ? last : index - 1;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = last;
    }
    if (next === null) return;
    event.preventDefault();
    select(next);
  }
</script>

<div class="segmented" role="radiogroup" aria-label={label} bind:this={root}>
  {#each options as option, index (option.value)}
    <button
      class="segmented__option"
      type="button"
      role="radio"
      aria-checked={option.value === value}
      tabindex={option.value === value ? 0 : -1}
      {disabled}
      onclick={() => select(index)}
      onkeydown={(event) => handleKeydown(event, index)}
    >
      {option.label}
    </button>
  {/each}
</div>

<style>
  .segmented {
    display: flex;
    gap: var(--space-1);
    padding: var(--space-1);
    background: var(--color-surface-2);
    border-radius: var(--radius-lg);
  }
  .segmented__option {
    flex: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    min-height: var(--size-touch);
    border-radius: var(--radius-md);
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
    color: var(--color-text-2);
  }
  .segmented__option[aria-checked='true'] {
    background: var(--color-accent);
    color: var(--color-on-accent);
    font-weight: var(--weight-semibold);
  }
  .segmented__option:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
</style>
