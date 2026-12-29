<script lang="ts" module>
  export type LocationSelection =
    { kind: 'location'; locationId: number } | { kind: 'dir'; dir: string };
</script>

<script lang="ts">
  import type { Location } from '../lib/api/types';
  import { t } from '../lib/strings';
  import Icon from './Icon.svelte';
  import { locationSpriteName } from './IconPicker.svelte';

  interface Props {
    labelId: string;
    locations: Location[];
    selected: LocationSelection | null;
    oneOffDir?: string | null;
    disabled?: boolean;
    onSelect: (next: LocationSelection) => void;
    onOther: () => void;
  }

  let {
    labelId,
    locations,
    selected,
    oneOffDir = null,
    disabled = false,
    onSelect,
    onOther,
  }: Props = $props();

  let root: HTMLDivElement | undefined = $state();

  const hasOneOff = $derived(oneOffDir !== null && oneOffDir !== '');
  const radioCount = $derived(locations.length + (hasOneOff ? 1 : 0));

  const selectedIndex = $derived.by(() => {
    if (!selected) return 0;
    if (selected.kind === 'location') {
      const index = locations.findIndex((location) => location.id === selected.locationId);
      return index >= 0 ? index : 0;
    }
    if (hasOneOff && selected.dir === oneOffDir) return locations.length;
    return 0;
  });

  const rovingIndex = $derived(Math.min(selectedIndex, Math.max(0, radioCount - 1)));

  function isLocationSelected(location: Location): boolean {
    return selected?.kind === 'location' && selected.locationId === location.id;
  }

  const oneOffSelected = $derived(
    hasOneOff && selected?.kind === 'dir' && selected.dir === oneOffDir,
  );

  function radioButtons(): HTMLButtonElement[] {
    if (!root) return [];
    return Array.from(root.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
  }

  function selectIndex(index: number, focus: boolean): void {
    if (disabled) return;
    const buttons = radioButtons();
    const target = buttons[index];
    if (!target) return;
    if (index < locations.length) {
      const location = locations[index];
      if (location) onSelect({ kind: 'location', locationId: location.id });
    } else if (hasOneOff && oneOffDir) {
      onSelect({ kind: 'dir', dir: oneOffDir });
    }
    if (focus) target.focus();
  }

  function handleKeydown(event: KeyboardEvent, index: number): void {
    if (disabled) return;
    const count = radioCount;
    if (count === 0) return;
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = (index + 1) % count;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (index - 1 + count) % count;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = count - 1;
    }
    if (next === null) return;
    event.preventDefault();
    selectIndex(next, true);
  }

  function handleOther(): void {
    if (disabled) return;
    onOther();
  }
</script>

<div class="location-chips" role="radiogroup" aria-labelledby={labelId} bind:this={root}>
  {#each locations as location, index (location.id)}
    <button
      class="chip"
      type="button"
      role="radio"
      aria-checked={isLocationSelected(location)}
      tabindex={index === rovingIndex ? 0 : -1}
      data-available={location.available ? undefined : 'false'}
      title={location.available ? undefined : t('loc.unavailable')}
      {disabled}
      onclick={() => selectIndex(index, true)}
      onkeydown={(event) => handleKeydown(event, index)}
    >
      {#if location.available}
        <Icon name={locationSpriteName(location.icon)} />
      {:else}
        <Icon name="warning" />
      {/if}
      <span class="chip__text">
        {location.name}{#if !location.available}<span class="visually-hidden"
            >, {t('loc.unavailable')}</span
          >{/if}
      </span>
    </button>
  {/each}
  {#if hasOneOff && oneOffDir}
    <button
      class="chip"
      type="button"
      role="radio"
      aria-checked={oneOffSelected}
      tabindex={locations.length === rovingIndex ? 0 : -1}
      {disabled}
      onclick={() => selectIndex(locations.length, true)}
      onkeydown={(event) => handleKeydown(event, locations.length)}
    >
      <Icon name="loc-folder" />
      <span class="chip__text mono">{oneOffDir}</span>
    </button>
  {/if}
  <button
    class="chip chip--action"
    type="button"
    aria-haspopup="dialog"
    {disabled}
    onclick={handleOther}
  >
    <Icon name="loc-folder" />
    <span class="chip__text">{t('add.other')}</span>
  </button>
</div>

<style>
  .location-chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--size-touch);
    max-width: 100%;
    padding: var(--space-2) var(--space-4) var(--space-2) var(--space-3);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-full);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-medium);
    color: var(--color-text);
    text-align: left;
    transition:
      background-color var(--duration-fast) var(--ease-out),
      border-color var(--duration-fast) var(--ease-out);
  }
  .chip :global(.icon) {
    color: var(--color-text-2);
  }
  .chip__text {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .chip[aria-checked='true'] {
    background: var(--color-accent-soft);
    border-color: var(--color-accent-text);
    box-shadow: inset 0 0 0 1px var(--color-accent-text);
  }
  .chip[aria-checked='true'] :global(.icon) {
    color: var(--color-accent-text);
  }
  .chip[data-available='false'] :global(.icon) {
    color: var(--color-warning);
  }
  .chip--action {
    border-style: dashed;
    color: var(--color-text-2);
  }
  .chip:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  @media (hover: hover) {
    .chip:not([aria-checked='true']):hover:not(:disabled) {
      background: var(--color-surface-3);
    }
  }
</style>
