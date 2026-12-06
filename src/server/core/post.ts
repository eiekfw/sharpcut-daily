import { context, reddit } from '@devvit/web/server';
import {
  dayKeyToNumber,
  getUtcDayKey,
  type UgcPuzzleData,
} from '../../shared/puzzles';
import { savePostDayKey, saveUgcPuzzle } from './storage';

export async function createDailyPost(dayKey = getUtcDayKey()) {
  const dayNumber = dayKeyToNumber(dayKey);
  const title = `🔪 SharpCut Daily #${dayNumber} — Can you nail 50/50 in one slice?`;
  const post = await reddit.submitCustomPost({
    title,
    entry: 'default',
  });
  await savePostDayKey(post.id, dayKey);
  return post;
}

export async function createUgcChallengePost(ugc: UgcPuzzleData) {
  const targetStr = ugc.targets.map((t) => `${Math.round(t)}%`).join('/');
  const title = `🔪 Community Cut: "${ugc.title}" by u/${ugc.creator} — Can you slice ${targetStr}?`;
  const subredditName = context.subredditName;

  let post;
  try {
    post = await reddit.submitCustomPost({
      title,
      entry: 'default',
      runAs: 'USER',
      userGeneratedContent: {
        text: `${ugc.title} — custom SharpCut Daily challenge`,
      },
      ...(subredditName ? { subredditName } : {}),
    });
  } catch {
    // Fallback to app account if user-authored custom post is restricted in current environment
    post = await reddit.submitCustomPost({
      title,
      entry: 'default',
      ...(subredditName ? { subredditName } : {}),
    });
  }

  const finalUgc: UgcPuzzleData = {
    ...ugc,
    id: `ugc-${post.id}`,
  };
  await saveUgcPuzzle(post.id, finalUgc);

  const postUrl = subredditName
    ? `https://www.reddit.com/r/${subredditName}/comments/${post.id.replace(/^t3_/, '')}`
    : undefined;

  return {
    post,
    ugc: finalUgc,
    postUrl,
  };
}
