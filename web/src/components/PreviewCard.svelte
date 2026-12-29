<script lang="ts" module>
  let previewCardId = 0;
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import type { Location, Probe } from '../lib/api/types';
  import { formatBytes, formatElapsed } from '../lib/format';
  import { STRINGS, t, type StringKey } from '../lib/strings';
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import Icon from './Icon.svelte';
  import IconButton from './IconButton.svelte';
  import Input from './Input.svelte';
  import { locationSpriteName } from './IconPicker.svelte';
  import LocationChips, { type LocationSelection } from './LocationChips.svelte';
  import Notice from './Notice.svelte';

  interface Props {
    probe: Probe;
    batchMode: boolean;
    locations: Location[];
    selection: LocationSelection | null;
    oneOffDir?: string | null;
    overriddenLocation?: boolean;
    starting?: boolean;
    retrying?: boolean;
    startError?: string | null;
    nowMs?: number;
    onSelectLocation: (next: LocationSelection) => void;
    onOpenOther: () => void;
    onStart: (overrideName: string | null) => void;
    onNameChange?: (overrideName: string | null) => void;
    onRetry: () => void;
    onCancel: () => void;
  }

  let {
    probe,
    batchMode,
    locations,
    selection,
    oneOffDir = null,
    overriddenLocation = false,
    starting = false,
    retrying = false,
    startError = null,
    nowMs,
    onSelectLocation,
    onOpenOther,
    onStart,
    onNameChange,
    onRetry,
    onCancel,
  }: Props = $props();

  const instanceId = ++previewCardId;
  const nameInputId = `preview-name-${instanceId}`;
  const saveLabelId = `preview-save-to-${instanceId}`;

  let editedName = $state<string | null>(null);
  let renameOpen = $state(false);
  let renameValue = $state('');
  let chipsOpen = $state(false);
  let cardEl: HTMLElement | undefined = $state();

  const kindLabel = $derived(t(`kind.${probe.kind}` as StringKey));
  const displayName = $derived(editedName ?? probe.name);
  const elapsedMs = $derived(Math.max(0, (nowMs ?? Date.now()) - probe.started_at_ms));
  const isProbingMagnet = $derived(probe.kind === 'magnet' && probe.status === 'probing');
  const slowMagnet = $derived(isProbingMagnet && elapsedMs >= 60_000);
  const probeStatusText = $derived(
    probe.peers !== null && probe.peers > 0
      ? t('preview.probingPeers', { count: probe.peers })
      : t('preview.probingMagnet'),
  );

  const nameError = $derived.by((): string | null => {
    if (!renameOpen) return null;
    const value = renameValue;
    if (value.length === 0) return t('nameError.empty');
    if (value.includes('/') || value.includes('\\')) return t('nameError.separator');
    if (value === '.' || value === '..') return t('nameError.reserved');
    return null;
  });

  const startDisabled = $derived(
    starting || (probe.kind !== 'magnet' && renameOpen && nameError !== null),
  );

  const currentSelection = $derived.by(() => {
    if (selection?.kind === 'location') {
      const location = locations.find((item) => item.id === selection.locationId);
      if (location) {
        return {
          icon: locationSpriteName(location.icon),
          text: location.name,
          mono: false,
        };
      }
      return { icon: 'loc-folder', text: t('common.unknown'), mono: false };
    }
    if (selection?.kind === 'dir') {
      return { icon: 'loc-folder', text: selection.dir, mono: true };
    }
    return { icon: 'loc-folder', text: t('common.unknown'), mono: false };
  });

  function probeErrorMessage(): string {
    const code = probe.error?.code ?? 'unknown';
    const candidate = `probeError.${code}`;
    if (!(candidate in STRINGS)) return t('probeError.unknown');
    const key = candidate as StringKey;
    const template: string = STRINGS[key];
    if (template.includes('{host}') && probe.host === null) return t('probeError.unknown');
    return t(key, { host: probe.host ?? t('common.unknown') });
  }

  async function openRename(): Promise<void> {
    if (probe.kind === 'magnet' || probe.status !== 'ready' || starting) return;
    renameValue = displayName;
    renameOpen = true;
    await tick();
    const input = cardEl?.querySelector<HTMLInputElement>('.field__row input');
    if (!input) return;
    input.focus();
    const dot = renameValue.lastIndexOf('.');
    const end = dot > 0 ? dot : renameValue.length;
    input.setSelectionRange(0, end);
  }

  function applyRename(): void {
    if (nameError !== null) return;
    const nextName = renameValue === probe.name ? null : renameValue;
    editedName = nextName;
    renameOpen = false;
    onNameChange?.(nextName);
  }

  function cancelRename(): void {
    renameOpen = false;
  }

  function handleRenameKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      applyRename();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancelRename();
    }
  }

  function emitStart(): void {
    if (starting || startDisabled) return;
    if (probe.kind !== 'magnet' && renameOpen) {
      if (nameError !== null) return;
      applyRename();
    }
    if (probe.kind === 'magnet') {
      onStart(null);
      return;
    }
    const finalName = editedName ?? probe.name;
    onStart(finalName !== probe.name ? finalName : null);
  }

  function handleSelectLocation(next: LocationSelection): void {
    if (starting) return;
    onSelectLocation(next);
  }

  function handleOpenOther(): void {
    if (starting) return;
    onOpenOther();
  }

  function handleChipSelectInBatch(next: LocationSelection): void {
    if (starting) return;
    onSelectLocation(next);
  }
