import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  setup,
  waitFor,
  within,
} from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FolderBrowser from '../src/components/FolderBrowser.svelte';
import IconPicker, {
  LOCATION_ICONS,
  locationSpriteName,
} from '../src/components/IconPicker.svelte';
import LocationForm from '../src/components/LocationForm.svelte';
import Locations from '../src/routes/Locations.svelte';
import { ApiError, api } from '../src/lib/api/client';
import type { FsListResponse, FsShortcut, Location, ServerInfo } from '../src/lib/api/types';
import { t } from '../src/lib/strings';
import { connectionStore } from '../src/lib/stores/connection.svelte';
import { locationsStore } from '../src/lib/stores/locations.svelte';
import { serverStore } from '../src/lib/stores/server.svelte';
import { toastsStore } from '../src/lib/stores/toasts.svelte';

// Vitest resolves `svelte` to the server build under Node conditions. Use the
// client build and initialise DOM operations so components can mount in jsdom.
import '../node_modules/svelte/src/internal/init-operations.js';
// @ts-expect-error Svelte client entry has no published declaration file.
vi.mock('svelte', async () => await import('../node_modules/svelte/src/index-client.js'));

function makeServerInfo(overrides: Partial<ServerInfo> = {}): ServerInfo {
  return {
    version: '1.0.0',
    host_name: 'homeserver',
    engine: { state: 'running', version: '1.37.0' },
    push: { enabled: true, public_key: null },
    home_dir: '/home/sam',
    speed_bps: 0,
    active_count: 0,
    completed_total: 0,
    failed_total: 0,
    ...overrides,
  };
}

function makeLocation(overrides: Partial<Location> & Pick<Location, 'id'>): Location {
  return {
    name: 'Downloads',
    path: '/home/sam/Downloads',
    icon: 'download',
    is_default: false,
    position: 0,
    available: true,
    ...overrides,
  };
}

function parentOf(path: string): string | null {
  if (path === '/') return null;
  const parts = path.split('/').filter(Boolean);
  parts.pop();
  return parts.length === 0 ? '/' : `/${parts.join('/')}`;
}

function makeListing(path: string, overrides: Partial<FsListResponse> = {}): FsListResponse {
  return {
    path,
    parent: parentOf(path),
    writable: true,
    entries: [],
    shortcuts: [{ name: 'Home', path: '/home/sam', kind: 'home' }],
    ...overrides,
  };
}

function shortcut(overrides: Partial<FsShortcut> & Pick<FsShortcut, 'path'>): FsShortcut {
  return { name: 'Shortcut', kind: 'volume', ...overrides };
}

function button(name: string): HTMLButtonElement {
  return screen.getByRole('button', { name }) as HTMLButtonElement;
}

beforeEach(async () => {
  await setup();
  locationsStore.reset();
  serverStore.reset();
  serverStore.replace(makeServerInfo());
  connectionStore.reset();
  toastsStore.clear();
});

afterEach(async () => {
  await act();
  cleanup();
  vi.restoreAllMocks();
  toastsStore.clear();
  connectionStore.reset();
  locationsStore.reset();
  serverStore.reset();
});

