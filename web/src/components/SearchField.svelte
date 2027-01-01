<script lang="ts">
  import { onDestroy } from 'svelte';
  import Icon from './Icon.svelte';
  import IconButton from './IconButton.svelte';
  import { t } from '../lib/strings';

  interface Props {
    value: string;
    resultCount?: number;
    oninput: (next: string) => void;
  }

  let { value, resultCount, oninput }: Props = $props();

  let inputEl: HTMLInputElement | undefined = $state();
  let announcement = $state('');
  let pendingValue = $state('');
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;

  function cancelTimer(): void {
    if (debounceTimer !== undefined) {
      clearTimeout(debounceTimer);
      debounceTimer = undefined;
    }
  }

  function scheduleAnnouncement(nextValue: string): void {
    cancelTimer();
    pendingValue = nextValue;
    if (nextValue === '') {
      announcement = '';
      return;
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = undefined;
      if (pendingValue !== '' && resultCount !== undefined) {
        announcement = t('search.results', { count: resultCount });
      }
    }, 300);
  }

  function handleInput(next: string): void {
    oninput(next);
    scheduleAnnouncement(next);
  }

  function clearField(focusInput: boolean): void {
    oninput('');
    scheduleAnnouncement('');
    if (focusInput) inputEl?.focus();
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return;
    if (value !== '') {
      event.preventDefault();
      clearField(false);
    } else {
      inputEl?.blur();
    }
  }

  $effect(() => {
    const current = value;
    if (current !== pendingValue) {
      scheduleAnnouncement(current);
    }
  });

  onDestroy(() => {
    cancelTimer();
  });
</script>

<div class="search-field">
  <span class="search-field__icon"><Icon name="search" /></span>
  <input
    bind:this={inputEl}
    class="search-field__input"
    type="search"
    aria-label={t('search.label')}
    placeholder={t('search.placeholder')}
    {value}
    enterkeyhint="search"
    autocomplete="off"
    spellcheck="false"
    oninput={(event) => handleInput(event.currentTarget.value)}
    onkeydown={handleKeydown}
  />
  {#if value !== ''}
    <span class="search-field__clear">
      <IconButton icon="close" label={t('search.clear')} onclick={() => clearField(true)} />
    </span>
  {/if}
  <span class="visually-hidden" aria-live="polite">{announcement}</span>
</div>

<style>
  .search-field {
    position: relative;
  }
  .search-field__icon {
    position: absolute;
    left: var(--space-2);
    top: 50%;
    display: flex;
    transform: translateY(-50%);
    color: var(--color-text-2);
    pointer-events: none;
  }
  .search-field__input {
    width: 100%;
    height: var(--size-control);
    padding: 0 var(--size-control) 0 var(--space-8);
    background: var(--color-surface-2);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    font-size: var(--text-input);
  }
  .search-field__input::placeholder {
    color: var(--color-text-2);
    opacity: 1;
  }
  .search-field__input::-webkit-search-cancel-button {
    display: none;
  }
  .search-field__clear {
    position: absolute;
    right: 2px;
    top: 50%;
    display: flex;
    transform: translateY(-50%);
  }
  @media (min-width: 640px) {
    .search-field {
      justify-self: end;
      width: 100%;
      max-width: 15rem;
    }
  }
</style>
