<script lang="ts" module>
  let fieldId = 0;
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  interface FieldLink {
    describedBy?: string;
    invalid: boolean;
  }

  interface Props {
    label: string;
    forId?: string;
    hint?: string;
    error?: string;
    children?: Snippet<[FieldLink]>;
  }

  let { label, forId, hint, error, children }: Props = $props();

  const baseId = `field-${++fieldId}`;
  const hintId = $derived(forId ? `${forId}-hint` : `${baseId}-hint`);
  const errorId = $derived(forId ? `${forId}-error` : `${baseId}-error`);
  const describedBy = $derived(error ? errorId : hint ? hintId : undefined);
  const invalid = $derived(Boolean(error));
</script>

<div class="field">
  <label class="field__label" for={forId}>{label}</label>
  {@render children?.({ describedBy, invalid })}
  {#if error}
    <p class="field__error" id={errorId}><Icon name="error" />{error}</p>
  {:else if hint}
    <p class="field__hint" id={hintId}>{hint}</p>
  {/if}
</div>

<style>
  .field {
    display: block;
  }
  .field__label {
    display: block;
    margin-bottom: var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-semibold);
  }
  .field__hint {
    margin-top: var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-text-3);
  }
  .field__error {
    display: flex;
    gap: var(--space-2);
    margin-top: var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-danger);
  }
</style>
