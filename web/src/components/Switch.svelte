<script lang="ts" module>
  let switchId = 0;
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

  const baseId = `switch-${++switchId}`;
  const labelId = `${baseId}-label`;
  const hintId = `${baseId}-hint`;

  function toggle() {
    if (disabled) return;
    onchange(!checked);
  }
</script>

<div class="switch-row">
  <div class="switch-row__text">
    <span id={labelId}>{label}</span>
    {#if hint}
      <p class="switch-row__hint" id={hintId}>{hint}</p>
    {/if}
  </div>
  <button
    class="switch"
    type="button"
    role="switch"
    aria-checked={checked}
    aria-labelledby={labelId}
    aria-describedby={hint ? hintId : undefined}
    {disabled}
    onclick={toggle}
  ></button>
</div>

<style>
  .switch-row {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    min-height: var(--size-touch);
  }
  .switch-row__text {
    flex: 1;
    min-width: 0;
  }
  .switch-row__hint {
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-text-2);
  }
  .switch {
    flex: none;
    position: relative;
    width: 3.25rem;
    height: var(--size-touch);
  }
  .switch::before {
    content: '';
    position: absolute;
    inset: 0.375rem 0;
    border-radius: var(--radius-full);
    background: var(--color-surface-3);
    border: 2px solid var(--color-border-strong);
    transition:
      background-color var(--duration-base) var(--ease-out),
      border-color var(--duration-base) var(--ease-out);
  }
  .switch::after {
    content: '';
    position: absolute;
    left: 0.375rem;
    top: 50%;
    width: 1.25rem;
    height: 1.25rem;
    margin-top: -0.625rem;
    border-radius: 50%;
    background: var(--color-text-2);
    transition:
      transform var(--duration-base) var(--ease-out),
      background-color var(--duration-base) var(--ease-out);
  }
  .switch[aria-checked='true']::before {
    background: var(--color-accent);
    border-color: var(--color-accent-text);
  }
  .switch[aria-checked='true']::after {
    transform: translateX(1.25rem);
    background: var(--color-on-accent);
  }
  .switch:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
</style>
