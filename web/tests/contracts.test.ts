import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  LOCATION_ICONS,
  type ApiErrorEnvelope,
  type Download,
  type DownloadDetail,
  type DownloadError,
  type FsListResponse,
  type HealthResponse,
  type Location,
  type Probe,
  type ServerInfo,
  type StateSnapshot,
} from '../src/lib/api/types';
import { STRINGS, t } from '../src/lib/strings';

const fixturesDir = path.resolve(import.meta.dirname, '..', '..', 'fixtures');

function readFixture<T>(name: string): T {
  const raw = fs.readFileSync(path.join(fixturesDir, name), 'utf8');
  return JSON.parse(raw) as T;
}

describe('contract fixtures', () => {
  it('validates health.json', () => {
    const h = readFixture<HealthResponse>('health.json');
    expect(h.ok).toBe(true);
    expect(typeof h.version).toBe('string');
    expect(['starting', 'running', 'restarting', 'unavailable']).toContain(h.engine_state);
  });

  it('validates server.json', () => {
    const s = readFixture<ServerInfo>('server.json');
    expect(s.host_name).toBe('homeserver');
    expect(s.engine.state).toBe('running');
    expect(s.push.enabled).toBe(true);
    expect(typeof s.completed_total).toBe('number');
    expect(typeof s.failed_total).toBe('number');
  });

  it('validates location.json and icon set', () => {
    const loc = readFixture<Location>('location.json');
    expect(loc.id).toBeGreaterThan(0);
    expect(LOCATION_ICONS).toContain(loc.icon);
    expect(typeof loc.available).toBe('boolean');
  });

  it('validates fs_list.json', () => {
    const listing = readFixture<FsListResponse>('fs_list.json');
    expect(listing.path.startsWith('/')).toBe(true);
    expect(Array.isArray(listing.entries)).toBe(true);
    expect(Array.isArray(listing.shortcuts)).toBe(true);
  });

  it('validates all six download status fixtures', () => {
    const statuses = [
      'queued',
      'preparing',
      'downloading',
      'paused',
      'completed',
      'failed',
    ] as const;
    for (const status of statuses) {
      const dl = readFixture<Download>(`download.${status}.json`);
      expect(dl.status).toBe(status);
      expect(typeof dl.id).toBe('number');
      expect(['http', 'ftp', 'magnet']).toContain(dl.kind);
      expect(typeof dl.location_name).toBe('string');
      if (status === 'failed') {
        expect(dl.error).not.toBeNull();
      } else {
        expect(dl.error).toBeNull();
      }
    }
  });

  it('validates download_detail.torrent.json', () => {
    const detail = readFixture<DownloadDetail>('download_detail.torrent.json');
    expect(detail.kind).toBe('magnet');
    expect(typeof detail.average_speed_bps).toBe('number');
    expect(detail.files.length).toBeGreaterThan(0);
  });

  it('validates all three probe fixtures', () => {
    for (const status of ['probing', 'ready', 'failed'] as const) {
      const probe = readFixture<Probe>(`probe.${status}.json`);
      expect(probe.status).toBe(status);
      expect(typeof probe.id).toBe('number');
    }
  });

  it('validates state.json snapshot', () => {
    const snap = readFixture<StateSnapshot>('state.json');
    expect(snap.server.version).toBeTruthy();
    expect(snap.downloads.length).toBeGreaterThan(0);
    expect(snap.locations.length).toBeGreaterThan(0);
    expect(snap.probes.length).toBeGreaterThan(0);
  });

  it('validates errors.json and strings.ts error key coverage', () => {
    const errs = readFixture<{
      http_errors: Array<{ status: number; body: ApiErrorEnvelope }>;
      download_errors: DownloadError[];
    }>('errors.json');
    expect(errs.http_errors.length).toBeGreaterThanOrEqual(25);
    expect(errs.download_errors.length).toBe(11);

    for (const dlErr of errs.download_errors) {
      if (dlErr.code !== 'probe_timeout') {
        expect(STRINGS).toHaveProperty(`dlError.${dlErr.code}`);
      }
      if (dlErr.code !== 'no_space' && dlErr.code !== 'file_error') {
        expect(STRINGS).toHaveProperty(`probeError.${dlErr.code}`);
      }
    }
  });

  it('validates links.json has >= 60 vectors', () => {
    const links = readFixture<{
      line_vectors: Array<{ input: string; valid: boolean }>;
      clipboard_vectors: Array<{ name: string; text: string; accepted: boolean; count: number }>;
    }>('links.json');
    expect(links.line_vectors.length).toBeGreaterThanOrEqual(60);
    expect(links.clipboard_vectors.length).toBeGreaterThanOrEqual(5);
  });

  it('interpolates parameters in strings.ts via t()', () => {
    expect(t('app.name')).toBe('Sangria');
    expect(t('header.active', { count: 3 })).toBe('3 downloading');
    expect(t('toast.locationSaved', { name: 'Movies' })).toBe('Location “Movies” saved');
  });
});
