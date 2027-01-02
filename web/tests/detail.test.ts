import fs from 'node:fs';
import path from 'node:path';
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
import CopyRow from '../src/components/CopyRow.svelte';
import FileList from '../src/components/FileList.svelte';
import RemoveDownloadDialog from '../src/components/RemoveDownloadDialog.svelte';
import DownloadDetail from '../src/routes/DownloadDetail.svelte';
import type {
  Download,
  DownloadDetail as DownloadDetailData,
  DownloadErrorCode,
  DownloadFile,
} from '../src/lib/api/types';
import {
  formatBytes,
  formatDetailDateTime,
  formatDuration,
  formatPercent,
  formatSpeed,
} from '../src/lib/format';
import { t, type StringKey } from '../src/lib/strings';
import { downloadsStore } from '../src/lib/stores/downloads.svelte';
import { toastsStore } from '../src/lib/stores/toasts.svelte';

// Vitest resolves `svelte` to the server build under Node conditions. Use the
// client build and initialise DOM operations so components can mount in jsdom.
import '../node_modules/svelte/src/internal/init-operations.js';
// @ts-expect-error Svelte client entry has no published declaration file.
vi.mock('svelte', async () => await import('../node_modules/svelte/src/index-client.js'));

const MiB = 1024 * 1024;

function makeDownload(overrides: Partial<Download> = {}): Download {
  return {
    id: 1,
    kind: 'http',
    source: 'https://example.org/archive.tar.xz',
    name: 'archive.tar.xz',
    dir: '/home/sam/Downloads',
    path: '/home/sam/Downloads/archive.tar.xz',
    location_id: 1,
    location_name: 'Downloads',
    status: 'downloading',
    total_bytes: 4 * MiB,
    completed_bytes: 1.5 * MiB,
    speed_bps: 2 * MiB,
    eta_seconds: 9,
    connections: 5,
    seeders: null,
    file_count: 1,
    error: null,
    added_at_ms: 1_700_000_000_000,
    started_at_ms: 1_700_000_001_000,
    finished_at_ms: null,
    ...overrides,
  };
}

function makeDetail(overrides: Partial<DownloadDetailData> = {}): DownloadDetailData {
  return {
    ...makeDownload(),
    average_speed_bps: 2 * MiB,
    files: [],
    ...overrides,
  };
}

function makeFile(path: string, totalBytes: number, completedBytes: number): DownloadFile {
  return { path, total_bytes: totalBytes, completed_bytes: completedBytes };
}

function makeResponse(status: number, body?: unknown): Response {
  const text = body === undefined ? '' : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    text: async () => text,
    json: async () => JSON.parse(text),
  } as unknown as Response;
}

function requestCount(fetchMock: ReturnType<typeof vi.fn>, url: string, method = 'GET'): number {
  return fetchMock.mock.calls.filter((call) => {
    const init = call[1] as RequestInit | undefined;
    return call[0] === url && (init?.method ?? 'GET') === method;
  }).length;
}

beforeEach(async () => {
  await setup();
  downloadsStore.reset();
  toastsStore.clear();
  vi.unstubAllGlobals();
});

afterEach(async () => {
  await act();
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  downloadsStore.reset();
  toastsStore.clear();
});

describe('CopyRow', () => {
  it('copies the value and shows a success toast', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const { container } = render(CopyRow, {
      props: {
        value: 'https://example.org/archive.tar.xz',
        copyLabel: t('detail.copyLink'),
        copiedToast: t('toast.linkCopied'),
      },
    });
    const valueEl = container.querySelector('.copy-row__value') as HTMLElement;
    expect(valueEl.textContent).toBe('https://example.org/archive.tar.xz');
    expect(valueEl.getAttribute('tabindex')).toBe('0');
    expect(valueEl.classList.contains('mono')).toBe(true);

    await fireEvent.click(screen.getByRole('button', { name: t('detail.copyLink') }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith('https://example.org/archive.tar.xz'),
    );
    await waitFor(() => expect(toastsStore.toasts[0]?.title).toBe(t('toast.linkCopied')));
    expect(toastsStore.toasts[0]?.tone).toBe('info');
  });

  it('shows the failure toast when the clipboard rejects or is missing', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn(async () => {
          throw new Error('denied');
        }),
      },
    });
    const first = render(CopyRow, {
      props: {
        value: '/home/sam/Downloads/archive.tar.xz',
        copyLabel: t('detail.copyPath'),
        copiedToast: t('toast.pathCopied'),
      },
    });
    await fireEvent.click(screen.getByRole('button', { name: t('detail.copyPath') }));
    await waitFor(() => expect(toastsStore.toasts[0]?.title).toBe(t('toast.copyFailed')));
    first.unmount();
    toastsStore.clear();

    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    render(CopyRow, {
      props: {
        value: '/home/sam/Downloads/archive.tar.xz',
        copyLabel: t('detail.copyPath'),
        copiedToast: t('toast.pathCopied'),
      },
    });
    await fireEvent.click(screen.getByRole('button', { name: t('detail.copyPath') }));
    await waitFor(() => expect(toastsStore.toasts[0]?.title).toBe(t('toast.copyFailed')));
  });
});

