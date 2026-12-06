import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDailyPost } from '../core/post';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const post = await createDailyPost();
    const postSlug = post.id.replace(/^t3_/, '');

    return c.json<UiResponse>(
      {
        navigateTo: `https://www.reddit.com/r/${context.subredditName}/comments/${postSlug}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating SharpCut Daily post: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create SharpCut Daily post',
      },
      400
    );
  }
});
