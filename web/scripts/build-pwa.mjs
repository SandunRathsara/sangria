#!/usr/bin/env node
/**
 * Build the PWA assets for Sangria with zero external dependencies.
 * Copies the PNG icons from assets/icons/ (see scripts/render-icons.sh) and
 * injects the built precache list plus a deterministic content-hash BUILD_ID into dist/sw.js.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_WEB_ROOT = path.resolve(SCRIPT_DIR, '..');
const DEFAULT_REPO_ROOT = path.resolve(DEFAULT_WEB_ROOT, '..');
const DEFAULT_ICONS_DIR = path.join(DEFAULT_REPO_ROOT, 'assets', 'icons');
const SHELL_URLS = ['/', '/index.html', '/theme.js', '/icon.svg', '/manifest.webmanifest'];
const ICON_SPECS = [
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'icon-maskable-512.png', size: 512 },
];

// SIL OFL 1.1, condition 2: every copy of a font carries its licence text.
const FONT_LICENSES = [
  { font: /^inter-.*\.woff2$/, file: 'licenses/LICENSE-Inter.txt' },
  { font: /^jetbrains-mono-.*\.woff2$/, file: 'licenses/LICENSE-JetBrains-Mono.txt' },
];

/**
 * @param {string} dir
 * @param {string} base
 * @param {string[]} out
 * @returns {string[]}
 */
function walkFiles(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, base, out);
    } else if (entry.isFile()) {
      out.push(path.relative(base, full).split(path.sep).join('/'));
    }
  }
  return out.sort();
}

/** @param {string} webRoot */
function resolveSwTemplate(webRoot) {
  const candidates = [
    path.join(webRoot, 'public', 'sw.js'),
    path.join(DEFAULT_WEB_ROOT, 'public', 'sw.js'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('service worker template not found (expected public/sw.js)');
}

/** @param {string[]} urls */
function formatPrecacheList(urls) {
  const lines = urls.map((url) => `  '${url.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}',`);
  return `[\n${lines.join('\n')}\n]`;
}

/**
 * @param {string} distDir
 * @returns {{ width: number, height: number }}
 */
function readPngSize(distDir) {
  const buf = fs.readFileSync(distDir);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(signature)) {
    throw new Error('invalid PNG signature');
  }
  if (buf.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('PNG is missing IHDR');
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/**
 * Run the PWA build: icons in dist/icons, precache list and BUILD_ID in dist/sw.js.
 * @param {{ webRoot?: string, distDir?: string }} [options]
 */
export function buildPwa(options = {}) {
  const webRoot = options.webRoot ?? DEFAULT_WEB_ROOT;
  const distDir = options.distDir ?? path.join(webRoot, 'dist');

  const iconsDir = path.join(distDir, 'icons');
  fs.mkdirSync(iconsDir, { recursive: true });
  for (const { file } of ICON_SPECS) {
    fs.copyFileSync(path.join(DEFAULT_ICONS_DIR, file), path.join(iconsDir, file));
  }

  const relativeFiles = walkFiles(distDir);
  const precacheUrls = [...SHELL_URLS];
  for (const rel of relativeFiles) {
    if (rel === 'sw.js') continue;
    if (rel.startsWith('assets/') || rel.startsWith('icons/')) {
      const url = '/' + rel;
      if (!precacheUrls.includes(url)) precacheUrls.push(url);
    }
  }

  const hash = crypto.createHash('sha256');
  for (const rel of relativeFiles) {
    if (rel === 'sw.js') continue;
    hash.update(rel);
    hash.update('\0');
    hash.update(fs.readFileSync(path.join(distDir, rel)));
    hash.update('\0');
  }
  const buildId = hash.digest('hex').slice(0, 12);

  const templatePath = resolveSwTemplate(webRoot);
  let swSource = fs.readFileSync(templatePath, 'utf8');
  const buildPattern = /const BUILD_ID = '[^']*';/;
  const precachePattern = /const PRECACHE_URLS = \[[\s\S]*?\];/;
  if (!buildPattern.test(swSource)) {
    throw new Error('sw.js template is missing the BUILD_ID placeholder');
  }
  if (!precachePattern.test(swSource)) {
    throw new Error('sw.js template is missing the PRECACHE_URLS placeholder');
  }
  swSource = swSource.replace(buildPattern, `const BUILD_ID = '${buildId}';`);
  swSource = swSource.replace(
    precachePattern,
    `const PRECACHE_URLS = ${formatPrecacheList(precacheUrls)};`,
  );
  fs.writeFileSync(path.join(distDir, 'sw.js'), swSource);

  return {
    distDir,
    iconsDir,
    buildId,
    precacheUrls,
    icons: ICON_SPECS.map((spec) => spec.file),
  };
}

/**
 * Fail if a shipped font has no licence text beside it, or is not known here.
 * @param {string} distDir
 */
export function validateFontLicenses(distDir) {
  const fonts = walkFiles(path.join(distDir, 'assets')).filter((file) => file.endsWith('.woff2'));
  for (const font of fonts) {
    const entry = FONT_LICENSES.find((candidate) => candidate.font.test(font));
    if (!entry) throw new Error(`no licence is registered for the font ${font}`);
    const licensePath = path.join(distDir, entry.file);
    const text = fs.existsSync(licensePath) ? fs.readFileSync(licensePath, 'utf8') : '';
    if (!/^Copyright /m.test(text) || !text.includes('SIL OPEN FONT LICENSE Version 1.1')) {
      throw new Error(`missing or incomplete font licence: dist/${entry.file}`);
    }
  }
}

/** @param {string} distDir */
function validateBuild(distDir) {
  validateFontLicenses(distDir);
  for (const spec of ICON_SPECS) {
    const iconPath = path.join(distDir, 'icons', spec.file);
    if (!fs.existsSync(iconPath)) {
      throw new Error(`missing generated icon: ${spec.file}`);
    }
    const { width, height } = readPngSize(iconPath);
    if (width !== spec.size || height !== spec.size) {
      throw new Error(`${spec.file} is ${width}x${height}, expected ${spec.size}x${spec.size}`);
    }
  }
  const swPath = path.join(distDir, 'sw.js');
  if (!fs.existsSync(swPath)) {
    throw new Error('missing generated dist/sw.js');
  }
  const swSource = fs.readFileSync(swPath, 'utf8');
  if (swSource.includes('__SANGRIA_BUILD_ID__')) {
    throw new Error('dist/sw.js still contains the BUILD_ID placeholder');
  }
  if (!/const BUILD_ID = '[0-9a-f]{12}';/.test(swSource)) {
    throw new Error('dist/sw.js BUILD_ID is not a 12-char hex hash');
  }
  for (const url of ['/', '/index.html', '/theme.js', '/icon.svg', '/manifest.webmanifest']) {
    if (!swSource.includes(`'${url}'`)) {
      throw new Error(`dist/sw.js precache list is missing ${url}`);
    }
  }
  for (const spec of ICON_SPECS) {
    if (!swSource.includes(`'/icons/${spec.file}'`)) {
      throw new Error(`dist/sw.js precache list is missing /icons/${spec.file}`);
    }
  }
}

const isMain =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const args = new Set(process.argv.slice(2));
  try {
    const result = buildPwa();
    if (args.has('--check')) {
      validateBuild(result.distDir);
    }
    const verified = args.has('--check') ? ' (verified)' : '';
    console.log(
      `build-pwa: ${result.icons.length} icons, BUILD_ID=${result.buildId}, ` +
        `${result.precacheUrls.length} precache URLs${verified}`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`build-pwa: ${message}`);
    process.exitCode = 1;
  }
}