describe('IconPicker', () => {
  it('renders all 12 icons in spec order with roving tabindex and keyboard selection', async () => {
    expect(LOCATION_ICONS).toEqual([
      'folder',
      'download',
      'film',
      'tv',
      'music',
      'image',
      'book',
      'document',
      'package',
      'game',
      'archive',
      'drive',
    ]);
    expect(locationSpriteName('film')).toBe('loc-film');
    expect(locationSpriteName('unknown')).toBe('loc-folder');

    const onchange = vi.fn();
    const { rerender } = render(IconPicker, {
      props: { value: 'folder', onchange },
    });
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(12);
    const labels = ['Folder', 'Downloads', 'Movies', 'TV', 'Music', 'Pictures'];
    labels.forEach((label, index) => {
      expect(radios[index]?.getAttribute('aria-label')).toBe(label);
    });
    expect(radios.map((radio) => radio.getAttribute('aria-label'))).toEqual([
      'Folder',
      'Downloads',
      'Movies',
      'TV',
      'Music',
      'Pictures',
      'Books',
      'Documents',
      'Software',
      'Games',
      'Archive',
      'Drive',
    ]);
    expect(radios.map((radio) => radio.getAttribute('tabindex'))).toEqual([
      '0',
      '-1',
      '-1',
      '-1',
      '-1',
      '-1',
      '-1',
      '-1',
      '-1',
      '-1',
      '-1',
      '-1',
    ]);

    await fireEvent.keyDown(radios[0]!, { key: 'ArrowRight' });
    expect(onchange).toHaveBeenLastCalledWith('download');

    await rerender({ value: 'download', onchange });
    const nextRadios = screen.getAllByRole('radio');
    expect(nextRadios[1]?.getAttribute('tabindex')).toBe('0');
    expect(nextRadios[1]?.getAttribute('aria-checked')).toBe('true');

    await fireEvent.keyDown(nextRadios[1]!, { key: 'ArrowLeft' });
    expect(onchange).toHaveBeenLastCalledWith('folder');
    await fireEvent.keyDown(nextRadios[1]!, { key: 'End' });
    expect(onchange).toHaveBeenLastCalledWith('drive');
    await fireEvent.keyDown(nextRadios[1]!, { key: 'Home' });
    expect(onchange).toHaveBeenLastCalledWith('folder');
  });
});

