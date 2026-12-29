<script lang="ts" module>
  export const LOCATION_ICONS = [
    'folder',
    'download',
    'film',
    'tv',
    'music',
    'image',
    'book',
    'document',
    'package',
    'game',
    'archive',
    'drive',
  ] as const;

  export type LocationIconKey = (typeof LOCATION_ICONS)[number];

  export function locationSpriteName(icon: string): string {
    return (LOCATION_ICONS as readonly string[]).includes(icon) ? `loc-${icon}` : 'loc-folder';
  }
</script>

<script lang="ts">
  import Icon from './Icon.svelte';
  import { t } from '../lib/strings';
  import type { StringKey } from '../lib/strings';

  interface Props {
    value: string;
    disabled?: boolean;
    onchange: (icon: string) => void;
  }

  let { value, disabled = false, onchange }: Props = $props();

  let root: HTMLDivElement | undefined = $state();

  const effectiveValue = $derived(
    (LOCATION_ICONS as readonly string[]).includes(value) ? value : 'folder',
  );

  function labelFor(key: LocationIconKey): string {
    return t(`locIcon.${key}` as StringKey);
  }

  function select(index: number): void {
    if (disabled) return;
    const key = LOCATION_ICONS[index];
    if (!key) return;
    if (key !== value) onchange(key);
    const buttons = root?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons?.[index]?.focus();
  }

  function handleKeydown(event: KeyboardEvent, index: number): void {
    if (disabled) return;
    const last = LOCATION_ICONS.length - 1;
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

<div class="icon-picker" role="radiogroup" aria-label={t('loc.icon')} bind:this={root}>
  {#each LOCATION_ICONS as key, index (key)}
    <button
      class="icon-picker__option"
      type="button"
      role="radio"
      aria-checked={key === effectiveValue}
      aria-label={labelFor(key)}
      tabindex={key === effectiveValue ? 0 : -1}
      {disabled}
      onclick={() => select(index)}
      onkeydown={(event) => handleKeydown(event, index)}
    >
      <Icon name={locationSpriteName(key)} />
    </button>
  {/each}
</div>

<style>
  .icon-picker {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--size-touch), 1fr));
    gap: var(--space-2);
  }
  .icon-picker__option {
    display: grid;
    place-items: center;
    height: var(--size-touch);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    color: var(--color-text-2);
    background: var(--color-surface-2);
  }
  .icon-picker__option[aria-checked='true'] {
    background: var(--color-accent-soft);
    border-color: var(--color-accent-text);
    color: var(--color-accent-text);
    box-shadow: inset 0 0 0 1px var(--color-accent-text);
  }
  .icon-picker__option:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  @media (hover: hover) {
    .icon-picker__option:not([aria-checked='true']):hover:not(:disabled) {
      background: var(--color-surface-3);
    }
  }
</style>
