<script lang="ts">
  import { tick } from 'svelte';
  import { ApiError, api } from '../lib/api/client';
  import type { Location } from '../lib/api/types';
  import { t } from '../lib/strings';
  import { connectionStore } from '../lib/stores/connection.svelte';
  import { locationsStore } from '../lib/stores/locations.svelte';
  import { serverStore } from '../lib/stores/server.svelte';
  import { toastsStore } from '../lib/stores/toasts.svelte';
  import Button from '../components/Button.svelte';
  import ConfirmDialog from '../components/ConfirmDialog.svelte';
  import Icon from '../components/Icon.svelte';
  import IconButton from '../components/IconButton.svelte';
  import LocationForm from '../components/LocationForm.svelte';
  import Menu, { type MenuItem } from '../components/Menu.svelte';
  import Notice from '../components/Notice.svelte';
  import { locationSpriteName } from '../components/IconPicker.svelte';

  let formOpen = $state(false);
  let editingLocation = $state<Location | null>(null);
  let openMenuId = $state<number | null>(null);
  let deleteTarget = $state<Location | null>(null);
  let deleting = $state(false);

  const locations = $derived(locationsStore.items);
  const hostName = $derived(serverStore.info?.host_name ?? '');

  function menuItemsFor(loc: Location, index: number): MenuItem[] {
    const items: MenuItem[] = [];
    if (!loc.is_default) {
      items.push({
        kind: 'item',
        id: 'default',
        label: t('loc.makeDefault'),
        icon: 'star',
        disabled: connectionStore.isStale,
        onselect: () => void makeDefault(loc),
      });
    }
    items.push({
      kind: 'item',
      id: 'edit',
      label: t('loc.edit'),
      icon: 'edit',
      onselect: () => openEdit(loc),
    });
    items.push({
      kind: 'item',
      id: 'up',
      label: t('loc.moveUp'),
      icon: 'up',
      disabled: index === 0 || connectionStore.isStale,
      onselect: () => void move(index, -1),
    });
    items.push({
      kind: 'item',
      id: 'down',
      label: t('loc.moveDown'),
      icon: 'down',
      disabled: index === locations.length - 1 || connectionStore.isStale,
      onselect: () => void move(index, 1),
    });
    items.push({ kind: 'separator' });
    items.push({
      kind: 'item',
      id: 'delete',
      label: t('loc.delete'),
      icon: 'trash',
      danger: true,
      disabled: locations.length <= 1 || connectionStore.isStale,
      hint: locations.length <= 1 ? t('loc.deleteLast') : undefined,
      onselect: () => {
        deleteTarget = loc;
      },
    });
    return items;
  }

  function handleApiFailure(): void {
    toastsStore.push({ tone: 'danger', title: t('toast.actionFailed') });
  }

  async function move(index: number, delta: number, source?: HTMLButtonElement): Promise<void> {
    if (connectionStore.isStale) return;
    const current = locationsStore.items;
    const target = index + delta;
    if (target < 0 || target >= current.length) return;
    const reordered = current.map((item) => ({ ...item }));
    const moved = reordered[index];
    if (!moved) return;
    reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const ids = reordered.map((item) => item.id);
    try {
      const response = await api.reorderLocations({ ids });
      locationsStore.replaceAll(response.locations);
      await tick();
      if (source && source.isConnected) source.focus();
    } catch {
      handleApiFailure();
    }
  }

  async function makeDefault(loc: Location): Promise<void> {
    if (loc.is_default || connectionStore.isStale) return;
    try {
      const saved = await api.updateLocation(loc.id, { is_default: true });
      const next = locationsStore.items.map((item) => ({
        ...item,
        is_default: item.id === saved.id ? saved.is_default : false,
      }));
      const index = next.findIndex((item) => item.id === saved.id);
      if (index >= 0) next[index] = { ...saved };
      locationsStore.replaceAll(next);
      toastsStore.push({
        tone: 'info',
        title: t('loc.defaultMoved', { name: saved.name }),
      });
    } catch {
      handleApiFailure();
    }
  }

  async function confirmDelete(): Promise<void> {
    const target = deleteTarget;
    if (!target || deleting) return;
    deleting = true;
    try {
      await api.deleteLocation(target.id);
      const remaining = locationsStore.items
        .filter((item) => item.id !== target.id)
        .map((item) => ({ ...item }));
      if (target.is_default && remaining.length > 0) {
        const nextDefaultId = remaining[0]?.id;
        for (const item of remaining) item.is_default = item.id === nextDefaultId;
      }
      locationsStore.replaceAll(remaining);
      toastsStore.push({
        tone: 'success',
        title: t('toast.locationDeleted', { name: target.name }),
      });
      if (target.is_default && remaining.length > 0) {
        const nextDefault = remaining.find((item) => item.is_default);
        if (nextDefault) {
          toastsStore.push({
            tone: 'info',
            title: t('loc.defaultMoved', { name: nextDefault.name }),
          });
        }
      }
      deleteTarget = null;
      deleting = false;
    } catch (error) {
      deleting = false;
      deleteTarget = null;
      if (error instanceof ApiError && error.code === 'last_location') {
        toastsStore.push({ tone: 'danger', title: t('loc.deleteLast') });
      } else {
        handleApiFailure();
      }
    }
  }

  function openCreate(): void {
    editingLocation = null;
    formOpen = true;
  }

  function openEdit(loc: Location): void {
    editingLocation = loc;
    formOpen = true;
  }

  function closeForm(): void {
    formOpen = false;
    editingLocation = null;
  }
