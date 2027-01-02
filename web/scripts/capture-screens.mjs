// Captures the core screens of the built app into docs/design/screens/.
//
//   npm run build && npm run screens
//
// A small server on a free port serves dist/ with the daemon's security policy and
// fixed API answers. The browser clock, time zone and locale are fixed too, so the
// same build always gives the same pictures.
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import playwrightConfig from '../playwright.config.ts';

const WEB_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = path.join(WEB_DIR, 'dist');
const OUT_DIR = path.resolve(WEB_DIR, '..', 'docs', 'design', 'screens');

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

/* ---------- Fixtures ---------- */

const NOW = Date.UTC(2026, 11, 16, 20, 41, 0);
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const MIB = 1024 ** 2;
const GIB = 1024 ** 3;
const HOME = '/home/sam';

const LOCATIONS = [
  ['Downloads', `${HOME}/Downloads`, 'download'],
  ['Movies', '/mnt/media/movies', 'film'],
  ['Music', '/mnt/media/music', 'music'],
  ['Disk images', '/mnt/media/iso', 'package'],
  ['Backup drive', '/mnt/backup/incoming', 'drive'],
].map(([name, dir, icon], index) => ({
  id: index + 1,
  name,
  path: dir,
  icon,
  is_default: index === 0,
  position: index,
  available: name !== 'Backup drive',
}));

let nextId = 200;
function download(name, location, status, fields = {}) {
  nextId -= 1;
  const place = LOCATIONS[location];
  const total = fields.total_bytes === null ? null : Math.round(fields.total_bytes ?? GIB);
  const finished = status === 'completed' || status === 'failed';
  const added = fields.added_at_ms ?? NOW - (200 - nextId) * 2 * MINUTE;
  return {
    id: nextId,
    kind: 'http',
    source: `https://downloads.example.org/${encodeURIComponent(name)}`,
    name,
    dir: place.path,
    path: `${place.path}/${name}`,
    location_id: place.id,
    location_name: place.name,
    status,
    queue_position: status === 'queued' ? 0 : null,
    stalled: false,
    stalled_since_ms: null,
    speed_bps: 0,
    eta_seconds: null,
    connections: 0,
    seeders: null,
    file_count: 1,
    error: null,
    added_at_ms: added,
    started_at_ms: status === 'queued' ? null : added + 1000,
    finished_at_ms: finished ? added + 6 * MINUTE : null,
    ...fields,
    total_bytes: total,
    completed_bytes: Math.round(fields.completed_bytes ?? (status === 'completed' ? total : 0)),
  };
}

const magnet = (hash, name) =>
  `magnet:?xt=urn:btih:${hash}&dn=${encodeURIComponent(name).replaceAll('%20', '+')}`;

function running(name, location, total, done, speed, fields = {}) {
  return download(name, location, 'downloading', {
    total_bytes: total,
    completed_bytes: done,
    speed_bps: Math.round(speed),
    eta_seconds: Math.round((total - done) / speed),
    connections: 5,
    ...fields,
  });
}

const ALBUM = 'Tears of Steel (2012) 4K';
const ALBUM_FILES = [
  ['tears-of-steel-2160p.mkv', 6.2 * GIB, 4.1 * GIB],
  ['tears-of-steel-1080p.mkv', 1.4 * GIB, 1.4 * GIB],
  ['subtitles/tears-of-steel.en.srt', 9_412, 9_412],
  ['subtitles/tears-of-steel.de.srt', 9_903, 0],
].map(([name, total, done], index) => ({
  index: index + 1,
  selected: name !== 'subtitles/tears-of-steel.de.srt',
  path: `${ALBUM}/${name}`,
  total_bytes: Math.round(total),
  completed_bytes: Math.round(done),
}));
const sum = (key) =>
  ALBUM_FILES.reduce((value, file) => value + (file.selected ? file[key] : 0), 0);

const at = (daysAgo, hour, minute) =>
  Date.UTC(2026, 11, 16, hour, minute) - daysAgo * DAY - 6 * MINUTE;

