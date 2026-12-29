<script lang="ts" module>
  let checkboxId = 0;
</script>

<script lang="ts">
  interface Props {
    checked: boolean;
    disabled?: boolean;
    label: string;
    hint?: string;
    onchange: (checked: boolean) => void;
  }

  let { checked, disabled = false, label, hint, onchange }: Props = $props();

  const hintId = `checkbox-${++checkboxId}-hint`;

  function handleChange(event: Event & { currentTarget: HTMLInputElement }) {
    onchange(event.currentTarget.checked);
  }
</script>

<label class="checkbox">
  <input
    class="checkbox__input"
    type="checkbox"
    {checked}
    {disabled}
    aria-describedby={hint ? hintId : undefined}
    onchange={handleChange}
  />
  <span>
    {label}
    {#if hint}
      <span class="checkbox__hint" id={hintId}>{hint}</span>
    {/if}
  </span>
</label>

<style>
  .checkbox {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
    min-height: var(--size-touch);
    padding: var(--space-2) 0;
    cursor: pointer;
    color: var(--color-text);
  }
  .checkbox__input {
    appearance: none;
    -webkit-appearance: none;
    flex: none;
    width: 1.5rem;
    height: 1.5rem;
    margin: 0;
    border: 2px solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .checkbox__input::before {
    content: '';
    width: 0.375rem;
    height: 0.75rem;
    margin-top: -0.125rem;
    border: solid var(--color-on-accent);
    border-width: 0 2px 2px 0;
    transform: rotate(45deg);
    opacity: 0;
  }
  .checkbox__input:checked {
    background: var(--color-accent);
    border-color: var(--color-accent-text);
  }
  .checkbox__input:checked::before {
    opacity: 1;
  }
  .checkbox__hint {
    display: block;
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-text-2);
    overflow-wrap: anywhere;
  }
</style>
