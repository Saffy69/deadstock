/// <reference types="node" />
/**
 * Reset today's hall from the terminal.
 *
 * A day is frozen in Redis the moment it is generated, so editing the hall's code
 * changes nothing until midnight. Bumping the hall's build tag is the way out:
 * the deployed app compares the tag it shipped with the tag stored in Redis on the
 * next request, and rebuilds today's hall when they differ.
 *
 *   npm run reset:hall              # bump the tag, then save/deploy
 *   npm run reset:hall -- --deploy  # bump, then upload in one go
 *
 * With `devvit playtest` running, the file write alone reloads the app, and the
 * next refresh of the post shows the new hall.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const TAG_FILE = 'src/server/game/hall-tag.ts';

/** UTC, so two people resetting in different timezones cannot collide. */
function stamp(): string {
  const now = new Date();
  const pad = (value: number): string => String(value).padStart(2, '0');
  return (
    `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}` +
    `.${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`
  );
}

const source = readFileSync(TAG_FILE, 'utf8');
const match = /export const HALL_TAG = '([^']*)';/.exec(source);
if (!match) throw new Error(`Could not find the HALL_TAG line in ${TAG_FILE}.`);

const previous = match[1] ?? '';
const next = stamp();
writeFileSync(TAG_FILE, source.replace(match[0], `export const HALL_TAG = '${next}';`));

console.log(`hall tag  ${previous} -> ${next}`);
console.log('');
console.log("Next request to the app rebuilds today's hall — crates, bids and heat.");
console.log('A day that has already settled is left alone; its result stands.');
console.log('');

if (process.argv.includes('--deploy')) {
  // Upload alone changes nothing in the subreddit: the install has to follow.
  // Args arrive as `--deploy --sub=Name`; npm passes them through verbatim.
  const configured = /"subreddit":\s*"([^"]+)"/.exec(readFileSync('devvit.json', 'utf8'))?.[1] ?? '';
  const sub = process.argv.find((arg) => arg.startsWith('--sub='))?.slice('--sub='.length) ?? configured;
  execFileSync('npm', ['run', 'deploy', '--', sub], { stdio: 'inherit' });
} else {
  console.log('With `npm run dev` running, saving the file is enough. Otherwise:');
  console.log('  npm run reset:hall -- --deploy                 bump, upload, install');
  console.log('  npm run reset:hall -- --deploy --sub=SubName   ship to another subreddit');
}
