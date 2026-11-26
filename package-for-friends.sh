#!/bin/bash
set -e

ROOT_DIR="$HOME/repoguard-enterprise"
OUT_ZIP="$HOME/Desktop/RepoGuard-macOS-Bundle.zip"
STAGE_DIR="/tmp/repoguard-bundle-stage"

rm -rf "$STAGE_DIR" "$OUT_ZIP"
mkdir -p "$STAGE_DIR/repoguard-enterprise"

# העתקת קבצי המקור והסקריפטים ללא תיקיות בנייה/תלויות מיותרות
rsync -av --exclude='.git' \
          --exclude='node_modules' \
          --exclude='.next' \
          --exclude='.venv' \
          --exclude='__pycache__' \
          --exclude='RepoGuardApp/.build' \
          "$ROOT_DIR/" "$STAGE_DIR/repoguard-enterprise/"

cat << 'README_EOF' > "$STAGE_DIR/README-FRIENDS.txt"
RepoGuard Security — macOS Setup & Run
====================================

1. התקנת כלי סריקה ותלויות (פעם אחת):
   פתח Terminal והרץ:
   cd ~/repoguard-enterprise && ./setup-tools.sh

2. הפעלת האפליקציה:
   cd ~/repoguard-enterprise && ./run-repoguard.sh

הערה: האפליקציה RepoGuard.app נמצאת ב:
~/repoguard-enterprise/RepoGuardApp/RepoGuard.app
README_EOF

(
  cd "$STAGE_DIR"
  zip -r -q "$OUT_ZIP" repoguard-enterprise README-FRIENDS.txt
)

rm -rf "$STAGE_DIR"
echo "🎉 נוצרה חבילת ההפצה על שולחן העבודה: $OUT_ZIP"