describe('FileList', () => {
  it('strips a common top folder, shows directory spans, sizes and progress', () => {
    const files = [
      makeFile('Sintel/sintel-2160p.mkv', 4 * MiB, 1 * MiB),
      makeFile('Sintel/Audio/sintel-soundtrack.flac', 2 * MiB, 2 * MiB),
      makeFile('Sintel/README.txt', 1024, 1024),
    ];
    const { container } = render(FileList, {
      props: { files, downloadStatus: 'downloading' },
    });
    const items = container.querySelectorAll('.file-list__item');
    expect(items).toHaveLength(3);

    const firstPath = items[0]?.querySelector('.file-list__path') as HTMLElement;
    expect(firstPath.textContent).toBe('sintel-2160p.mkv');
    expect(firstPath.querySelector('span')).toBeNull();
    expect(items[0]?.querySelector('.file-list__size')?.textContent).toBe(formatBytes(4 * MiB));
    expect(items[1]?.querySelector('.file-list__path')?.textContent).toBe(
      'Audio/sintel-soundtrack.flac',
    );
    expect(items[1]?.querySelector('.file-list__path span')?.textContent).toBe('Audio/');
    expect(items[1]?.querySelector('.file-list__size')?.textContent).toBe(formatBytes(2 * MiB));

    const firstBar = items[0]?.querySelector('.progress') as HTMLElement;
    expect(firstBar.getAttribute('data-state')).toBe('downloading');
    expect(items[0]?.querySelector('.file-list__progress span')?.textContent).toBe(
      formatPercent(1 * MiB, 4 * MiB, 'downloading'),
    );

    const secondBar = items[1]?.querySelector('.progress') as HTMLElement;
    expect(secondBar.getAttribute('data-state')).toBe('completed');
    expect(items[1]?.querySelector('.file-list__progress span')?.textContent).toBe(
      t('detail.fileDone'),
    );
    expect(container.querySelector('.file-list')?.textContent).not.toContain('Sintel/');
  });

  it('shows no bar for a queued torrent, not even on finished files', () => {
    const files = [
      makeFile('Sintel/sintel-2160p.mkv', 4 * MiB, 1 * MiB),
      makeFile('Sintel/README.txt', 1024, 1024),
    ];
    const { container } = render(FileList, { props: { files, downloadStatus: 'queued' } });
    expect(container.querySelectorAll('.progress')).toHaveLength(0);
    const percents = Array.from(container.querySelectorAll('.file-list__percent'));
    expect(percents.map((el) => el.textContent)).toEqual(['25%', t('detail.fileDone')]);
  });

  it('renders the first 200 rows and loads the rest on scroll', async () => {
    const files = Array.from({ length: 250 }, (_, index) =>
      makeFile(`Bulk/file-${String(index).padStart(3, '0')}.dat`, 1000, 500),
    );
    const { container } = render(FileList, {
      props: { files, downloadStatus: 'downloading' },
    });
    expect(container.querySelectorAll('.file-list__item')).toHaveLength(200);
    const list = container.querySelector('.file-list') as HTMLElement;
    await fireEvent.scroll(list);
    await waitFor(() => expect(container.querySelectorAll('.file-list__item')).toHaveLength(250));
  });
});

