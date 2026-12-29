#!/bin/sh
# Spike T-05: verify the magnet probe and directory-change flow of
# docs/api-contract.md §9.5 against real aria2c.
set -eu

DEFAULT_MAGNET='magnet:?xt=urn:btih:43519d14444904f6015e1a0d92018068fb0a49fa&dn=ubuntu-24.04.5.1-desktop-amd64.iso&tr=https%3A%2F%2Ftorrent.ubuntu.com%2Fannounce&tr=https%3A%2F%2Fipv6.torrent.ubuntu.com%2Fannounce'
MAGNET=${1:-$DEFAULT_MAGNET}

DIR_A=''
DIR_B=''
LOG=''
ARIA2_PID=''
PORT=''
SECRET=''
ID=1
RESP=''

cleanup() {
  if [ -n "$ARIA2_PID" ] && kill -0 "$ARIA2_PID" 2>/dev/null; then
    kill "$ARIA2_PID" 2>/dev/null || true
    wait "$ARIA2_PID" 2>/dev/null || true
  fi
  if [ -n "$DIR_A" ]; then rm -rf "$DIR_A"; fi
  if [ -n "$DIR_B" ]; then rm -rf "$DIR_B"; fi
  if [ -n "$LOG" ]; then rm -f "$LOG"; fi
}
trap cleanup EXIT

DIR_A=$(mktemp -d)
DIR_B=$(mktemp -d)
LOG=$(mktemp)

# Pick a free loopback port and a random RPC secret, as §9.1 specifies.
PORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1]); s.close()')
SECRET=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')

log() {
  printf '%s\n' "$*"
}

print_req() {
  printf 'REQ %s\n' "$(printf '%s' "$1" | sed "s/$SECRET/REDACTED/g")"
}

# rpc METHOD 'extra-params-after-token' (may be empty)
rpc() {
  rpc_method=$1
  rpc_params=$2
  if [ -n "$rpc_params" ]; then
    rpc_body=$(printf '{"jsonrpc":"2.0","id":"%s","method":"%s","params":["token:%s",%s]}' \
      "$ID" "$rpc_method" "$SECRET" "$rpc_params")
  else
    rpc_body=$(printf '{"jsonrpc":"2.0","id":"%s","method":"%s","params":["token:%s"]}' \
      "$ID" "$rpc_method" "$SECRET")
  fi
  print_req "$rpc_body"
  RESP=$(curl -sS --max-time 10 -H 'Content-Type: application/json' \
    -d "$rpc_body" "http://127.0.0.1:$PORT/jsonrpc")
  printf 'RESP %s\n' "$RESP"
  ID=$((ID + 1))
}

log "=== T-05 magnet flow probe ==="
log "aria2c: $(aria2c --version | head -n 1)"
log "magnet: $MAGNET"
log "dir_a=$DIR_A"
log "dir_b=$DIR_B"
log "rpc_port=$PORT"

# Start with follow-torrent=false exactly as docs/api-contract.md §9.1 specifies.
aria2c \
  --enable-rpc=true \
  --rpc-listen-all=false \
  --rpc-listen-port="$PORT" \
  --rpc-secret="$SECRET" \
  --dir="$DIR_A" \
  --enable-dht=true \
  --file-allocation=none \
  --seed-time=0 \
  --bt-stop-timeout=60 \
  --follow-torrent=false \
  --console-log-level=warn \
  --summary-interval=0 \
  >"$LOG" 2>&1 &
ARIA2_PID=$!

up=0
while [ $up -lt 50 ]; do
  if curl -sS --max-time 2 -H 'Content-Type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":\"ready\",\"method\":\"aria2.getVersion\",\"params\":[\"token:$SECRET\"]}" \
    "http://127.0.0.1:$PORT/jsonrpc" >/dev/null 2>&1; then
    up=1
    break
  fi
  if ! kill -0 "$ARIA2_PID" 2>/dev/null; then
    log "aria2c exited before RPC became ready"
    exit 1
  fi
  sleep 0.2
done
if [ $up -ne 1 ]; then
  log "aria2c RPC did not become ready"
  exit 1
