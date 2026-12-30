#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

node --test tests/*.test.cjs
version=$(node -p "require('./extension/manifest.json').version")
mkdir -p dist
archive="dist/gpt-cleaner-$version.zip"

# Always create a fresh archive so previously bundled files can't survive an update.
(
  cd extension
  zip -q -X -9 - manifest.json popup.html popup.js library.js ui.js preview.js \
    icons/{16,24,32,48,128}.png
) > "$archive.tmp"
unzip -tq "$archive.tmp"
mv "$archive.tmp" "$archive"
echo "$archive"