</script>

{#snippet locationPicker()}
  {#if !batchMode}
    <div class="save-to">
      <span class="save-to__label" id={saveLabelId}>{t('add.saveTo')}</span>
      <LocationChips
        labelId={saveLabelId}
        {locations}
        selected={selection}
        {oneOffDir}
        disabled={starting}
        onSelect={handleSelectLocation}
        onOther={handleOpenOther}
      />
    </div>
  {:else if chipsOpen}
    <div class="save-to">
      <span class="save-to__label" id={saveLabelId}>{t('add.saveTo')}</span>
      <LocationChips
        labelId={saveLabelId}
        {locations}
        selected={selection}
        {oneOffDir}
        disabled={starting}
        onSelect={handleChipSelectInBatch}
        onOther={handleOpenOther}
      />
    </div>
  {:else}
    <div class="save-to save-to--compact" data-overridden={overriddenLocation ? 'true' : undefined}>
      <span class="save-to__label">{t('add.saveTo')}</span>
      <span class="save-to__current">
        <Icon name={currentSelection.icon} size="sm" />
        <span class={currentSelection.mono ? 'mono' : undefined}>{currentSelection.text}</span>
      </span>
      <Button variant="ghost" disabled={starting} onclick={() => (chipsOpen = true)}>
        {t('add.changeLocation')}
      </Button>
    </div>
  {/if}
{/snippet}

{#snippet startErrorNotice()}
  {#if startError}
    <Notice tone="danger" title={startError} />
  {/if}
{/snippet}

<article
  class="preview-card"
  data-state={probe.status}
  aria-label={displayName}
  aria-busy={probe.status === 'probing' ? 'true' : undefined}
  bind:this={cardEl}
>
  <div class="preview-card__head">
    {#if probe.status === 'failed'}
      <span class="tile" data-tone="danger">
        <Icon name="error" />
      </span>
    {:else if probe.kind === 'magnet'}
      <span class="tile" data-tone="accent">
        <Icon name="magnet" />
      </span>
    {:else}
      <span class="tile" data-tone={probe.status === 'ready' ? 'accent' : undefined}>
        <Icon name={probe.kind === 'ftp' ? 'ftp' : 'http'} />
      </span>
    {/if}
    <div class="preview-card__text">
      {#if probe.status === 'failed'}
        <h3 class="preview-card__name">{probe.name}</h3>
        <p class="preview-card__link mono">{probe.source}</p>
      {:else}
        <h3 class="preview-card__name">{displayName}</h3>
        {#if probe.status === 'probing'}
          {#if probe.kind === 'magnet'}
            <p class="preview-card__facts dot-line">
              <span class="preview-card__size num">
                {probe.total_bytes !== null ? formatBytes(probe.total_bytes) : t('size.unknown')}
              </span>
              <span>{t('kind.magnet')}</span>
            </p>
            <p class="preview-card__probe" role="status">
              <Icon name="spinner" size="sm" spin />
              <span class="dot-line">
                <span>{probeStatusText}</span>
                <span aria-hidden="true">
                  {t('preview.elapsed', { time: formatElapsed(elapsedMs) })}
                </span>
              </span>
            </p>
          {:else}
            <p class="preview-card__facts dot-line">
              <span>{kindLabel}</span>
              <span>{probe.host ?? t('common.unknown')}</span>
            </p>
            <span class="skeleton skeleton--half preview-card__skeleton"></span>
            <p class="preview-card__probe" role="status">
              <Icon name="spinner" size="sm" spin />
              <span>{t('preview.probing')}</span>
            </p>
          {/if}
        {:else if probe.status === 'ready'}
          <p class="preview-card__facts dot-line">
            <span class="preview-card__size num">
              {probe.total_bytes !== null ? formatBytes(probe.total_bytes) : t('size.unknown')}
            </span>
            <span>{kindLabel}</span>
            {#if probe.kind === 'magnet'}
              <span>
                {probe.file_count === 1
                  ? t('preview.filesOne')
                  : t('preview.files', { count: probe.file_count })}
              </span>
            {:else}
              <span>{probe.host ?? t('common.unknown')}</span>
            {/if}
          </p>
        {/if}
      {/if}
    </div>
    <div class="preview-card__head-actions">
      {#if probe.status === 'ready' && probe.kind !== 'magnet' && !renameOpen}
        <IconButton icon="edit" label={t('preview.rename')} onclick={() => void openRename()} />
      {/if}
      <IconButton
        icon="close"
        label={t('preview.cancelNamed', { name: displayName })}
        onclick={onCancel}
      />
    </div>
  </div>

  {#if probe.status === 'probing'}
    {#if probe.kind === 'magnet'}
      <div class="preview-files" aria-hidden="true">
        <div class="preview-files__item">
          <span class="skeleton skeleton--wide"></span>
        </div>
        <div class="preview-files__item">
          <span class="skeleton skeleton--half"></span>
        </div>
      </div>
      {#if slowMagnet}
        <Notice tone="info" detail={t('preview.slowMagnet')} />
        {@render locationPicker()}
        {@render startErrorNotice()}
        <div class="preview-card__actions">
          <Button variant="primary" busy={starting} onclick={() => onStart(null)}>
            {t('preview.startAnyway')}
          </Button>
        </div>
      {/if}
    {/if}
  {:else if probe.status === 'ready'}
    {#if probe.kind === 'magnet'}
      <ul class="preview-files" aria-label={t('detail.files')}>
        {#each probe.files.slice(0, 3) as file (file.path)}
          <li class="preview-files__item">
            <span class="preview-files__name">{file.path}</span>
            <span class="preview-files__size">{formatBytes(file.total_bytes)}</span>
          </li>
        {/each}
        {#if probe.file_count > 3}
          <li class="preview-files__item">
            <span class="preview-files__size">
              {t('preview.moreFiles', { count: probe.file_count - 3 })}
            </span>
          </li>
        {/if}
      </ul>
    {/if}
    {#if probe.duplicate_of !== null}
      <Notice tone="warning" detail={t('preview.duplicate')} />
    {/if}
    {#if probe.kind !== 'magnet' && renameOpen}
      <Field label={t('preview.nameLabel')} forId={nameInputId} error={nameError ?? undefined}>
        {#snippet children(field)}
          <div class="field__row">
            <Input
              id={nameInputId}
              value={renameValue}
              invalid={field.invalid}
              describedBy={field.describedBy}
              disabled={starting}
              oninput={(event) => {
                renameValue = event.currentTarget.value;
              }}
              onkeydown={handleRenameKeydown}
            />
            <Button
              variant="secondary"
              disabled={nameError !== null || starting}
              onclick={applyRename}
            >
              {t('preview.nameDone')}
            </Button>
          </div>
        {/snippet}
      </Field>
    {/if}
    {@render locationPicker()}
    {@render startErrorNotice()}
    <div class="preview-card__actions">
      <Button
        variant="primary"
        icon="loc-download"
        busy={starting}
        disabled={startDisabled}
        onclick={emitStart}
      >
        {t('add.start')}
      </Button>
    </div>
  {:else}
    <Notice tone="danger" title={probeErrorMessage()} />
    {@render locationPicker()}
    {@render startErrorNotice()}
    <div class="preview-card__actions">
      <Button variant="secondary" busy={starting} onclick={() => onStart(null)}>
        {t('preview.startAnyway')}
      </Button>
      <Button variant="primary" icon="retry" busy={retrying} onclick={onRetry}>
        {t('common.retry')}
      </Button>
    </div>
  {/if}
</article>

<style>
  .preview-card {
    padding: var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface-2);
  }
  .preview-card__head {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
  }
  .preview-card__text {
    flex: 1;
    min-width: 0;
  }
  .preview-card__name {
    font-weight: var(--weight-semibold);
    line-height: var(--leading-sm);
    overflow-wrap: anywhere;
  }
  .preview-card__facts {
    margin-top: var(--space-1);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-text-2);
  }
  .preview-card__size {
    font-weight: var(--weight-semibold);
    color: var(--color-text);
  }
  .preview-card__head-actions {
    display: flex;
    margin: calc(-1 * var(--space-2)) calc(-1 * var(--space-2)) 0 calc(-1 * var(--space-2));
  }
  .preview-card__link {
    margin-top: var(--space-1);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--color-text-2);
  }
  .preview-card > :global(.notice),
  .preview-card > :global(.field),
  .preview-card > .preview-files,
  .preview-card > .save-to {
    margin-top: var(--space-4);
  }
  .preview-card > :global(.notice) {
    background: var(--color-surface-3);
  }
  .preview-card > :global(.notice[data-tone='danger']) {
    background: var(--color-danger-soft);
  }
  .preview-card > :global(.notice[data-tone='warning']) {
    background: var(--color-warning-soft);
  }
  .preview-card__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-4);
  }
  .preview-card__actions > :global(.button) {
    flex: 1;
  }
  .preview-card__probe {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 var(--space-2);
    margin-top: var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-text-2);
    font-variant-numeric: tabular-nums;
  }
  .preview-files {
    border-radius: var(--radius-md);
    background: var(--color-surface-3);
    padding: var(--space-1) var(--space-3);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .preview-files__item {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-2) 0;
  }
  .preview-files__name {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .preview-files__size {
    color: var(--color-text-2);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .save-to__label {
    display: block;
    margin-bottom: var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-semibold);
  }
  .save-to--compact {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-sm);
  }
  .preview-card > .save-to--compact {
    margin-top: var(--space-2);
  }
  .preview-card > .save-to--compact + :global(.notice),
  .preview-card > .save-to--compact ~ .preview-card__actions {
    margin-top: var(--space-2);
  }
  .save-to--compact > :global(.button) {
    margin-right: calc(-1 * var(--space-3));
  }
  .save-to--compact .save-to__label {
    margin: 0;
    color: var(--color-text-2);
    font-weight: var(--weight-regular);
  }
  .save-to__current {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    flex: 1;
    min-width: 0;
    font-weight: var(--weight-medium);
    overflow-wrap: anywhere;
  }
  .preview-card__skeleton {
    margin-top: var(--space-2);
  }
  .field__row {
    align-items: flex-start;
  }
  .field__row :global(.button) {
    flex: none;
  }
</style>
