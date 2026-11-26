#!/bin/bash
set -e

ROOT_DIR="$HOME/repoguard-enterprise"
export PATH="/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:$HOME/.local/bin:$PATH"

cleanup() {
  echo ""
  echo "🛑 סוגר את שירותי RepoGuard..."
  if [ -n "${BACKEND_PID:-}" ] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill "$BACKEND_PID" 2>/dev/null || true
  fi
  if [ -n "${FRONTEND_PID:-}" ] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    kill "$FRONTEND_PID" 2>/dev/null || true
  fi
  exit 0
}

trap cleanup INT TERM EXIT

echo "🚀 מפעיל Backend (FastAPI על פורט 8000)..."
(
  cd "$ROOT_DIR/backend"
  if [ -f "$ROOT_DIR/.venv/bin/uvicorn" ]; then
    "$ROOT_DIR/.venv/bin/uvicorn" app.main:app --host 127.0.0.1 --port 8000
  else
    uvicorn app.main:app --host 127.0.0.1 --port 8000
  fi
) &
BACKEND_PID=$!

echo "🌐 מפעיל Frontend (Next.js Production על פורט 3000)..."
(
  cd "$ROOT_DIR"
  npx next start -H 127.0.0.1 -p 3000
) &
FRONTEND_PID=$!

echo "⏳ ממתין לעליית השרתים..."
for i in $(seq 1 30); do
  if curl -s http://127.0.0.1:3000 >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

if [ -d "$ROOT_DIR/RepoGuardApp/RepoGuard.app" ]; then
  echo "🖥️  פותח את אפליקציית RepoGuard.app..."
  open "$ROOT_DIR/RepoGuardApp/RepoGuard.app"
fi

echo "✅ RepoGuard פועל חלק. לחץ Ctrl+C כדי לעצור הכל בצורה נקייה."
wait
