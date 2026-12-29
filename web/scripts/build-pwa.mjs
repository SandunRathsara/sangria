#!/usr/bin/env node
/**
 * Build the PWA assets for Sangria with zero external dependencies.
 * Generates PNG icons from assets/icon.svg and injects the built precache list
 * plus a deterministic content-hash BUILD_ID into dist/sw.js.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_WEB_ROOT = path.resolve(SCRIPT_DIR, '..');
const DEFAULT_REPO_ROOT = path.resolve(DEFAULT_WEB_ROOT, '..');
const DEFAULT_SVG_PATH = path.join(DEFAULT_REPO_ROOT, 'assets', 'icon.svg');
const SHELL_URLS = ['/', '/index.html', '/theme.js', '/icon.svg', '/manifest.webmanifest'];
const ICON_SPECS = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
];

const S_STROKE_RADIUS = 0.08;
const S_HALF_WIDTH = 0.31;
const S_HALF_HEIGHT = 0.54;
const S_SKELETON = buildSSkeleton();

/** @returns {Array<[number, number]>} */
function buildSSkeleton() {
  /** @type {Array<[number, number]>} */
  const points = [];
  const radius = 0.23;
  const arcSteps = 56;

  // Top lobe: right-upper over the top and down the left to the middle.
  for (let i = 0; i <= arcSteps; i++) {
    const angle = -Math.PI / 6 - (i / arcSteps) * Math.PI;
    points.push([radius * Math.cos(angle), -radius + radius * Math.sin(angle)]);
  }

  // Middle diagonal from the end of the top lobe to the start of the bottom lobe.
  const startX = radius * Math.cos((5 * Math.PI) / 6);
  const startY = -radius + radius * Math.sin((5 * Math.PI) / 6);
  const endX = radius * Math.cos(-Math.PI / 6);
  const endY = radius + radius * Math.sin(-Math.PI / 6);
  const middleSteps = 24;
  for (let i = 1; i < middleSteps; i++) {
    const t = i / middleSteps;
    points.push([startX + (endX - startX) * t, startY + (endY - startY) * t]);
  }

  // Bottom lobe: right-upper around the right, bottom and left.
  for (let i = 0; i <= arcSteps; i++) {
    const angle = -Math.PI / 6 + (i / arcSteps) * ((4 * Math.PI) / 3);
    points.push([radius * Math.cos(angle), radius + radius * Math.sin(angle)]);
  }

  return points;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

/** @param {Buffer} buf */
function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * @param {string} type
 * @param {Buffer} data
 */
function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crc]);
}

/**
 * @param {number} width
 * @param {number} height
 * @param {Buffer} rgba
 */
function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * @param {string} svg
 * @param {string} svgPath
 */
function extractAccentHex(svg, svgPath) {
  if (!/<svg\b/i.test(svg)) {
    throw new Error(`icon SVG is not valid SVG: ${svgPath}`);
  }
  const rect = svg.match(/<rect\b[^>]*\bfill\s*=\s*["'](#[0-9a-fA-F]{6})["']/i);
  const fallback = svg.match(/#[0-9a-fA-F]{6}/);
  const hex = rect ? rect[1] : fallback ? fallback[0] : null;
  if (!hex) {
    throw new Error(`icon SVG has no #rrggbb fill: ${svgPath}`);
  }
  return hex.toLowerCase();
}

/** @param {string} hex @returns {[number, number, number]} */
function hexToRgb(hex) {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

/**
 * @param {{ file: string, size: number, maskable: boolean }} spec
 * @param {string} accentHex
 */
function rasterizeIcon(spec, accentHex) {
  const { size, maskable } = spec;
  const [bgR, bgG, bgB] = hexToRgb(accentHex);
  const pixels = Buffer.alloc(size * size * 4);
  const cornerRadius = maskable ? 0 : (14 / 64) * size;
  const glyphHeight = size * 0.46;
  const scale = glyphHeight / (S_HALF_HEIGHT * 2);
  const strokeSq = S_STROKE_RADIUS * S_STROKE_RADIUS;
  const half = size / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let inside = true;
      if (!maskable) {
        const px = x + 0.5;
        const py = y + 0.5;
        const cx = Math.min(Math.max(px, cornerRadius), size - cornerRadius);
        const cy = Math.min(Math.max(py, cornerRadius), size - cornerRadius);
        const dx = px - cx;
        const dy = py - cy;
        inside = dx * dx + dy * dy <= cornerRadius * cornerRadius;
      }
      if (!inside) continue;
      const offset = (y * size + x) * 4;
      pixels[offset] = bgR;
      pixels[offset + 1] = bgG;
      pixels[offset + 2] = bgB;
      pixels[offset + 3] = 255;
    }
  }

  const x0 = Math.max(0, Math.floor(half - S_HALF_WIDTH * scale));
  const x1 = Math.min(size - 1, Math.ceil(half + S_HALF_WIDTH * scale));
  const y0 = Math.max(0, Math.floor(half - S_HALF_HEIGHT * scale));
  const y1 = Math.min(size - 1, Math.ceil(half + S_HALF_HEIGHT * scale));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const lx = (x + 0.5 - half) / scale;
      const ly = (y + 0.5 - half) / scale;
      let minSq = Infinity;
      for (const [px, py] of S_SKELETON) {
        const dx = lx - px;
        const dy = ly - py;
        const d = dx * dx + dy * dy;
        if (d < minSq) minSq = d;
      }
      if (minSq <= strokeSq) {
        const offset = (y * size + x) * 4;
        pixels[offset] = 255;
        pixels[offset + 1] = 255;
        pixels[offset + 2] = 255;
        pixels[offset + 3] = 255;
      }
    }
  }

  return encodePng(size, size, pixels);
}

/**
 * @param {string} dir
 * @param {Map<string, Buffer>} pngByFile
 */
function writeIcons(dir, pngByFile) {
  fs.mkdirSync(dir, { recursive: true });
  for (const [file, png] of pngByFile) {
    fs.writeFileSync(path.join(dir, file), png);
  }
}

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
 * @param {{ webRoot?: string, distDir?: string, svgPath?: string, writePublic?: boolean }} [options]
 */
export function buildPwa(options = {}) {
  const webRoot = options.webRoot ?? DEFAULT_WEB_ROOT;
  const distDir = options.distDir ?? path.join(webRoot, 'dist');
  const svgPath = options.svgPath ?? DEFAULT_SVG_PATH;
  const writePublic = options.writePublic === true;

  if (!fs.existsSync(svgPath)) {
    throw new Error(`icon SVG not found: ${svgPath}`);
  }
  const svg = fs.readFileSync(svgPath, 'utf8');
  const accentHex = extractAccentHex(svg, svgPath);

  fs.mkdirSync(distDir, { recursive: true });
  const iconsDir = path.join(distDir, 'icons');
  /** @type {Map<string, Buffer>} */
  const pngByFile = new Map();
  for (const spec of ICON_SPECS) {
    pngByFile.set(spec.file, rasterizeIcon(spec, accentHex));
  }
  writeIcons(iconsDir, pngByFile);

  let publicIconsDir = null;
  if (writePublic) {
    publicIconsDir = path.join(webRoot, 'public', 'icons');
    writeIcons(publicIconsDir, pngByFile);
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
    publicIconsDir,
    buildId,
    precacheUrls,
    icons: ICON_SPECS.map((spec) => spec.file),
  };
}

/** @param {string} distDir */
function validateBuild(distDir) {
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
    const result = buildPwa({ writePublic: args.has('--public') });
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
