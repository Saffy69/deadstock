import { redis, reddit } from '@devvit/web/server';
import { utcDayKey } from '../game/engine';

/** Where today's hall post is recorded, so a cron can still find it. */
const POST_KEY = 'deadstock:daily-post';

/** A post id is a reddit thing id (`t3_…`), and the comment API insists on it. */
export type DailyPost = {
  id: `t3_${string}`;
  day: string;
  subreddit: string;
};

function isPostId(value: unknown): value is `t3_${string}` {
  return typeof value === 'string' && value.startsWith('t3_');
}

function parse(raw: string | undefined): DailyPost | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    const { id, day, subreddit } = Object.fromEntries(Object.entries(parsed));
    if (!isPostId(id) || typeof day !== 'string' || typeof subreddit !== 'string') {
      return null;
    }
    return { id, day, subreddit };
  } catch {
    return null;
  }
}

/**
 * Post a fresh hall and remember where it is.
 *
 * The id matters beyond navigation: the midnight settlement comments on the post
 * to report the day, and a scheduled job has no `context.postId` to work from.
 * Recording it here is what lets the day talk about itself overnight.
 */
export const createPost = async () => {
  const post = await reddit.submitCustomPost({
    title: 'Deadstock · five sealed crates, one blind auction',
  });

  const record: DailyPost = { id: post.id, day: utcDayKey(), subreddit: post.subredditName };
  await redis.set(POST_KEY, JSON.stringify(record));

  return post;
};

/** The hall post to announce on: the last one made. */
export async function currentPost(): Promise<DailyPost | null> {
  return parse(await redis.get(POST_KEY));
}