describe('FolderBrowser', () => {
  it('loads the home folder, shows shortcuts, and navigates with rows, up, and breadcrumbs', async () => {
    serverStore.replace(makeServerInfo({ home_dir: '/home/sam', host_name: 'homeserver' }));
    locationsStore.replaceAll([
      makeLocation({
        id: 2,
        name: 'Movies',
        path: '/mnt/media/Movies',
        icon: 'film',
        position: 1,
      }),
    ]);
    const home = makeListing('/home/sam', {
      entries: [{ name: 'Books', path: '/home/sam/Books' }],
      shortcuts: [
        { name: 'Home', path: '/home/sam', kind: 'home' },
        shortcut({ name: 'Movies', path: '/mnt/media/Movies', kind: 'location' }),
        shortcut({ name: 'media', path: '/mnt/media', kind: 'volume' }),
      ],
    });
    const books = makeListing('/home/sam/Books', {
      entries: [{ name: 'Chapter 1', path: '/home/sam/Books/Chapter 1' }],
    });
    vi.spyOn(api, 'listFs').mockImplementation(async (params = {}) => {
      return (params.path ?? '') === '/home/sam/Books' ? books : home;
    });

    render(FolderBrowser, {
      props: { mode: 'pick', startPath: '/home/sam', onpick: vi.fn() },
    });

    const list = await screen.findByRole('list', { name: 'Folders in Home' });
    expect(within(list).getByRole('button', { name: 'Books' })).toBeTruthy();
    const shortcuts = screen.getByRole('navigation', { name: 'Shortcuts' });
    const homeShortcut = within(shortcuts).getByRole('button', { name: 'Home' });
    expect(homeShortcut.getAttribute('aria-current')).toBe('true');
    expect(homeShortcut.querySelector('use')?.getAttribute('href')).toBe('#i-home');
    expect(
      within(shortcuts)
        .getByRole('button', { name: 'Movies' })
        .querySelector('use')
        ?.getAttribute('href'),
    ).toBe('#i-loc-film');
    expect(
      within(shortcuts)
        .getByRole('button', { name: 'media' })
        .querySelector('use')
        ?.getAttribute('href'),
    ).toBe('#i-loc-drive');

    await fireEvent.click(within(list).getByRole('button', { name: 'Books' }));
    const booksList = await screen.findByRole('list', { name: 'Folders in Books' });
    expect(within(booksList).getByRole('button', { name: 'Chapter 1' })).toBeTruthy();
    expect(document.activeElement?.textContent).toContain('Chapter 1');
    const crumbs = screen.getByRole('navigation', { name: 'Current folder' });
    expect(within(crumbs).getByRole('button', { name: 'Home' })).toBeTruthy();
    expect(within(crumbs).getByRole('button', { name: 'Books' }).getAttribute('aria-current')).toBe(
      'true',
    );

    await fireEvent.click(button('Up one level'));
    await screen.findByRole('list', { name: 'Folders in Home' });

    await fireEvent.click(button('Books'));
    await screen.findByRole('list', { name: 'Folders in Books' });
    const currentCrumbs = screen.getByRole('navigation', { name: 'Current folder' });
    await fireEvent.click(within(currentCrumbs).getByRole('button', { name: 'Home' }));
    await screen.findByRole('list', { name: 'Folders in Home' });
  });

  it('toggles hidden folders by reloading with hidden=true', async () => {
    const visible = makeListing('/home/sam', {
      entries: [{ name: 'Books', path: '/home/sam/Books' }],
    });
    const withHidden = makeListing('/home/sam', {
      entries: [
        { name: '.config', path: '/home/sam/.config' },
        { name: 'Books', path: '/home/sam/Books' },
      ],
    });
    const listFs = vi.spyOn(api, 'listFs').mockImplementation(async (params = {}) => {
      return params.hidden ? withHidden : visible;
    });

    render(FolderBrowser, {
      props: { mode: 'pick', startPath: '/home/sam', onpick: vi.fn() },
    });
    await screen.findByRole('list', { name: 'Folders in Home' });
    const showHidden = screen.getByRole('switch', { name: 'Show hidden' });
    expect(showHidden.getAttribute('aria-checked')).toBe('false');

    await fireEvent.click(showHidden);
    await screen.findByText('.config');
    expect(listFs).toHaveBeenLastCalledWith({ path: '/home/sam', hidden: true });
    expect(showHidden.getAttribute('aria-checked')).toBe('true');
  });

  it('creates a new folder inline and opens it', async () => {
    const home = makeListing('/home/sam', {
      entries: [{ name: 'Books', path: '/home/sam/Books' }],
    });
    const createdPath = '/home/sam/New Folder';
    vi.spyOn(api, 'listFs').mockImplementation(async (params = {}) => {
      if (params.path === createdPath) return makeListing(createdPath);
      return home;
    });
    const mkdirFs = vi.spyOn(api, 'mkdirFs').mockResolvedValue({ path: createdPath });

    render(FolderBrowser, {
      props: { mode: 'pick', startPath: '/home/sam', onpick: vi.fn() },
    });
    await screen.findByRole('list', { name: 'Folders in Home' });

    await fireEvent.click(button('New folder'));
    const nameInput = await screen.findByLabelText('New folder name');
    await fireEvent.input(nameInput, { target: { value: 'New Folder' } });
    expect(mkdirFs).not.toHaveBeenCalled();
    await fireEvent.click(button('Create'));

    await waitFor(() => {
      expect(mkdirFs).toHaveBeenCalledWith({ parent: '/home/sam', name: 'New Folder' });
    });
    expect(await screen.findByText(t('folder.empty'))).toBeTruthy();
    expect(document.querySelector('.folder-footer__path')?.textContent).toBe(createdPath);
  });

  it('maps path errors under the field while keeping the current folder open', async () => {
    const home = makeListing('/home/sam', {
      entries: [{ name: 'Books', path: '/home/sam/Books' }],
    });
    vi.spyOn(api, 'listFs').mockImplementation(async (params = {}) => {
      const path = params.path ?? '';
      if (path === 'relative/path') throw new ApiError(422, 'bad_path', 'bad path');
      if (path === '/home/sam/Nope') throw new ApiError(404, 'dir_not_found', 'not found');
      if (path === '/root/secret') {
        throw new ApiError(403, 'dir_not_readable', 'not readable');
      }
      return home;
    });

    render(FolderBrowser, {
      props: { mode: 'pick', startPath: '/home/sam', onpick: vi.fn() },
    });
    await screen.findByRole('list', { name: 'Folders in Home' });
    const pathInput = screen.getByLabelText('Folder path on homeserver');

    await fireEvent.input(pathInput, { target: { value: 'relative/path' } });
    await fireEvent.click(button('Go'));
    expect(await screen.findByText(t('folder.errRelative'))).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Folders in Home' })).toBeTruthy();

    await fireEvent.input(pathInput, { target: { value: '/home/sam/Nope' } });
    await fireEvent.click(button('Go'));
    expect(await screen.findByText(t('folder.errNotFound'))).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Folders in Home' })).toBeTruthy();

    await fireEvent.input(pathInput, { target: { value: '/root/secret' } });
    await fireEvent.click(button('Go'));
    expect(await screen.findByText(t('folder.errDenied'))).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Folders in Home' })).toBeTruthy();
    expect(document.querySelector('.folder-footer__path')?.textContent).toBe('/home/sam');
  });

  it('shows a load error with Retry when the request fails', async () => {
    const home = makeListing('/home/sam', {
      entries: [{ name: 'Books', path: '/home/sam/Books' }],
    });
    const listFs = vi
      .spyOn(api, 'listFs')
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValue(home);

    render(FolderBrowser, {
      props: { mode: 'pick', startPath: '/home/sam', onpick: vi.fn() },
    });
    expect(await screen.findByText(t('folder.errLoad'))).toBeTruthy();
    await fireEvent.click(button('Retry'));
    expect(await screen.findByRole('list', { name: 'Folders in Home' })).toBeTruthy();
    expect(listFs).toHaveBeenCalledTimes(2);
  });

  it('disables Use and New folder and explains when the folder is not writable', async () => {
    vi.spyOn(api, 'listFs').mockResolvedValue(
      makeListing('/mnt/backup', {
        writable: false,
        entries: [{ name: 'daily', path: '/mnt/backup/daily' }],
      }),
    );

    render(FolderBrowser, {
      props: { mode: 'pick', startPath: '/mnt/backup', onpick: vi.fn() },
    });
    expect(await screen.findByText(t('folder.errNotWritable'))).toBeTruthy();
    expect(button('Use this folder').disabled).toBe(true);
    expect(button('New folder').disabled).toBe(true);
  });

  it('supports one-off mode with Save as location, prefilled name, and validation', async () => {
    vi.spyOn(api, 'listFs').mockResolvedValue(makeListing('/mnt/media/Talks'));
    const onpick = vi.fn();

    render(FolderBrowser, {
      props: { mode: 'one-off', startPath: '/mnt/media/Talks', onpick },
    });
    await waitFor(() => {
      expect(document.querySelector('.folder-footer__path')?.textContent).toBe('/mnt/media/Talks');
    });

    await fireEvent.click(button('Use this folder'));
    expect(onpick).toHaveBeenCalledWith('/mnt/media/Talks', undefined);
    onpick.mockClear();

    const saveAs = screen.getByRole('checkbox', { name: 'Save as location' });
    await fireEvent.click(saveAs);
    const nameInput = (await screen.findByLabelText('Location name')) as HTMLInputElement;
    expect(nameInput.value).toBe('Talks');

    await fireEvent.input(nameInput, { target: { value: '' } });
    await fireEvent.click(button('Use this folder'));
    expect(await screen.findByText(t('loc.errNameEmpty'))).toBeTruthy();
    expect(onpick).not.toHaveBeenCalled();

    await fireEvent.input(nameInput, { target: { value: 'My Talks' } });
    await fireEvent.click(button('Use this folder'));
    expect(onpick).toHaveBeenCalledWith('/mnt/media/Talks', 'My Talks');
  });
});