describe('RemoveDownloadDialog', () => {
  it('defaults unfinished downloads to deleting partial files', async () => {
    const download = makeDownload({
      id: 3,
      status: 'downloading',
      name: 'blender.tar.xz',
      path: '/home/sam/Downloads/blender.tar.xz',
      total_bytes: 4 * MiB,
      completed_bytes: 1.5 * MiB,
    });
    downloadsStore.replaceAll([download]);
    const fetchMock = vi.fn(async () => makeResponse(204));
    vi.stubGlobal('fetch', fetchMock);
    const onClose = vi.fn();
    const onRemoved = vi.fn();
    render(RemoveDownloadDialog, {
      props: { download, open: true, onClose, onRemoved },
    });
    await screen.findByRole('alertdialog', { name: t('remove.title') });
    expect(screen.getByText(t('remove.bodyUnfinished', { name: download.name }))).toBeTruthy();
    const checkbox = screen.getByRole('checkbox', {
      name: /Also delete partial files/,
    }) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
    expect(screen.getByRole('button', { name: t('remove.confirmDelete') })).toBeTruthy();
    expect(document.querySelector('.checkbox__hint')?.textContent).toBe(
      t('remove.deleteHint', {
        size: formatBytes(1.5 * MiB),
        path: download.path ?? download.dir,
      }),
    );

    await fireEvent.click(checkbox);
    await waitFor(() =>
      expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false),
    );
    expect(screen.getByRole('button', { name: t('action.remove') })).toBeTruthy();
    expect(document.querySelector('.checkbox__hint')?.textContent).toBe(
      t('remove.keepHint', { path: download.path ?? download.dir }),
    );

    await fireEvent.click(screen.getByRole('button', { name: t('action.remove') }));
    await waitFor(() => expect(onRemoved).toHaveBeenCalledWith(3, false));
    expect(fetchMock).toHaveBeenCalledWith('/api/downloads/3?delete_files=false', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect(toastsStore.toasts[0]?.title).toBe(t('toast.removed'));
    expect(onClose).toHaveBeenCalled();
    expect(downloadsStore.items).toHaveLength(0);
  });

  it('defaults completed downloads to keeping files', async () => {
    const download = makeDownload({
      id: 4,
      status: 'completed',
      name: 'ubuntu.iso',
      path: '/home/sam/Images/ubuntu.iso',
      total_bytes: 4 * MiB,
      completed_bytes: 4 * MiB,
    });
    downloadsStore.replaceAll([download]);
    const fetchMock = vi.fn(async () => makeResponse(204));
    vi.stubGlobal('fetch', fetchMock);
    const onClose = vi.fn();
    const onRemoved = vi.fn();
    render(RemoveDownloadDialog, {
      props: { download, open: true, onClose, onRemoved },
    });
    await screen.findByRole('alertdialog', { name: t('remove.title') });
    expect(screen.getByText(t('remove.bodyCompleted', { name: download.name }))).toBeTruthy();
    const checkbox = screen.getByRole('checkbox', {
      name: /Also delete downloaded files/,
    }) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    expect(screen.getByRole('button', { name: t('action.remove') })).toBeTruthy();

    await fireEvent.click(checkbox);
    await waitFor(() =>
      expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true),
    );
    expect(screen.getByRole('button', { name: t('remove.confirmDelete') })).toBeTruthy();
    expect(document.querySelector('.checkbox__hint')?.textContent).toBe(
      t('remove.deleteHint', {
        size: formatBytes(4 * MiB),
        path: download.path ?? download.dir,
      }),
    );

    await fireEvent.click(screen.getByRole('button', { name: t('remove.confirmDelete') }));
    await waitFor(() => expect(onRemoved).toHaveBeenCalledWith(4, true));
    expect(fetchMock).toHaveBeenCalledWith('/api/downloads/4?delete_files=true', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect(toastsStore.toasts[0]?.title).toBe(t('toast.removedFiles'));
    expect(onClose).toHaveBeenCalled();
  });

  it('omits the checkbox for a failed download with zero bytes and deletes files', async () => {
    const download = makeDownload({
      id: 5,
      status: 'failed',
      name: 'missing.zip',
      path: null,
      dir: '/home/sam/Downloads',
      total_bytes: 4 * MiB,
      completed_bytes: 0,
      error: { code: 'not_found', message: 'missing', aria2_code: 3 },
    });
    const fetchMock = vi.fn(async () => makeResponse(204));
    vi.stubGlobal('fetch', fetchMock);
    render(RemoveDownloadDialog, {
      props: { download, open: true, onClose: vi.fn() },
    });
    await screen.findByRole('alertdialog', { name: t('remove.title') });
    expect(screen.queryByRole('checkbox')).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: t('action.remove') }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/downloads/5?delete_files=true', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }),
    );
    expect(toastsStore.toasts[0]?.title).toBe(t('toast.removedFiles'));
  });
});

