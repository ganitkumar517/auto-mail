#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DIST_DIR="$ROOT_DIR/dist"
OUT_ZIP="$ROOT_DIR/auto-mail.zip"

rm -rf "$DIST_DIR" "$OUT_ZIP"
mkdir -p "$DIST_DIR"

cp "$ROOT_DIR/manifest.json" "$DIST_DIR/"
cp "$ROOT_DIR/config.js" "$DIST_DIR/"
cp -R "$ROOT_DIR/background" "$DIST_DIR/"
cp -R "$ROOT_DIR/content" "$DIST_DIR/"
cp -R "$ROOT_DIR/icons" "$DIST_DIR/"
cp -R "$ROOT_DIR/lib" "$DIST_DIR/"
cp -R "$ROOT_DIR/popup" "$DIST_DIR/"

(
  cd "$DIST_DIR"
  zip -r -9 "$OUT_ZIP" . -x "*.DS_Store" "__MACOSX/*"
)

echo "Built unpacked dist/: $DIST_DIR"
echo "Built upload zip:     $OUT_ZIP"
ls -lh "$OUT_ZIP"
