#!/usr/bin/env node
/**
 * Generates web/src/lib/strings.ts from the microcopy tables in
 * docs/design/design-spec.md §8.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const specPath = path.join(root, 'docs', 'design', 'design-spec.md');
const outPath = path.join(root, 'web', 'src', 'lib', 'strings.ts');

const md = fs.readFileSync(specPath, 'utf8');
const lines = md.split(/\r?\n/);

let inSection8 = false;
let inMapping = false;
const entries = [];
const seen = new Set();

for (const line of lines) {
  if (/^## 8\./.test(line)) {
    inSection8 = true;
    continue;
  }
  if (inSection8 && /^## 9\./.test(line)) {
    break;
  }
  if (!inSection8) continue;

  if (/^### Mapping API codes to strings/.test(line)) {
    inMapping = true;
    continue;
  }
  if (inMapping && /^### /.test(line)) {
    inMapping = false;
  }
  if (inMapping) continue;

  // Match markdown table rows: | `key` | Text | Where |
  const match = line.match(/^\|\s*`([^`]+)`\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|$/);
  if (!match) continue;
  const key = match[1].trim();
  const text = match[2].trim();
  if (seen.has(key)) {
    throw new Error(`Duplicate string key in design-spec.md: ${key}`);
  }
  seen.add(key);
  entries.push([key, text]);
}

if (entries.length < 150) {
  throw new Error(`Expected >= 150 string entries, found ${entries.length}`);
}

const tsLines = [
  '// Generated from docs/design/design-spec.md §8 by scripts/gen-strings.mjs.',
  '// Do not edit by hand; re-run `node scripts/gen-strings.mjs`.',
  '',
  'export const STRINGS = {',
];

for (const [key, text] of entries) {
  tsLines.push(`  ${JSON.stringify(key)}: ${JSON.stringify(text)},`);
}

tsLines.push(
  '} as const;',
  '',
  'export type StringKey = keyof typeof STRINGS;',
  '',
  'export function t(key: StringKey, params?: Record<string, string | number>): string {',
  '  const template: string = STRINGS[key];',
  '  if (!params) return template;',
  '  return template.replace(/\\{([a-zA-Z0-9_]+)\\}/g, (match, name: string) => {',
  '    const value = params[name];',
  '    return value === undefined ? match : String(value);',
  '  });',
  '}',
  '',
);

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, tsLines.join('\n'), 'utf8');
console.log(`Generated ${entries.length} strings -> ${path.relative(root, outPath)}`);
