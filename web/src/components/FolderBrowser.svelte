<script lang="ts" module>
  let folderBrowserId = 0;
</script>

<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { ApiError, api } from '../lib/api/client';
  import type { FsListResponse, FsShortcut } from '../lib/api/types';
  import { t } from '../lib/strings';
  import { locationsStore } from '../lib/stores/locations.svelte';
  import { serverStore } from '../lib/stores/server.svelte';
  import Button from './Button.svelte';
  import Checkbox from './Checkbox.svelte';
  import Dialog from './Dialog.svelte';
  import Field from './Field.svelte';
  import Icon from './Icon.svelte';
  import IconButton from './IconButton.svelte';
  import Input from './Input.svelte';
  import Switch from './Switch.svelte';
  import { locationSpriteName } from './IconPicker.svelte';

  interface Props {
    startPath?: string;
    mode: 'pick' | 'one-off';
    disabled?: boolean;
    onpick: (path: string, saveAsName?: string) => void;
    onback?: () => void;
    onclose?: () => void;
    embedded?: boolean;
  }

  let {
    startPath = serverStore.info?.home_dir ?? '',
    mode,
    disabled = false,
    onpick,
    onback,
    onclose,
    embedded = false,
  }: Props = $props();

  const instanceId = ++folderBrowserId;
  const pathId = `folder-path-${instanceId}`;
  const newNameId = `folder-new-${instanceId}`;
  const saveNameId = `folder-save-name-${instanceId}`;
  const shortcutsHeadingId = `folder-shortcuts-${instanceId}`;

  let listing = $state<FsListResponse | null>(null);
  let pathInput = $state('');
  let showHidden = $state(false);
  let loading = $state(false);
  let showSpinner = $state(false);
  let loadError = $state(false);
  let failedTarget = '';
  let failedHidden = false;
  let pathError = $state<string | null>(null);

  let newOpen = $state(false);
  let newName = $state('');
  let newError = $state<string | null>(null);
  let creating = $state(false);

  let saveAs = $state(false);
  let saveAsName = $state('');
  let saveAsError = $state<string | null>(null);

  let browserEl = $state<HTMLDivElement | undefined>();
  let upButton = $state<HTMLButtonElement | undefined>();
  let breadcrumbsEl = $state<HTMLElement | undefined>();

  let loadSeq = 0;
  let spinnerTimer: ReturnType<typeof setTimeout> | undefined;

  const hostName = $derived(serverStore.info?.host_name ?? '');
  const homeDir = $derived(serverStore.info?.home_dir ?? '');
  const selectedPath = $derived(listing?.path ?? '');

  interface Crumb {
    label: string;
    path: string;
  }

  const crumbs = $derived.by((): Crumb[] => {
    if (!listing) return [];
    return buildCrumbs(listing.path, homeDir);
  });

  const folderListName = $derived.by((): string => {
    if (!listing) return '';
    if (homeDir !== '' && listing.path === homeDir) return t('folder.home');
    if (listing.path === '/') return '/';
    return basenameOf(listing.path);
  });

  function basenameOf(path: string): string {
    if (path === '/') return '/';
    const trimmed = path.endsWith('/') ? path.slice(0, -1) : path;
    const index = trimmed.lastIndexOf('/');
    return index >= 0 ? trimmed.slice(index + 1) : trimmed;
  }

  function buildCrumbs(currentPath: string, home: string): Crumb[] {
    if (home !== '' && (currentPath === home || currentPath.startsWith(`${home}/`))) {
      const result: Crumb[] = [{ label: t('folder.home'), path: home }];
      const rest = currentPath.slice(home.length).split('/').filter(Boolean);
      let acc = home;
      for (const segment of rest) {
        acc = acc === '/' ? `/${segment}` : `${acc}/${segment}`;
        result.push({ label: segment, path: acc });
      }
      return result;
    }
    const result: Crumb[] = [{ label: t('folder.root'), path: '/' }];
    if (currentPath === '/') return result;
    let acc = '';
    for (const segment of currentPath.split('/').filter(Boolean)) {
      acc += `/${segment}`;
      result.push({ label: segment, path: acc });
    }
    return result;
  }

  function shortcutIcon(shortcut: FsShortcut): string {
    if (shortcut.kind === 'home') return 'home';
    if (shortcut.kind === 'volume') return 'loc-drive';
    const location = locationsStore.items.find((item) => item.path === shortcut.path);
    return locationSpriteName(location?.icon ?? 'folder');
  }

  function clearSpinnerTimer(): void {
    if (spinnerTimer !== undefined) {
      clearTimeout(spinnerTimer);
      spinnerTimer = undefined;
    }
  }

  function scrollBreadcrumbs(): void {
    if (breadcrumbsEl) breadcrumbsEl.scrollLeft = breadcrumbsEl.scrollWidth;
  }

  function focusAfterOpen(): void {
    const firstRow = browserEl?.querySelector<HTMLButtonElement>('.folder-list__item');
    if (firstRow) {
      firstRow.focus();
      return;
    }
    upButton?.focus();
  }

  async function load(
    target: string,
    opts: { focus?: boolean; hidden?: boolean } = {},
  ): Promise<void> {
    const seq = ++loadSeq;
    const hiddenParam = opts.hidden ?? showHidden;
    const wanted = target.trim();
    loading = true;
    showSpinner = false;
    clearSpinnerTimer();
    spinnerTimer = setTimeout(() => {
      spinnerTimer = undefined;
      if (loading && seq === loadSeq) showSpinner = true;
    }, 200);

    try {
      const result = await api.listFs({ path: wanted, hidden: hiddenParam });
      if (seq !== loadSeq) return;
      listing = result;
      pathInput = result.path;
      pathError = null;
      loadError = false;
      failedTarget = result.path;
      failedHidden = hiddenParam;
      if (newOpen) {
        newOpen = false;
        newName = '';
        newError = null;
      }
      if (mode === 'one-off' && saveAs) {
        saveAsName = basenameOf(result.path);
        saveAsError = null;
      }
      loading = false;
      showSpinner = false;
      clearSpinnerTimer();
      await tick();
      scrollBreadcrumbs();
      if (opts.focus) focusAfterOpen();
    } catch (error) {
      if (seq !== loadSeq) return;
      loading = false;
      showSpinner = false;
      clearSpinnerTimer();
      const code = error instanceof ApiError ? error.code : '';
      if (code === 'bad_path') {
        pathError = t('folder.errRelative');
      } else if (code === 'dir_not_found') {
        pathError = t('folder.errNotFound');
      } else if (code === 'dir_not_readable') {
        pathError = t('folder.errDenied');
      } else {
        listErrorFrom(wanted, hiddenParam);
      }
    }
  }

  function listErrorFrom(target: string, hiddenParam: boolean): void {
    loadError = true;
    failedTarget = target;
    failedHidden = hiddenParam;
  }

  function go(): void {
    if (disabled) return;
    void load(pathInput, { focus: true });
  }

  function openFolder(target: string): void {
    if (disabled) return;
    void load(target, { focus: true });
  }

  function goUp(): void {
    if (disabled || !listing || listing.parent === null) return;
    void load(listing.parent, { focus: true });
  }

  function retry(): void {
    const fallback = listing?.path ?? startPath;
    void load(failedTarget || fallback, { hidden: failedHidden, focus: false });
  }

  function setHidden(next: boolean): void {
    showHidden = next;
    const target = listing?.path ?? (startPath || serverStore.info?.home_dir || '');
    void load(target, { hidden: next, focus: false });
  }

  function startNew(): void {
    if (disabled || !listing || !listing.writable) return;
    newOpen = true;
    newName = '';
    newError = null;
    void tick().then(() => {
      const input = document.getElementById(newNameId);
      if (input instanceof HTMLInputElement && newOpen) input.focus();
    });
  }

  function closeNew(): void {
    newOpen = false;
    newName = '';
    newError = null;
  }

  async function createFolder(): Promise<void> {
    if (disabled || !listing || creating) return;
    const name = newName.trim();
    creating = true;
    try {
      const result = await api.mkdirFs({ parent: listing.path, name });
      creating = false;
      newOpen = false;
      newName = '';
      newError = null;
      void load(result.path, { focus: true });
    } catch (error) {
      creating = false;
      const code = error instanceof ApiError ? error.code : '';
      if (code === 'bad_name') newError = t('folder.errName');
      else if (code === 'already_exists') newError = t('folder.errExists');
      else newError = t('folder.errCreate');
    }
  }

  function handleNewKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeNew();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      void createFolder();
    }
  }

  function handleListKeydown(event: KeyboardEvent): void {
    const items = browserEl
      ? Array.from(browserEl.querySelectorAll<HTMLButtonElement>('.folder-list__item'))
      : [];
    if (event.key === 'ArrowDown') {
      if (!items.length) return;
      event.preventDefault();
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = current < 0 ? 0 : Math.min(current + 1, items.length - 1);
      items[next]?.focus();
    } else if (event.key === 'ArrowUp') {
      if (!items.length) return;
      event.preventDefault();
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = current < 0 ? 0 : Math.max(current - 1, 0);
      items[next]?.focus();
    } else if (event.key === 'Backspace') {
      if (!listing || listing.parent === null) return;
      event.preventDefault();
      goUp();
    }
  }

  function toggleSaveAs(checked: boolean): void {
    saveAs = checked;
    saveAsError = null;
    if (checked) saveAsName = selectedPath !== '' ? basenameOf(selectedPath) : '';
  }

  function validateSaveAsName(): string | null {
    const trimmed = saveAsName.trim();
    if (trimmed.length === 0) return t('loc.errNameEmpty');
    if (trimmed.length > 40) return t('loc.errNameLong');
    return null;
  }

  function handleSaveAsBlur(): void {
    if (mode !== 'one-off' || !saveAs) return;
    saveAsError = validateSaveAsName();
  }

  function useFolder(): void {
    if (disabled || !listing || !listing.writable) return;
    let chosenName: string | undefined;
    if (mode === 'one-off' && saveAs) {
      const error = validateSaveAsName();
      if (error) {
        saveAsError = error;
        return;
      }
      chosenName = saveAsName.trim();
    }
    onpick(listing.path, chosenName);
  }

  function handleClose(): void {
    onclose?.();
  }

  onMount(() => {
    pathInput = startPath;
    void load(startPath, { focus: false });
  });

  onDestroy(() => {
    clearSpinnerTimer();
  });
