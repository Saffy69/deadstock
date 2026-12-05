#!/usr/bin/env bash
# Ship the app to a subreddit.
#
# `devvit upload` alone only puts a new version in the app directory — it does
# NOT change what a subreddit is running, so the post keeps serving whatever
# version was installed last. That is why an "upload" can look like nothing
# happened. This script uploads *and* installs.
#
#   npm run deploy                  # ship to the subreddit in devvit.json
#   npm run deploy -- TheDeadstock  # ship somewhere else
set -euo pipefail
cd "$(dirname "$0")/.."

sub="${1:-$(node -e "process.stdout.write(require('./devvit.json').dev.subreddit ?? '')")}"
if [ -z "$sub" ]; then
  echo "No subreddit given and devvit.json has no dev.subreddit." >&2
  exit 1
fi

echo "== gates"
npm run --silent test:types
npm run --silent lint
npm run --silent test:unit

echo
echo "== build"
# preview.sh, not `npm run build`: vite empties dist/client, which would delete
# the local preview page and leave the served URL 404ing after every deploy.
bash tools/preview.sh

echo
echo "== upload"
npx devvit upload --bump patch

echo
echo "== install to r/${sub}"
npx devvit install "${sub}" deadstock-game@latest

# devvit runs devvit.json's own build script during upload, which empties
# dist/client again — re-seed the local preview so :8123 keeps working.
bash tools/preview.sh >/dev/null

echo
echo "Shipped. Refresh the post in r/${sub}."
echo "If today's hall still looks stale, rebuild it: npm run reset:hall -- --deploy"