describe('DownloadDetail', () => {
  it('renders a downloading HTTP download with figures, actions, copy rows and history', async () => {
    const download = makeDownload({
      id: 42,
      kind: 'http',
      name: 'archive.tar.xz',
      source: 'https://example.org/archive.tar.xz',
      path: '/home/sam/Downloads/archive.tar.xz',
      status: 'downloading',
      total_bytes: 4 * MiB,
      completed_bytes: 1.5 * MiB,
      speed_bps: 2 * MiB,
      eta_seconds: 9,
      connections: 5,
    });
    const detail = makeDetail({ ...download, average_speed_bps: 2 * MiB, files: [] });
    downloadsStore.replaceAll([download]);
    const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
      if (input === '/api/downloads/42' && (init?.method ?? 'GET') === 'GET') {
        return makeResponse(200, detail);
      }
      return makeResponse(404, { error: { code: 'not_found', message: 'unexpected' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(DownloadDetail, {
      props: { downloadId: 42, hostName: 'wolfden' },
    });
    await waitFor(() => expect(requestCount(fetchMock, '/api/downloads/42')).toBeGreaterThan(0));
    const article = container.querySelector('article.detail') as HTMLElement;
    expect(article.getAttribute('data-status')).toBe('downloading');
    expect(article.querySelector('.detail__name')?.textContent).toBe(download.name);
    expect(article.querySelector('.status-label')?.getAttribute('data-status')).toBe('downloading');
    expect(article.querySelector('.detail__percent')?.textContent).toBe(
      formatPercent(1.5 * MiB, 4 * MiB, 'downloading', true),
    );
    const heroBar = article.querySelector('.detail__hero .progress') as HTMLElement;
    expect(heroBar.getAttribute('data-state')).toBe('downloading');
    expect(heroBar.getAttribute('data-size')).toBe('lg');

    const figureItems = Array.from(article.querySelectorAll('.figures > div')).map((el) => ({
      label: el.querySelector('.figures__label')?.textContent,
      value: el.querySelector('.figures__value')?.textContent,
    }));
    expect(figureItems).toEqual([
      { label: t('detail.speed'), value: formatSpeed(2 * MiB) },
      { label: t('detail.timeLeft'), value: formatDuration(9) },
      { label: t('detail.connections'), value: '5' },
    ]);

    within(article).getByRole('button', { name: t('action.pause') });
    within(article).getByRole('button', { name: t('action.remove') });
    const copyRows = article.querySelectorAll('.copy-row');
    expect(copyRows).toHaveLength(2);
    expect(copyRows[0]?.querySelector('.copy-row__value')?.textContent).toBe(download.source);
    expect(copyRows[1]?.querySelector('.copy-row__value')?.textContent).toBe(download.path);
    within(article).getByRole('button', { name: t('detail.copyLink') });
    within(article).getByRole('button', { name: t('detail.copyPath') });

    await waitFor(() =>
      expect(article.querySelector('.rows')?.textContent).toContain(t('detail.averageSpeed')),
    );
    const labels = Array.from(article.querySelectorAll('.rows__label')).map((el) => el.textContent);
    expect(labels).toEqual([
      t('detail.added'),
      t('detail.started'),
      t('detail.finished'),
      t('detail.averageSpeed'),
      t('detail.type'),
      t('detail.location'),
    ]);
    const rows = article.querySelectorAll('.rows__row');
    expect(rows[0]?.querySelector('.rows__value')?.textContent).toBe(
      formatDetailDateTime(download.added_at_ms),
    );
    expect(rows[1]?.querySelector('.rows__value')?.textContent).toBe(
      formatDetailDateTime(download.started_at_ms ?? download.added_at_ms),
    );
    expect(rows[2]?.querySelector('.rows__value')?.textContent).toBe(t('detail.notYet'));
    expect(rows[3]?.querySelector('.rows__value')?.textContent).toBe(formatSpeed(2 * MiB));
    expect(rows[4]?.querySelector('.rows__value')?.textContent).toBe(t('kind.http'));
    expect(rows[5]?.querySelector('.rows__value')?.textContent).toBe('Downloads');
  });

  it('polls the detail endpoint while downloading and stops on unmount', async () => {
    vi.useFakeTimers();
    const download = makeDownload({ id: 42, status: 'downloading' });
    const detail = makeDetail({ ...download, average_speed_bps: 2 * MiB, files: [] });
    downloadsStore.replaceAll([download]);
    const fetchMock = vi.fn(async () => makeResponse(200, detail));
    vi.stubGlobal('fetch', fetchMock);
    const { unmount } = render(DownloadDetail, { props: { downloadId: 42 } });
    await vi.advanceTimersByTimeAsync(0);
    expect(requestCount(fetchMock, '/api/downloads/42')).toBe(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(requestCount(fetchMock, '/api/downloads/42')).toBe(2);
    await vi.advanceTimersByTimeAsync(2000);
    expect(requestCount(fetchMock, '/api/downloads/42')).toBe(3);
    unmount();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(requestCount(fetchMock, '/api/downloads/42')).toBe(3);
  });

  it('renders a multi-file torrent with peers, seeders and stripped file paths', async () => {
    const download = makeDownload({
      id: 2,
      kind: 'magnet',
      name: 'Sintel (2010) 4K open movie',
      source: 'magnet:?xt=urn:btih:08ada5a7a6183aae1e09d831df6748d566095a10',
      dir: '/mnt/media/Movies',
      path: '/mnt/media/Movies/Sintel (2010) 4K open movie',
      location_name: 'Movies',
      status: 'downloading',
      total_bytes: 5 * MiB,
      completed_bytes: 1 * MiB,
      speed_bps: 6 * MiB,
      eta_seconds: 12 * 60,
      connections: 23,
      seeders: 14,
      file_count: 3,
    });
    const detail = makeDetail({
      ...download,
      average_speed_bps: 5 * MiB,
      files: [
        makeFile('Sintel/sintel-2160p.mkv', 4 * MiB, 1 * MiB),
        makeFile('Sintel/Audio/sintel-soundtrack.flac', 2 * MiB, 1 * MiB),
        makeFile('Sintel/README.txt', 1024, 1024),
      ],
    });
    downloadsStore.replaceAll([download]);
    const fetchMock = vi.fn(async () => makeResponse(200, detail));
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(DownloadDetail, { props: { downloadId: 2 } });
    await waitFor(() => expect(container.querySelectorAll('.file-list__item')).toHaveLength(3));
    const figureItems = Array.from(container.querySelectorAll('.figures > div')).map((el) => ({
      label: el.querySelector('.figures__label')?.textContent,
      value: el.querySelector('.figures__value')?.textContent,
    }));
    expect(figureItems).toEqual([
      { label: t('detail.speed'), value: formatSpeed(6 * MiB) },
      { label: t('detail.timeLeft'), value: formatDuration(12 * 60) },
      { label: t('detail.peers'), value: '23' },
      { label: t('detail.seeders'), value: '14' },
    ]);
    expect(container.querySelector('#detail-files')?.textContent).toContain(
      `${t('detail.files')} (3)`,
    );
    expect(container.querySelectorAll('.file-list__item')).toHaveLength(3);
    const paths = Array.from(container.querySelectorAll('.file-list__path')).map(
      (el) => el.textContent,
    );
    expect(paths).toEqual(['sintel-2160p.mkv', 'Audio/sintel-soundtrack.flac', 'README.txt']);
    expect(container.querySelector('.file-list__path span')?.textContent).toBe('Audio/');
  });

  it('renders a preparing magnet with the preparing hero and only the peers figure', async () => {
    const download = makeDownload({
      id: 3,
      kind: 'magnet',
      name: 'Cosmos Laundromat, First Cycle',
      source: 'magnet:?xt=urn:btih:c9e15763f722f23e98a29decdfae341b98d53056',
      status: 'preparing',
      total_bytes: null,
      completed_bytes: 0,
      speed_bps: 0,
      eta_seconds: null,
      connections: 5,
      seeders: null,
      file_count: 1,
    });
    const detail = makeDetail({ ...download, average_speed_bps: 0, files: [] });
    downloadsStore.replaceAll([download]);
    const fetchMock = vi.fn(async () => makeResponse(200, detail));
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(DownloadDetail, { props: { downloadId: 3 } });
    await waitFor(() => expect(container.querySelector('article.detail')).toBeTruthy());
    expect(container.querySelector('.detail__percent')?.textContent).toBe(t('progress.preparing'));
    const bar = container.querySelector('.detail__hero .progress') as HTMLElement;
    expect(bar.getAttribute('data-state')).toBe('preparing');
    expect(bar.hasAttribute('aria-valuenow')).toBe(false);
    const labels = Array.from(container.querySelectorAll('.figures__label')).map(
      (el) => el.textContent,
    );
    expect(labels).toEqual([t('detail.peers')]);
    expect(container.querySelector('.figures__value')?.textContent).toBe('5');
  });

  it('renders a completed download with 100%, no figures, one Remove button and no average speed', async () => {
    const finished = 1_700_001_000_000;
    const download = makeDownload({
      id: 8,
      status: 'completed',
      total_bytes: 4 * MiB,
      completed_bytes: 4 * MiB,
      speed_bps: 0,
      eta_seconds: null,
      finished_at_ms: finished,
    });
    const detail = makeDetail({ ...download, average_speed_bps: 0, files: [] });
    downloadsStore.replaceAll([download]);
    const fetchMock = vi.fn(async () => makeResponse(200, detail));
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(DownloadDetail, { props: { downloadId: 8 } });
    await waitFor(() => expect(requestCount(fetchMock, '/api/downloads/8')).toBeGreaterThan(0));
    const article = container.querySelector('article.detail') as HTMLElement;
    expect(article.getAttribute('data-status')).toBe('completed');
    expect(article.querySelector('.detail__percent')?.textContent).toBe('100%');
    expect(article.querySelector('.detail__bytes')?.textContent).toBe(formatBytes(4 * MiB));
    expect(article.querySelector('.detail__hero .progress')?.getAttribute('data-state')).toBe(
      'completed',
    );
    expect(article.querySelector('.figures')).toBeNull();
    const actions = article.querySelector('.detail__actions') as HTMLElement;
    const buttons = within(actions).getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]?.textContent?.trim()).toBe(t('action.remove'));
    const labels = Array.from(article.querySelectorAll('.rows__label')).map((el) => el.textContent);
    expect(labels).not.toContain(t('detail.averageSpeed'));
    expect(labels).toContain(t('detail.type'));
    expect(labels).toContain(t('detail.location'));
  });

  it('renders a failed download with the mapped error notice and retries', async () => {
    const download = makeDownload({
      id: 7,
      status: 'failed',
      total_bytes: 4 * MiB,
      completed_bytes: 1 * MiB,
      speed_bps: 0,
      eta_seconds: null,
      finished_at_ms: 1_700_002_000_000,
      error: {
        code: 'access_denied',
        message: 'Authorization failed (HTTP 403).',
        aria2_code: 24,
      },
    });
    const detail = makeDetail({
      ...download,
      average_speed_bps: 204.8 * 1024,
      files: [],
    });
    const retried = {
      ...download,
      status: 'downloading' as const,
      error: null,
      finished_at_ms: null,
      speed_bps: 1 * MiB,
      eta_seconds: 20,
    };
    downloadsStore.replaceAll([download]);
    const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (input === '/api/downloads/7' && method === 'GET') return makeResponse(200, detail);
      if (input === '/api/downloads/7/retry' && method === 'POST') {
        return makeResponse(200, retried);
      }
      return makeResponse(404, { error: { code: 'not_found', message: 'unexpected' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(DownloadDetail, {
      props: { downloadId: 7, hostName: 'wolfden' },
    });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(t('dlError.access_denied', { host: 'wolfden' }));
    expect(alert.textContent).toContain(
      t('detail.errorCode', {
        code: 24,
        message: 'Authorization failed (HTTP 403).',
      }),
    );
    within(container).getByRole('button', { name: t('common.retry') });
    await fireEvent.click(within(container).getByRole('button', { name: t('common.retry') }));
    await waitFor(() => expect(requestCount(fetchMock, '/api/downloads/7/retry', 'POST')).toBe(1));
    await waitFor(() =>
      expect(downloadsStore.items.find((item) => item.id === 7)?.status).toBe('downloading'),
    );
  });

  it('shows Stalled with Retry and the stall hint on an HTTP download', async () => {
    const download = makeDownload({
      id: 31,
      status: 'downloading',
      stalled: true,
      stalled_since_ms: 1_700_000_500_000,
      speed_bps: 0,
      eta_seconds: null,
      connections: 3,
    });
    const detail = makeDetail({ ...download, average_speed_bps: 0, files: [] });
    const retried = {
      ...download,
      stalled: false,
      stalled_since_ms: null,
      speed_bps: 1 * MiB,
      eta_seconds: 20,
    };
    downloadsStore.replaceAll([download]);
    const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (input === '/api/downloads/31' && method === 'GET') return makeResponse(200, detail);
      if (input === '/api/downloads/31/retry' && method === 'POST') {
        return makeResponse(200, retried);
      }
      return makeResponse(404, { error: { code: 'not_found', message: 'unexpected' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const first = render(DownloadDetail, {
      props: { downloadId: 31, hostName: 'wolfden' },
    });
    await waitFor(() => expect(requestCount(fetchMock, '/api/downloads/31')).toBeGreaterThan(0));
    const article = first.container.querySelector('article.detail') as HTMLElement;
    const notice = article.querySelector('.notice');
    expect(notice?.textContent).toContain(t('progress.stalled'));
    expect(notice?.textContent).toContain(t('progress.stalledHint'));
    expect(notice?.textContent).not.toContain(t('progress.stalledNoPeers'));
    expect(article.querySelector('.figures')?.textContent).toContain(t('progress.stalled'));
    await fireEvent.click(within(article).getByRole('button', { name: t('common.retry') }));
    await waitFor(() => expect(requestCount(fetchMock, '/api/downloads/31/retry', 'POST')).toBe(1));
    await waitFor(() =>
      expect(downloadsStore.items.find((item) => item.id === 31)?.stalled).toBe(false),
    );
    first.unmount();
    await act();

    const torrent = makeDownload({
      id: 32,
      kind: 'torrent',
      name: 'album.torrent',
      status: 'downloading',
      stalled: true,
      speed_bps: 0,
      eta_seconds: null,
      connections: 0,
      seeders: 0,
    });
    const torrentDetail = makeDetail({ ...torrent, average_speed_bps: 0, files: [] });
    downloadsStore.replaceAll([torrent]);
    const fetchMock2 = vi.fn(async () => makeResponse(200, torrentDetail));
    vi.stubGlobal('fetch', fetchMock2);
    const second = render(DownloadDetail, {
      props: { downloadId: 32, hostName: 'wolfden' },
    });
    await waitFor(() => expect(requestCount(fetchMock2, '/api/downloads/32')).toBeGreaterThan(0));
    const torrentArticle = second.container.querySelector('article.detail') as HTMLElement;
    expect(torrentArticle.querySelector('.glyph')?.getAttribute('aria-label')).toBe(
      t('kind.torrent'),
    );
    const torrentNotice = torrentArticle.querySelector('.notice');
    expect(torrentNotice?.textContent).toContain(t('progress.stalledNoPeers'));
    expect(torrentNotice?.textContent).not.toContain(t('progress.stalledHint'));
    const typeRow = Array.from(torrentArticle.querySelectorAll('.rows__row')).find((row) =>
      row.textContent?.includes(t('detail.type')),
    );
    expect(typeRow?.querySelector('.rows__value')?.textContent).toBe(t('kind.torrent'));
    expect(torrentArticle.querySelector('.figures')?.textContent).toContain(t('detail.peers'));
  });

  it('offers queue reorder actions on a queued detail', async () => {
    const makeQueued = (id: number, name: string, position: number) =>
      makeDownload({
        id,
        name,
        status: 'queued',
        queue_position: position,
        completed_bytes: 0,
        total_bytes: 2 * MiB,
        speed_bps: 0,
        eta_seconds: null,
        started_at_ms: null,
        path: null,
      });
    const first = makeQueued(61, 'first.iso', 0);
    const middle = makeQueued(62, 'middle.iso', 1);
    const last = makeQueued(63, 'last.iso', 2);
    downloadsStore.replaceAll([last, first, middle]);
    const detail = makeDetail({ ...middle, average_speed_bps: 0, files: [] });
    const updated = { ...middle, queue_position: 0 };
    const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (input === '/api/downloads/62' && method === 'GET') return makeResponse(200, detail);
      if (input === '/api/downloads/62/queue' && method === 'POST') {
        return makeResponse(200, updated);
      }
      return makeResponse(404, { error: { code: 'not_found', message: 'unexpected' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const view = render(DownloadDetail, { props: { downloadId: 62 } });
    await waitFor(() => expect(requestCount(fetchMock, '/api/downloads/62')).toBeGreaterThan(0));
    const article = view.container.querySelector('article.detail') as HTMLElement;
    await fireEvent.click(
      within(article).getByRole('button', { name: `${t('common.more')}: ${middle.name}` }),
    );
    let menu = await screen.findByRole('menu', { name: t('common.more') });
    const moveTop = within(menu).getByRole('menuitem', { name: t('action.moveTop') });
    const moveUp = within(menu).getByRole('menuitem', { name: t('action.moveUp') });
    const moveDown = within(menu).getByRole('menuitem', { name: t('action.moveDown') });
    expect(moveTop.getAttribute('aria-disabled')).toBeNull();
    expect(moveUp.getAttribute('aria-disabled')).toBeNull();
    expect(moveDown.getAttribute('aria-disabled')).toBeNull();
    await fireEvent.click(moveUp);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/downloads/62/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'up' }),
      }),
    );
    view.unmount();
    await act();

    downloadsStore.replaceAll([last, first, middle]);
    const lastDetail = makeDetail({ ...last, average_speed_bps: 0, files: [] });
    const lastFetch = vi.fn(async (input: string) =>
      input === '/api/downloads/63'
        ? makeResponse(200, lastDetail)
        : makeResponse(404, { error: { code: 'not_found', message: 'unexpected' } }),
    );
    vi.stubGlobal('fetch', lastFetch);
    const lastView = render(DownloadDetail, { props: { downloadId: 63 } });
    await waitFor(() => expect(requestCount(lastFetch, '/api/downloads/63')).toBeGreaterThan(0));
    const lastArticle = lastView.container.querySelector('article.detail') as HTMLElement;
    await fireEvent.click(
      within(lastArticle).getByRole('button', { name: `${t('common.more')}: ${last.name}` }),
    );
    menu = await screen.findByRole('menu', { name: t('common.more') });
    expect(
      within(menu)
        .getByRole('menuitem', { name: t('action.moveTop') })
        .getAttribute('aria-disabled'),
    ).toBeNull();
    expect(
      within(menu)
        .getByRole('menuitem', { name: t('action.moveDown') })
        .getAttribute('aria-disabled'),
    ).toBe('true');
    lastView.unmount();
    await act();
  });

  it('renders Suggested next step for every DownloadErrorCode and unknown fallback', async () => {
    const codes: DownloadErrorCode[] = [
      'not_found',
      'timed_out',
      'network',
      'access_denied',
      'bad_response',
      'no_space',
      'file_error',
      'bad_link',
      'interrupted',
      'probe_timeout',
      'unknown',
    ];
    const cases: Array<{ code: string; hintKey: StringKey }> = [
      ...codes.map((code) => ({ code, hintKey: `dlHint.${code}` as StringKey })),
      { code: 'mystery_code', hintKey: 'dlHint.unknown' },
    ];
    for (const entry of cases) {
      const download = makeDownload({
        id: 80,
        status: 'failed',
        completed_bytes: 0,
        speed_bps: 0,
        eta_seconds: null,
        finished_at_ms: 1_700_002_000_000,
        error: { code: entry.code, message: 'raw failure', aria2_code: null },
      });
      downloadsStore.replaceAll([download]);
      const detail = makeDetail({ ...download, average_speed_bps: 0, files: [] });
      const fetchMock = vi.fn(async (input: string) =>
        input === '/api/downloads/80'
          ? makeResponse(200, detail)
          : makeResponse(404, { error: { code: 'not_found', message: 'unexpected' } }),
      );
      vi.stubGlobal('fetch', fetchMock);
      const view = render(DownloadDetail, {
        props: { downloadId: 80, hostName: 'wolfden' },
      });
      await waitFor(() => expect(view.container.querySelector('article.detail')).toBeTruthy());
      const nextStep = view.container.querySelector('.detail__next-step');
      expect(nextStep?.textContent, entry.code).toContain(t('detail.nextStep'));
      expect(nextStep?.textContent, entry.code).toContain(t(entry.hintKey, { host: 'wolfden' }));
      view.unmount();
      await act();
    }
  });

  it('shows the unknown next step when a failed download has no error object', async () => {
    const download = makeDownload({
      id: 81,
      status: 'failed',
      completed_bytes: 0,
      speed_bps: 0,
      eta_seconds: null,
      finished_at_ms: 1_700_002_000_000,
      error: null,
    });
    const detail = makeDetail({ ...download, average_speed_bps: 0, files: [] });
    downloadsStore.replaceAll([download]);
    const fetchMock = vi.fn(async () => makeResponse(200, detail));
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(DownloadDetail, {
      props: { downloadId: 81, hostName: 'wolfden' },
    });
    await waitFor(() => expect(container.querySelector('article.detail')).toBeTruthy());
    expect(container.querySelector('.notice__title')?.textContent).toBe(t('dlError.unknown'));
    const nextStep = container.querySelector('.detail__next-step');
    expect(nextStep?.textContent).toContain(t('detail.nextStep'));
    expect(nextStep?.textContent).toContain(t('dlHint.unknown', { host: 'wolfden' }));
  });

  it('renders the not-found state for a 404 response', async () => {
    const fetchMock = vi.fn(async () =>
      makeResponse(404, {
        error: { code: 'download_not_found', message: 'Download not found' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const onClose = vi.fn();
    render(DownloadDetail, { props: { downloadId: 999, onClose } });
    await waitFor(() => expect(screen.getByText(t('detail.goneTitle'))).toBeTruthy());
    expect(screen.getByText(t('detail.goneBody'))).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: t('detail.goneAction') }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders the not-found state when the download disappears while open', async () => {
    const download = makeDownload({ id: 5, status: 'downloading' });
    const detail = makeDetail({ ...download, average_speed_bps: 0, files: [] });
    downloadsStore.replaceAll([download]);
    const fetchMock = vi.fn(async () => makeResponse(200, detail));
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(DownloadDetail, { props: { downloadId: 5 } });
    await waitFor(() => expect(container.querySelector('article.detail')).toBeTruthy());
    await act(() => {
      downloadsStore.remove(5);
    });
    await waitFor(() => expect(screen.getByText(t('detail.goneTitle'))).toBeTruthy());
    expect(screen.getByRole('button', { name: t('detail.goneAction') })).toBeTruthy();
  });

  it('focuses the heading on open and closes the panel on Escape', async () => {
    const download = makeDownload({ id: 12, status: 'paused', speed_bps: 0 });
    const detail = makeDetail({ ...download, average_speed_bps: 0, files: [] });
    downloadsStore.replaceAll([download]);
    const fetchMock = vi.fn(async () => makeResponse(200, detail));
    vi.stubGlobal('fetch', fetchMock);
    const onClose = vi.fn();
    render(DownloadDetail, { props: { downloadId: 12, isPanel: true, onClose } });
    const heading = await screen.findByRole('heading', { level: 2, name: download.name });
    expect(heading.getAttribute('tabindex')).toBe('-1');
    await waitFor(() => expect(document.activeElement).toBe(heading));
    await fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('detail source constraints', () => {
  const webRoot = path.resolve(import.meta.dirname, '..');
  const files = [
    'src/components/CopyRow.svelte',
    'src/components/DetailRows.svelte',
    'src/components/FileList.svelte',
    'src/components/RemoveDownloadDialog.svelte',
    'src/routes/DownloadDetail.svelte',
  ];

  it('has zero inline style attributes and zero {@html} in owned Svelte files', () => {
    for (const file of files) {
      const source = fs.readFileSync(path.join(webRoot, file), 'utf8');
      expect(source, file).not.toMatch(/\sstyle\s*=\s*["']/);
      expect(source, file).not.toContain('{@html');
    }
  });
});