describe('LocationForm', () => {
  it('validates an empty or too long name and a missing folder', async () => {
    const onclose = vi.fn();
    const createLocation = vi.spyOn(api, 'createLocation');
    render(LocationForm, { props: { open: true, onclose } });

    await fireEvent.click(button('Save'));
    expect(await screen.findByText(t('loc.errNameEmpty'))).toBeTruthy();
    expect(screen.getByText(t('loc.errFolderEmpty'))).toBeTruthy();
    expect(createLocation).not.toHaveBeenCalled();

    const nameInput = screen.getByLabelText('Name');
    await fireEvent.input(nameInput, { target: { value: 'a'.repeat(41) } });
    await fireEvent.blur(nameInput);
    expect(await screen.findByText(t('loc.errNameLong'))).toBeTruthy();
    expect(createLocation).not.toHaveBeenCalled();
  });

  it('swaps in place to FolderBrowser on Browse, supports Back, and prefills an empty name', async () => {
    const home = makeListing('/home/sam', {
      entries: [{ name: 'Movies', path: '/mnt/media/Movies' }],
    });
    const moviesFolder = makeListing('/mnt/media/Movies');
    vi.spyOn(api, 'listFs').mockImplementation(async (params = {}) => {
      return params.path === '/mnt/media/Movies' ? moviesFolder : home;
    });
    render(LocationForm, { props: { open: true, onclose: vi.fn() } });

    await fireEvent.click(button('Browse…'));
    expect(await screen.findByLabelText('Folder path on homeserver')).toBeTruthy();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: t('folder.title') })).toBeTruthy();

    await fireEvent.click(button('Back'));
    expect(screen.queryByLabelText('Folder path on homeserver')).toBeNull();
    const folderInput = screen.getByRole('textbox', { name: 'Folder' }) as HTMLInputElement;
    expect(folderInput.value).toBe('');

    await fireEvent.click(button('Browse…'));
    const list = await screen.findByRole('list', { name: 'Folders in Home' });
    await fireEvent.click(within(list).getByRole('button', { name: 'Movies' }));
    await waitFor(() => {
      expect(document.querySelector('.folder-footer__path')?.textContent).toBe('/mnt/media/Movies');
    });
    await fireEvent.click(button('Use this folder'));
    await waitFor(() => {
      expect((screen.getByRole('textbox', { name: 'Folder' }) as HTMLInputElement).value).toBe(
        '/mnt/media/Movies',
      );
    });
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Movies');
    expect(screen.queryByLabelText('Folder path on homeserver')).toBeNull();
  });

  it('creates a location with the chosen icon and default switch', async () => {
    const home = makeListing('/home/sam', {
      entries: [{ name: 'Movies', path: '/mnt/media/Movies' }],
    });
    const moviesFolder = makeListing('/mnt/media/Movies');
    vi.spyOn(api, 'listFs').mockImplementation(async (params = {}) => {
      return params.path === '/mnt/media/Movies' ? moviesFolder : home;
    });
    const created = makeLocation({
      id: 5,
      name: 'Films',
      path: '/mnt/media/Movies',
      icon: 'film',
      is_default: true,
      position: 3,
    });
    const createLocation = vi.spyOn(api, 'createLocation').mockResolvedValue(created);
    const onclose = vi.fn();
    const onsaved = vi.fn();
    render(LocationForm, { props: { open: true, onclose, onsaved } });

    await fireEvent.click(button('Browse…'));
    const list = await screen.findByRole('list', { name: 'Folders in Home' });
    await fireEvent.click(within(list).getByRole('button', { name: 'Movies' }));
    await waitFor(() => {
      expect(document.querySelector('.folder-footer__path')?.textContent).toBe('/mnt/media/Movies');
    });
    await fireEvent.click(button('Use this folder'));
    const nameInput = await screen.findByLabelText('Name');
    await fireEvent.input(nameInput, { target: { value: 'Films' } });
    await fireEvent.click(screen.getByRole('radio', { name: 'Movies' }));
    await fireEvent.click(screen.getByRole('switch', { name: 'Use as default location' }));
    await fireEvent.click(button('Save'));

    await waitFor(() => {
      expect(createLocation).toHaveBeenCalledWith({
        name: 'Films',
        path: '/mnt/media/Movies',
        icon: 'film',
        is_default: true,
      });
    });
    expect(onsaved).toHaveBeenCalledWith(created);
    expect(onclose).toHaveBeenCalled();
    expect(locationsStore.items).toHaveLength(1);
    expect(locationsStore.items[0]?.name).toBe('Films');
  });

  it('disables the default switch when editing the default location and never sends false', async () => {
    const current = makeLocation({
      id: 1,
      name: 'Downloads',
      icon: 'download',
      is_default: true,
    });
    const updated = { ...current, name: 'Inbox' };
    const updateLocation = vi.spyOn(api, 'updateLocation').mockResolvedValue(updated);
    render(LocationForm, { props: { open: true, editing: current, onclose: vi.fn() } });

    const useDefault = screen.getByRole('switch', { name: 'Use as default location' });
    expect(useDefault.getAttribute('aria-checked')).toBe('true');
    expect((useDefault as HTMLButtonElement).disabled).toBe(true);

    const nameInput = screen.getByLabelText('Name');
    await fireEvent.input(nameInput, { target: { value: 'Inbox' } });
    await fireEvent.click(button('Save'));
    await waitFor(() => {
      expect(updateLocation).toHaveBeenCalledWith(1, {
        name: 'Inbox',
        path: '/home/sam/Downloads',
        icon: 'download',
      });
    });
  });

  it('maps name_taken and dir_unavailable errors to their fields', async () => {
    const current = makeLocation({
      id: 2,
      name: 'Movies',
      path: '/mnt/media/Movies',
      icon: 'film',
    });
    const updateLocation = vi
      .spyOn(api, 'updateLocation')
      .mockRejectedValueOnce(new ApiError(409, 'name_taken', 'taken'))
      .mockRejectedValueOnce(new ApiError(422, 'dir_unavailable', 'unavailable'));
    const onclose = vi.fn();
    render(LocationForm, { props: { open: true, editing: current, onclose } });

    await fireEvent.click(button('Save'));
    expect(await screen.findByText(t('loc.errNameTaken'))).toBeTruthy();
    expect(onclose).not.toHaveBeenCalled();

    await fireEvent.click(button('Save'));
    expect(await screen.findByText(t('loc.errFolderUnavailable'))).toBeTruthy();
    expect(updateLocation).toHaveBeenCalledTimes(2);
    expect(onclose).not.toHaveBeenCalled();
  });
});

