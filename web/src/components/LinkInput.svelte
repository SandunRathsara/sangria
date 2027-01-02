<script lang="ts" module>
  let linkInputId = 0;
</script>

<script lang="ts">
  import { ApiError, createTorrentProbe, deleteProbe } from '../lib/api/client';
  import type { Probe, RejectedLink } from '../lib/api/types';
  import { readClipboardRaw } from '../lib/clipboard';
  import { parseLinkBatch } from '../lib/links';
  import { t } from '../lib/strings';
  import { probesStore } from '../lib/stores/probes.svelte';
  import { toastsStore } from '../lib/stores/toasts.svelte';
  import Button from './Button.svelte';
  import Icon from './Icon.svelte';
  import InvalidLineList from './InvalidLineList.svelte';

  const MAX_TORRENT_BYTES = 4 * 1024 * 1024;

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
    onTorrentProbes?: (probes: Probe[], errors: string[], sessionToken: number) => void;
    getSessionToken?: () => number;
    onUploadingChange?: (uploading: boolean, sessionToken: number) => void;
    discardProbes?: (probes: Probe[]) => Promise<void> | void;
    externalDropFiles?: File[] | null;
    onExternalDropHandled?: () => void;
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
    onTorrentProbes,
    getSessionToken,
    onUploadingChange,
    discardProbes,
    externalDropFiles = null,
    onExternalDropHandled,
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
  let fileInputEl = $state<HTMLInputElement | undefined>();
  let uploading = $state(false);
  let torrentErrors = $state<string[]>([]);
  let dragActive = $state(false);
  let dragDepth = 0;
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

  async function readFileBytes(file: File): Promise<Uint8Array> {
    if (typeof file.arrayBuffer === 'function') {
      const buffer = await file.arrayBuffer();
      return new Uint8Array(buffer);
    }
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) resolve(new Uint8Array(reader.result));
        else reject(new Error('Could not read file'));
      };
      reader.onerror = () => reject(reader.error ?? new Error('Could not read file'));
      reader.readAsArrayBuffer(file);
    });
  }

  async function readFileBase64(file: File): Promise<string> {
    const bytes = await readFileBytes(file);
    let binary = '';
    const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      const chunk = bytes.subarray(offset, Math.min(bytes.length, offset + chunkSize));
      binary += String.fromCharCode(...chunk);
    }
    return btoa(binary);
  }

  function isSessionChanged(token: number): boolean {
    return getSessionToken !== undefined && getSessionToken() !== token;
  }

  async function discardCreatedProbes(probes: Probe[]): Promise<void> {
    for (const probe of probes) probesStore.remove(probe.id);
    if (discardProbes) {
      await discardProbes(probes);
      return;
    }
    await Promise.all(
      probes.map(async (probe) => {
        try {
          await deleteProbe(probe.id);
        } catch {
          // Ignoring cleanup errors is fine; the probe expires on its own.
        }
      }),
    );
  }

  async function processTorrentFiles(files: File[]): Promise<void> {
    if (disabled || uploading || files.length === 0) return;
    const sessionToken = getSessionToken?.() ?? 0;
    uploading = true;
    torrentErrors = [];
    onUploadingChange?.(true, sessionToken);
    const probes: Probe[] = [];
    const errors: string[] = [];
    try {
      for (const file of files) {
        if (isSessionChanged(sessionToken)) break;
        if (file.size > MAX_TORRENT_BYTES) {
          errors.push(t('add.torrentTooLarge', { name: file.name }));
          continue;
        }
        try {
          const torrent_base64 = await readFileBase64(file);
          if (isSessionChanged(sessionToken)) break;
          const probe = await createTorrentProbe({ filename: file.name, torrent_base64 });
          probes.push(probe);
          if (isSessionChanged(sessionToken)) break;
        } catch (error) {
          if (isSessionChanged(sessionToken)) break;
          if (error instanceof ApiError && error.code === 'bad_torrent') {
            errors.push(t('add.torrentInvalid', { name: file.name }));
          } else if (error instanceof ApiError && error.code === 'body_too_large') {
            errors.push(t('add.torrentTooLarge', { name: file.name }));
          } else {
            toastsStore.push({ tone: 'danger', title: t('toast.actionFailed') });
          }
        }
      }
    } finally {
      uploading = false;
      onUploadingChange?.(false, sessionToken);
    }
    if (isSessionChanged(sessionToken)) {
      if (probes.length > 0) await discardCreatedProbes(probes);
      return;
    }
    for (const probe of probes) probesStore.upsert(probe);
    torrentErrors = errors;
    if (probes.length > 0) onTorrentProbes?.(probes, errors, sessionToken);
  }

  async function handleFileInput(
    event: Event & { currentTarget: HTMLInputElement },
  ): Promise<void> {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = '';
    await processTorrentFiles(files);
  }

  function hasDraggedFiles(event: DragEvent): boolean {
    const transfer = event.dataTransfer;
    if (!transfer) return false;
    if ((transfer.files?.length ?? 0) > 0) return true;
    const types = transfer.types;
    if (!types) return false;
    return Array.from(types).includes('Files');
  }

  function handleDragEnter(event: DragEvent): void {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    if (disabled || uploading) return;
    dragDepth += 1;
    dragActive = true;
  }

  function handleDragOver(event: DragEvent): void {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    if (disabled || uploading) return;
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    dragActive = true;
  }

  function handleDragLeave(event: DragEvent): void {
    if (!hasDraggedFiles(event)) return;
    if (dragDepth > 0) dragDepth -= 1;
    if (dragDepth === 0) dragActive = false;
  }

  async function handleDrop(event: DragEvent): Promise<void> {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    dragActive = false;
    if (disabled || uploading) return;
    const files = Array.from(event.dataTransfer?.files ?? []);
    await processTorrentFiles(files);
  }

  $effect(() => {
    const dropped = externalDropFiles;
    if (!dropped || dropped.length === 0) return;
    onExternalDropHandled?.();
    void processTorrentFiles(dropped);
  });
