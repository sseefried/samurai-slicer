#!/usr/bin/env bash
set -euo pipefail

HOST="127.0.0.1"
PORT="4180"
URL=""
OUT_DIR=""
WINDOW_SIZE="1280,720"
BUDGETS="500,1500,3000,5000"
WAIT_TIMEOUT_SECONDS=25

usage() {
  cat <<'EOF'
Usage: scripts/capture-screenshots.sh [options]

Options:
  --host <host>           Server host (default: 127.0.0.1)
  --port <port>           Server port (default: 4180)
  --url <url>             URL to capture (default: http://<host>:<port>/)
  --out <dir>             Output directory
  --budgets <csv>         Comma-separated virtual-time budgets in ms (default: 500,1500,3000,5000)
  --window <WxH>          Screenshot window size, e.g. 1280,720 (default: 1280,720)
  --wait-timeout <secs>   Seconds to wait for server startup (default: 25)
  -h, --help              Show this help

Environment:
  CHROME_BIN              Override Chrome binary path

Examples:
  scripts/capture-screenshots.sh
  scripts/capture-screenshots.sh --port 4173 --budgets 800,2500,5000 --out screenshots/run-1
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --host)
      HOST="$2"
      shift 2
      ;;
    --port)
      PORT="$2"
      shift 2
      ;;
    --url)
      URL="$2"
      shift 2
      ;;
    --out)
      OUT_DIR="$2"
      shift 2
      ;;
    --budgets)
      BUDGETS="$2"
      shift 2
      ;;
    --window)
      WINDOW_SIZE="$2"
      shift 2
      ;;
    --wait-timeout)
      WAIT_TIMEOUT_SECONDS="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage
      exit 1
      ;;
  esac
done

if ! command -v npm >/dev/null 2>&1; then
  echo "Error: npm not found in PATH." >&2
  exit 1
fi

if ! command -v curl >/dev/null 2>&1; then
  echo "Error: curl not found in PATH." >&2
  exit 1
fi

if [[ -z "$URL" ]]; then
  URL="http://${HOST}:${PORT}/"
fi

if [[ -z "$OUT_DIR" ]]; then
  OUT_DIR="screenshots/$(date +%Y%m%d-%H%M%S)"
fi

if [[ -n "${CHROME_BIN:-}" ]]; then
  CHROME="$CHROME_BIN"
elif [[ -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" ]]; then
  CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
elif command -v google-chrome >/dev/null 2>&1; then
  CHROME="$(command -v google-chrome)"
elif command -v chromium >/dev/null 2>&1; then
  CHROME="$(command -v chromium)"
else
  echo "Error: Chrome binary not found. Set CHROME_BIN." >&2
  exit 1
fi

mkdir -p "$OUT_DIR"

SERVER_PID=""
SERVER_LOG="/tmp/samurai-slicer-dev-$$.log"

cleanup() {
  if [[ -n "$SERVER_PID" ]] && kill -0 "$SERVER_PID" >/dev/null 2>&1; then
    kill "$SERVER_PID" >/dev/null 2>&1 || true
    wait "$SERVER_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT

is_server_up() {
  curl -sf "$URL" >/dev/null 2>&1
}

if is_server_up; then
  echo "Using existing server: $URL"
else
  echo "Starting dev server on ${HOST}:${PORT}..."
  npm run dev -- --host "$HOST" --port "$PORT" >"$SERVER_LOG" 2>&1 &
  SERVER_PID=$!

  start_time=$(date +%s)
  while ! is_server_up; do
    if ! kill -0 "$SERVER_PID" >/dev/null 2>&1; then
      echo "Error: dev server exited early. Log: $SERVER_LOG" >&2
      tail -n 60 "$SERVER_LOG" >&2 || true
      exit 1
    fi

    now=$(date +%s)
    if (( now - start_time >= WAIT_TIMEOUT_SECONDS )); then
      echo "Error: server did not become ready after ${WAIT_TIMEOUT_SECONDS}s. Log: $SERVER_LOG" >&2
      tail -n 60 "$SERVER_LOG" >&2 || true
      exit 1
    fi
    sleep 0.2
  done
fi

echo "Capturing screenshots to $OUT_DIR"
IFS=',' read -r -a budget_array <<< "$BUDGETS"
for budget in "${budget_array[@]}"; do
  screenshot_file="${OUT_DIR}/frame-${budget}ms.png"
  "$CHROME" \
    --headless \
    --disable-gpu \
    --hide-scrollbars \
    --window-size="$WINDOW_SIZE" \
    --virtual-time-budget="$budget" \
    --run-all-compositor-stages-before-draw \
    --screenshot="$screenshot_file" \
    "$URL"
  echo "Saved: $screenshot_file"
done

echo "Done."
