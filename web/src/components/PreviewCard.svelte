<script lang="ts" module>
  export interface StartFailure {
    code: string;
    message: string;
    neededBytes?: number;
    availableBytes?: number;
  }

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
    selectedFiles: number[] | null;
    starting?: boolean;
    retrying?: boolean;
    startError?: StartFailure | null;
    nowMs?: number;
    onSelectLocation: (next: LocationSelection) => void;
    onOpenOther: () => void;
    onStart: (
      overrideName: string | null,
      selectFiles?: number[] | null,
      ignoreSpaceCheck?: boolean,
    ) => void;
    onSelectionChange?: (selectFiles: number[] | null) => void;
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
    selectedFiles,
    starting = false,
    retrying = false,
    startError = null,
    nowMs,
    onSelectLocation,
    onOpenOther,
    onStart,
    onSelectionChange,
    onNameChange,
    onRetry,
    onCancel,
  }: Props = $props();

  interface SelectableFile {
    index: number;
    path: string;
    total_bytes: number;
    key: string;
  }

  const instanceId = ++previewCardId;
  const nameInputId = `preview-name-${instanceId}`;
  const saveLabelId = `preview-save-to-${instanceId}`;
  const filterInputId = `preview-filter-${instanceId}`;

  let editedName = $state<string | null>(null);
  let renameOpen = $state(false);
  let renameValue = $state('');
  let chipsOpen = $state(false);
  let cardEl: HTMLElement | undefined = $state();
  let filter = $state('');
  let lastClickedIndex: number | null = null;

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

  const selectableFiles = $derived.by<SelectableFile[]>(() =>
    probe.files.map((file, index) => {
      const fileIndex = typeof file.index === 'number' ? file.index : index + 1;
      return {
        index: fileIndex,
        path: file.path,
        total_bytes: file.total_bytes,
        key: `${fileIndex}\u0000${file.path}`,
      };
    }),
  );
  const allIndexes = $derived(selectableFiles.map((file) => file.index));
  const tooManyFiles = $derived(probe.file_count > 1000);
  const filePickerActive = $derived(
    probe.status === 'ready' &&
      (probe.kind === 'torrent' || probe.kind === 'magnet') &&
      !tooManyFiles &&
      selectableFiles.length > 0,
  );
  const selectedSet = $derived.by(() => {
    const valid = new Set(allIndexes);
    if (selectedFiles === null) return valid;
    return new Set(selectedFiles.filter((index) => valid.has(index)));
  });
  const selectedCount = $derived(selectedSet.size);
  const selectedSize = $derived(
    selectableFiles.reduce(
      (sum, file) => (selectedSet.has(file.index) ? sum + file.total_bytes : sum),
      0,
    ),
  );
  const filteredFiles = $derived.by(() => {
    const query = filter.trim().toLowerCase();
    if (query === '') return selectableFiles;
    return selectableFiles.filter((file) => file.path.toLowerCase().includes(query));
  });

  const startDisabled = $derived(
    starting ||
      (probe.kind !== 'magnet' && renameOpen && nameError !== null) ||
      (filePickerActive && selectedCount === 0),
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
    if (
      probe.kind === 'magnet' ||
      probe.kind === 'torrent' ||
      probe.status !== 'ready' ||
      starting
    ) {
      return;
    }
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

  function notifySelection(next: number[] | null): void {
    onSelectionChange?.(next);
  }

  function selectAllFiles(): void {
    if (starting) return;
    lastClickedIndex = null;
    notifySelection(null);
  }

  function selectNoFiles(): void {
    if (starting) return;
    lastClickedIndex = null;
    notifySelection([]);
  }

  function handleFileToggle(index: number, shiftKey: boolean): void {
    if (starting) return;
    let current = allIndexes.filter((value) => selectedSet.has(value));
    const toggle = (value: number, wanted: boolean): void => {
      if (wanted) {
        if (!current.includes(value)) current.push(value);
      } else {
        current = current.filter((entry) => entry !== value);
      }
    };
    if (shiftKey && lastClickedIndex !== null) {
      const fromPos = filteredFiles.findIndex((file) => file.index === lastClickedIndex);
      const toPos = filteredFiles.findIndex((file) => file.index === index);
      if (fromPos >= 0 && toPos >= 0) {
        const wanted = !current.includes(index);
        const start = Math.min(fromPos, toPos);
        const end = Math.max(fromPos, toPos);
        for (let pos = start; pos <= end; pos += 1) {
          const file = filteredFiles[pos];
          if (!file) continue;
          toggle(file.index, wanted);
        }
      } else {
        toggle(index, !current.includes(index));
      }
    } else {
      toggle(index, !current.includes(index));
    }
    lastClickedIndex = index;
    const ordered = allIndexes.filter((value) => current.includes(value));
    notifySelection(ordered.length === allIndexes.length ? null : ordered);
  }

  function selectionForStart(): number[] | null {
    if (!filePickerActive) return null;
    if (selectedFiles === null) return null;
    if (selectedCount === 0) return [];
    if (selectedCount === allIndexes.length) return null;
    return allIndexes.filter((index) => selectedSet.has(index)).sort((a, b) => a - b);
  }

  function emitStart(ignoreSpaceCheck = false): void {
    if (starting || startDisabled) return;
    if (probe.kind !== 'magnet' && probe.kind !== 'torrent' && renameOpen) {
      if (nameError !== null) return;
      applyRename();
    }
    if (probe.kind === 'magnet' || probe.kind === 'torrent') {
      onStart(null, selectionForStart(), ignoreSpaceCheck);
      return;
    }
    const finalName = editedName ?? probe.name;
    onStart(finalName !== probe.name ? finalName : null, null, ignoreSpaceCheck);
  }

  async function handlePickAnother(): Promise<void> {
    if (starting) return;
    if (batchMode && !chipsOpen) {
      chipsOpen = true;
      await tick();
    }
    const target = cardEl?.querySelector<HTMLElement>(
      '.location-chips [role="radio"][tabindex="0"]',
    );
    if (!target) return;
    target.focus();
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'nearest' });
    }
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
    <Notice tone="danger" title={startError.message}>
      {#if startError.code === 'insufficient_space'}
        <div class="start-error__actions">
          <Button variant="secondary" disabled={starting} onclick={() => void handlePickAnother()}>
            {t('startError.pickAnother')}
          </Button>
          <Button
            variant="secondary"
            busy={starting}
            disabled={startDisabled}
            onclick={() => emitStart(true)}
          >
            {t('preview.startAnyway')}
          </Button>
        </div>
      {/if}
    </Notice>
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
      <span class="glyph" data-tone="danger">
        <Icon name="error" />
      </span>
    {:else if probe.kind === 'magnet' || probe.kind === 'torrent'}
      <span class="glyph">
        <Icon name="magnet" />
      </span>
    {:else}
      <span class="glyph">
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
            {#if probe.kind === 'magnet' || probe.kind === 'torrent'}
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
      {#if probe.status === 'ready' && probe.kind !== 'magnet' && probe.kind !== 'torrent' && !renameOpen}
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
          <Button
            variant={batchMode ? 'secondary' : 'primary'}
            busy={starting}
            onclick={() => onStart(null, null, false)}
          >
            {t('preview.startAnyway')}
          </Button>
        </div>
      {/if}
    {/if}
  {:else if probe.status === 'ready'}
    {#if probe.kind === 'magnet' || probe.kind === 'torrent'}
      {#if tooManyFiles}
        <Notice tone="info" detail={t('preview.tooManyFilesNote', { count: probe.file_count })} />
      {:else if selectableFiles.length > 0}
        <div class="file-picker">
          <div class="file-picker__toolbar">
            <Button variant="secondary" disabled={starting} onclick={selectAllFiles}>
              {t('preview.selectAll')}
            </Button>
            <Button variant="secondary" disabled={starting} onclick={selectNoFiles}>
              {t('preview.selectNone')}
            </Button>
          </div>
          <p class="file-picker__summary" role="status">
            {t('preview.selectedCount', {
              selected: selectedCount,
              total: selectableFiles.length,
              size: formatBytes(selectedSize),
            })}
          </p>
          {#if selectableFiles.length > 8}
            <label class="visually-hidden" for={filterInputId}>{t('preview.filterFiles')}</label>
            <Input
              id={filterInputId}
              type="search"
              value={filter}
              placeholder={t('preview.filterFiles')}
              disabled={starting}
              oninput={(event) => {
                filter = event.currentTarget.value;
              }}
            />
          {/if}
          <ul class="preview-files preview-files--select" aria-label={t('detail.files')}>
            {#each filteredFiles as file (file.key)}
              <li class="preview-files__item preview-files__item--selectable">
                <label class="preview-files__label">
                  <input
                    class="preview-files__checkbox"
                    type="checkbox"
                    checked={selectedSet.has(file.index)}
                    disabled={starting}
                    onclick={(event) => handleFileToggle(file.index, event.shiftKey)}
                  />
                  <span class="preview-files__name">{file.path}</span>
                  <span class="preview-files__size">{formatBytes(file.total_bytes)}</span>
                </label>
              </li>
            {/each}
            {#if filter.trim() === '' && probe.file_count > selectableFiles.length}
              <li class="preview-files__item">
                <span class="preview-files__size">
                  {t('preview.moreFiles', {
                    count: probe.file_count - selectableFiles.length,
                  })}
                </span>
              </li>
            {/if}
          </ul>
          {#if selectedCount === 0}
            <p class="file-picker__required">{t('preview.selectAtLeastOne')}</p>
          {/if}
          <p class="preview-files__note">{t('preview.pieceBoundaryNote')}</p>
        </div>
      {/if}
    {/if}
    {#if probe.duplicate_of !== null}
      <Notice tone="warning" detail={t('preview.duplicate')} />
    {/if}
    {#if probe.kind !== 'magnet' && probe.kind !== 'torrent' && renameOpen}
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
        variant={batchMode ? 'secondary' : 'primary'}
        busy={starting}
        disabled={startDisabled}
        onclick={() => emitStart(false)}
      >
        {t('add.start')}
      </Button>
    </div>
  {:else}
    <Notice tone="danger" title={probeErrorMessage()} />
    {@render locationPicker()}
    {@render startErrorNotice()}
    <div class="preview-card__actions">
      <Button variant="secondary" busy={starting} onclick={() => onStart(null, null, false)}>
        {t('preview.startAnyway')}
      </Button>
      <Button
        variant={batchMode ? 'secondary' : 'primary'}
        icon="retry"
        busy={retrying}
        onclick={onRetry}
      >
        {t('common.retry')}
      </Button>
    </div>
  {/if}
</article>

<style>
  .preview-card__head {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
  }
  .preview-card__head > .glyph {
    margin-top: 2px;
  }
  .preview-card__text {
    flex: 1;
    min-width: 0;
  }
  .preview-card__name {
    font-weight: var(--weight-medium);
    line-height: var(--leading-md);
    overflow-wrap: anywhere;
  }
  .preview-card__facts {
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-text-2);
  }
  .preview-card__size {
    color: var(--color-text);
  }
  .preview-card__head-actions {
    display: flex;
    margin: calc((var(--leading-md) - var(--size-control-sm)) / 2) calc(-1 * var(--space-2)) 0
      calc(-1 * var(--space-2));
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
  .preview-card > .file-picker,
  .preview-card > .save-to {
    margin-top: var(--space-4);
  }
  .preview-card__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-2);
    margin-top: var(--space-4);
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
    border-top: 1px solid var(--color-border);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
  }
  .preview-files__item {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--color-border);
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
  .preview-files--select {
    max-height: 15rem;
    overflow-y: auto;
    border-bottom: 1px solid var(--color-border);
  }
  .preview-files__item--selectable {
    display: block;
    padding: 0;
  }
  .preview-files__label {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
    padding: var(--space-2) 0;
    cursor: pointer;
    user-select: none;
  }
  .preview-files__checkbox {
    appearance: none;
    -webkit-appearance: none;
    flex: none;
    width: 1rem;
    height: 1rem;
    margin: 1px 0 0;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .preview-files__checkbox::before {
    content: '';
    width: 0.25rem;
    height: 0.5rem;
    margin-top: -0.125rem;
    border: solid var(--color-bg);
    border-width: 0 1.5px 1.5px 0;
    transform: rotate(45deg);
    opacity: 0;
  }
  .preview-files__checkbox:checked {
    background: var(--color-text);
    border-color: var(--color-text);
  }
  .preview-files__checkbox:checked::before {
    opacity: 1;
  }
  @media (pointer: coarse) {
    .preview-files__checkbox {
      width: 1.25rem;
      height: 1.25rem;
      margin-top: 0;
    }
  }
  .preview-files__label .preview-files__name {
    flex: 1;
  }
  .file-picker {
    display: grid;
    gap: var(--space-2);
  }
  .file-picker__toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  .file-picker__summary {
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-text-2);
    font-variant-numeric: tabular-nums;
  }
  .file-picker__required {
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-danger);
  }
  .preview-files__note {
    font-size: var(--text-xs);
    line-height: var(--leading-xs);
    color: var(--color-text-2);
  }
  .start-error__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }
  .save-to__label {
    display: block;
    margin-bottom: var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-medium);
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
  @media (max-width: 639.98px) {
    .preview-card__actions > :global(.button) {
      flex: 1;
    }
  }
</style>