const DOWNLOADS = [
  running(ALBUM, 1, sum('total_bytes'), sum('completed_bytes'), 18.6 * MIB, {
    kind: 'magnet',
    source: magnet('6a9759bffd5c0af65319979fb7832189f4f3c35d', ALBUM),
    connections: 34,
    seeders: 21,
    file_count: ALBUM_FILES.length,
  }),
  running('blender-5.1.0-linux-x64.tar.xz', 0, 412.6 * MIB, 264.9 * MIB, 11.8 * MIB),
  download('debian-13.2.0-amd64-DVD-1.iso', 3, 'downloading', {
    total_bytes: 3.7 * GIB,
    completed_bytes: 0.8 * GIB,
    stalled: true,
    stalled_since_ms: NOW - 2 * MINUTE,
  }),
  download('Cosmos Laundromat, First Cycle', 1, 'preparing', {
    kind: 'magnet',
    source: magnet('c9e15763f722f23e98a29decdfae341b98d53056', 'Cosmos Laundromat'),
    total_bytes: null,
    path: null,
    connections: 5,
  }),
  download('openstreetmap-europe-2026-12.osm.pbf', 4, 'queued', { total_bytes: 31.4 * GIB }),
  download('kiwix-wikipedia-en-maxi-2026-10.zim', 0, 'paused', {
    kind: 'ftp',
    source: 'ftp://mirror.example.net/zim/kiwix-wikipedia-en-maxi-2026-10.zim',
    total_bytes: 102.3 * GIB,
    completed_bytes: 38.9 * GIB,
  }),
  ...[
    ['Krita-5.3.1-x86_64.AppImage', 0, 388.2 * MIB, at(0, 19, 52)],
    ['Nils Frahm - Encores (FLAC).zip', 2, 1.1 * GIB, at(0, 18, 7)],
    ['fedora-workstation-live-43.x86_64.iso', 3, 2.6 * GIB, at(0, 14, 31)],
    ['sintel-2048-surround.mp4', 1, 1.2 * GIB, at(0, 9, 15)],
    ['home-assistant-os-17.0-generic.img.xz', 3, 441.7 * MIB, at(1, 22, 40)],
    ['gutenberg-top-100-epub.zip', 0, 86.3 * MIB, at(1, 20, 3)],
  ].map(([name, location, total, added]) =>
    download(name, location, 'completed', { total_bytes: total, added_at_ms: added }),
  ),
  download('noaa-sst-monthly-2026.nc', 0, 'failed', {
    total_bytes: 742 * MIB,
    completed_bytes: 118 * MIB,
    added_at_ms: at(1, 17, 26),
    error: { code: 'timed_out', message: 'The server timed out.', aria2_code: 2 },
  }),
  ...[
    ['big-buck-bunny-1080p-60fps.mp4', 1, 691.8 * MIB, at(1, 11, 48)],
    ['ardour-8.12-sessions-demo.tar.gz', 2, 214.5 * MIB, at(1, 8, 20)],
  ].map(([name, location, total, added]) =>
    download(name, location, 'completed', { total_bytes: total, added_at_ms: added }),
  ),
];

const probe = (id, name, total, fields = {}) => ({
  id,
  status: 'ready',
  kind: 'http',
  source: `https://downloads.example.org/${name}`,
  host: 'downloads.example.org',
  name,
  total_bytes: Math.round(total),
  file_count: 1,
  files: [],
  peers: null,
  started_at_ms: NOW,
  error: null,
  duplicate_of: null,
  ...fields,
});

const SPRING_FILES = [
  ['spring-2160p.mkv', 2.9 * GIB],
  ['spring-1080p.mkv', 811 * MIB],
  ['spring-soundtrack.flac', 64.2 * MIB],
  ['poster.jpg', 2.1 * MIB],
  ['subtitles.en.srt', 4_180],
].map(([name, total], index) => ({
  index: index + 1,
  path: name,
  total_bytes: Math.round(total),
}));

