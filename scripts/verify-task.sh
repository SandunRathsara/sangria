#!/bin/sh
set -eu

# Verify a worker task per docs/implementation-plan.md §9.5.
# Usage:
#   scripts/verify-task.sh <task-id> --branch <branch> --owned "<patterns>" \
#     [--scope daemon|web|installer|all|none] [--accept "<cmd>"] [--worktree <path>]

ROOT=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)

usage() {
  cat >&2 <<'EOF'
Usage: scripts/verify-task.sh <task-id> --branch <branch> --owned "<files>" \
         [--scope daemon|web|installer|all|none] [--accept "<cmd>"] [--worktree <dir>]
EOF
  exit 2
}

if [ $# -lt 1 ]; then
  usage
fi

TASK_ID="$1"
shift

BRANCH=""
OWNED=""
SCOPE="none"
ACCEPT_CMD=""
WORKTREE=""

while [ $# -gt 0 ]; do
  case "$1" in
    --branch)
      BRANCH="${2:-}"; shift 2 ;;
    --owned)
      OWNED="${2:-}"; shift 2 ;;
    --scope)
      SCOPE="${2:-none}"; shift 2 ;;
    --accept)
      ACCEPT_CMD="${2:-}"; shift 2 ;;
    --worktree)
      WORKTREE="${2:-}"; shift 2 ;;
    *)
      echo "Unknown option: $1" >&2
      usage ;;
  esac
done

[ -n "$BRANCH" ] || { echo "FAIL: --branch is required" >&2; exit 1; }
[ -n "$OWNED" ] || { echo "FAIL: --owned is required" >&2; exit 1; }

echo "=== verify-task $TASK_ID ==="

# 1. Check branch exists
if ! HEAD_SHA=$(git -C "$ROOT" rev-parse --verify "$BRANCH" 2>/dev/null); then
  echo "FAIL: branch '$BRANCH' does not exist" >&2
  exit 1
fi
echo "OK: branch $BRANCH -> $HEAD_SHA"

# Locate worktree if not supplied
if [ -z "$WORKTREE" ]; then
  WORKTREE=$(git -C "$ROOT" worktree list --porcelain | awk -v br="refs/heads/$BRANCH" '
    /^worktree / { wt = substr($0, 10) }
    /^branch /   { if (substr($0, 8) == br) { print wt; exit } }
  ')
fi
if [ -n "$WORKTREE" ]; then
  echo "OK: worktree $WORKTREE"
else
  echo "INFO: no active worktree found for $BRANCH; inspecting git refs directly"
fi

# 2. Check reports/<id>.md exists and has all required headings
REPORT_REL="reports/${TASK_ID}.md"
REPORT_CONTENT=""
if [ -n "$WORKTREE" ] && [ -f "$WORKTREE/$REPORT_REL" ]; then
  REPORT_CONTENT=$(cat "$WORKTREE/$REPORT_REL")
  echo "OK: found $REPORT_REL in worktree"
elif git -C "$ROOT" cat-file -e "${BRANCH}:${REPORT_REL}" 2>/dev/null; then
  REPORT_CONTENT=$(git -C "$ROOT" show "${BRANCH}:${REPORT_REL}")
  echo "OK: found $REPORT_REL on branch"
else
  echo "FAIL: missing $REPORT_REL" >&2
  exit 1
fi

for heading in \
  "STATUS" \
  "COMMIT" \
  "FILES CHANGED" \
  "ACCEPTANCE OUTPUT" \
  "DEVIATIONS FROM THE BRIEF" \
  "QUESTIONS" \
  "NOTES ADDED TO blood-notes.md"
do
  if ! printf '%s\n' "$REPORT_CONTENT" | grep -Fq "$heading"; then
    echo "FAIL: $REPORT_REL missing required heading: $heading" >&2
    exit 1
  fi
done
echo "OK: all required report headings present"

# 3. Check reported commit matches branch head (or HEAD~1 if HEAD only added the report)
REPORTED_SHA=$(printf '%s\n' "$REPORT_CONTENT" | awk '
  /COMMIT/ {
    in_c = 1
    if (match($0, /[0-9a-f]{7,40}/)) {
      print substr($0, RSTART, RLENGTH)
      exit
    }
    next
  }
  in_c && /[0-9a-f]{7,40}/ {
    if (match($0, /[0-9a-f]{7,40}/)) {
      print substr($0, RSTART, RLENGTH)
      exit
    }
  }
  in_c && /^#/ { exit }
')

if [ -z "$REPORTED_SHA" ]; then
  echo "FAIL: could not extract commit hash from $REPORT_REL" >&2
  exit 1
fi

MATCH_OK=0
case "$HEAD_SHA" in
  "$REPORTED_SHA"*) MATCH_OK=1 ;;
esac

if [ "$MATCH_OK" -eq 0 ]; then
  PARENT_SHA=$(git -C "$ROOT" rev-parse --verify "${BRANCH}~1" 2>/dev/null || true)
  TOP_FILES=$(git -C "$ROOT" diff-tree --no-commit-id --name-only -r "$HEAD_SHA" 2>/dev/null || true)
  if [ "$TOP_FILES" = "$REPORT_REL" ] && [ -n "$PARENT_SHA" ]; then
    case "$PARENT_SHA" in
      "$REPORTED_SHA"*) MATCH_OK=1 ;;
    esac
  fi
