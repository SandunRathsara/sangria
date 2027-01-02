import fs from 'node:fs';
import path from 'node:path';
import { tick } from 'svelte';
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
import DownloadCard from '../src/components/DownloadCard.svelte';
import DownloadCardSkeleton from '../src/components/DownloadCardSkeleton.svelte';
import ProgressBar from '../src/components/ProgressBar.svelte';
import StatusLabel from '../src/components/StatusLabel.svelte';
import Downloads from '../src/routes/Downloads.svelte';
import type { Download, DownloadStatus, ServerInfo } from '../src/lib/api/types';
import {
  formatBytes,
  formatFinishTime,
  formatPercent,
  formatSpeed,
  formatTimeLeft,
} from '../src/lib/format';
import { t } from '../src/lib/strings';
import { connectionStore } from '../src/lib/stores/connection.svelte';
import { downloadsStore } from '../src/lib/stores/downloads.svelte';
import { serverStore } from '../src/lib/stores/server.svelte';

// Vitest resolves `svelte` to the server build under Node conditions. Use the
// client build and initialise DOM operations so components can mount in jsdom.
import '../node_modules/svelte/src/internal/init-operations.js';
// @ts-expect-error Svelte client entry has no published declaration file.
vi.mock('svelte', async () => await import('../node_modules/svelte/src/index-client.js'));

const MiB = 1024 * 1024;