fi

log ""
log "=== aria2.getVersion ==="
rpc aria2.getVersion ""

# Step a: add the magnet as a paused-metadata metadata job M.
log ""
log "=== a. aria2.addUri (magnet, pause-metadata=true) ==="
rpc aria2.addUri "[\"$MAGNET\"],{\"pause-metadata\":\"true\",\"dir\":\"$DIR_A\"}"
M=$(printf '%s' "$RESP" | jq -r '.result // empty')
if [ -z "$M" ]; then
  log "FAIL: aria2.addUri did not return a GID"
  exit 1
fi
log "M=$M"

# Step b: poll M while active. Log one active response with connections, and
# the completion response.
log ""
log "=== b. aria2.tellStatus(M) while active ==="
tick=0
logged_active=0
complete_resp=''
last_status=''
while [ $tick -lt 120 ]; do
  poll_body=$(printf '{"jsonrpc":"2.0","id":"poll","method":"aria2.tellStatus","params":["token:%s","%s",["gid","status","bittorrent","connections","files","followedBy","dir"]]}' \
    "$SECRET" "$M")
  RESP=$(curl -sS --max-time 10 -H 'Content-Type: application/json' \
    -d "$poll_body" "http://127.0.0.1:$PORT/jsonrpc")
  st=$(printf '%s' "$RESP" | jq -r '.result.status // .error.message // empty')
  conns=$(printf '%s' "$RESP" | jq -r '.result.connections // empty')
  if [ "$st" != "$last_status" ]; then
    log "poll t=$(printf '%s' "$tick" | awk '{printf "%.1f", $1/2}')s status=$st connections=${conns:-?}"
    last_status=$st
  fi
  if [ "$st" = active ] && [ "$logged_active" -eq 0 ] && [ -n "$conns" ] && [ "$conns" != 0 ]; then
    print_req "$poll_body"
    printf 'RESP %s\n' "$RESP"
    logged_active=1
  fi
  if [ "$st" = complete ]; then
    complete_resp=$RESP
    break
  fi
  if [ "$st" = error ]; then
    print_req "$poll_body"
    printf 'RESP %s\n' "$RESP"
    log "FAIL: metadata job M ended in error"
    exit 1
  fi
  sleep 0.5
  tick=$((tick + 1))
done
if [ -z "$complete_resp" ]; then
  log "FAIL: metadata job M did not complete within 60s"
  exit 1
fi
print_req "$poll_body"
printf 'RESP %s\n' "$complete_resp"
if [ "$logged_active" -eq 0 ]; then
  log "NOTE: no active poll had connections>0; only completion response captured"
fi

# Step c: followedBy[0] is the real job R.
log ""
log "=== c. followedBy from M completion ==="
R=$(printf '%s' "$complete_resp" | jq -r '.result.followedBy[0] // empty')
log "followedBy=$(printf '%s' "$complete_resp" | jq -c '.result.followedBy // empty')"
if [ -z "$R" ]; then
  log "FAIL: follow-torrent=false prevented followedBy; no real job R"
  exit 1
fi
log "R=$R"
log "VERDICT follow-torrent=false: magnet metadata still followed -> R=$R"

# Step d: inspect R while paused and confirm dir_a has no payload files.
log ""
log "=== d. aria2.tellStatus(R) and aria2.getFiles(R) while paused ==="
rpc aria2.tellStatus "\"$R\",[\"gid\",\"status\",\"bittorrent\",\"totalLength\",\"dir\",\"followedBy\",\"following\"]"
status_R=$(printf '%s' "$RESP" | jq -r '.result.status // empty')
info_name=$(printf '%s' "$RESP" | jq -r '.result.bittorrent.info.name // empty')
total_len=$(printf '%s' "$RESP" | jq -r '.result.totalLength // empty')
log "R.status=$status_R info.name=$info_name totalLength=$total_len"
rpc aria2.getFiles "\"$R\""
file_count=$(printf '%s' "$RESP" | jq -r '.result | length')
log "getFiles count=$file_count"
log "dir_a listing before start:"
ls -la "$DIR_A"
dir_a_before=$(find "$DIR_A" -mindepth 1 | wc -l | tr -d ' ')
log "dir_a entries before start: $dir_a_before"