</script>

{#snippet browserPane()}
  <div class="folder-browser" bind:this={browserEl}>
    <div class="folder-browser__path">
      <Field
        label={t('folder.pathLabel', { host: hostName })}
        forId={pathId}
        error={pathError ?? undefined}
      >
        {#snippet children(field)}
          <div class="field__row">
            <Input
              id={pathId}
              value={pathInput}
              mono
              {disabled}
              invalid={field.invalid}
              describedBy={field.describedBy}
              oninput={(event) => {
                pathInput = event.currentTarget.value;
              }}
              onkeydown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  go();
                }
              }}
            />
            <Button variant="secondary" {disabled} onclick={go}>
              {t('folder.go')}
            </Button>
          </div>
        {/snippet}
      </Field>
    </div>

    <nav class="folder-shortcuts" aria-labelledby={shortcutsHeadingId}>
      <h3 class="folder-shortcuts__heading" id={shortcutsHeadingId}>
        {t('folder.shortcuts')}
      </h3>
      <div class="folder-shortcuts__list">
        {#each listing?.shortcuts ?? [] as shortcut (shortcut.kind + ':' + shortcut.path)}
          <button
            class="folder-shortcuts__item"
            type="button"
            title={shortcut.path}
            aria-current={listing?.path === shortcut.path ? 'true' : undefined}
            {disabled}
            onclick={() => openFolder(shortcut.path)}
          >
            <Icon name={shortcutIcon(shortcut)} />
            {shortcut.name}
          </button>
        {/each}
      </div>
    </nav>

    <div class="folder-pane">
      <div class="folder-pane__bar">
        <IconButton
          icon="up-level"
          label={t('folder.up')}
          disabled={disabled || !listing || listing.parent === null}
          onclick={goUp}
          bind:buttonEl={upButton}
        />
        <nav class="breadcrumbs" aria-label={t('folder.breadcrumbs')} bind:this={breadcrumbsEl}>
          <ol class="breadcrumbs__list">
            {#each crumbs as crumb, index (crumb.path)}
              <li class="breadcrumbs__item">
                {#if index > 0}
                  <Icon name="chevron-right" size="sm" />
                {/if}
                <button
                  class="breadcrumbs__link"
                  type="button"
                  aria-current={crumb.path === listing?.path ? 'true' : undefined}
                  {disabled}
                  onclick={() => openFolder(crumb.path)}
                >
                  {crumb.label}
                </button>
              </li>
            {/each}
          </ol>
        </nav>
      </div>

      <div class="folder-pane__tools">
        <Button
          variant="ghost"
          icon="folder-new"
          disabled={disabled || !listing || !listing.writable}
          onclick={startNew}
        >
          {t('folder.new')}
        </Button>
        <div class="folder-pane__hidden">
          <Switch
            checked={showHidden}
            {disabled}
            label={t('folder.showHidden')}
            onchange={setHidden}
          />
        </div>
      </div>

      {#if newOpen}
        <div class="folder-new">
          <Field label={t('folder.newLabel')} forId={newNameId} error={newError ?? undefined}>
            {#snippet children(field)}
              <div class="field__row">
                <Input
                  id={newNameId}
                  value={newName}
                  invalid={field.invalid}
                  describedBy={field.describedBy}
                  disabled={creating}
                  oninput={(event) => {
                    newName = event.currentTarget.value;
                    if (newError) newError = null;
                  }}
                  onkeydown={handleNewKeydown}
                />
                <Button
                  variant="primary"
                  disabled={disabled || creating}
                  busy={creating}
                  onclick={() => void createFolder()}
                >
                  {t('folder.create')}
                </Button>
                <Button variant="secondary" disabled={creating} onclick={closeNew}>
                  {t('common.cancel')}
                </Button>
              </div>
            {/snippet}
          </Field>
        </div>
      {/if}

      {#if showSpinner}
        <div class="folder-list folder-list--status">
          <Icon name="spinner" spin />
          <span class="visually-hidden">{t('common.loading')}</span>
        </div>
      {:else if loadError}
        <div class="folder-list folder-list--status">
          <p class="folder-list__message">{t('folder.errLoad')}</p>
          <Button variant="secondary" {disabled} onclick={retry}>
            {t('common.retry')}
          </Button>
        </div>
      {:else if listing && listing.entries.length > 0}
        <ul class="folder-list" aria-label={t('folder.list', { name: folderListName })}>
          {#each listing.entries as entry (entry.path)}
            <li>
              <button
                class="folder-list__item"
                type="button"
                {disabled}
                onclick={() => openFolder(entry.path)}
                onkeydown={handleListKeydown}
              >
                <Icon name="loc-folder" />
                <span class="folder-list__name">{entry.name}</span>
                <Icon name="chevron-right" size="sm" />
              </button>
            </li>
          {/each}
        </ul>
      {:else if listing}
        <div class="folder-list">
          <p class="folder-list__message">{t('folder.empty')}</p>
        </div>
      {:else}
        <div class="folder-list" aria-busy="true"></div>
      {/if}
    </div>
  </div>
{/snippet}

{#snippet footerContent()}
  <div class="folder-footer__info">
    <p class="folder-footer__label">{t('folder.selected')}</p>
    <p class="folder-footer__path mono">{selectedPath}</p>
    {#if listing && !listing.writable}
      <p class="field__error" role="alert">
        <Icon name="error" />
        {t('folder.errNotWritable')}
      </p>
    {/if}
    {#if mode === 'one-off'}
      <Checkbox checked={saveAs} label={t('folder.saveAs')} onchange={toggleSaveAs} />
      {#if saveAs}
        <Field label={t('folder.saveAsName')} forId={saveNameId} error={saveAsError ?? undefined}>
          {#snippet children(field)}
            <Input
              id={saveNameId}
              value={saveAsName}
              invalid={field.invalid}
              describedBy={field.describedBy}
              oninput={(event) => {
                saveAsName = event.currentTarget.value;
                if (saveAsError) saveAsError = null;
              }}
              onblur={handleSaveAsBlur}
            />
          {/snippet}
        </Field>
      {/if}
    {/if}
  </div>
  <Button
    variant="primary"
    disabled={disabled || !listing || !listing.writable}
    onclick={useFolder}
  >
    {t('folder.use')}
  </Button>
{/snippet}

{#if embedded}
  {@render browserPane()}
  <footer class="dialog__footer folder-footer">
    {@render footerContent()}
  </footer>
{:else}
  <Dialog open={true} title={t('folder.title')} size="lg" {onback} onclose={handleClose}>
    {@render browserPane()}
    {#snippet footer()}
      <div class="folder-footer">{@render footerContent()}</div>
    {/snippet}
  </Dialog>
{/if}

<style>
  .folder-browser {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-4);
  }
  .folder-shortcuts__heading {
    margin-bottom: var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-semibold);
  }
  .folder-shortcuts__list {
    display: flex;
    gap: var(--space-2);
    overflow-x: auto;
    margin: 0 calc(-1 * var(--space-5));
    padding: 2px var(--space-5);
    scrollbar-width: none;
  }
  .folder-shortcuts__item {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--size-touch);
    padding: 0 var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-2);
    font-size: var(--text-sm);
    white-space: nowrap;
  }
  .folder-shortcuts__item:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .folder-shortcuts__item :global(.icon) {
    color: var(--color-text-2);
  }
  .folder-shortcuts__item[aria-current='true'] {
    background: var(--color-accent-soft);
    color: var(--color-text);
  }
  .folder-shortcuts__item[aria-current='true'] :global(.icon) {
    color: var(--color-accent-text);
  }
  .folder-pane {
    min-width: 0;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    overflow: hidden;
  }
  .folder-pane__bar {
    display: flex;
    align-items: center;
    background: var(--color-surface-2);
    border-bottom: 1px solid var(--color-border);
    padding-right: var(--space-2);
  }
  .breadcrumbs {
    flex: 1;
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .breadcrumbs__list {
    display: flex;
    align-items: center;
    width: max-content;
  }
  .breadcrumbs__item {
    display: flex;
    align-items: center;
    color: var(--color-text-3);
  }
  .breadcrumbs__link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: var(--size-touch);
    min-height: var(--size-touch);
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    font-size: var(--text-sm);
    color: var(--color-text-2);
  }
  .breadcrumbs__link:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .breadcrumbs__link[aria-current='true'] {
    color: var(--color-text);
    font-weight: var(--weight-semibold);
  }
  .folder-pane__tools {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: 0 var(--space-3) 0 0;
    border-bottom: 1px solid var(--color-border);
  }
  .folder-pane__hidden {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-sm);
    color: var(--color-text-2);
  }
  .folder-pane__hidden :global(.switch-row) {
    gap: var(--space-2);
  }
  .folder-pane__hidden :global(.switch-row__text) {
    font-size: var(--text-sm);
    color: var(--color-text-2);
  }
  .folder-list {
    height: 15rem;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .folder-list--status {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
  }
  .folder-list__item {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    min-height: var(--size-touch);
    padding: 0 var(--space-3) 0 var(--space-4);
    text-align: left;
    font-size: var(--text-md);
  }
  .folder-list__item:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .folder-list__item > :global(.icon:first-child) {
    color: var(--color-accent-text);
  }
  .folder-list__item > :global(.icon:last-child) {
    color: var(--color-text-3);
  }
  .folder-list__item:focus-visible {
    outline-offset: -2px;
  }
  .folder-list__name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .folder-list__message {
    padding: var(--space-8) var(--space-5);
    text-align: center;
    color: var(--color-text-2);
    font-size: var(--text-sm);
  }
  .folder-list--status .folder-list__message {
    padding: 0 var(--space-5);
  }
  .folder-new {
    padding: var(--space-3) var(--space-4) var(--space-4);
    border-bottom: 1px solid var(--color-border);
    background: var(--color-surface-2);
  }
  .folder-new .field__row {
    align-items: flex-start;
  }
  .folder-footer {
    flex: 1;
    min-width: 0;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-3);
  }
  .folder-footer__info {
    flex: 1;
    min-width: 0;
  }
  .folder-footer__label {
    font-size: var(--text-xs);
    line-height: var(--leading-xs);
    color: var(--color-text-3);
  }
  .folder-footer__path {
    overflow-wrap: anywhere;
  }
  .folder-footer > :global(.button) {
    flex: none;
  }
  .folder-footer :global(.field) {
    margin-top: var(--space-1);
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
    color: var(--color-danger);
  }
  .dialog__footer.folder-footer {
    padding: var(--space-3) var(--space-5) var(--space-4);
    border-top: 1px solid var(--color-border);
  }
  @media (hover: hover) {
    .folder-list__item:hover:not(:disabled),
    .folder-shortcuts__item:not([aria-current='true']):hover:not(:disabled),
    .breadcrumbs__link:hover:not(:disabled) {
      background: var(--color-surface-3);
    }
  }
  @media (min-width: 640px) {
    .folder-browser {
      grid-template-columns: 11.5rem minmax(0, 1fr);
      align-items: start;
    }
    .folder-browser__path {
      grid-column: 1 / -1;
    }
    .folder-shortcuts__list {
      flex-direction: column;
      gap: var(--space-1);
      margin: 0;
      padding: 0;
      overflow: visible;
    }
    .folder-shortcuts__item {
      width: 100%;
      background: transparent;
    }
    .folder-footer {
      flex-direction: row;
      align-items: flex-end;
      justify-content: space-between;
    }
    .dialog__footer.folder-footer {
      justify-content: space-between;
      align-items: flex-end;
    }
    .folder-footer > :global(.button) {
      width: auto;
    }
  }
</style>
