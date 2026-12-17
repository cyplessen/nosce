#!/bin/sh
# Build the site: sync the artifact, then encrypt it behind the shared password.
# Usage: NOSCE_PASSWORD=... sh tools/build.sh <artifact index.html> <artifact version>
set -e
cd "$(dirname "$0")/.."
python3 tools/sync.py "$1" . "$2"
mkdir -p build
mv index.html build/index.html
node tools/encrypt.js
