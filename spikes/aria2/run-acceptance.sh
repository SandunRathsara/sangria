#!/bin/sh
set -eu

cleanup() {
    rc=$?
    if [ -n "${node_pid:-}" ]; then
        kill "$node_pid" 2>/dev/null || true
        wait "$node_pid" 2>/dev/null || true
    fi
    if [ -n "${spike_pid:-}" ]; then
        pkill -f "aria2c .*--stop-with-process=$spike_pid" 2>/dev/null || true
        kill "$spike_pid" 2>/dev/null || true
        wait "$spike_pid" 2>/dev/null || true
    fi
    if [ -n "${tmp_dir:-}" ] && [ -d "$tmp_dir" ]; then
        rm -rf "$tmp_dir"
    fi
    exit "$rc"
}
trap cleanup EXIT

tmp_dir=$(mktemp -d)
port_file="$tmp_dir/port"
out_file="$tmp_dir/out"
spike_pid=""

cat > "$tmp_dir/server.js" <<'JS'
const http = require("http");
const fs = require("fs");

const data = Buffer.alloc(4096, 0x61);
const server = http.createServer((req, res) => {
  if (req.url === "/sample.bin") {
    res.writeHead(200, { "Content-Length": String(data.length) });
    res.end(data);
    return;
  }
  res.writeHead(404);
  res.end();
});
server.listen(0, "127.0.0.1", () => {
  fs.writeFileSync(process.argv[2], String(server.address().port));
});
JS

node "$tmp_dir/server.js" "$port_file" &
node_pid=$!

i=0
while [ ! -s "$port_file" ]; do
    i=$((i + 1))
    if [ "$i" -gt 100 ]; then
        echo "server did not start" >&2
        exit 1
    fi
    sleep 0.1
done
port=$(cat "$port_file")

./spike-aria2 "http://127.0.0.1:$port/sample.bin" > "$out_file" &
spike_pid=$!
if ! wait "$spike_pid"; then
    cat "$out_file" >&2
    exit 1
fi
cat "$out_file"

grep -q "aria2 version [0-9]" "$out_file"
grep -q "sample.bin" "$out_file"
grep -q "4096" "$out_file"

leftover=$(pgrep -f "aria2c .*--stop-with-process=$spike_pid" || true)
if [ -n "$leftover" ]; then
    echo "aria2c process(es) left behind: $leftover" >&2
    exit 1
fi
spike_pid=""

echo "acceptance passed"
