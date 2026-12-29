<script lang="ts" module>
  let locationFormId = 0;
</script>

<script lang="ts">
  import { ApiError, api } from '../lib/api/client';
  import type { Location, LocationIcon } from '../lib/api/types';
  import { t } from '../lib/strings';
  import { connectionStore } from '../lib/stores/connection.svelte';
  import { locationsStore } from '../lib/stores/locations.svelte';
  import { serverStore } from '../lib/stores/server.svelte';
  import { toastsStore } from '../lib/stores/toasts.svelte';
  import Button from './Button.svelte';
  import Dialog from './Dialog.svelte';
  import Field from './Field.svelte';
  import FolderBrowser from './FolderBrowser.svelte';
  import IconPicker from './IconPicker.svelte';
  import Input from './Input.svelte';
  import Switch from './Switch.svelte';

  interface Props {
    open: boolean;
    editing?: Location | null;
    onclose: () => void;
    onsaved?: (loc: Location) => void;
  }

  let { open, editing = null, onclose, onsaved }: Props = $props();

  const instanceId = ++locationFormId;
  const nameId = `loc-name-${instanceId}`;
  const folderId = `loc-folder-${instanceId}`;
  const iconLabelId = `loc-icon-label-${instanceId}`;

  let name = $state('');
  let path = $state('');
  let icon = $state<string>('folder');
  let useDefault = $state(false);
  let browsing = $state(false);
  let saving = $state(false);
  let nameError = $state<string | null>(null);
  let pathError = $state<string | null>(null);

  let wasOpen = false;
  let lastEditingId: number | null = null;

  const isEditingDefault = $derived(editing?.is_default ?? false);
  const defaultChecked = $derived(isEditingDefault || useDefault);
  const dialogTitle = $derived(
    browsing ? t('folder.title') : editing ? t('loc.edit') : t('loc.add'),
  );

  $effect(() => {
    const currentlyOpen = open;
    const editId = editing?.id ?? null;
    if (currentlyOpen && (!wasOpen || editId !== lastEditingId)) {
      const current = editing;
      name = current?.name ?? '';
      path = current?.path ?? '';
      icon = current?.icon ?? 'folder';
      useDefault = current?.is_default ?? false;
      browsing = false;
      saving = false;
      nameError = null;
      pathError = null;
    }
    wasOpen = currentlyOpen;
    lastEditingId = editId;
  });

  function basenameOf(value: string): string {
    if (value === '/') return '/';
    const trimmed = value.endsWith('/') ? value.slice(0, -1) : value;
    const index = trimmed.lastIndexOf('/');
    return index >= 0 ? trimmed.slice(index + 1) : trimmed;
  }

  function validateName(): boolean {
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      nameError = t('loc.errNameEmpty');
      return false;
    }
    if (trimmed.length > 40) {
      nameError = t('loc.errNameLong');
      return false;
    }
    nameError = null;
    return true;
  }

  function validatePath(): boolean {
    if (path.trim().length === 0) {
      pathError = t('loc.errFolderEmpty');
      return false;
    }
    pathError = null;
    return true;
  }

  function backToForm(): void {
    browsing = false;
  }

  function handlePick(pickedPath: string): void {
    path = pickedPath;
    pathError = null;
    if (name.trim().length === 0) {
      name = basenameOf(pickedPath);
      nameError = null;
    }
    browsing = false;
  }

  function applySaved(saved: Location): void {
    const next = locationsStore.items.map((item) => ({ ...item }));
    if (saved.is_default) {
      for (const item of next) item.is_default = false;
    }
    const index = next.findIndex((item) => item.id === saved.id);
    if (index >= 0) next[index] = { ...saved };
    else next.push({ ...saved });
    locationsStore.replaceAll(next);
  }

  function handleApiError(error: unknown): void {
    if (error instanceof ApiError) {
      if (error.code === 'bad_name') {
        nameError = name.trim().length === 0 ? t('loc.errNameEmpty') : t('loc.errNameLong');
        return;
      }
      if (error.code === 'name_taken') {
        nameError = t('loc.errNameTaken');
        return;
      }
      if (error.code === 'dir_unavailable') {
        pathError = t('loc.errFolderUnavailable');
        return;
      }
      if (error.code === 'bad_path') {
        pathError = t('loc.errFolderUnavailable');
        return;
      }
    }
    toastsStore.push({ tone: 'danger', title: t('toast.actionFailed') });
  }

  async function save(): Promise<void> {
    if (saving) return;
    const nameOk = validateName();
    const pathOk = validatePath();
    if (!nameOk || !pathOk) return;

    saving = true;
    const iconValue = icon as LocationIcon;
    const trimmedName = name.trim();
    const trimmedPath = path.trim();
    try {
      let saved: Location;
      if (editing) {
        const body: {
          name: string;
          path: string;
          icon: LocationIcon;
          is_default?: boolean;
        } = { name: trimmedName, path: trimmedPath, icon: iconValue };
        if (!editing.is_default && useDefault) body.is_default = true;
        saved = await api.updateLocation(editing.id, body);
      } else {
        saved = await api.createLocation({
          name: trimmedName,
          path: trimmedPath,
          icon: iconValue,
          is_default: useDefault,
        });
      }
      applySaved(saved);
      saving = false;
      onsaved?.(saved);
      onclose();
    } catch (error) {
      saving = false;
      handleApiError(error);
    }
  }
