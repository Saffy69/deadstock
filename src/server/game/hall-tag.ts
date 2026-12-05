/**
 * The hall's build tag.
 *
 * A day is generated once and then frozen in Redis, which is right for players
 * and awkward for development: change how the hall is built and the subreddit
 * keeps serving yesterday's crates until midnight.
 *
 * Bumping this string is the terminal-side reset. Every deploy carries the tag,
 * so the first request after a deploy compares it with the tag stored in Redis
 * and rebuilds today's hall when they differ. `npm run reset:hall` bumps it for
 * you — save, and the running playtest session picks the change up on reload.
 */
export const HALL_TAG = '20261204.154239';

/** Where the tag of the hall currently in Redis is kept. */
export const HALL_TAG_KEY = 'deadstock:hall:tag';
