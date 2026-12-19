#!/bin/sh
# Packs dist/zingo-pc-names-x86_64.AppImage. Run "yarn setup" and "yarn neon" first.
set -e
cd "$(dirname "$0")/.."
node scripts/generate-swapkit-secrets.js
node scripts/stage-ses.js
GENERATE_SOURCEMAP=false NODE_ENV=production node scripts/build.js
node_modules/.bin/electron-builder -l AppImage --x64 --publish never \
  -c.npmRebuild=false \
  -c.extraMetadata.main=build/demoMain.js \
  -c.extraMetadata.productName="Zingo PC Names" \
  -c.productName="Zingo PC Names" \
  -c.appId=io.github.nurswizz.zingo-pc-names \
  -c.linux.artifactName=zingo-pc-names-x86_64.AppImage
