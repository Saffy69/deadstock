#!/usr/bin/env bash
# Build the client, stub /api/init and /api/lock from the real engine, and drop a
# preview page in dist/client. Serve dist/client and open:
#   http://localhost:8123/preview.html?screen=bid
#   http://localhost:8123/preview.html?screen=result
#   http://localhost:8123/splash.html
set -euo pipefail
cd "$(dirname "$0")/.."

npm run build
npx tsx tools/mock.ts > dist/client/mock.json
cp tools/preview.html dist/client/preview.html
cp tools/index.html dist/client/index.html

# Vite names the shared stylesheet chunk after the shared module; the preview
# page wants one stable path.
css="$(ls dist/client/*.css | head -n 1)"
cp "$css" dist/client/preview.css

echo "preview ready: http://localhost:8123/preview.html?screen=bid"
