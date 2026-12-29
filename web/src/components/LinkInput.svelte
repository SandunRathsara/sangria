<script lang="ts" module>
  let linkInputId = 0;
</script>

<script lang="ts">
  import type { RejectedLink } from '../lib/api/types';
  import { readClipboardRaw } from '../lib/clipboard';
  import { parseLinkBatch } from '../lib/links';
  import { t } from '../lib/strings';
  import Button from './Button.svelte';
  import Icon from './Icon.svelte';
  import InvalidLineList from './InvalidLineList.svelte';

  interface Props {
    value: string;
    sourceBadge?: 'clipboard' | 'share' | null;
    clipboardUnavailable?: boolean;
    serverRejected?: RejectedLink[];
    serverTooMany?: boolean;
    disabled?: boolean;
    onValueChange: (next: string) => void;
    onClearBadge?: () => void;
    onPasteClick?: () => Promise<void> | void;
    onSubmit?: () => void;
  }

  let {
    value,
    sourceBadge = null,
    clipboardUnavailable = false,
    serverRejected,
    serverTooMany = false,
    disabled = false,
    onValueChange,
    onClearBadge,
    onPasteClick,
    onSubmit,
  }: Props = $props();

  const instanceId = ++linkInputId;
  const inputId = `links-${instanceId}`;
  const hintId = `links-hint-${instanceId}`;
  const errorId = `links-error-${instanceId}`;

  interface ValidationState {
    valid: number;
    rejected: RejectedLink[];
    rejectedTotal: number;
    tooMany: boolean;
  }

  let textareaEl = $state<HTMLTextAreaElement | undefined>();
  let validation = $state<ValidationState>({
    valid: 0,
    rejected: [],
    rejectedTotal: 0,
    tooMany: false,
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let typedSinceValidation = false;

  const rows = $derived(Math.min(8, Math.max(4, value.split('\n').length)));
  const hasTooMany = $derived(validation.tooMany || serverTooMany);
  const describedBy = $derived(hasTooMany ? `${hintId} ${errorId}` : hintId);

  function cancelTimer(): void {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  }

  function caretLine(current: string): number | null {
    const el = textareaEl;
    if (!el) return null;
    if (el.selectionStart !== el.selectionEnd) return null;
    const pos = Math.min(el.selectionStart ?? 0, current.length);
    let line = 1;
    for (let i = 0; i < pos; i += 1) {
      if (current.charCodeAt(i) === 10) line += 1;
    }
    return line;
  }

  function runValidation(raw: string, applyCursorRule: boolean): void {
    const batch = parseLinkBatch(raw);
    const line = applyCursorRule ? caretLine(raw) : null;
    const rejected =
      line === null ? batch.rejected : batch.rejected.filter((item) => item.line !== line);
    validation = {
      valid: batch.valid.length,
      rejected,
      rejectedTotal: batch.rejected.length,
      tooMany: batch.tooMany,
    };
  }

  $effect(() => {
    const current = value;
    const supplied = serverRejected;
    const applyCursorRule = typedSinceValidation;
    typedSinceValidation = false;
    cancelTimer();
    if (supplied) {
      const batch = parseLinkBatch(current);
      validation = {
        valid: batch.valid.length,
        rejected: supplied,
        rejectedTotal: supplied.length,
        tooMany: batch.tooMany,
      };
      return;
    }
    timer = setTimeout(() => {
      timer = undefined;
      runValidation(current, applyCursorRule);
    }, 400);
    return cancelTimer;
  });

  function handleInput(event: Event & { currentTarget: HTMLTextAreaElement }): void {
    const next = event.currentTarget.value;
    typedSinceValidation = true;
    onClearBadge?.();
    onValueChange(next);
  }

  function handleBlur(): void {
    typedSinceValidation = false;
    cancelTimer();
    runValidation(value, false);
  }

  function handleClear(): void {
    typedSinceValidation = false;
    onValueChange('');
    onClearBadge?.();
    textareaEl?.focus();
  }

  async function handlePaste(): Promise<void> {
    try {
      if (onPasteClick) {
        await onPasteClick();
      } else {
        const raw = await readClipboardRaw();
        if (raw !== null) onValueChange(raw);
      }
    } catch {
      // Fall through to the focus-only fallback.
    } finally {
      textareaEl?.focus();
    }
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      onSubmit?.();
    }
  }
</script>

<div class="link-input">
  <div class="link-input__top">
    <label class="field__label" for={inputId}>{t('add.linkLabel')}</label>
    <div class="link-input__top-actions">
      {#if sourceBadge === 'clipboard' || sourceBadge === 'share'}
        <span class="badge">
          <Icon name={sourceBadge === 'share' ? 'share' : 'paste'} size="sm" />
          {sourceBadge === 'share' ? t('add.fromShare') : t('add.fromClipboard')}
        </span>
        <Button variant="ghost" onclick={handleClear}>{t('add.clear')}</Button>
      {:else if clipboardUnavailable && value.trim() === ''}
        <Button variant="secondary" icon="paste" onclick={() => void handlePaste()}>
          {t('add.paste')}
        </Button>
      {/if}
    </div>
  </div>
  <textarea
    class="input input--mono"
    id={inputId}
    bind:this={textareaEl}
    {rows}
    placeholder={t('add.linkPlaceholder')}
    aria-describedby={describedBy}
    aria-invalid={hasTooMany ? 'true' : undefined}
    inputmode="url"
    autocapitalize="off"
    autocorrect="off"
    autocomplete="off"
    spellcheck="false"
    {disabled}
    {value}
    oninput={handleInput}
    onblur={handleBlur}
    onkeydown={handleKeydown}
  ></textarea>
  <p class="field__hint" id={hintId}>{t('add.linkHint')}</p>
  {#if hasTooMany}
    <p class="field__error" id={errorId} role="alert">
      <Icon name="error" />
      {t('invalid.tooMany')}
    </p>
  {:else if validation.rejected.length > 0}
    <p class="link-input__summary" role="status">
      {t('add.counts', {
        valid: validation.valid,
        invalid: validation.rejected.length,
      })}
    </p>
    <InvalidLineList items={validation.rejected} />
  {:else if validation.valid >= 2 && validation.rejectedTotal === 0}
    <p class="link-input__summary" role="status">
      {t('add.countValid', { valid: validation.valid })}
    </p>
  {/if}
</div>

<style>
  .link-input {
    display: block;
  }
  .link-input__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    min-height: var(--size-touch);
    margin-bottom: var(--space-1);
  }
  .field__label {
    display: block;
    margin: 0;
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-semibold);
  }
  .link-input__top-actions {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }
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
    display: block;
    resize: none;
    overflow-wrap: anywhere;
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
  .field__error :global(.icon) {
    flex: none;
  }
  .link-input__summary {
    margin-top: var(--space-3);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-text-2);
    font-variant-numeric: tabular-nums;
  }
</style>