</script>

<main class="page page--reading" id="main-content">
  <p class="page__intro">{t('loc.intro', { host: hostName })}</p>
  <ul class="card">
    {#each locations as loc, index (loc.id)}
      <li class="location-row">
        <span class="tile" data-tone={loc.is_default ? 'accent' : undefined}>
          <Icon name={locationSpriteName(loc.icon)} />
        </span>
        <div class="location-row__text">
          <p class="location-row__name">
            {loc.name}
            {#if loc.is_default}
              <span class="badge">{t('loc.default')}</span>
            {/if}
          </p>
          <p class="location-row__path mono">{loc.path}</p>
          {#if !loc.available}
            <p class="location-row__problem">
              <Icon name="warning" size="sm" />
              {t('loc.unavailable')}
            </p>
          {/if}
        </div>
        <div class="location-row__move">
          <IconButton
            icon="up"
            label={`${t('loc.moveUp')}: ${loc.name}`}
            disabled={index === 0 || connectionStore.isStale}
            onclick={(event) => void move(index, -1, event.currentTarget as HTMLButtonElement)}
          />
          <IconButton
            icon="down"
            label={`${t('loc.moveDown')}: ${loc.name}`}
            disabled={index === locations.length - 1 || connectionStore.isStale}
            onclick={(event) => void move(index, 1, event.currentTarget as HTMLButtonElement)}
          />
        </div>
        <IconButton
          icon="more"
          label={`${t('common.more')}: ${loc.name}`}
          expanded={openMenuId === loc.id}
          haspopup="menu"
          onclick={() => {
            openMenuId = openMenuId === loc.id ? null : loc.id;
          }}
        />
        <Menu
          open={openMenuId === loc.id}
          items={menuItemsFor(loc, index)}
          label={t('common.more')}
          onclose={() => {
            if (openMenuId === loc.id) openMenuId = null;
          }}
        />
      </li>
    {/each}
  </ul>

  {#if locations.length === 1}
    <div class="page__actions">
      <Notice tone="info" title={t('loc.onlyTitle')} detail={t('loc.onlyBody')} />
    </div>
  {/if}

  <div class="page__actions">
    <Button variant="primary" icon="plus" disabled={connectionStore.isStale} onclick={openCreate}>
      {t('loc.add')}
    </Button>
  </div>

  <LocationForm open={formOpen} editing={editingLocation} onclose={closeForm} />

  <ConfirmDialog
    open={deleteTarget !== null}
    title={t('loc.deleteTitle', { name: deleteTarget?.name ?? '' })}
    body={t('loc.deleteBody', {
      path: deleteTarget?.path ?? '',
      host: hostName,
    })}
    confirmLabel={t('loc.deleteConfirm')}
    onconfirm={() => void confirmDelete()}
    oncancel={() => {
      deleteTarget = null;
    }}
  />
</main>

<style>
  .page {
    max-width: calc(var(--size-content) + 2 * var(--space-4));
    margin: 0 auto;
    padding: var(--space-4) calc(var(--space-4) + var(--safe-right))
      calc(var(--size-fab) + var(--space-12) + var(--safe-bottom))
      calc(var(--space-4) + var(--safe-left));
  }
  .page--reading {
    max-width: calc(var(--size-reading) + 2 * var(--space-4));
    padding-bottom: calc(var(--space-8) + var(--safe-bottom));
  }
  .page__intro {
    color: var(--color-text-2);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    margin-bottom: var(--space-4);
  }
  .page__actions {
    margin-top: var(--space-4);
  }
  .location-row {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 4.5rem;
    padding: var(--space-2) var(--space-1) var(--space-2) var(--space-4);
  }
  .location-row + .location-row {
    border-top: 1px solid var(--color-border);
  }
  .location-row__text {
    flex: 1;
    min-width: 0;
  }
  .location-row__name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1) var(--space-2);
    font-weight: var(--weight-semibold);
    overflow-wrap: anywhere;
  }
  .location-row__path {
    color: var(--color-text-2);
    overflow-wrap: anywhere;
  }
  .location-row__problem {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-warning);
  }
  .location-row__move {
    display: none;
  }
  @media (min-width: 640px) {
    .location-row__move {
      display: flex;
    }
  }
</style>