fi

if [ "$MATCH_OK" -eq 0 ]; then
  echo "FAIL: reported commit '$REPORTED_SHA' does not match branch head '$HEAD_SHA'" >&2
  exit 1
fi
echo "OK: reported commit $REPORTED_SHA matches branch head $HEAD_SHA"

# 4. Check only owned files (+ reports/<id>.md, docs/blood-notes.md) changed
CHANGED_FILES=$(git -C "$ROOT" diff --name-only "main...$BRANCH")
if [ -z "$CHANGED_FILES" ]; then
  echo "FAIL: branch '$BRANCH' has no diff against main" >&2
  exit 1
fi

DISALLOWED=""
for f in $CHANGED_FILES; do
  allowed=0
  if [ "$f" = "$REPORT_REL" ] || [ "$f" = "docs/blood-notes.md" ]; then
    allowed=1
  else
    for pat in $(printf '%s' "$OWNED" | tr ',' ' '); do
      # shellcheck disable=SC2254
      case "$f" in
        $pat) allowed=1; break ;;
      esac
    done
  fi
  if [ "$allowed" -eq 0 ]; then
    DISALLOWED="$DISALLOWED $f"
  fi
done

if [ -n "$DISALLOWED" ]; then
  echo "FAIL: files changed outside owned set:$DISALLOWED" >&2
  exit 1
fi
echo "OK: all changed files are within owned set:"
printf '%s\n' "$CHANGED_FILES" | sed 's/^/  - /'

# Check blood-notes.md is append-only if touched
if printf '%s\n' "$CHANGED_FILES" | grep -Fxq "docs/blood-notes.md"; then
  REMOVED_LINES=$(git -C "$ROOT" diff "main...$BRANCH" -- docs/blood-notes.md | grep -E '^-[^-]' || true)
  if [ -n "$REMOVED_LINES" ]; then
    echo "FAIL: docs/blood-notes.md was modified non-append-only (lines removed)" >&2
    exit 1
  fi
  echo "OK: docs/blood-notes.md edit is append-only"
fi

# 5. Run acceptance command and check.sh in worktree
RUN_DIR="${WORKTREE:-$ROOT}"
ACCEPT_RC=0
CHECK_RC=0

if [ -n "$ACCEPT_CMD" ]; then
  echo "=== running acceptance command in $RUN_DIR ==="
  set +e
  (
    cd "$RUN_DIR"
    sh -c "$ACCEPT_CMD"
  )
  ACCEPT_RC=$?
  set -e
  echo "ACCEPT_EXIT_CODE=$ACCEPT_RC"
fi

if [ "$SCOPE" != "none" ]; then
  echo "=== running scripts/check.sh $SCOPE in $RUN_DIR ==="
  set +e
  (
    cd "$RUN_DIR"
    "$RUN_DIR/scripts/check.sh" "$SCOPE"
  )
  CHECK_RC=$?
  set -e
  echo "CHECK_EXIT_CODE=$CHECK_RC"
fi

if [ "$ACCEPT_RC" -ne 0 ] || [ "$CHECK_RC" -ne 0 ]; then
  echo "FAIL: verification failed (accept=$ACCEPT_RC, check=$CHECK_RC)" >&2
  exit 1
fi

echo "=== PASS: verify-task $TASK_ID ==="