# Step e: try changeOption(dir) on the paused R.
log ""
log "=== e. aria2.changeOption(R, {dir: dir_b}) while paused ==="
rpc aria2.changeOption "\"$R\",{\"dir\":\"$DIR_B\"}"
change_result=$(printf '%s' "$RESP" | jq -r '.result // .error.message // empty')
log "changeOption result=$change_result"

# Step f: inspect R after changeOption, unpause, wait ~3s, inspect again.
log ""
log "=== f. tellStatus/getFiles after changeOption ==="
rpc aria2.tellStatus "\"$R\",[\"gid\",\"status\",\"dir\"]"
rpc aria2.getFiles "\"$R\""
after_change_paths=$(printf '%s' "$RESP" | jq -r '[.result[].path] | join(",")')
moved_after_change=$(printf '%s' "$RESP" | jq -r --arg d "$DIR_B" \
  '([.result[].path | startswith($d + "/")] | length > 0) and ([.result[].path | startswith($d + "/")] | all)')
log "files paths after changeOption: $after_change_paths"
log "all files under dir_b after changeOption: $moved_after_change"

log ""
log "=== f2. aria2.unpause(R), wait 3s ==="
rpc aria2.unpause "\"$R\""
sleep 3
rpc aria2.tellStatus "\"$R\",[\"gid\",\"status\",\"dir\",\"completedLength\",\"totalLength\",\"files\"]"
rpc aria2.getFiles "\"$R\""
after_unpause_paths=$(printf '%s' "$RESP" | jq -r '[.result[].path] | join(",")')
moved_after_unpause=$(printf '%s' "$RESP" | jq -r --arg d "$DIR_B" \
  '([.result[].path | startswith($d + "/")] | length > 0) and ([.result[].path | startswith($d + "/")] | all)')
log "files paths after unpause: $after_unpause_paths"
log "all files under dir_b after unpause: $moved_after_unpause"
log "dir_a listing after unpause:"
ls -la "$DIR_A"
log "dir_b listing after unpause:"
ls -la "$DIR_B"
dir_a_after=$(find "$DIR_A" -mindepth 1 | wc -l | tr -d ' ')
dir_b_after=$(find "$DIR_B" -mindepth 1 | wc -l | tr -d ' ')
log "entries dir_a=$dir_a_after dir_b=$dir_b_after"

change_ok=0
if [ "$change_result" = OK ] && [ "$moved_after_change" = true ] && [ "$moved_after_unpause" = true ]; then
  change_ok=1
  log "VERDICT changeOption(dir): moved files to dir_b; Fallback B not needed"
else
  log "VERDICT changeOption(dir): NOT effective (result=$change_result," \
    "paths_under_dir_b=$moved_after_unpause, dir_a_entries=$dir_a_after," \
    "dir_b_entries=$dir_b_after); using Fallback B"
fi