function makeServerInfo(overrides: Partial<ServerInfo> = {}): ServerInfo {
  return {
    version: '1.2.3',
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

function cardByName(container: HTMLElement, name: string): HTMLElement {
  const found = Array.from(container.querySelectorAll<HTMLElement>('.download-card')).find(
    (card) => card.querySelector('.download-card__name')?.textContent === name,
  );
  if (!found) throw new Error(`download card not found: ${name}`);
  return found;
}

function makeDownload(overrides: Partial<Download> = {}): Download {
  return {
    id: 1,
    kind: 'http',
    source: 'https://example.com/archive.tar.xz',
    name: 'archive.tar.xz',
    dir: '/home/sam/Downloads',
    path: null,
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

function progressOf(container: HTMLElement): HTMLElement {
  const bar = container.querySelector('.progress');
  if (!(bar instanceof HTMLElement)) throw new Error('progress bar not found');
  return bar;
}

function progressValue(bar: HTMLElement): number {
  return parseFloat(bar.style.getPropertyValue('--progress'));
}

function buttonByLabel(container: HTMLElement, label: string): HTMLButtonElement {
  return within(container).getByRole('button', { name: label }) as HTMLButtonElement;
}

beforeEach(async () => {
  await setup();
});

afterEach(async () => {
  await act();
  cleanup();
  vi.unstubAllGlobals();
  downloadsStore.reset();
  serverStore.reset();
  connectionStore.reset();
});

describe('ProgressBar', () => {
  it('renders a determinate downloading bar through CSSOM and ARIA', () => {
    render(ProgressBar, {
      props: {
        state: 'downloading',
        value: 64.2,
        label: 'Progress of sample',
        valueText: '64%, 264.9 MiB of 412.6 MiB',
      },
    });
    const bar = screen.getByRole('progressbar', { name: 'Progress of sample' });
    expect(bar.getAttribute('data-state')).toBe('downloading');
    expect(bar.getAttribute('data-size')).toBeNull();
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
    expect(bar.getAttribute('aria-valuemax')).toBe('100');
    expect(bar.getAttribute('aria-valuenow')).toBe('64');
    expect(bar.getAttribute('aria-valuetext')).toBe('64%, 264.9 MiB of 412.6 MiB');
    expect(progressValue(bar)).toBeCloseTo(64.2);
    const inline = bar.getAttribute('style') ?? '';
    expect(inline).toContain('--progress');
    expect(inline.replace(/--progress\s*:\s*[^;]+;?/, '').trim()).toBe('');
    expect(bar.querySelectorAll('[style]')).toHaveLength(0);
    // Flat bar: one track with one fill, nothing on top (DL-5).
    expect(bar.querySelector('.progress__track > .progress__fill')).toBeTruthy();
    expect(bar.querySelectorAll('*')).toHaveLength(2);
  });

  it('clamps determinate values and reports 100 for completed', () => {
    const high = render(ProgressBar, {
      props: { state: 'downloading', value: 140.9, label: 'High', valueText: 'high' },
    });
    const highBar = screen.getByRole('progressbar', { name: 'High' });
    expect(highBar.getAttribute('aria-valuenow')).toBe('100');
    expect(progressValue(highBar)).toBeCloseTo(100);
    high.unmount();

    const low = render(ProgressBar, {
      props: { state: 'failed', value: -12, label: 'Low', valueText: 'low' },
    });
    const lowBar = screen.getByRole('progressbar', { name: 'Low' });
    expect(lowBar.getAttribute('aria-valuenow')).toBe('0');
    expect(progressValue(lowBar)).toBeCloseTo(0);
    low.unmount();

    render(ProgressBar, {
      props: { state: 'completed', value: 42, label: 'Done', valueText: 'done' },
    });
    const doneBar = screen.getByRole('progressbar', { name: 'Done' });
    expect(doneBar.getAttribute('aria-valuenow')).toBe('100');
    expect(progressValue(doneBar)).toBeCloseTo(100);
  });

  it('omits aria-valuenow and --progress for indeterminate bars', () => {
    for (const state of ['preparing', 'unknown'] as const) {
      const { unmount } = render(ProgressBar, {
        props: {
          state,
          value: null,
          label: `Bar ${state}`,
          valueText: `Text ${state}`,
        },
      });
      const bar = screen.getByRole('progressbar', { name: `Bar ${state}` });
      expect(bar.hasAttribute('aria-valuenow')).toBe(false);
      expect(bar.style.getPropertyValue('--progress')).toBe('');
      expect(bar.getAttribute('style') ?? '').not.toContain('--progress');
      expect(bar.getAttribute('aria-valuetext')).toBe(`Text ${state}`);
      unmount();
    }
  });

  it('exposes size and state as data attributes, with the same flat markup for every size', () => {
    const lg = render(ProgressBar, {
      props: {
        state: 'downloading',
        value: 72,
        size: 'lg',
        label: 'Large',
        valueText: '72%',
        justChanged: true,
        instant: true,
      },
    });
    const lgBar = screen.getByRole('progressbar', { name: 'Large' });
    expect(lgBar.getAttribute('data-size')).toBe('lg');
    expect(lgBar.getAttribute('data-just-changed')).toBe('true');
    expect(lgBar.getAttribute('data-instant')).toBe('true');
    expect(lgBar.querySelectorAll('*')).toHaveLength(2);
    lg.unmount();

    const md = render(ProgressBar, {
      props: { state: 'downloading', value: 72, label: 'Medium', valueText: '72%' },
    });
    const mdBar = screen.getByRole('progressbar', { name: 'Medium' });
    expect(mdBar.getAttribute('data-size')).toBeNull();
    expect(mdBar.getAttribute('data-just-changed')).toBeNull();
    expect(mdBar.getAttribute('data-instant')).toBeNull();
    expect(mdBar.querySelectorAll('*')).toHaveLength(2);
    md.unmount();

    render(ProgressBar, {
      props: { state: 'downloading', value: 72, size: 'sm', label: 'Small', valueText: '72%' },
    });
    const smBar = screen.getByRole('progressbar', { name: 'Small' });
    expect(smBar.getAttribute('data-size')).toBe('sm');
    expect(smBar.querySelectorAll('*')).toHaveLength(2);
  });
});

describe('StatusLabel', () => {
  it('renders the icon, text and data-status for all six statuses', () => {
    const cases: Array<[DownloadStatus, string]> = [
      ['queued', 'queued'],
      ['preparing', 'spinner'],
      ['downloading', 'loc-download'],
      ['paused', 'pause'],
      ['completed', 'completed'],
      ['failed', 'error'],
    ];
    for (const [status, icon] of cases) {
      const { container, unmount } = render(StatusLabel, { props: { status } });
      const label = container.querySelector('.status-label');
      expect(label?.getAttribute('data-status')).toBe(status);
      expect(label?.textContent).toContain(t(`status.${status}`));
      const svg = label?.querySelector('svg');
      expect(svg?.querySelector('use')?.getAttribute('href')).toBe(`#i-${icon}`);
      expect(svg?.classList.contains('icon--sm')).toBe(true);
      expect(svg?.classList.contains('icon--spin')).toBe(status === 'preparing');
      expect(label?.getAttribute('data-just-changed')).toBeNull();
      unmount();
    }
  });

  it('marks justChanged', () => {
    const { container } = render(StatusLabel, {
      props: { status: 'completed', justChanged: true },
    });
    expect(container.querySelector('.status-label')?.getAttribute('data-just-changed')).toBe(
      'true',
    );
  });
});

describe('DownloadCard', () => {
  it('renders a queued download with a total size and no progress bytes', () => {
    const download = makeDownload({
      status: 'queued',
      completed_bytes: 0,
      total_bytes: 2 * MiB,
      speed_bps: 0,
      eta_seconds: null,
    });
    const { container } = render(DownloadCard, { props: { download } });
    const card = container.querySelector('.download-card') as HTMLElement;
    expect(card.getAttribute('data-status')).toBe('queued');
    const glyph = card.querySelector('.glyph') as HTMLElement;
    expect(glyph.getAttribute('role')).toBe('img');
    expect(glyph.getAttribute('aria-label')).toBe(t('kind.http'));
    expect(glyph.querySelector('use')?.getAttribute('href')).toBe('#i-http');
    expect(card.querySelector('.status-label')?.getAttribute('data-status')).toBe('queued');
    expect(card.querySelector('.download-card__meta')?.textContent).toContain('Downloads');
    expect(card.querySelector('.download-card__bytes')?.textContent).toBe(formatBytes(2 * MiB));
    expect(card.querySelector('.download-card__percent')).toBeNull();
    expect(within(card).queryByRole('progressbar')).toBeNull();
    buttonByLabel(card, t('action.pauseNamed', { name: download.name }));
    buttonByLabel(card, t('action.removeNamed', { name: download.name }));
  });

  it('renders a queued download with partial bytes as percent and bytes', () => {
    const download = makeDownload({
      status: 'queued',
      completed_bytes: 1 * MiB,
      total_bytes: 2 * MiB,
    });
    const { container } = render(DownloadCard, { props: { download } });
    const card = container.querySelector('.download-card') as HTMLElement;
    expect(card.querySelector('.download-card__percent')?.textContent).toBe('50%');
    expect(card.querySelector('.download-card__bytes')?.textContent).toBe(
      t('progress.bytes', { done: formatBytes(MiB), total: formatBytes(2 * MiB) }),
    );
    expect(within(card).queryByRole('progressbar')).toBeNull();
  });

  it('renders a preparing magnet download with an indeterminate neutral bar', () => {
    const download = makeDownload({
      status: 'preparing',
      kind: 'magnet',
      name: 'Cosmos Laundromat, First Cycle',
      total_bytes: null,
      completed_bytes: 0,
      connections: 5,
    });
    const { container } = render(DownloadCard, { props: { download } });
    const card = container.querySelector('.download-card') as HTMLElement;
    const glyph = card.querySelector('.glyph') as HTMLElement;
    expect(glyph.getAttribute('aria-label')).toBe(t('kind.magnet'));
    expect(glyph.querySelector('use')?.getAttribute('href')).toBe('#i-magnet');
    const bar = progressOf(card);
    expect(bar.getAttribute('data-state')).toBe('preparing');
    expect(bar.hasAttribute('aria-valuenow')).toBe(false);
    expect(bar.style.getPropertyValue('--progress')).toBe('');
    expect(bar.getAttribute('aria-valuetext')).toBe(t('progress.preparing'));
    expect(card.querySelector('.download-card__bytes')?.textContent).toBe(t('progress.preparing'));
    expect(card.querySelector('.download-card__eta')?.textContent).toBe(
      t('progress.preparingPeers', { count: 5 }),
    );
    buttonByLabel(card, t('action.pauseNamed', { name: download.name }));
    buttonByLabel(card, t('action.removeNamed', { name: download.name }));
  });

  it('renders a downloading download with known size and live figures', () => {
    const download = makeDownload({
      status: 'downloading',
      total_bytes: 4 * MiB,
      completed_bytes: 1.5 * MiB,
      speed_bps: 2 * MiB,
      eta_seconds: 9,
    });
    const { container } = render(DownloadCard, { props: { download } });
    const card = container.querySelector('.download-card') as HTMLElement;
    expect(card.querySelector('.glyph')?.getAttribute('aria-label')).toBe(t('kind.http'));
    const percent = formatPercent(1.5 * MiB, 4 * MiB, 'downloading');
    const bytes = t('progress.bytes', {
      done: formatBytes(1.5 * MiB),
      total: formatBytes(4 * MiB),
    });
    const bar = progressOf(card);
    expect(bar.getAttribute('data-state')).toBe('downloading');
    expect(bar.getAttribute('aria-valuenow')).toBe('37');
    expect(bar.getAttribute('aria-valuetext')).toBe(`${percent}, ${bytes}`);
    expect(progressValue(bar)).toBeCloseTo(37.5);
    expect(card.querySelector('.download-card__percent')?.textContent).toBe(percent);
    expect(card.querySelector('.download-card__bytes')?.textContent).toBe(bytes);
    expect(card.querySelector('.download-card__speed')?.textContent).toBe(formatSpeed(2 * MiB));
    expect(card.querySelector('.download-card__eta')?.textContent).toBe(formatTimeLeft(9));
  });

  it('shows Connecting… before the stall threshold and time unknown when eta is null', () => {
    const connecting = makeDownload({
      status: 'downloading',
      speed_bps: 0,
      eta_seconds: 9,
      stalled: false,
    });
    const first = render(DownloadCard, { props: { download: connecting } });
    let card = first.container.querySelector('.download-card') as HTMLElement;
    expect(card.querySelector('.download-card__eta')?.textContent).toBe(t('progress.connecting'));
    expect(card.textContent).not.toContain(t('progress.stalled'));
    expect(card.getAttribute('data-stalled')).toBeNull();
    first.unmount();

    const unknownEta = makeDownload({
      status: 'downloading',
      speed_bps: 2 * MiB,
      eta_seconds: null,
    });
    const second = render(DownloadCard, { props: { download: unknownEta } });
    card = second.container.querySelector('.download-card') as HTMLElement;
    expect(card.querySelector('.download-card__eta')?.textContent).toBe(t('progress.etaUnknown'));
  });

  it('renders a downloading download with unknown size', () => {
    const download = makeDownload({
      status: 'downloading',
      kind: 'ftp',
      total_bytes: null,
      completed_bytes: 3 * MiB,
      speed_bps: 1 * MiB,
    });
    const { container } = render(DownloadCard, { props: { download } });
    const card = container.querySelector('.download-card') as HTMLElement;
    const glyph = card.querySelector('.glyph') as HTMLElement;
    expect(glyph.getAttribute('aria-label')).toBe(t('kind.ftp'));
    expect(glyph.querySelector('use')?.getAttribute('href')).toBe('#i-ftp');
    const bar = progressOf(card);
    expect(bar.getAttribute('data-state')).toBe('unknown');
    expect(bar.hasAttribute('aria-valuenow')).toBe(false);
    expect(bar.style.getPropertyValue('--progress')).toBe('');
    const bytes = t('progress.bytesUnknown', { done: formatBytes(3 * MiB) });
    expect(bar.getAttribute('aria-valuetext')).toBe(bytes);
    expect(card.querySelector('.download-card__bytes')?.textContent).toBe(bytes);
    expect(card.querySelector('.download-card__speed')?.textContent).toBe(formatSpeed(1 * MiB));
    expect(card.querySelector('.download-card__eta')?.textContent).toBe(t('size.unknown'));
    expect(card.querySelector('.download-card__percent')).toBeNull();
  });

  it('shows a queued row position and a reorder menu with bounds disabled', async () => {
    const onReorder = vi.fn();
    const first = makeDownload({
      id: 40,
      name: 'first-queued.iso',
      status: 'queued',
      queue_position: 0,
      completed_bytes: 0,
      total_bytes: 2 * MiB,
      speed_bps: 0,
      eta_seconds: null,
    });
    const firstView = render(DownloadCard, {
      props: { download: first, queueIndex: 0, queueCount: 3, onReorder },
    });
    const firstCard = firstView.container.querySelector('.download-card') as HTMLElement;
    expect(firstCard.querySelector('.download-card__queue-position')?.textContent).toBe(
      t('action.queuePosition', { pos: 1 }),
    );
    await fireEvent.click(
      within(firstCard).getByRole('button', {
        name: `${t('common.more')}: ${first.name}`,
      }),
    );
    let menu = await screen.findByRole('menu', { name: t('common.more') });
    expect(
      within(menu)
        .getByRole('menuitem', { name: t('action.moveTop') })
        .getAttribute('aria-disabled'),
    ).toBe('true');
    expect(
      within(menu)
        .getByRole('menuitem', { name: t('action.moveUp') })
        .getAttribute('aria-disabled'),
    ).toBe('true');
    const firstDown = within(menu).getByRole('menuitem', { name: t('action.moveDown') });
    expect(firstDown.getAttribute('aria-disabled')).toBeNull();
    await fireEvent.click(firstDown);
    expect(onReorder).toHaveBeenCalledWith(40, 'down');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    firstView.unmount();

    const last = makeDownload({
      id: 42,
      name: 'last-queued.iso',
      status: 'queued',
      queue_position: 2,
      completed_bytes: 0,
      total_bytes: 2 * MiB,
      speed_bps: 0,
      eta_seconds: null,
    });
    const lastView = render(DownloadCard, {
      props: { download: last, queueIndex: 2, queueCount: 3, onReorder },
    });
    const lastCard = lastView.container.querySelector('.download-card') as HTMLElement;
    await fireEvent.click(
      within(lastCard).getByRole('button', {
        name: `${t('common.more')}: ${last.name}`,
      }),
    );
    menu = await screen.findByRole('menu', { name: t('common.more') });
    expect(
      within(menu)
        .getByRole('menuitem', { name: t('action.moveTop') })
        .getAttribute('aria-disabled'),
    ).toBeNull();
    expect(
      within(menu)
        .getByRole('menuitem', { name: t('action.moveUp') })
        .getAttribute('aria-disabled'),
    ).toBeNull();
    expect(
      within(menu)
        .getByRole('menuitem', { name: t('action.moveDown') })
        .getAttribute('aria-disabled'),
    ).toBe('true');
    await fireEvent.click(within(menu).getByRole('menuitem', { name: t('action.moveUp') }));
    expect(onReorder).toHaveBeenCalledWith(42, 'up');
    lastView.unmount();
  });

  it('hides the reorder menu trigger when a queued item is the only one', () => {
    const download = makeDownload({
      id: 41,
      name: 'solo-queued.iso',
      status: 'queued',
      queue_position: 0,
      completed_bytes: 0,
      total_bytes: 2 * MiB,
      speed_bps: 0,
      eta_seconds: null,
    });
    const view = render(DownloadCard, {
      props: { download, queueIndex: 0, queueCount: 1 },
    });
    const card = view.container.querySelector('.download-card') as HTMLElement;
    expect(card.querySelector('.download-card__queue-position')?.textContent).toBe(
      t('action.queuePosition', { pos: 1 }),
    );
    expect(
      within(card).queryByRole('button', { name: `${t('common.more')}: ${download.name}` }),
    ).toBeNull();
    expect(card.querySelector('.download-card__queue-menu')).toBeNull();
    view.unmount();

    const fallback = render(DownloadCard, { props: { download } });
    expect(fallback.container.querySelector('.download-card__queue-menu')).toBeNull();
  });

  it('wires the queued row menu to reorderQueue in Downloads', async () => {
    connectionStore.markConnected();
    serverStore.replace(makeServerInfo());
    const queued = [
      makeDownload({
        id: 46,
        name: 'queued-second.iso',
        status: 'queued',
        queue_position: 1,
        completed_bytes: 0,
        total_bytes: 2 * MiB,
        speed_bps: 0,
        eta_seconds: null,
      }),
      makeDownload({
        id: 47,
        name: 'queued-third.iso',
        status: 'queued',
        queue_position: 2,
        completed_bytes: 0,
        total_bytes: 2 * MiB,
        speed_bps: 0,
        eta_seconds: null,
      }),
      makeDownload({
        id: 40,
        name: 'queued-archive.tar.xz',
        status: 'queued',
        queue_position: 0,
        completed_bytes: 0,
        total_bytes: 2 * MiB,
        speed_bps: 0,
        eta_seconds: null,
      }),
    ];
    downloadsStore.replaceAll(queued);
    const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
      if (input === '/api/downloads/46/queue' && init?.method === 'POST') {
        const target = queued.find((item) => item.id === 46)!;
        return makeResponse(200, { ...target, queue_position: 0 });
      }
      return makeResponse(404, { error: { code: 'not_found', message: 'unexpected' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const view = render(Downloads, {
      props: {
        filter: 'all',
        onFilterChange: vi.fn(),
        onOpenDetail: vi.fn(),
        onAddClick: vi.fn(),
      },
    });
    const card = cardByName(view.container, 'queued-second.iso');
    const menuButton = within(card).getByRole('button', {
      name: `${t('common.more')}: queued-second.iso`,
    });
    menuButton.focus();
    await fireEvent.click(menuButton);
    const menu = await screen.findByRole('menu', { name: t('common.more') });
    await fireEvent.click(within(menu).getByRole('menuitem', { name: t('action.moveUp') }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/downloads/46/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'up' }),
      }),
    );
    await waitFor(() =>
      expect(downloadsStore.items.find((item) => item.id === 46)?.queue_position).toBe(0),
    );
    expect(downloadsStore.items.find((item) => item.id === 40)?.queue_position).toBe(1);
    expect(downloadsStore.items.find((item) => item.id === 47)?.queue_position).toBe(2);
    await waitFor(() => {
      const active = document.activeElement as HTMLElement | null;
      expect(active?.closest('.download-card')?.getAttribute('data-download-id')).toBe('46');
      expect(active?.getAttribute('aria-label')).toBe(`${t('common.more')}: queued-second.iso`);
    });
  });

  it('does not apply queue reorder twice when SSE updates arrive before the response', async () => {
    connectionStore.markConnected();
    serverStore.replace(makeServerInfo());
    const initial = [
      makeDownload({
        id: 60,
        name: 'first.iso',
        status: 'queued',
        queue_position: 0,
        completed_bytes: 0,
        total_bytes: 2 * MiB,
        speed_bps: 0,
        eta_seconds: null,
      }),
      makeDownload({
        id: 61,
        name: 'second.iso',
        status: 'queued',
        queue_position: 1,
        completed_bytes: 0,
        total_bytes: 2 * MiB,
        speed_bps: 0,
        eta_seconds: null,
      }),
      makeDownload({
        id: 62,
        name: 'third.iso',
        status: 'queued',
        queue_position: 2,
        completed_bytes: 0,
        total_bytes: 2 * MiB,
        speed_bps: 0,
        eta_seconds: null,
      }),
    ];
    downloadsStore.replaceAll(initial);

    const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
      if (input === '/api/downloads/62/queue' && init?.method === 'POST') {
        // Simulate SSE events arriving before HTTP response resolves (3rd -> 2nd).
        downloadsStore.upsert({ ...initial[0], queue_position: 0 });
        downloadsStore.upsert({ ...initial[2], queue_position: 1 });
        downloadsStore.upsert({ ...initial[1], queue_position: 2 });
        return makeResponse(200, { ...initial[2], queue_position: 1 });
      }
      if (input === '/api/downloads/60/queue' && init?.method === 'POST') {
        // Simulate SSE events arriving before HTTP response resolves (1st -> 2nd).
        downloadsStore.upsert({ ...initial[2], queue_position: 0 });
        downloadsStore.upsert({ ...initial[0], queue_position: 1 });
        downloadsStore.upsert({ ...initial[1], queue_position: 2 });
        return makeResponse(200, { ...initial[0], queue_position: 1 });
      }
      return makeResponse(404, { error: { code: 'not_found', message: 'unexpected' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const view = render(Downloads, {
      props: {
        filter: 'all',
        onFilterChange: vi.fn(),
        onOpenDetail: vi.fn(),
        onAddClick: vi.fn(),
      },
    });

    const thirdCard = cardByName(view.container, 'third.iso');
    await fireEvent.click(
      within(thirdCard).getByRole('button', { name: `${t('common.more')}: third.iso` }),
    );
    let menu = await screen.findByRole('menu', { name: t('common.more') });
    await fireEvent.click(within(menu).getByRole('menuitem', { name: t('action.moveUp') }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await tick();
    expect(
      [...view.container.querySelectorAll('.download-card__name')].map((el) => el.textContent),
    ).toEqual(['first.iso', 'third.iso', 'second.iso']);

    const firstCard = cardByName(view.container, 'first.iso');
    await fireEvent.click(
      within(firstCard).getByRole('button', { name: `${t('common.more')}: first.iso` }),
    );
    menu = await screen.findByRole('menu', { name: t('common.more') });
    await fireEvent.click(within(menu).getByRole('menuitem', { name: t('action.moveDown') }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await tick();
    expect(
      [...view.container.querySelectorAll('.download-card__name')].map((el) => el.textContent),
    ).toEqual(['third.iso', 'first.iso', 'second.iso']);
  });

  it('does not steal focus if the user moves focus while reorder is in flight', async () => {
    connectionStore.markConnected();
    serverStore.replace(makeServerInfo());
    const queued = [
      makeDownload({
        id: 70,
        name: 'alpha.iso',
        status: 'queued',
        queue_position: 0,
        completed_bytes: 0,
        total_bytes: 2 * MiB,
        speed_bps: 0,
        eta_seconds: null,
      }),
      makeDownload({
        id: 71,
        name: 'beta.iso',
        status: 'queued',
        queue_position: 1,
        completed_bytes: 0,
        total_bytes: 2 * MiB,
        speed_bps: 0,
        eta_seconds: null,
      }),
    ];
    downloadsStore.replaceAll(queued);

    let resolveReorder!: (response: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveReorder = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const view = render(Downloads, {
      props: {
        filter: 'all',
        onFilterChange: vi.fn(),
        onOpenDetail: vi.fn(),
        onAddClick: vi.fn(),
      },
    });

    const betaCard = cardByName(view.container, 'beta.iso');
    await fireEvent.click(
      within(betaCard).getByRole('button', { name: `${t('common.more')}: beta.iso` }),
    );
    const menu = await screen.findByRole('menu', { name: t('common.more') });
    await fireEvent.click(within(menu).getByRole('menuitem', { name: t('action.moveUp') }));

    const search = screen.getByRole('searchbox', { name: t('search.label') });
    search.focus();
    expect(document.activeElement).toBe(search);

    resolveReorder(makeResponse(200, { ...queued[1], queue_position: 0 }));
    await waitFor(() =>
      expect(downloadsStore.items.find((item) => item.id === 71)?.queue_position).toBe(0),
    );
    await tick();
    expect(document.activeElement).toBe(search);
  });

  it('keeps full queue bounds while a search filters the queued rows', async () => {
    connectionStore.markConnected();
    serverStore.replace(makeServerInfo());
    const queued = [0, 1, 2].map((position) =>
      makeDownload({
        id: 50 + position,
        name: position === 2 ? 'third.iso' : `queued-${position}.iso`,
        status: 'queued',
        queue_position: position,
        completed_bytes: 0,
        total_bytes: 2 * MiB,
        speed_bps: 0,
        eta_seconds: null,
      }),
    );
    downloadsStore.replaceAll(queued);
    const view = render(Downloads, {
      props: {
        filter: 'all',
        onFilterChange: vi.fn(),
        onOpenDetail: vi.fn(),
        onAddClick: vi.fn(),
      },
    });
    const search = screen.getByRole('searchbox', { name: t('search.label') });
    await fireEvent.input(search, { target: { value: 'third' } });
    await waitFor(() => expect(view.container.querySelectorAll('.download-card')).toHaveLength(1));
    const card = cardByName(view.container, 'third.iso');
    expect(card.querySelector('.download-card__queue-position')?.textContent).toBe(
      t('action.queuePosition', { pos: 3 }),
    );
    await fireEvent.click(
      within(card).getByRole('button', { name: `${t('common.more')}: third.iso` }),
    );
    const menu = await screen.findByRole('menu', { name: t('common.more') });
    expect(
      within(menu)
        .getByRole('menuitem', { name: t('action.moveTop') })
        .getAttribute('aria-disabled'),
    ).toBeNull();
    expect(
      within(menu)
        .getByRole('menuitem', { name: t('action.moveUp') })
        .getAttribute('aria-disabled'),
    ).toBeNull();
    expect(
      within(menu)
        .getByRole('menuitem', { name: t('action.moveDown') })
        .getAttribute('aria-disabled'),
    ).toBe('true');
  });

  it('shows Stalled with Retry and a no-peer note for stalled torrents', async () => {
    const onRetry = vi.fn();
    const download = makeDownload({
      id: 33,
      kind: 'torrent',
      status: 'downloading',
      stalled: true,
      stalled_since_ms: 1_700_000_500_000,
      speed_bps: 0,
      eta_seconds: null,
      connections: 0,
      total_bytes: 4 * MiB,
      completed_bytes: 1 * MiB,
    });
    const { container } = render(DownloadCard, {
      props: { download, onRetry, hostName: 'wolfden' },
    });
    const card = container.querySelector('.download-card') as HTMLElement;
    expect(card.getAttribute('data-stalled')).toBe('true');
    const glyph = card.querySelector('.glyph') as HTMLElement;
    expect(glyph.getAttribute('aria-label')).toBe(t('kind.torrent'));
    expect(card.querySelector('.download-card__eta')?.textContent).toBe(t('progress.stalled'));
    expect(card.querySelector('.download-card__note')?.textContent).toBe(
      t('progress.stalledNoPeers'),
    );
    const retry = buttonByLabel(card, t('action.retryNamed', { name: download.name }));
    await fireEvent.click(retry);
    expect(onRetry).toHaveBeenCalledWith(33);

    const httpStalled = render(DownloadCard, {
      props: {
        download: makeDownload({
          id: 34,
          status: 'downloading',
          stalled: true,
          speed_bps: 0,
          connections: 0,
        }),
      },
    });
    const httpCard = httpStalled.container.querySelector('.download-card') as HTMLElement;
    expect(httpCard.querySelector('.download-card__note')).toBeNull();
    expect(httpCard.querySelector('.download-card__eta')?.textContent).toBe(t('progress.stalled'));
  });

  it('renders a torrent kind label and icon cleanly', () => {
    const download = makeDownload({ kind: 'torrent', name: 'ubuntu-24.04.torrent' });
    const { container } = render(DownloadCard, { props: { download } });
    const glyph = container.querySelector('.download-card .glyph') as HTMLElement;
    expect(glyph.getAttribute('aria-label')).toBe(t('kind.torrent'));
    expect(glyph.querySelector('use')?.getAttribute('href')).toBe('#i-magnet');
  });

  it('renders a paused download with resume and paused aria text', () => {
    const download = makeDownload({
      status: 'paused',
      total_bytes: 4 * MiB,
      completed_bytes: 1 * MiB,
      speed_bps: 0,
    });
    const { container } = render(DownloadCard, { props: { download } });
    const card = container.querySelector('.download-card') as HTMLElement;
    const percent = formatPercent(1 * MiB, 4 * MiB, 'paused');
    const bar = progressOf(card);
    expect(bar.getAttribute('data-state')).toBe('paused');
    expect(bar.getAttribute('aria-valuenow')).toBe('25');
    expect(bar.getAttribute('aria-valuetext')).toBe(t('progress.pausedAt', { percent }));
    expect(progressValue(bar)).toBeCloseTo(25);
    expect(card.querySelector('.download-card__percent')?.textContent).toBe(percent);
    expect(card.querySelector('.download-card__bytes')?.textContent).toBe(
      t('progress.bytes', { done: formatBytes(MiB), total: formatBytes(4 * MiB) }),
    );
    buttonByLabel(card, t('action.resumeNamed', { name: download.name }));
    buttonByLabel(card, t('action.removeNamed', { name: download.name }));
  });

  it('renders completed without progress, and with a full green bar when justChanged', () => {
    const finished = 1_700_001_000_000;
    const download = makeDownload({
      status: 'completed',
      total_bytes: 4 * MiB,
      completed_bytes: 4 * MiB,
      speed_bps: 0,
      eta_seconds: null,
      finished_at_ms: finished,
    });
    const normal = render(DownloadCard, { props: { download } });
    let card = normal.container.querySelector('.download-card') as HTMLElement;
    expect(card.getAttribute('data-status')).toBe('completed');
    expect(card.querySelector('.download-card__progress')).toBeNull();
    const meta = card.querySelector('.download-card__meta')?.textContent ?? '';
    expect(meta).toContain(t('status.completed'));
    expect(meta).toContain(formatBytes(4 * MiB));
    expect(meta).toContain('Downloads');
    expect(meta).toContain(formatFinishTime(finished));
    expect(within(card).getAllByRole('button')).toHaveLength(1);
    buttonByLabel(card, t('action.removeNamed', { name: download.name }));
    normal.unmount();

    const changed = render(DownloadCard, { props: { download, justChanged: true } });
    card = changed.container.querySelector('.download-card') as HTMLElement;
    expect(card.querySelector('.status-label')?.getAttribute('data-just-changed')).toBe('true');
    const bar = progressOf(card);
    expect(bar.getAttribute('data-state')).toBe('completed');
    expect(bar.getAttribute('data-just-changed')).toBe('true');
    expect(bar.getAttribute('aria-valuenow')).toBe('100');
    expect(progressValue(bar)).toBeCloseTo(100);
    const fullBytes = t('progress.bytes', {
      done: formatBytes(4 * MiB),
      total: formatBytes(4 * MiB),
    });
    expect(bar.getAttribute('aria-valuetext')).toBe(`100%, ${fullBytes}`);
    expect(card.querySelector('.download-card__figures')).toBeNull();
    expect(within(card).getAllByRole('button')).toHaveLength(1);
  });

  it('renders a failed download with partial bytes, reason and retry', () => {
    const finished = 1_700_002_000_000;
    const download = makeDownload({
      status: 'failed',
      total_bytes: 4 * MiB,
      completed_bytes: 1 * MiB,
      speed_bps: 0,
      eta_seconds: null,
      finished_at_ms: finished,
      error: { code: 'no_space', message: 'raw daemon message', aria2_code: null },
    });
    const { container } = render(DownloadCard, {
      props: { download, hostName: 'wolfden' },
    });
    const card = container.querySelector('.download-card') as HTMLElement;
    expect(card.getAttribute('data-status')).toBe('failed');
    const percent = formatPercent(1 * MiB, 4 * MiB, 'failed');
    const bytes = t('progress.bytes', {
      done: formatBytes(1 * MiB),
      total: formatBytes(4 * MiB),
    });
    const bar = progressOf(card);
    expect(bar.getAttribute('data-state')).toBe('failed');
    expect(bar.getAttribute('aria-valuenow')).toBe('25');
    expect(bar.getAttribute('aria-valuetext')).toBe(`${percent}, ${bytes}`);
    expect(progressValue(bar)).toBeCloseTo(25);
    expect(card.querySelector('.download-card__percent')?.textContent).toBe(percent);
    expect(card.querySelector('.download-card__bytes')?.textContent).toBe(bytes);
    expect(card.querySelector('.download-card__reason')?.textContent).toBe(
      t('dlError.no_space', { host: 'wolfden' }),
    );
    const meta = card.querySelector('.download-card__meta')?.textContent ?? '';
    expect(meta).toContain('Downloads');
    expect(meta).toContain(formatFinishTime(finished));
    buttonByLabel(card, t('action.retryNamed', { name: download.name }));
    buttonByLabel(card, t('action.removeNamed', { name: download.name }));
  });

  it('omits the failed progress block at zero bytes and falls back to unknown error', () => {
    const download = makeDownload({
      status: 'failed',
      total_bytes: 4 * MiB,
      completed_bytes: 0,
      error: { code: 'probe_timeout', message: 'raw', aria2_code: null },
    });
    const { container } = render(DownloadCard, { props: { download } });
    const card = container.querySelector('.download-card') as HTMLElement;
    expect(card.querySelector('.download-card__progress')).toBeNull();
    expect(card.querySelector('.download-card__reason')?.textContent).toBe(t('dlError.unknown'));
    buttonByLabel(card, t('action.retryNamed', { name: download.name }));
    buttonByLabel(card, t('action.removeNamed', { name: download.name }));
  });

  it('interpolates unknown host in failure reasons when hostName is omitted', () => {
    const download = makeDownload({
      status: 'failed',
      completed_bytes: 0,
      error: { code: 'no_space', message: 'raw', aria2_code: null },
    });
    const { container } = render(DownloadCard, { props: { download } });
    expect(container.querySelector('.download-card__reason')?.textContent).toBe(
      t('dlError.no_space', { host: t('common.unknown') }),
    );
  });

  it('keeps displayed progress monotonic while downloading and resets on status or id change', async () => {
    const download = makeDownload({
      id: 7,
      status: 'downloading',
      total_bytes: 100 * MiB,
      completed_bytes: 64 * MiB,
      speed_bps: 1 * MiB,
      eta_seconds: 36,
    });
    const { container, rerender } = render(DownloadCard, { props: { download } });
    const percent = () => container.querySelector('.download-card__percent')?.textContent;
    expect(percent()).toBe('64%');
    expect(progressValue(progressOf(container))).toBeCloseTo(64);
    expect(progressOf(container).getAttribute('aria-valuenow')).toBe('64');

    await rerender({ download: { ...download, completed_bytes: 55 * MiB } });
    expect(percent()).toBe('64%');
    expect(progressValue(progressOf(container))).toBeGreaterThanOrEqual(64);
    expect(progressOf(container).getAttribute('aria-valuenow')).toBe('64');

    await rerender({
      download: {
        ...download,
        status: 'failed',
        completed_bytes: 55 * MiB,
        error: { code: 'network', message: 'raw', aria2_code: null },
        finished_at_ms: 1_700_003_000_000,
      },
    });
    expect(progressOf(container).getAttribute('data-state')).toBe('failed');
    expect(progressValue(progressOf(container))).toBeCloseTo(55);
    expect(percent()).toBe('55%');

    await rerender({
      download: {
        ...download,
        status: 'downloading',
        completed_bytes: 10 * MiB,
        error: null,
        finished_at_ms: null,
      },
    });
    expect(progressOf(container).getAttribute('data-state')).toBe('downloading');
    expect(progressValue(progressOf(container))).toBeCloseTo(10);
    expect(percent()).toBe('10%');
    expect(progressOf(container).getAttribute('aria-valuenow')).toBe('10');

    await rerender({
      download: {
        ...download,
        id: 8,
        completed_bytes: 5 * MiB,
      },
    });
    expect(progressValue(progressOf(container))).toBeCloseTo(5);
    expect(percent()).toBe('5%');
  });

  it('supports selected, disabled, callbacks and link semantics', async () => {
    const onOpen = vi.fn();
    const onPause = vi.fn();
    const onRemove = vi.fn();
    const download = makeDownload({ id: 12, status: 'downloading' });
    const { container, rerender } = render(DownloadCard, {
      props: { download, onOpen, onPause, onRemove },
    });
    const card = container.querySelector('.download-card') as HTMLElement;
    const link = card.querySelector('a.download-card__link') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/downloads/12');
    expect(link.getAttribute('aria-current')).toBeNull();
    expect(card.getAttribute('data-selected')).toBeNull();

    const buttons = within(card).getAllByRole('button');
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(button.closest('a')).toBeNull();
    }
    expect(link.querySelectorAll('button')).toHaveLength(0);

    const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    link.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(onOpen).toHaveBeenCalledWith(12);

    const pause = buttonByLabel(card, t('action.pauseNamed', { name: download.name }));
    const remove = buttonByLabel(card, t('action.removeNamed', { name: download.name }));
    await fireEvent.click(pause);
    await fireEvent.click(remove);
    expect(onPause).toHaveBeenCalledWith(12);
    expect(onRemove).toHaveBeenCalledWith(12);
    expect(onOpen).toHaveBeenCalledTimes(1);

    onOpen.mockClear();
    onPause.mockClear();
    onRemove.mockClear();
    await rerender({
      download,
      selected: true,
      disabled: true,
      onOpen,
      onPause,
      onRemove,
    });
    expect(card.getAttribute('data-selected')).toBe('true');
    expect(link.getAttribute('aria-current')).toBe('true');
    const disabledButtons = within(card).getAllByRole('button');
    for (const button of disabledButtons) {
      expect((button as HTMLButtonElement).disabled).toBe(true);
    }
    await fireEvent.click(link);
    expect(onOpen).toHaveBeenCalledWith(12);
    await fireEvent.click(buttonByLabel(card, t('action.pauseNamed', { name: download.name })));
    await fireEvent.click(buttonByLabel(card, t('action.removeNamed', { name: download.name })));
    expect(onPause).not.toHaveBeenCalled();
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('honours a custom href and leaves modifier clicks to the browser', () => {
    const onOpen = vi.fn();
    const download = makeDownload({ id: 99 });
    const { container } = render(DownloadCard, {
      props: { download, href: '/downloads/99?tab=files', onOpen },
    });
    const link = container.querySelector('a.download-card__link') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/downloads/99?tab=files');
    const modified = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
      ctrlKey: true,
    });
    const stopNavigation = (event: Event) => event.preventDefault();
    link.addEventListener('click', stopNavigation);
    link.dispatchEvent(modified);
    link.removeEventListener('click', stopNavigation);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('shows a busy spinner on the matching action and ignores its clicks', async () => {
    const onPause = vi.fn();
    const onRemove = vi.fn();
    const download = makeDownload({ status: 'downloading' });
    const { container } = render(DownloadCard, {
      props: { download, busyAction: 'pause', onPause, onRemove },
    });
    const card = container.querySelector('.download-card') as HTMLElement;
    const pause = buttonByLabel(card, t('action.pauseNamed', { name: download.name }));
    expect(pause.getAttribute('aria-busy')).toBe('true');
    const spinner = pause.querySelector('svg');
    expect(spinner?.querySelector('use')?.getAttribute('href')).toBe('#i-spinner');
    expect(spinner?.classList.contains('icon--spin')).toBe(true);
    await fireEvent.click(pause);
    expect(onPause).not.toHaveBeenCalled();

    const remove = buttonByLabel(card, t('action.removeNamed', { name: download.name }));
    expect(remove.getAttribute('aria-busy')).toBeNull();
    await fireEvent.click(remove);
    expect(onRemove).toHaveBeenCalledWith(download.id);
  });

  it('invokes resume and retry callbacks', async () => {
    const onResume = vi.fn();
    const paused = makeDownload({ id: 21, status: 'paused' });
    const first = render(DownloadCard, {
      props: { download: paused, onResume },
    });
    const pausedCard = first.container.querySelector('.download-card') as HTMLElement;
    await fireEvent.click(
      buttonByLabel(pausedCard, t('action.resumeNamed', { name: paused.name })),
    );
    expect(onResume).toHaveBeenCalledWith(21);
    first.unmount();

    const onRetry = vi.fn();
    const failed = makeDownload({
      id: 22,
      status: 'failed',
      error: { code: 'network', message: 'raw', aria2_code: null },
    });
    const second = render(DownloadCard, {
      props: { download: failed, onRetry },
    });
    const failedCard = second.container.querySelector('.download-card') as HTMLElement;
    await fireEvent.click(buttonByLabel(failedCard, t('action.retryNamed', { name: failed.name })));
    expect(onRetry).toHaveBeenCalledWith(22);
  });
});

describe('DownloadCardSkeleton', () => {
  it('renders four skeleton cards inside a status with visually hidden Loading', () => {
    const { container } = render(DownloadCardSkeleton);
    const status = screen.getByRole('status');
    expect(status.classList.contains('download-list')).toBe(true);
    expect(status.querySelector('.visually-hidden')?.textContent).toBe(t('common.loading'));
    const cards = container.querySelectorAll('.download-card');
    expect(cards).toHaveLength(4);
    for (const card of cards) {
      expect(card.querySelector('.skeleton--glyph')).toBeTruthy();
      const main = card.querySelector('.download-card__main');
      expect(main?.querySelector('.skeleton--wide')).toBeTruthy();
      expect(main?.querySelector('.skeleton--half')).toBeTruthy();
      expect(card.querySelector('a, button')).toBeNull();
    }
  });

  it('renders a custom skeleton count', () => {
    const { container } = render(DownloadCardSkeleton, { props: { count: 2 } });
    expect(container.querySelectorAll('.download-card')).toHaveLength(2);
  });
});

describe('motion and CSP source constraints', () => {
  const webRoot = path.resolve(import.meta.dirname, '..');

  function source(name: string): string {
    return fs.readFileSync(path.join(webRoot, 'src', 'components', name), 'utf8');
  }

  it('sets --progress only through CSSOM and has no inline style attributes', () => {
    for (const file of [
      'ProgressBar.svelte',
      'StatusLabel.svelte',
      'DownloadCard.svelte',
      'DownloadCardSkeleton.svelte',
    ]) {
      expect(source(file), file).not.toMatch(/\sstyle\s*=\s*["']/);
    }
    expect(source('ProgressBar.svelte')).toContain('style:--progress={cssProgress}');
  });

  it('disables motion and uses a static 100% fill for indeterminate bars under reduced motion', () => {
    const progress = source('ProgressBar.svelte');
    expect(progress).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    const reduced = progress.slice(progress.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toContain('animation: none !important');
    expect(reduced).toContain('width: 100%');
    expect(reduced).toContain('transform: none');
    expect(reduced).toContain('opacity: 0.55');
    expect(progress).toContain(":global([data-stale='true'])");
    expect(progress).toContain('animation-play-state: paused');
    // The only motion left in a status label is the shared spinner from app.css.
    expect(source('StatusLabel.svelte')).not.toMatch(/animation|@keyframes/);
    const appCss = fs.readFileSync(path.join(webRoot, 'src', 'app.css'), 'utf8');
    const appReduced = appCss.slice(appCss.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(appReduced).toContain('.icon--spin');
    expect(appReduced).toContain('animation: none !important');
  });

  it('keeps row menus below the header, aligns action slots, and pads stalled notes', () => {
    const card = source('DownloadCard.svelte');
    expect(card).toContain('z-index: calc(var(--z-header) - 1)');
    expect(card).not.toContain('calc(var(--z-menu) + 1)');
    expect(card).toContain('width: calc(3 * var(--size-control-sm))');
    expect(card).not.toContain("data-status='queued'] > .download-card__actions");
    expect(card).not.toContain("data-stalled='true'] > .download-card__actions");
    expect(card).toContain(".download-card[data-has-note='true']");
    expect(card).toContain('padding-top: var(--space-2)');
    expect(card).toContain('padding-bottom: var(--space-2)');
  });

  it('keeps the bar flat: no gradient, shadow or glow', () => {
    expect(source('ProgressBar.svelte')).not.toMatch(/gradient|box-shadow|filter:/);
    const tokens = fs.readFileSync(path.join(webRoot, 'src', 'tokens.css'), 'utf8');
    expect(tokens).not.toMatch(/gradient\(/);
    const specTokens = path.resolve(webRoot, '..', 'docs', 'design', 'tokens.css');
    expect(tokens).toBe(fs.readFileSync(specTokens, 'utf8'));
  });
});
