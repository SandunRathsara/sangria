// Formatting rules from docs/design/design-spec.md §9 and UX-5.
import type { DownloadStatus } from './api/types';
import { t } from './strings';

function nbspUnits(text: string): string {
  return text.replace(/(\d) (B|KiB|MiB|GiB|TiB|min|s|h|d)\b/g, '$1\u00A0$2');
}

function sizeWithUnit(value: string, unit: string): string {
  return nbspUnits(t('unit.size', { value, unit }));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return sizeWithUnit('0', 'B');
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'] as const;
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  if (index === 0) {
    return sizeWithUnit(String(Math.round(value)), 'B');
  }
  return sizeWithUnit(value.toFixed(1), units[index]);
}

export function formatSpeed(bps: number): string {
  return t('unit.speed', { size: formatBytes(bps) });
}

export function formatPercent(
  completed: number,
  total: number | null,
  status: DownloadStatus,
  detail = false,
): string {
  if (status === 'completed') {
    return t('unit.percent', { value: '100' });
  }
  if (
    total === null ||
    !Number.isFinite(total) ||
    total <= 0 ||
    !Number.isFinite(completed) ||
    completed <= 0
  ) {
    return t('unit.percent', { value: detail ? '0.0' : '0' });
  }
  if (detail) {
    const tenths = Math.min(999, Math.floor((completed * 1000) / total));
    return t('unit.percent', { value: (Math.max(0, tenths) / 10).toFixed(1) });
  }
  const whole = Math.min(99, Math.floor((completed * 100) / total));
  return t('unit.percent', { value: Math.max(0, whole) });
}

function normalizeSeconds(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return seconds;
}

export function formatDuration(seconds: number): string {
  const s = normalizeSeconds(seconds);
  if (s < 60) {
    return nbspUnits(t('duration.seconds', { s: Math.ceil(s) }));
  }
  if (s < 3600) {
    return nbspUnits(t('duration.minutes', { m: Math.ceil(s / 60) }));
  }
  if (s < 86400) {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (m === 0) return nbspUnits(t('duration.hoursOnly', { h }));
    return nbspUnits(t('duration.hours', { h, m }));
  }
  if (s < 604800) {
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    if (h === 0) return nbspUnits(t('duration.daysOnly', { d }));
    return nbspUnits(t('duration.days', { d, h }));
  }
  return t('duration.long');
}

export function formatTimeLeft(seconds: number): string {
  const s = normalizeSeconds(seconds);
  if (s >= 604800) return t('duration.long');
  return t('duration.left', { duration: formatDuration(s) });
}

export function formatElapsed(elapsedMs: number): string {
  const safeMs = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  const total = Math.floor(safeMs / 1000);
  const seconds = total % 60;
  const minutesTotal = Math.floor(total / 60);
  const minutes = minutesTotal % 60;
  const hours = Math.floor(minutesTotal / 60);
  const pad2 = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) return `${hours}:${pad2(minutes)}:${pad2(seconds)}`;
  return `${minutes}:${pad2(seconds)}`;
}

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function isYesterday(date: Date, now: Date): boolean {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return isSameLocalDay(date, yesterday);
}

export function formatDayHeading(ms: number, nowMs: number = Date.now()): string {
  const date = new Date(ms);
  const now = new Date(nowMs);
  if (isSameLocalDay(date, now)) return t('list.today');
  if (isYesterday(date, now)) return t('list.yesterday');
  const options: Intl.DateTimeFormatOptions =
    date.getFullYear() === now.getFullYear()
      ? { weekday: 'long', day: 'numeric', month: 'long' }
      : { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

export function formatFinishTime(ms: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function formatDetailDateTime(ms: number, nowMs: number = Date.now()): string {
  const date = new Date(ms);
  const now = new Date(nowMs);
  if (isSameLocalDay(date, now)) {
    return `${t('list.today')}, ${formatFinishTime(ms)}`;
  }
  if (isYesterday(date, now)) {
    return `${t('list.yesterday')}, ${formatFinishTime(ms)}`;
  }
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}