const PROBES = [
  probe(31, 'godot-4.6-stable-linux.x86_64.zip', 73.4 * MIB),
  probe(
    32,
    'Spring (2019)',
    SPRING_FILES.reduce((value, file) => value + file.total_bytes, 0),
    {
      kind: 'magnet',
      source: magnet('9f2b1c4d8e7a6053b1c2d3e4f5a697887766554f', 'Spring (2019)'),
      host: null,
      file_count: SPRING_FILES.length,
      files: SPRING_FILES,
      peers: 18,
    },
  ),
];
const PROBE_LINKS = PROBES.map((item) => item.source).join('\n');

const FOLDER = {
  path: '/mnt/media',
  parent: '/mnt',
  writable: true,
  entries: ['audiobooks', 'iso', 'movies', 'music', 'photos', 'podcasts', 'series'].map((name) => ({
    name,
    path: `/mnt/media/${name}`,
  })),
  shortcuts: [
    { name: 'Home', path: HOME, kind: 'home' },
    ...LOCATIONS.slice(0, 4).map(({ name, path: dir }) => ({ name, path: dir, kind: 'location' })),
    { name: 'media', path: '/mnt/media', kind: 'volume' },
    { name: 'backup', path: '/mnt/backup', kind: 'volume' },
  ],
};

function snapshot(scenario) {
  const engineDown = scenario === 'engine-unavailable';
  const downloads =
    scenario === 'empty'
      ? []
      : DOWNLOADS.map((item) =>
          engineDown && item.status === 'downloading' ? { ...item, speed_bps: 0 } : item,
        );
  const count = (status) => downloads.filter((item) => item.status === status).length;
  return {
    server: {
      version: JSON.parse(packageJson).version,
      host_name: 'homeserver',
      engine: {
        state: engineDown ? 'unavailable' : 'running',
        version: engineDown ? null : '1.37.0',
      },
      push: { enabled: true, public_key: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFg' },
      home_dir: HOME,
      max_overall_download_limit_bps: scenario === 'empty' ? 0 : 32 * MIB,
      default_download_limit_bps: 0,
      speed_bps: downloads.reduce((total, item) => total + item.speed_bps, 0),
      active_count: count('downloading') + count('preparing'),
      completed_total: count('completed'),
      failed_total: count('failed'),
    },
    downloads,
    locations: LOCATIONS,
    probes: [],
  };
}

function detail(id) {
  const item = DOWNLOADS.find((entry) => entry.id === id);
  if (!item) return null;
  return {
    ...item,
    average_speed_bps: Math.round(16.9 * MIB),
    files: item.file_count > 1 ? ALBUM_FILES : [],
  };
}

/* ---------- Server ---------- */

const packageJson = await readFile(path.join(WEB_DIR, 'package.json'), 'utf8');
let scenario = 'populated';

function apiAnswer(method, pathname) {
  if (method === 'GET' && pathname === '/api/state') return snapshot(scenario);
  if (method === 'GET' && pathname === '/api/locations') return { locations: LOCATIONS };
  if (method === 'GET' && pathname === '/api/fs/list') return FOLDER;
  if (method === 'POST' && pathname === '/api/probes') return { probes: PROBES, rejected: [] };
  const match = /^\/api\/downloads\/(\d+)$/.exec(pathname);
  return method === 'GET' && match ? detail(Number(match[1])) : null;
}

async function serveFile(res, pathname) {
  const asset = path.join(DIST_DIR, path.normalize(decodeURIComponent(pathname)));
  const isAsset = asset.startsWith(DIST_DIR + path.sep) && path.extname(asset) && existsSync(asset);
  const file = isAsset ? asset : path.join(DIST_DIR, 'index.html');
  res.writeHead(200, {
    'Content-Type': CONTENT_TYPES[path.extname(file)] ?? 'application/octet-stream',
    'Content-Security-Policy': CSP,
  });
  res.end(await readFile(file));
}

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    res.write(`event: state\ndata: ${JSON.stringify(snapshot(scenario))}\n\n`);
    return;
  }
  if (pathname.startsWith('/api/')) {
    const body = apiAnswer(req.method, pathname);
    res.writeHead(body ? 200 : 404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body ?? { error: { code: 'not_found', message: 'Not found.' } }));
    return;
  }
  serveFile(res, pathname).catch((error) => {
    res.writeHead(500);
    res.end(String(error));
  });
});

