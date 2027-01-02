<script lang="ts" module>
  let addDialogId = 0;
</script>

<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import {
    ApiError,
    createLocation,
    createProbes,
    deleteProbe,
    retryProbe,
    startDownload,
  } from '../lib/api/client';
  import type { Probe, RejectedLink, StartDownloadRequest } from '../lib/api/types';
  import { readClipboardLinks, readClipboardRaw, type ClipboardReadResult } from '../lib/clipboard';
  import { formatBytes } from '../lib/format';
  import { parseLinkBatch } from '../lib/links';
  import { t } from '../lib/strings';
  import { downloadsStore } from '../lib/stores/downloads.svelte';
  import { locationsStore } from '../lib/stores/locations.svelte';
  import { probesStore } from '../lib/stores/probes.svelte';
  import { serverStore } from '../lib/stores/server.svelte';
  import { toastsStore } from '../lib/stores/toasts.svelte';
  import Button from './Button.svelte';
  import Dialog from './Dialog.svelte';
  import FolderBrowser from './FolderBrowser.svelte';
  import Icon from './Icon.svelte';
  import InvalidLineList from './InvalidLineList.svelte';
  import LinkInput from './LinkInput.svelte';
  import LocationChips, { type LocationSelection } from './LocationChips.svelte';
  import PreviewCard, { type StartFailure } from './PreviewCard.svelte';

  interface Props {
    open: boolean;
    initialText?: string;
    initialBadge?: 'clipboard' | 'share' | null;
    skipClipboard?: boolean;
    onClose: () => void;
  }

  let {
    open,
    initialText = '',
    initialBadge = null,
    skipClipboard = false,
    onClose,
  }: Props = $props();

  const instanceId = ++addDialogId;
  const saveAllLabelId = `add-save-all-${instanceId}`;

  let step = $state<'links' | 'preview'>('links');
  let text = $state('');
  let badge = $state<'clipboard' | 'share' | null>(null);
  let clipboardUnavailable = $state(false);
  let serverRejected = $state<RejectedLink[]>([]);
  let serverTooMany = $state(false);
  let batchRejected = $state<RejectedLink[]>([]);
  let probeIds = $state<number[]>([]);
  let submitting = $state(false);
  let cancelling = $state(false);
  let torrentUploading = $state(false);
  let torrentRejected = $state<string[]>([]);
  let externalDropFiles = $state<File[] | null>(null);

  let batchLayout = $state(false);
  let folderOpen = $state(false);
  let folderTarget = $state<number | 'shared' | null>(null);
  let savingLocation = $state(false);
  let sharedSelection = $state<LocationSelection | null>(null);
  let overrides = $state<Record<number, LocationSelection>>({});
  let oneOffDir = $state<string | null>(null);
  let startErrors = $state<Record<number, StartFailure>>({});
  let fileSelections = $state<Record<number, number[] | null>>({});
  let nameOverrides = $state<Record<number, string>>({});
  let startingIds = $state<number[]>([]);
  let startingAll = $state(false);
  let retryingIds = $state<number[]>([]);
  let nowMs = $state(Date.now());

  let wasOpen = false;
  let sessionToken = 0;
  let edited = false;

  const parsed = $derived(parseLinkBatch(text));
  const submitDisabled = $derived(
    parsed.valid.length === 0 || parsed.tooMany || serverTooMany || submitting,
  );
  const activeProbes = $derived(
    probeIds.flatMap((id) => {
      const probe = probesStore.items.find((item) => item.id === id);
      return probe ? [probe] : [];
    }),
  );
  const readyCount = $derived(
    activeProbes.filter((probe) => {
      if (probe.status !== 'ready') return false;
      const selected = fileSelections[probe.id];
      return !(Array.isArray(selected) && selected.length === 0);
    }).length,
  );
  const hasProbingMagnet = $derived(
    step === 'preview' &&
      activeProbes.some((probe) => probe.kind === 'magnet' && probe.status === 'probing'),
  );

  function withoutKey<T>(record: Record<number, T>, key: number): Record<number, T> {
    if (!(key in record)) return record;
    const next = { ...record };
    delete next[key];
    return next;
  }

  function resetPreviewState(): void {
    batchLayout = false;
    folderOpen = false;
    folderTarget = null;
    savingLocation = false;
    sharedSelection = null;
    overrides = {};
    oneOffDir = null;
    startErrors = {};
    fileSelections = {};
    nameOverrides = {};
    startingIds = [];
    startingAll = false;
    retryingIds = [];
    torrentRejected = [];
    externalDropFiles = null;
    nowMs = Date.now();
  }

  function defaultSelection(): LocationSelection | null {
    const location =
      locationsStore.items.find((item) => item.is_default) ?? locationsStore.items[0];
    return location ? { kind: 'location', locationId: location.id } : null;
  }

  function effectiveSelection(probeId: number): LocationSelection | null {
    if (batchLayout) return overrides[probeId] ?? sharedSelection;
    return sharedSelection;
  }

  function selectionPath(selection: LocationSelection): string {
    if (selection.kind === 'dir') return selection.dir;
    const location = locationsStore.items.find((item) => item.id === selection.locationId);
    return location?.path ?? '';
  }

  function mapStartError(error: unknown, selection: LocationSelection): StartFailure {
    const code = error instanceof ApiError ? error.code : '';
    if (code === 'insufficient_space' && error instanceof ApiError) {
      const needed =
        typeof error.needed_bytes === 'number'
          ? formatBytes(error.needed_bytes)
          : t('common.unknown');
      const available =
        typeof error.available_bytes === 'number'
          ? formatBytes(error.available_bytes)
          : t('common.unknown');
      return {
        code,
        message: t('startError.insufficient_space', { needed, available }),
        neededBytes: error.needed_bytes,
        availableBytes: error.available_bytes,
      };
    }
    if (code === 'dir_unavailable') {
      return {
        code,
        message: t('startError.dir_unavailable', { path: selectionPath(selection) }),
      };
    }
    if (code === 'probe_not_found') {
      return { code, message: t('startError.probe_not_found') };
    }
    if (code === 'location_not_found') {
      return { code, message: t('startError.location_not_found') };
    }
    if (code === 'engine_unavailable') {
      return { code, message: t('startError.engine_unavailable') };
    }
    return { code: code || 'unknown', message: t('startError.unknown') };
  }

  async function loadClipboard(token: number): Promise<void> {
    let result: ClipboardReadResult;
    try {
      result = await readClipboardLinks();
    } catch {
      result = { status: 'unavailable' };
    }
    if (token !== sessionToken || !open) return;
    if (result.status === 'links') {
      if (!edited) {
        text = result.text;
        badge = 'clipboard';
      }
    } else if (result.status === 'unavailable') {
      clipboardUnavailable = true;
    }
  }

  function startSession(): void {
    step = 'links';
    text = '';
    badge = null;
    clipboardUnavailable = false;
    serverRejected = [];
    serverTooMany = false;
    batchRejected = [];
    probeIds = [];
    submitting = false;
    cancelling = false;
    torrentUploading = false;
    edited = false;
    resetPreviewState();
    const token = ++sessionToken;
    const initial = initialText ?? '';
    if (initial !== '') {
      text = initial;
      badge = initialBadge ?? null;
      return;
    }
    if (skipClipboard) return;
    void loadClipboard(token);
  }

  async function cancelRemaining(): Promise<void> {
    const ids = [...probeIds];
    probeIds = [];
    for (const id of ids) probesStore.remove(id);
    await Promise.all(
      ids.map(async (id) => {
        try {
          await deleteProbe(id);
        } catch {
          // Deleting an already-discarded probe is idempotent on the server.
        }
      }),
    );
  }

  async function discardProbes(ids: number[]): Promise<void> {
    for (const id of ids) probesStore.remove(id);
    await Promise.all(
      ids.map(async (id) => {
        try {
          await deleteProbe(id);
        } catch {
          // Ignore cleanup errors.
        }
      }),
    );
  }

  async function discardTorrentProbes(probes: Probe[]): Promise<void> {
    await discardProbes(probes.map((probe) => probe.id));
  }

  async function handleClose(): Promise<void> {
    if (cancelling) return;
    sessionToken += 1;
    torrentUploading = false;
    if (probeIds.length === 0) {
      resetPreviewState();
      onClose();
      return;
    }
    cancelling = true;
    try {
      await cancelRemaining();
    } finally {
      cancelling = false;
    }
    resetPreviewState();
    onClose();
  }

  async function handleBack(): Promise<void> {
    if (cancelling) return;
    cancelling = true;
    try {
      await cancelRemaining();
    } finally {
      cancelling = false;
    }
    resetPreviewState();
    step = 'links';
    batchRejected = [];
    serverRejected = [];
    serverTooMany = false;
  }

  async function handleCancelProbe(id: number): Promise<void> {
    probeIds = probeIds.filter((value) => value !== id);
    probesStore.remove(id);
    overrides = withoutKey(overrides, id);
    startErrors = withoutKey(startErrors, id);
    fileSelections = withoutKey(fileSelections, id);
    nameOverrides = withoutKey(nameOverrides, id);
    try {
      await deleteProbe(id);
    } catch {
      // The probe is gone locally either way.
    }
    if (step === 'preview' && probeIds.length === 0) {
      await handleClose();
    }
  }

  function handleValueChange(next: string): void {
    edited = true;
    text = next;
    badge = null;
    serverRejected = [];
    serverTooMany = false;
  }

  async function handlePasteClick(): Promise<void> {
    const raw = await readClipboardRaw();
    if (raw !== null) handleValueChange(raw);
  }

  function handleUploadingChange(uploading: boolean, token: number): void {
    if (!open || token !== sessionToken) return;
    torrentUploading = uploading;
  }

  function handleTorrentProbes(probes: Probe[], errors: string[], token: number): void {
    if (!open || token !== sessionToken || step !== 'links' || probes.length === 0) {
      if (probes.length > 0) void discardTorrentProbes(probes);
      return;
    }
    resetPreviewState();
    for (const probe of probes) probesStore.upsert(probe);
    probeIds = probes.map((probe) => probe.id);
    batchRejected = [];
    torrentRejected = errors;
    serverRejected = [];
    serverTooMany = false;
    batchLayout = probes.length >= 2;
    sharedSelection = defaultSelection();
    step = 'preview';
  }

  function handlePreviewSelection(probeId: number, selectFiles: number[] | null): void {
    fileSelections = { ...fileSelections, [probeId]: selectFiles };
  }

  function handleExternalDropHandled(): void {
    externalDropFiles = null;
  }

  async function handleSubmit(): Promise<void> {
    if (submitting || cancelling || torrentUploading) return;
    if (submitDisabled) return;
    submitting = true;
    serverRejected = [];
    serverTooMany = false;
    const token = sessionToken;
    try {
      const response = await createProbes({ text });
      if (token !== sessionToken || !open) {
        await discardProbes(response.probes.map((probe) => probe.id));
        return;
      }
      if (response.probes.length === 0) {
        serverRejected = response.rejected;
        return;
      }
      for (const probe of response.probes) probesStore.applyResponse(probe);
      probeIds = response.probes.map((probe) => probe.id);
      batchRejected = response.rejected;
      resetPreviewState();
      batchLayout = response.probes.length >= 2;
      sharedSelection = defaultSelection();
      step = 'preview';
    } catch (error) {
      if (error instanceof ApiError && error.code === 'too_many_links') {
        serverTooMany = true;
      } else {
        toastsStore.push({ tone: 'danger', title: t('toast.actionFailed') });
      }
    } finally {
      submitting = false;
    }
  }

  function handleSharedSelect(next: LocationSelection): void {
    sharedSelection = next;
    startErrors = {};
  }

  function handlePreviewSelect(probeId: number, next: LocationSelection): void {
    if (batchLayout) {
      overrides = { ...overrides, [probeId]: next };
      startErrors = withoutKey(startErrors, probeId);
    } else {
      sharedSelection = next;
      startErrors = {};
    }
  }

  function handleNameChange(probeId: number, overrideName: string | null): void {
    if (overrideName === null) {
      nameOverrides = withoutKey(nameOverrides, probeId);
    } else {
      nameOverrides = { ...nameOverrides, [probeId]: overrideName };
    }
  }

  function openOther(target: number | 'shared'): void {
    folderTarget = target;
    folderOpen = true;
  }

  function exitFolderBrowser(): void {
    folderOpen = false;
    folderTarget = null;
  }

  function applySelection(target: number | 'shared' | null, next: LocationSelection): void {
    if (target === 'shared' || target === null || !batchLayout) {
      sharedSelection = next;
      startErrors = {};
    } else {
      overrides = { ...overrides, [target]: next };
      startErrors = withoutKey(startErrors, target);
    }
  }

  async function handleFolderPick(dir: string, saveAsName?: string): Promise<void> {
    if (savingLocation) return;
    const target = folderTarget;
    if (saveAsName !== undefined && saveAsName !== null) {
      savingLocation = true;
      try {
        const created = await createLocation({
          name: saveAsName,
          path: dir,
          icon: 'folder',
          is_default: false,
        });
        locationsStore.replaceAll([
          ...locationsStore.items.filter((item) => item.id !== created.id),
          created,
        ]);
        applySelection(target, { kind: 'location', locationId: created.id });
        toastsStore.push({
          tone: 'success',
          title: t('toast.locationSaved', { name: created.name }),
        });
        folderOpen = false;
        folderTarget = null;
      } catch (error) {
        const code = error instanceof ApiError ? error.code : '';
        let title = t('toast.actionFailed');
        if (code === 'name_taken') title = t('loc.errNameTaken');
        else if (code === 'bad_name') title = t('loc.errNameEmpty');
        else if (code === 'dir_unavailable') title = t('loc.errFolderUnavailable');
        toastsStore.push({ tone: 'danger', title });
      } finally {
        savingLocation = false;
      }
      return;
    }
    oneOffDir = dir;
    applySelection(target, { kind: 'dir', dir });
    folderOpen = false;
    folderTarget = null;
  }

  async function performStart(
    probeId: number,
    overrideName: string | null,
    selectFiles: number[] | null = null,
    ignoreSpaceCheck = false,
  ): Promise<boolean> {
    if (startingIds.includes(probeId)) return false;
    if (selectFiles !== null && selectFiles.length === 0) return false;
    const probe = probesStore.items.find((item) => item.id === probeId);
    if (!probe) return false;
    const selection = effectiveSelection(probeId);
    if (!selection) {
      startErrors = {
        ...startErrors,
        [probeId]: { code: 'unknown', message: t('startError.unknown') },
      };
      return false;
    }
    startErrors = withoutKey(startErrors, probeId);
    startingIds = [...startingIds, probeId];
    let started = false;
    try {
      const request: StartDownloadRequest = {
        probe_id: probeId,
        location_id: selection.kind === 'location' ? selection.locationId : null,
        dir: selection.kind === 'dir' ? selection.dir : null,
        name: probe.kind === 'magnet' || probe.kind === 'torrent' ? null : overrideName,
      };
      if (selectFiles !== null) request.select_files = selectFiles;
      if (ignoreSpaceCheck) request.ignore_space_check = true;
      const download = await startDownload(request);
      // A live event for this new download is newer than the response.
      if (!downloadsStore.items.some((item) => item.id === download.id)) {
        downloadsStore.upsert(download);
      }
      probeIds = probeIds.filter((id) => id !== probeId);
      probesStore.remove(probeId);
      overrides = withoutKey(overrides, probeId);
      startErrors = withoutKey(startErrors, probeId);
      fileSelections = withoutKey(fileSelections, probeId);
      nameOverrides = withoutKey(nameOverrides, probeId);
      started = true;
    } catch (error) {
      startErrors = { ...startErrors, [probeId]: mapStartError(error, selection) };
    } finally {
      startingIds = startingIds.filter((id) => id !== probeId);
    }
    return started;
  }

  async function handleStart(
    probeId: number,
    overrideName: string | null,
    selectFiles: number[] | null = null,
    ignoreSpaceCheck = false,
  ): Promise<void> {
    if (startingAll || startingIds.includes(probeId)) return;
    const started = await performStart(probeId, overrideName, selectFiles, ignoreSpaceCheck);
    if (started && probeIds.length === 0) await handleClose();
  }

  async function handleStartAll(): Promise<void> {
    if (startingAll || startingIds.length > 0) return;
    const ids = activeProbes
      .filter((probe) => {
        if (probe.status !== 'ready') return false;
        const selected = fileSelections[probe.id];
        return !(Array.isArray(selected) && selected.length === 0);
      })
      .map((probe) => probe.id);
    if (ids.length === 0) return;
    startingAll = true;
    try {
      for (const id of ids) {
        if (!probeIds.includes(id)) continue;
        const probe = probesStore.items.find((item) => item.id === id);
        if (!probe || probe.status !== 'ready') continue;
        const selected = fileSelections[id] ?? null;
        if (Array.isArray(selected) && selected.length === 0) continue;
        await performStart(id, nameOverrides[id] ?? null, selected);
      }
    } finally {
      startingAll = false;
    }
    if (probeIds.length === 0) await handleClose();
  }

  async function handleRetry(probeId: number): Promise<void> {
    if (retryingIds.includes(probeId)) return;
    retryingIds = [...retryingIds, probeId];
    const before = probesStore.get(probeId);
    try {
      const updated = await retryProbe(probeId);
      probesStore.applyResponse(updated, before);
      startErrors = withoutKey(startErrors, probeId);
    } catch {
      toastsStore.push({ tone: 'danger', title: t('toast.actionFailed') });
    } finally {
      retryingIds = retryingIds.filter((id) => id !== probeId);
    }
  }

  $effect(() => {
    const isOpen = open;
    if (isOpen && !wasOpen) {
      wasOpen = true;
      untrack(startSession);
    } else if (!isOpen && wasOpen) {
      wasOpen = false;
      untrack(() => {
        sessionToken += 1;
        torrentUploading = false;
        void cancelRemaining();
        resetPreviewState();
      });
    }
  });

  function hasFileDrag(event: DragEvent): boolean {
    const transfer = event.dataTransfer;
    if (!transfer) return false;
    if ((transfer.files?.length ?? 0) > 0) return true;
    const types = transfer.types;
    if (!types) return false;
    return Array.from(types).includes('Files');
  }

  $effect(() => {
    if (!open || typeof window === 'undefined') return;
    const handleWindowDragOver = (event: DragEvent) => {
      if (hasFileDrag(event)) event.preventDefault();
    };
    const handleWindowDrop = (event: DragEvent) => {
      if (!hasFileDrag(event)) return;
      event.preventDefault();
      const target = event.target;
      const insideLinkInput = target instanceof Element && target.closest('.link-input') !== null;
      if (insideLinkInput || step !== 'links' || torrentUploading) return;
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (files.length > 0) externalDropFiles = files;
    };
    window.addEventListener('dragover', handleWindowDragOver);
    window.addEventListener('drop', handleWindowDrop);
    return () => {
      window.removeEventListener('dragover', handleWindowDragOver);
      window.removeEventListener('drop', handleWindowDrop);
    };
  });

  $effect(() => {
    if (!hasProbingMagnet) return;
    nowMs = Date.now();
    const handle = setInterval(() => {
      nowMs = Date.now();
    }, 1000);
    return () => clearInterval(handle);
  });

  onDestroy(() => {
    sessionToken += 1;
    void cancelRemaining();
  });
