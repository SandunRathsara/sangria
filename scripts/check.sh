#!/bin/sh
set -eu

ROOT=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
SCOPE="${1:-all}"

check_daemon() {
  echo "==> [check] daemon"
  (
    cd "$ROOT/daemon"
    blood check
    blood lint
    blood test
    blood build -o sangria
  )
}

check_web_budget() {
  # REL-5: first load <= 300 KiB compressed (JS, CSS, HTML and fonts, excluding icons)
  node - "$ROOT/web/dist" <<'EOF'
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const distDir = process.argv[2];
const maxBytes = 300 * 1024;
const includedExts = new Set(['.html', '.js', '.css', '.woff2', '.woff', '.ttf']);

function walk(dir) {
  let results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'icons') continue;
      results = results.concat(walk(full));
    } else if (entry.isFile()) {
      if (entry.name === 'sw.js') continue;
      if (includedExts.has(path.extname(entry.name).toLowerCase())) {
        results.push(full);
      }
    }
  }
  return results;
}

if (!fs.existsSync(distDir)) {
  console.error('web/dist does not exist');
  process.exit(1);
}

let totalGzip = 0;
for (const file of walk(distDir)) {
  const buf = fs.readFileSync(file);
  const gz = zlib.gzipSync(buf, { level: 9 }).length;
  totalGzip += gz;
  console.log(`  budget: ${path.relative(distDir, file)} -> ${gz} B gzip`);
}
console.log(`  budget total: ${totalGzip} / ${maxBytes} B (${(totalGzip / 1024).toFixed(1)} KiB)`);
if (totalGzip > maxBytes) {
  console.error(`FAIL: web bundle exceeds 300 KiB gzip budget (${totalGzip} > ${maxBytes})`);
  process.exit(1);
}
EOF
}

check_web() {
  echo "==> [check] web"
  (
    cd "$ROOT/web"
    npm run check
    npm run lint
    npm test
    npm run build
  )
  check_web_budget
}

check_installer() {
  echo "==> [check] installer"
  found=0
  for f in "$ROOT"/install.sh "$ROOT"/scripts/*.sh; do
    if [ -f "$f" ]; then
      found=1
      echo "  shellcheck $f"
      shellcheck "$f"
    fi
  done
  if [ "$found" -eq 0 ]; then
    echo "  no shell scripts to check"
  fi
  if [ -x "$ROOT/scripts/test-installer.sh" ]; then
    echo "  running scripts/test-installer.sh"
    "$ROOT/scripts/test-installer.sh"
  fi
}

case "$SCOPE" in
  daemon)
    check_daemon
    ;;
  web)
    check_web
    ;;
  installer)
    check_installer
    ;;
  all)
    check_daemon
    check_web
    check_installer
    ;;
  *)
    echo "Usage: $0 [daemon|web|installer|all]" >&2
    exit 2
    ;;
esac

echo "==> [check] $SCOPE OK"
