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
    min-height: var(--size-control);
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
    --track-width: 2rem;
    --track-height: 1.125rem;
    flex: none;
    position: relative;
    width: var(--track-width);
    height: var(--size-control);
    border-radius: var(--radius-sm);
  }
  .switch::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: calc(50% - var(--track-height) / 2);
    height: var(--track-height);
    border-radius: calc(var(--track-height) / 2);
    border: 1px solid var(--color-border-strong);
    transition: background-color var(--duration-base) var(--ease-out);
  }
  .switch::after {
    content: '';
    position: absolute;
    left: 3px;
    top: calc(50% - var(--track-height) / 2 + 3px);
    width: calc(var(--track-height) - 6px);
    height: calc(var(--track-height) - 6px);
    border-radius: 50%;
    background: var(--color-text-2);
    transition:
      transform var(--duration-base) var(--ease-out),
      background-color var(--duration-base) var(--ease-out);
  }
  .switch[aria-checked='true']::before {
    background: var(--color-text);
    border-color: var(--color-text);
  }
  .switch[aria-checked='true']::after {
    transform: translateX(calc(var(--track-width) - var(--track-height)));
    background: var(--color-bg);
  }
  .switch:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  @media (pointer: coarse) {
    .switch {
      --track-width: 2.75rem;
      --track-height: 1.625rem;
    }
  }
</style>