</script>

{#snippet formFooter()}
  <Button variant="secondary" disabled={saving} onclick={onclose}>
    {t('common.cancel')}
  </Button>
  <Button
    variant="primary"
    busy={saving}
    disabled={saving || connectionStore.isStale}
    onclick={() => void save()}
  >
    {t('common.save')}
  </Button>
{/snippet}

<Dialog
  {open}
  title={dialogTitle}
  size={browsing ? 'lg' : 'md'}
  onback={browsing ? backToForm : undefined}
  {onclose}
  footer={browsing ? undefined : formFooter}
>
  {#if browsing}
    <FolderBrowser
      embedded
      mode="pick"
      startPath={path || serverStore.info?.home_dir || ''}
      disabled={connectionStore.isStale}
      onpick={handlePick}
      onback={backToForm}
      {onclose}
    />
  {:else}
    <Field label={t('loc.name')} forId={nameId} error={nameError ?? undefined}>
      {#snippet children(field)}
        <Input
          id={nameId}
          value={name}
          invalid={field.invalid}
          describedBy={field.describedBy}
          oninput={(event) => {
            name = event.currentTarget.value;
            if (nameError) nameError = null;
          }}
          onblur={validateName}
        />
      {/snippet}
    </Field>

    <Field label={t('loc.folder')} forId={folderId} error={pathError ?? undefined}>
      {#snippet children(field)}
        <div class="field__row">
          <Input
            id={folderId}
            value={path}
            mono
            readonly
            invalid={field.invalid}
            describedBy={field.describedBy}
            onblur={validatePath}
          />
          <Button
            variant="secondary"
            icon="loc-folder"
            disabled={connectionStore.isStale}
            onclick={() => {
              browsing = true;
            }}
          >
            {t('loc.browse')}
          </Button>
        </div>
      {/snippet}
    </Field>

    <div class="field-group">
      <span class="field__label" id={iconLabelId}>{t('loc.icon')}</span>
      <IconPicker
        value={icon}
        onchange={(next) => {
          icon = next;
        }}
      />
    </div>

    <div class="field-group">
      <Switch
        checked={defaultChecked}
        disabled={isEditingDefault}
        label={t('loc.useDefault')}
        hint={t('loc.useDefaultHint')}
        onchange={(checked) => {
          useDefault = checked;
        }}
      />
    </div>
  {/if}
</Dialog>

<style>
  .field__label {
    display: block;
    margin-bottom: var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-semibold);
  }
  .field__row {
    align-items: flex-start;
  }
  .field__row :global(.input) {
    flex: 1;
  }
</style>