describe('Locations route', () => {
  function setupRoute(locations: Location[]): void {
    serverStore.replace(makeServerInfo({ host_name: 'homeserver' }));
    connectionStore.markConnected();
    connectionStore.updateEngineState('running');
    locationsStore.replaceAll(locations);
  }

  it('renders locations in order with Default badge, icons, and unavailable warning', () => {
    setupRoute([
      makeLocation({ id: 1, position: 0, is_default: true }),
      makeLocation({
        id: 2,
        name: 'Movies',
        path: '/mnt/media/Movies',
        icon: 'film',
        position: 1,
      }),
      makeLocation({
        id: 3,
        name: 'Music',
        path: '/mnt/media/Music',
        icon: 'music',
        position: 2,
        available: false,
      }),
    ]);
    render(Locations);

    expect(
      screen.getByText('Folders on homeserver that you can pick when you add a download.'),
    ).toBeTruthy();
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(within(rows[0]!).getByText('Default')).toBeTruthy();
    expect(within(rows[1]!).queryByText('Default')).toBeNull();
    expect(rows[0]!.querySelector('.tile')?.getAttribute('data-tone')).toBe('accent');
    expect(rows[1]!.querySelector('.tile')?.getAttribute('data-tone')).toBeNull();
    expect(rows[0]!.querySelector('.tile use')?.getAttribute('href')).toBe('#i-loc-download');
    expect(rows[1]!.querySelector('.tile use')?.getAttribute('href')).toBe('#i-loc-film');
    expect(within(rows[2]!).getByText(t('loc.unavailable'))).toBeTruthy();
    expect(rows[2]!.querySelector('.location-row__problem use')?.getAttribute('href')).toBe(
      '#i-warning',
    );
    expect(button('Move up: Downloads').disabled).toBe(true);
    expect(button('Move down: Music').disabled).toBe(true);
  });

  it('reorders via Move down, calls reorderLocations, and keeps focus on the button', async () => {
    const list = [
      makeLocation({ id: 1, name: 'Downloads', position: 0, is_default: true }),
      makeLocation({
        id: 2,
        name: 'Movies',
        path: '/mnt/media/Movies',
        icon: 'film',
        position: 1,
      }),
      makeLocation({
        id: 3,
        name: 'Music',
        path: '/mnt/media/Music',
        icon: 'music',
        position: 2,
      }),
    ];
    setupRoute(list);
    const byId = new Map(list.map((item) => [item.id, item]));
    const reorderLocations = vi
      .spyOn(api, 'reorderLocations')
      .mockImplementation(async ({ ids }) => ({
        locations: ids.map((id, index) => ({
          ...(byId.get(id) as Location),
          position: index,
        })),
      }));
    render(Locations);

    const moveDown = button('Move down: Downloads');
    await fireEvent.click(moveDown);
    await waitFor(() => {
      expect(reorderLocations).toHaveBeenCalledWith({ ids: [2, 1, 3] });
    });
    await waitFor(() => {
      expect(locationsStore.items.map((item) => item.id)).toEqual([2, 1, 3]);
    });
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Move down: Downloads');
  });

  it('makes a location default, updates the store, and pushes an info toast', async () => {
    const list = [
      makeLocation({ id: 1, name: 'Downloads', position: 0, is_default: true }),
      makeLocation({
        id: 2,
        name: 'Movies',
        path: '/mnt/media/Movies',
        icon: 'film',
        position: 1,
      }),
    ];
    setupRoute(list);
    const movies = list[1] as Location;
    const updateLocation = vi
      .spyOn(api, 'updateLocation')
      .mockResolvedValue({ ...movies, is_default: true });
    render(Locations);

    await fireEvent.click(button('More actions: Downloads'));
    expect(screen.queryByRole('menuitem', { name: 'Make default' })).toBeNull();
    await fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

    await fireEvent.click(button('More actions: Movies'));
    await fireEvent.click(screen.getByRole('menuitem', { name: 'Make default' }));
    await waitFor(() => {
      expect(updateLocation).toHaveBeenCalledWith(2, { is_default: true });
    });
    await waitFor(() => {
      expect(locationsStore.defaultLocation?.id).toBe(2);
    });
    expect(locationsStore.items.find((item) => item.id === 1)?.is_default).toBe(false);
    expect(toastsStore.toasts[0]?.tone).toBe('info');
    expect(toastsStore.toasts[0]?.title).toBe('Movies is now the default location.');
  });

  it('confirms delete and calls deleteLocation for a non-default location', async () => {
    setupRoute([
      makeLocation({ id: 1, name: 'Downloads', position: 0, is_default: true }),
      makeLocation({
        id: 2,
        name: 'Movies',
        path: '/mnt/media/Movies',
        icon: 'film',
        position: 1,
      }),
    ]);
    const deleteLocation = vi.spyOn(api, 'deleteLocation').mockResolvedValue(undefined);
    render(Locations);

    await fireEvent.click(button('More actions: Movies'));
    await fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Delete location “Movies”?',
    });
    expect(dialog.textContent).toContain('/mnt/media/Movies');
    expect(dialog.textContent).toContain('homeserver');
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Delete location' }));
    await waitFor(() => {
      expect(deleteLocation).toHaveBeenCalledWith(2);
    });
    await waitFor(() => {
      expect(screen.queryByText('Movies')).toBeNull();
    });
    expect(locationsStore.items.map((item) => item.id)).toEqual([1]);
  });

  it('disables Delete, shows the only-location notice, and blocks delete with one location', async () => {
    setupRoute([makeLocation({ id: 1, position: 0, is_default: true })]);
    render(Locations);

    expect(screen.getByText(t('loc.onlyTitle'))).toBeTruthy();
    expect(screen.getByText(t('loc.onlyBody'))).toBeTruthy();
    expect(button('Move up: Downloads').disabled).toBe(true);
    expect(button('Move down: Downloads').disabled).toBe(true);

    await fireEvent.click(button('More actions: Downloads'));
    const deleteItem = screen.getByRole('menuitem', { name: /Delete/ });
    expect(deleteItem.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText(t('loc.deleteLast'))).toBeTruthy();
    await fireEvent.click(deleteItem);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('opens LocationForm from Add location', async () => {
    setupRoute([makeLocation({ id: 1, position: 0, is_default: true })]);
    render(Locations);

    await fireEvent.click(button('Add location'));
    expect(await screen.findByRole('dialog', { name: 'Add location' })).toBeTruthy();
  });
});
