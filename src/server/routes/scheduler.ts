/**
 * Cron endpoints. Declared in devvit.json under scheduler.tasks; Devvit POSTs
 * the mapped path on the cron. Both handlers are idempotent, because a retried
 * tick must not move the same lot twice.
 */
import { Hono } from 'hono';
import { runDailyRollover, runMarketTick } from '../game/tick';

export const scheduler = new Hono();

scheduler.post('/market-tick', async (c) => {
  try {
    const result = await runMarketTick();
    return c.json({ status: 'success', ...result });
  } catch (error) {
    console.error('market tick failed', error);
    return c.json({ status: 'error', message: 'Market tick failed.' }, 500);
  }
});

scheduler.post('/daily-rollover', async (c) => {
  try {
    const result = await runDailyRollover();
    return c.json({ status: 'success', ...result });
  } catch (error) {
    console.error('daily rollover failed', error);
    return c.json({ status: 'error', message: 'Rollover failed.' }, 500);
  }
});
