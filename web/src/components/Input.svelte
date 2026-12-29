<script lang="ts">
  interface Props {
    id?: string;
    value: string;
    type?: string;
    placeholder?: string;
    mono?: boolean;
    invalid?: boolean;
    disabled?: boolean;
    readonly?: boolean;
    describedBy?: string;
    oninput?: (event: Event & { currentTarget: HTMLInputElement }) => void;
    onkeydown?: (event: KeyboardEvent) => void;
    onblur?: (event: FocusEvent) => void;
  }

  let {
    id,
    value,
    type = 'text',
    placeholder,
    mono = false,
    invalid = false,
    disabled = false,
    readonly = false,
    describedBy,
    oninput,
    onkeydown,
    onblur,
  }: Props = $props();
</script>

<input
  class={mono ? 'input input--mono' : 'input'}
  {id}
  {type}
  {value}
  {placeholder}
  {disabled}
  {readonly}
  aria-invalid={invalid ? 'true' : undefined}
  aria-describedby={describedBy}
  oninput={(event) => oninput?.(event)}
  onkeydown={(event) => onkeydown?.(event)}
  onblur={(event) => onblur?.(event)}
/>

<style>
  .input {
    width: 100%;
    min-width: 0;
    min-height: var(--size-touch);
    padding: var(--space-2) var(--space-3);
    background: var(--color-surface-2);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-md);
    font-size: var(--text-md);
    line-height: var(--leading-md);
  }
  .input::placeholder {
    color: var(--color-text-3);
    opacity: 1;
  }
  .input:focus-visible {
    outline-offset: -1px;
  }
  .input[aria-invalid='true'] {
    border-color: var(--color-danger);
  }
  .input:disabled {
    opacity: 0.45;
  }
  .input--mono {
    font-family: var(--font-mono);
  }
  :global(textarea.input) {
    display: block;
    resize: none;
    overflow-wrap: anywhere;
  }
</style>
