import { Hono } from 'hono';
import { context } from '@devvit/web/server';
import { getUtcDayKey } from '../../shared/puzzles';
import { createDailyPost } from '../core/post';
import { markDailyAutoPosted } from '../core/storage';

export const scheduler = new Hono();

scheduler.post('/daily-post', async (c) => {
  try {
    const todayKey = getUtcDayKey();
    const shouldPost = await markDailyAutoPosted(todayKey);
    if (!shouldPost) {
      return c.json({
        status: 'skipped',
        message: `Daily post for ${todayKey} already published`,
      });
    }

    const post = await createDailyPost(todayKey);
    return c.json({
      status: 'success',
      message: `Published SharpCut Daily for ${todayKey} in r/${context.subredditName} (${post.id})`,
    });
  } catch (error) {
    console.error('Scheduler daily-post error:', error);
    return c.json(
      {
        status: 'error',
        message: error instanceof Error ? error.message : 'Scheduled post failed',
      },
      500
    );
  }
});