</script>

<div
  class="link-input"
  role="group"
  data-dragging={dragActive ? 'true' : undefined}
  ondragenter={handleDragEnter}
  ondragover={handleDragOver}
  ondragleave={handleDragLeave}
  ondrop={(event) => void handleDrop(event)}
>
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
  <div class="link-input__drop" data-dragging={dragActive ? 'true' : undefined}>
    <!-- Omit `accept`: iOS/iPadOS has no built-in UTI for .torrent, so
         setting accept=".torrent,application/x-bittorrent" greys out .torrent
         files in the Files picker. Size and bencode are validated on upload. -->
    <input
      bind:this={fileInputEl}
      hidden
      type="file"
      multiple
      tabindex="-1"
      aria-hidden="true"
      disabled={disabled || uploading}
      onchange={handleFileInput}
    />
    <Button
      variant="secondary"
      icon="plus"
      disabled={disabled || uploading}
      busy={uploading}
      onclick={() => fileInputEl?.click()}
    >
      {t('add.uploadTorrent')}
    </Button>
    <span class="link-input__drop-hint">{t('add.dropHint')}</span>
  </div>
  {#if torrentErrors.length > 0}
    <ul class="link-input__torrent-errors" role="alert">
      {#each torrentErrors as message, index (index)}
        <li class="field__error"><Icon name="error" />{message}</li>
      {/each}
    </ul>
  {/if}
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
    min-height: var(--size-control);
    margin-bottom: var(--space-1);
  }
  .field__label {
    display: block;
    margin: 0;
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-medium);
  }
  .link-input__top-actions {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }
  .input {
    width: 100%;
    min-width: 0;
    padding: var(--space-2);
    background: var(--color-bg);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-md);
    font-size: var(--text-input);
    line-height: var(--leading-md);
    display: block;
    resize: none;
    overflow-wrap: anywhere;
  }
  .input::placeholder {
    color: var(--color-text-2);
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
    color: var(--color-text-2);
  }
  .link-input__drop {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin-top: var(--space-3);
    padding: var(--space-2);
    border: 1px dashed var(--color-border);
    border-radius: var(--radius-md);
    transition:
      background-color var(--duration-fast) var(--ease-out),
      border-color var(--duration-fast) var(--ease-out);
  }
  .link-input[data-dragging='true'] .link-input__drop {
    background: var(--color-surface-2);
    border-color: var(--color-text-2);
  }
  .link-input__drop-hint {
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-text-2);
  }
  .link-input__torrent-errors {
    display: grid;
    gap: var(--space-1);
    margin-top: var(--space-2);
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