</script>

{#snippet linksFooter()}
  <Button variant="secondary" onclick={() => void handleClose()}>{t('common.cancel')}</Button>
  <Button
    variant="primary"
    busy={submitting}
    disabled={submitDisabled || cancelling || torrentUploading}
    onclick={() => void handleSubmit()}
  >
    {t('add.submit')}
  </Button>
{/snippet}

{#snippet previewFooter()}
  <p class="dialog__footer-text" role="status">
    {t('add.readyCount', { ready: readyCount, total: activeProbes.length })}
  </p>
  <Button
    variant="primary"
    busy={startingAll}
    disabled={readyCount === 0 || startingAll || startingIds.length > 0}
    onclick={() => void handleStartAll()}
  >
    {t('add.startAll')}
  </Button>
{/snippet}

<Dialog
  {open}
  size={folderOpen ? 'lg' : 'md'}
  title={folderOpen ? t('folder.title') : t('add.title')}
  onback={folderOpen ? exitFolderBrowser : step === 'preview' ? () => void handleBack() : undefined}
  onclose={() => void handleClose()}
  backdropClosable={!folderOpen && step === 'links' && text.trim() === ''}
  footer={step === 'links'
    ? linksFooter
    : step === 'preview' && batchLayout && !folderOpen
      ? previewFooter
      : undefined}
>
  {#if step === 'links'}
    <LinkInput
      value={text}
      sourceBadge={badge}
      {clipboardUnavailable}
      serverRejected={serverRejected.length > 0 ? serverRejected : undefined}
      {serverTooMany}
      disabled={submitting}
      onValueChange={handleValueChange}
      onClearBadge={() => (badge = null)}
      onPasteClick={handlePasteClick}
      onSubmit={() => void handleSubmit()}
      onTorrentProbes={handleTorrentProbes}
      getSessionToken={() => sessionToken}
      onUploadingChange={handleUploadingChange}
      discardProbes={discardTorrentProbes}
      {externalDropFiles}
      onExternalDropHandled={handleExternalDropHandled}
    />
  {:else if folderOpen}
    <FolderBrowser
      embedded
      mode="one-off"
      startPath={serverStore.info?.home_dir ?? ''}
      disabled={savingLocation}
      onpick={(dir, saveAsName) => void handleFolderPick(dir, saveAsName)}
      onback={exitFolderBrowser}
      onclose={() => void handleClose()}
    />
  {:else}
    <div class="add-preview">
      {#if batchLayout}
        <div class="save-to save-to--shared">
          <span class="save-to__label" id={saveAllLabelId}>{t('add.saveAllTo')}</span>
          <LocationChips
            labelId={saveAllLabelId}
            locations={locationsStore.items}
            selected={sharedSelection}
            {oneOffDir}
            onSelect={handleSharedSelect}
            onOther={() => openOther('shared')}
          />
        </div>
      {/if}
      {#if activeProbes.length > 0}
        <ul class="add-preview__list">
          {#each activeProbes as probe (probe.id)}
            <li class="add-preview__probe" data-probe-id={probe.id} data-status={probe.status}>
              <PreviewCard
                {probe}
                batchMode={batchLayout}
                locations={locationsStore.items}
                selection={batchLayout ? (overrides[probe.id] ?? sharedSelection) : sharedSelection}
                {oneOffDir}
                overriddenLocation={batchLayout && overrides[probe.id] !== undefined}
                starting={startingIds.includes(probe.id)}
                retrying={retryingIds.includes(probe.id)}
                startError={startErrors[probe.id] ?? null}
                selectedFiles={fileSelections[probe.id] ?? null}
                {nowMs}
                onSelectLocation={(next) => handlePreviewSelect(probe.id, next)}
                onOpenOther={() => openOther(probe.id)}
                onSelectionChange={(selectFiles) => handlePreviewSelection(probe.id, selectFiles)}
                onStart={(overrideName, selectFiles, ignoreSpaceCheck) =>
                  void handleStart(probe.id, overrideName, selectFiles, ignoreSpaceCheck)}
                onNameChange={(overrideName) => handleNameChange(probe.id, overrideName)}
                onRetry={() => void handleRetry(probe.id)}
                onCancel={() => void handleCancelProbe(probe.id)}
              />
            </li>
          {/each}
        </ul>
      {/if}
      {#if batchRejected.length > 0}
        <section class="add-preview__skipped" aria-label={t('add.skipped')}>
          <h3 class="add-preview__skipped-title">{t('add.skipped')}</h3>
          <InvalidLineList items={batchRejected} />
        </section>
      {/if}
      {#if torrentRejected.length > 0}
        <section class="add-preview__skipped" aria-label={t('add.skipped')}>
          <h3 class="add-preview__skipped-title">{t('add.skipped')}</h3>
          <ul class="add-preview__torrent-errors" role="alert">
            {#each torrentRejected as message, index (index)}
              <li><Icon name="error" /><span>{message}</span></li>
            {/each}
          </ul>
        </section>
      {/if}
    </div>
  {/if}
</Dialog>

<style>
  .add-preview {
    display: grid;
    gap: var(--space-4);
  }
  .add-preview__list {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
  .add-preview__probe {
    min-width: 0;
  }
  .add-preview__probe + .add-preview__probe,
  .save-to--shared + .add-preview__list,
  .add-preview__skipped {
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border);
  }
  .add-preview__probe + .add-preview__probe {
    margin-top: var(--space-4);
  }
  .add-preview__skipped {
    display: grid;
    gap: var(--space-1);
  }
  .add-preview__torrent-errors {
    display: grid;
    gap: var(--space-1);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-danger);
  }
  .add-preview__torrent-errors li {
    display: flex;
    gap: var(--space-2);
  }
  .add-preview__torrent-errors li :global(.icon) {
    flex: none;
  }
  .add-preview__skipped-title {
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-medium);
  }
  .save-to__label {
    display: block;
    margin-bottom: var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-medium);
  }
</style>
