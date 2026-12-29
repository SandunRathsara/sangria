import fs from 'node:fs';
import path from 'node:path';
import { act, cleanup, fireEvent, render, screen, setup, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DownloadCard from '../src/components/DownloadCard.svelte';
import DownloadCardSkeleton from '../src/components/DownloadCardSkeleton.svelte';
import ProgressBar from '../src/components/ProgressBar.svelte';
import StatusLabel from '../src/components/StatusLabel.svelte';
import type { Download, DownloadStatus } from '../src/lib/api/types';
import {
  formatBytes,
  formatFinishTime,
  formatPercent,
  formatSpeed,
  formatTimeLeft,
} from '../src/lib/format';
import { t } from '../src/lib/strings';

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
    expect(bar.querySelector('.progress__track .progress__fill .progress__sheen')).toBeTruthy();
    expect(bar.querySelector('.progress__fizz')).toBeNull();
    const tip = bar.querySelector('.progress__track')?.nextElementSibling;
    expect(tip?.classList.contains('progress__tip')).toBe(true);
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

  it('renders fizz only for lg and exposes data attributes', () => {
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
    expect(lgBar.querySelector('.progress__fizz')).toBeTruthy();
    lg.unmount();

    const md = render(ProgressBar, {
      props: { state: 'downloading', value: 72, label: 'Medium', valueText: '72%' },
    });
    const mdBar = screen.getByRole('progressbar', { name: 'Medium' });
    expect(mdBar.getAttribute('data-size')).toBeNull();
    expect(mdBar.getAttribute('data-just-changed')).toBeNull();
    expect(mdBar.getAttribute('data-instant')).toBeNull();
    expect(mdBar.querySelector('.progress__fizz')).toBeNull();
    md.unmount();

    render(ProgressBar, {
      props: { state: 'downloading', value: 72, size: 'sm', label: 'Small', valueText: '72%' },
    });
    const smBar = screen.getByRole('progressbar', { name: 'Small' });
    expect(smBar.getAttribute('data-size')).toBe('sm');
    expect(smBar.querySelector('.progress__fizz')).toBeNull();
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
    const tile = card.querySelector('.tile') as HTMLElement;
    expect(tile.getAttribute('role')).toBe('img');
    expect(tile.getAttribute('aria-label')).toBe(t('kind.http'));
    expect(tile.getAttribute('data-tone')).toBeNull();
    expect(tile.querySelector('use')?.getAttribute('href')).toBe('#i-http');
    expect(card.querySelector('.status-label')?.getAttribute('data-status')).toBe('queued');
    expect(card.querySelector('.download-card__meta')?.textContent).toContain('Downloads');
    expect(card.querySelector('.download-card__bytes')?.textContent).toBe(t('progress.queued'));
    expect(card.querySelector('.download-card__eta')?.textContent).toBe(formatBytes(2 * MiB));
    const bar = progressOf(card);
    expect(bar.getAttribute('data-state')).toBe('queued');
    expect(bar.getAttribute('aria-valuenow')).toBe('0');
    expect(bar.getAttribute('aria-valuetext')).toBe(
      `0%, ${t('progress.bytes', {
        done: formatBytes(0),
        total: formatBytes(2 * MiB),
      })}`,
    );
    expect(progressValue(bar)).toBeCloseTo(0);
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
    const bar = progressOf(card);
    expect(bar.getAttribute('data-state')).toBe('queued');
    expect(bar.getAttribute('aria-valuenow')).toBe('50');
    expect(progressValue(bar)).toBeCloseTo(50);
  });

  it('renders a preparing magnet download with an indeterminate violet bar', () => {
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
    const tile = card.querySelector('.tile') as HTMLElement;
    expect(tile.getAttribute('data-tone')).toBe('accent');
    expect(tile.getAttribute('aria-label')).toBe(t('kind.magnet'));
    expect(tile.querySelector('use')?.getAttribute('href')).toBe('#i-magnet');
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
    expect(card.querySelector('.tile')?.getAttribute('data-tone')).toBe('accent');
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

  it('shows waiting for data when speed is zero and time unknown when eta is null', () => {
    const stalled = makeDownload({
      status: 'downloading',
      speed_bps: 0,
      eta_seconds: 9,
    });
    const first = render(DownloadCard, { props: { download: stalled } });
    let card = first.container.querySelector('.download-card') as HTMLElement;
    expect(card.querySelector('.download-card__eta')?.textContent).toBe(t('progress.stalled'));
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
    const tile = card.querySelector('.tile') as HTMLElement;
    expect(tile.getAttribute('data-tone')).toBe('accent');
    expect(tile.getAttribute('aria-label')).toBe(t('kind.ftp'));
    expect(tile.querySelector('use')?.getAttribute('href')).toBe('#i-ftp');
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
    expect(card.querySelector('.tile')?.getAttribute('data-tone')).toBeNull();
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
    expect(card.querySelector('.download-card__percent')?.textContent).toBe('100%');
    expect(card.querySelector('.download-card__bytes')?.textContent).toBe(fullBytes);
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
    expect(card.querySelector('.tile')?.getAttribute('data-tone')).toBeNull();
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
      expect(card.querySelector('.skeleton--tile')).toBeTruthy();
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
    expect(reduced).toContain('opacity: 0 !important');
    expect(reduced).toContain('width: 100%');
    expect(reduced).toContain('transform: none');
    expect(reduced).toContain('opacity: 0.55');
    expect(progress).toContain(":global([data-stale='true'])");
    expect(progress).toContain('animation-play-state: paused');
    expect(source('StatusLabel.svelte')).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });
});
