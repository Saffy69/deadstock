import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createPost } from '../core/post';
import { runMarketTick } from '../game/tick';
import { resetTodayHall } from '../game/reset';
import { settleOutstanding } from '../game/finalize';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const post = await createPost();

    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create post',
      },
      400
    );
  }
});

menu.post('/market-tick', async (c) => {
  try {
    const result = await runMarketTick();
    const settled = result.closed === 1 ? '1 auction closed' : `${result.closed} auctions closed`;
    return c.json<UiResponse>({ showToast: settled }, 200);
  } catch (error) {
    console.error('menu market tick failed', error);
    return c.json<UiResponse>({ showToast: 'Could not settle auctions.' }, 400);
  }
});

menu.post('/reset-day', async (c) => {
  try {
    const result = await resetTodayHall();
    if (!result.ok) {
      return c.json<UiResponse>(
        {
          showToast:
            result.reason === 'players'
              ? 'Other players have locked in today. A hall can only be reset before that.'
              : 'Today has already settled, so its result stands.',
        },
        200
      );
    }
    return c.json<UiResponse>({ showToast: "Today's hall rebuilt. Reload the post." }, 200);
  } catch (error) {
    console.error('menu reset failed', error);
    return c.json<UiResponse>({ showToast: 'Could not reset the hall.' }, 400);
  }
});

/**
 * Settle yesterday by hand.
 *
 * The midnight job is the only way to see a day close for real, so testing the
 * part that matters — the comment and the flairs — would otherwise mean waiting
 * a night. This runs the same function the scheduler runs.
 */
menu.post('/settle-day', async (c) => {
  try {
    const outcome = await settleOutstanding();

    if (!outcome.result) {
      return c.json<UiResponse>(
        {
          showToast:
            outcome.reason === 'settled'
              ? `${outcome.day} is already settled.`
              : `Nobody has bid on ${outcome.day} yet, so there is nothing to settle. Bid in the hall first.`,
        },
        200
      );
    }

    const { commented, flaired, errors } = outcome.result.digest;
    const tail = errors.length > 0 ? ` · ${errors.length} reddit call(s) refused` : '';
    return c.json<UiResponse>(
      {
        showToast: `${outcome.day}: ${outcome.result.players} bidder(s), ${
          outcome.result.granted
        } lot(s) granted · ${commented ? 'scoreboard posted' : 'no comment'} · ${flaired} flair(s)${tail}.`,
      },
      200
    );
  } catch (error) {
    console.error('menu settle failed', error);
    return c.json<UiResponse>({ showToast: 'Could not settle the day.' }, 400);
  }
});