/* ---------- Screens ---------- */

const DESKTOP = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 };
const MOBILE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
};

// Headless Chromium has no push service, so a granted subscription is simulated.
function simulatePushSubscription() {
  const subscription = { endpoint: 'https://push.example.org/1' };
  const registration = {
    addEventListener() {},
    update: async () => {},
    pushManager: { getSubscription: async () => subscription },
  };
  Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
  Object.defineProperty(navigator, 'serviceWorker', {
    value: {
      ready: Promise.resolve(registration),
      register: async () => registration,
      getRegistration: async () => registration,
      addEventListener() {},
      controller: null,
    },
  });
}

async function openPreviews(page) {
  await page.getByRole('textbox').fill(PROBE_LINKS);
  await page.getByRole('button', { name: 'Show preview' }).click();
  await page.locator('.preview-card[data-state="ready"]').nth(1).waitFor();
}

const list = { url: '/', ready: '.download-card' };
const SCREENS = [
  { name: 'downloads-populated.desktop.dark', ...list },
  { name: 'downloads-populated.desktop.light', ...list, theme: 'light' },
  { name: 'downloads-populated.mobile.dark', ...list, device: MOBILE },
  { name: 'downloads-empty.desktop.dark', scenario: 'empty', url: '/', ready: '.empty-state' },
  {
    name: 'downloads-engine-unavailable.desktop.dark',
    ...list,
    scenario: 'engine-unavailable',
    ready: '.connection-banner',
  },
  {
    name: 'add-previews-ready.desktop.dark',
    url: '/?add=1',
    ready: '[role="dialog"]',
    async act(page) {
      await openPreviews(page);
      await page.getByRole('checkbox', { name: /spring-1080p/ }).uncheck();
    },
  },
  {
    name: 'detail-downloading.desktop.dark',
    url: `/downloads/${DOWNLOADS[0].id}`,
    ready: '.file-list__item',
  },
  {
    name: 'folder-browser.desktop.dark',
    url: '/?add=1',
    ready: '[role="dialog"]',
    async act(page) {
      await openPreviews(page);
      await page.getByRole('button', { name: 'Other…' }).click();
      await page.locator('.folder-list__item').first().waitFor();
    },
  },
  { name: 'locations-list.desktop.dark', url: '/locations', ready: '.location-row' },
  {
    name: 'settings-notifications-on.desktop.dark',
    // Frame the controls through Storage, above the build-specific About rows.
    device: { ...DESKTOP, viewport: { width: 1280, height: 616 } },
    url: '/settings',
    ready: '[role="switch"][aria-checked="true"]',
    init: simulatePushSubscription,
  },
];

async function capture(browser, baseURL, screen) {
  scenario = screen.scenario ?? 'populated';
  const context = await browser.newContext({
    ...(screen.device ?? DESKTOP),
    baseURL,
    colorScheme: screen.theme ?? 'dark',
    locale: 'en-GB',
    timezoneId: 'UTC',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  try {
    context.setDefaultTimeout(10_000);
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text());
    });
    await page.clock.setFixedTime(NOW);
    if (screen.init) await page.addInitScript(screen.init);
    await page.goto(screen.url);
    await page.locator(screen.ready).first().waitFor();
    await screen.act?.(page);
    await page.evaluate(async () => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      await document.fonts.ready;
    });
    await page.screenshot({ path: path.join(OUT_DIR, `${screen.name}.png`) });
    if (problems.length > 0) throw new Error(`${screen.name}: ${problems.join('; ')}`);
    process.stdout.write(`docs/design/screens/${screen.name}.png\n`);
  } finally {
    await context.close();
  }
}

if (!existsSync(path.join(DIST_DIR, 'index.html'))) {
  throw new Error('web/dist is missing. Run "npm run build" first.');
}
await mkdir(OUT_DIR, { recursive: true });
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch(playwrightConfig.use.launchOptions);
try {
  const baseURL = `http://127.0.0.1:${server.address().port}`;
  for (const screen of SCREENS) await capture(browser, baseURL, screen);
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