# Step g: Fallback B when changeOption did not move the paused torrent.
if [ "$change_ok" -eq 0 ]; then
  log ""
  log "=== g. Fallback B: forceRemove(R) + removeDownloadResult(R) + addUri(dir_b) ==="
  rpc aria2.forceRemove "\"$R\""
  sleep 0.5
  rpc aria2.removeDownloadResult "\"$R\""

  # Clear dir_a so the fallback disk check is clean; the stale artifacts above
  # belonged to the failed changeOption attempt.
  rm -rf "$DIR_A"
  mkdir -p "$DIR_A"
  log "cleared dir_a for clean fallback check"

  rpc aria2.addUri "[\"$MAGNET\"],{\"dir\":\"$DIR_B\"}"
  M2=$(printf '%s' "$RESP" | jq -r '.result // empty')
  if [ -z "$M2" ]; then
    log "FAIL: Fallback B addUri did not return a GID"
    exit 1
  fi
  log "M2=$M2"

  fb_tick=0
  fb_complete=''
  last_fb_status=''
  while [ $fb_tick -lt 120 ]; do
    fb_body=$(printf '{"jsonrpc":"2.0","id":"fb","method":"aria2.tellStatus","params":["token:%s","%s",["gid","status","connections","followedBy","dir"]]}' \
      "$SECRET" "$M2")
    RESP=$(curl -sS --max-time 10 -H 'Content-Type: application/json' \
      -d "$fb_body" "http://127.0.0.1:$PORT/jsonrpc")
    fb_st=$(printf '%s' "$RESP" | jq -r '.result.status // .error.message // empty')
    if [ "$fb_st" != "$last_fb_status" ]; then
      log "fallback poll M2 t=$(printf '%s' "$fb_tick" | awk '{printf "%.1f", $1/2}')s status=$fb_st"
      last_fb_status=$fb_st
    fi
    if [ "$fb_st" = complete ]; then
      fb_complete=$RESP
      break
    fi
    if [ "$fb_st" = error ]; then
      print_req "$fb_body"
      printf 'RESP %s\n' "$RESP"
      log "FAIL: Fallback B metadata job M2 ended in error"
      exit 1
    fi
    sleep 0.5
    fb_tick=$((fb_tick + 1))
  done
  if [ -z "$fb_complete" ]; then
    log "FAIL: Fallback B metadata job M2 did not complete within 60s"
    exit 1
  fi
  print_req "$fb_body"
  printf 'RESP %s\n' "$fb_complete"
  R2=$(printf '%s' "$fb_complete" | jq -r '.result.followedBy[0] // empty')
  if [ -z "$R2" ]; then
    log "FAIL: Fallback B M2 had no followedBy[0]"
    exit 1
  fi
  log "R2=$R2"

  sleep 3
  rpc aria2.tellStatus "\"$R2\",[\"gid\",\"status\",\"dir\",\"completedLength\",\"totalLength\",\"files\"]"
  rpc aria2.getFiles "\"$R2\""
  fb_paths=$(printf '%s' "$RESP" | jq -r '[.result[].path] | join(",")')
  fb_moved=$(printf '%s' "$RESP" | jq -r --arg d "$DIR_B" \
    '([.result[].path | startswith($d + "/")] | length > 0) and ([.result[].path | startswith($d + "/")] | all)')
  log "fallback files paths: $fb_paths"
  log "all fallback files under dir_b: $fb_moved"
  log "dir_a listing after fallback:"
  ls -la "$DIR_A"
  log "dir_b listing after fallback:"
  ls -la "$DIR_B"
  fb_dir_a_count=$(find "$DIR_A" -mindepth 1 | wc -l | tr -d ' ')
  fb_dir_b_count=$(find "$DIR_B" -mindepth 1 | wc -l | tr -d ' ')
  log "entries dir_a=$fb_dir_a_count dir_b=$fb_dir_b_count"
  if [ "$fb_moved" = true ] && [ "$fb_dir_b_count" -gt 0 ] && [ "$fb_dir_a_count" -eq 0 ]; then
    log "VERDICT Fallback B: OK; data written under dir_b and dir_a stays empty"
  else
    log "FAIL: Fallback B did not write to dir_b only"
    exit 1
  fi

  rpc aria2.forceRemove "\"$R2\""
  sleep 0.5
  rpc aria2.removeDownloadResult "\"$R2\""
  rpc aria2.removeDownloadResult "\"$M2\""
fi

# Step h: cleanly stop and verify no aria2c process remains.
log ""
log "=== h. cleanup and shutdown ==="
rpc aria2.removeDownloadResult "\"$M\""
rpc aria2.shutdown ""
stop_tick=0
while kill -0 "$ARIA2_PID" 2>/dev/null && [ $stop_tick -lt 25 ]; do
  sleep 0.2
  stop_tick=$((stop_tick + 1))
done
if kill -0 "$ARIA2_PID" 2>/dev/null; then
  log "FAIL: aria2c pid $ARIA2_PID still running after shutdown"
  exit 1
fi
wait "$ARIA2_PID" 2>/dev/null || true
ARIA2_PID=''
log "aria2c stopped; no aria2c process remains"
log ""
log "=== DONE ==="
