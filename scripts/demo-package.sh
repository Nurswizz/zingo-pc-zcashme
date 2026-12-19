#!/bin/sh
# Packs the demo for this system into dist/: an AppImage, a dmg or a zip.
# Run "yarn setup" and "yarn neon" first.
set -e
cd "$(dirname "$0")/.."
node scripts/generate-swapkit-secrets.js
node scripts/stage-ses.js
GENERATE_SOURCEMAP=false NODE_ENV=production node scripts/build.js
node node_modules/electron-builder/cli.js --config scripts/demo-config.js --publish never
