import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type {
  CreateUgcRequest,
  CreateUgcResponse,
  GameInitResponse,
  RoundPlayResult,
  SavedRun,
  ShareCommentRequest,
  ShareCommentResponse,
  SplashDataResponse,
  SubmitRunRequest,
  SubmitRunResponse,
} from '../../shared/api';
import {
  evaluateSliceState,
  getRankTier,
  isSimplePolygon,
} from '../../shared/geometry';
import {
  getDailyPuzzleSet,
  getRecentDayKeys,
  getUtcDayKey,
  ugcToPuzzleSet,
  type PuzzleSet,
} from '../../shared/puzzles';
import { createUgcChallengePost } from '../core/post';
import {
  getCommunityStats,
  getPostDayKey,
  getSavedRun,
  getSplashMetrics,
  getUgcPuzzle,
  getUserStats,
  markRunCommented,
  savePuzzleRun,
  updateUserStatsAfterRun,
} from '../core/storage';

type ErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();

async function resolveCurrentUser(): Promise<{
  username: string;
  snoovatarUrl?: string;
}> {
  const username = (await reddit.getCurrentUsername()) ?? 'Redditor';
  let snoovatarUrl: string | undefined;
  if (username && username !== 'Redditor') {
    try {
      const url = await reddit.getSnoovatarUrl(username);
      if (url) snoovatarUrl = url;
    } catch {
      // Optional avatar lookup
    }
  }
  return { username, snoovatarUrl };
}

async function resolvePuzzleForPost(
  postId: string,
  requestedDayKey?: string
): Promise<PuzzleSet> {
  if (!requestedDayKey) {
    const ugc = await getUgcPuzzle(postId);
    if (ugc) {
      return ugcToPuzzleSet(ugc);
    }
    const postDayKey = await getPostDayKey(postId);
    const todayKey = getUtcDayKey();
    const effectiveDay = postDayKey ?? todayKey;
    return getDailyPuzzleSet(
      effectiveDay,
      effectiveDay === todayKey ? 'daily' : 'archive'
    );
  }

  const todayKey = getUtcDayKey();
  if (/^\d{4}-\d{2}-\d{2}$/.test(requestedDayKey)) {
    return getDailyPuzzleSet(
      requestedDayKey,
      requestedDayKey === todayKey ? 'daily' : 'archive'
    );
  }

  return getDailyPuzzleSet(todayKey, 'daily');
}

function buildSpoilerFreeMarkdown(req: ShareCommentRequest): string {
  const accuracyBar = (acc: number): string => {
    const filled = Math.max(
      1,
      Math.min(5, acc >= 98.5 ? 5 : acc >= 94 ? 4 : acc >= 87 ? 3 : acc >= 78 ? 2 : 1)
    );
    const emoji = acc >= 95 ? '🟩' : acc >= 85 ? '🟨' : '🟧';
    return emoji.repeat(filled) + '⬜'.repeat(5 - filled);
  };

  const streakPart = req.streak > 0 ? ` | 🔥 ${req.streak}-Day Streak` : '';
  const roundLines = req.rounds
    .map(
      (r) => `• **${r.label}**: ${accuracyBar(r.accuracy)} \`${r.accuracy.toFixed(2)}%\``
    )
    .join('\n');

  const footerLine =
    (req.totalPlayers ?? 0) <= 1
      ? `*Claimed #1 on today's board — can you beat my cut?*`
      : `*Sharper than ${req.percentile}% of ${req.totalPlayers} blades today — try beating my cut!*`;

  return [
    `🔪 **${req.puzzleTitle}** — **${req.avgAccuracy.toFixed(2)}%** (\`${req.rank}\`)${streakPart}`,
    '',
    roundLines,
    '',
    footerLine,
  ].join('\n');
}

api.get('/splash', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'postId missing from context' },
      400
    );
  }

  try {
    const [{ username, snoovatarUrl }, puzzle] = await Promise.all([
      resolveCurrentUser(),
      resolvePuzzleForPost(postId),
    ]);

    const [userStats, metrics] = await Promise.all([
      getUserStats(username, snoovatarUrl),
      getSplashMetrics(puzzle.id, username),
    ]);

    return c.json<SplashDataResponse>({
      postId,
      username,
      ...(userStats.snoovatarUrl ? { snoovatarUrl: userStats.snoovatarUrl } : {}),
      streak: userStats.streak,
      puzzle,
      totalPlayers: metrics.totalPlayers,
      topAccuracy: metrics.topAccuracy,
      hasPlayedToday: metrics.hasPlayedToday,
      userTodayAccuracy: metrics.userTodayAccuracy,
    });
  } catch (error) {
    console.error('Splash error:', error);
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: error instanceof Error ? error.message : 'Splash init failed',
      },
      500
    );
  }
});

api.get('/init', async (c) => {
  const { postId, subredditName } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'postId missing from context' },
      400
    );
  }

  try {
    const dayKeyParam = c.req.query('dayKey');
    const [{ username, snoovatarUrl }, puzzle] = await Promise.all([
      resolveCurrentUser(),
      resolvePuzzleForPost(postId, dayKeyParam),
    ]);

    const [userStats, savedRun] = await Promise.all([
      getUserStats(username, snoovatarUrl),
      getSavedRun(puzzle.id, username),
    ]);

    const community = await getCommunityStats(
      puzzle.id,
      puzzle.rounds.length,
      savedRun?.avgAccuracy
    );

    return c.json<GameInitResponse>({
      postId,
      subredditName: subredditName ?? 'SharpCutDaily',
      userStats,
      puzzle,
      recentDayKeys: getRecentDayKeys(7),
      savedRun,
      community,
    });
  } catch (error) {
    console.error('Init error:', error);
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: error instanceof Error ? error.message : 'Init failed',
      },
      500
    );
  }
});

api.post('/submit', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'postId missing from context' },
      400
    );
  }

  try {
    const body = await c.req.json<SubmitRunRequest>();
    const { username, snoovatarUrl } = await resolveCurrentUser();

    // Resolve authoritative puzzle server-side to prevent score tampering
    let puzzle: PuzzleSet;
    if (body.kind === 'ugc') {
      const ugc = await getUgcPuzzle(postId);
      if (!ugc) {
        return c.json<ErrorResponse>(
          { status: 'error', message: 'UGC puzzle not found for this post' },
          404
        );
      }
      puzzle = ugcToPuzzleSet(ugc);
    } else {
      puzzle = getDailyPuzzleSet(
        body.dayKey,
        body.kind === 'archive' ? 'archive' : 'daily'
      );
    }

    // Re-evaluate every round's cuts strictly using the shared geometry engine
    const verifiedRounds: RoundPlayResult[] = puzzle.rounds.map((spec) => {
      const submitted = body.rounds.find((r) => r.roundIndex === spec.roundIndex);
      const cuts = (submitted?.cuts ?? []).slice(0, spec.maxCuts);
      const evaluation = evaluateSliceState(
        spec.polygon,
        cuts,
        spec.targets,
        spec.pin
      );
      return {
        roundIndex: spec.roundIndex,
        cuts,
        percentages: evaluation.percentages,
        accuracy: evaluation.accuracy,
        rank: evaluation.rank,
      };
    });

    const avgAccuracy =
      verifiedRounds.length > 0
        ? Math.round(
            (verifiedRounds.reduce((acc, r) => acc + r.accuracy, 0) /
              verifiedRounds.length) *
              100
          ) / 100
        : 0;

    const run: SavedRun = {
      dayKey: puzzle.dayKey,
      avgAccuracy,
      rank: getRankTier(avgAccuracy),
      rounds: verifiedRounds,
      completedAt: Date.now(),
    };

    const existing = await getSavedRun(puzzle.id, username);
    if (!existing) {
      await savePuzzleRun(puzzle.id, username, run);
    }

    const todayKey = getUtcDayKey();
    const isTodayDaily = puzzle.kind === 'daily' && puzzle.dayKey === todayKey;
    const userStats = existing
      ? await getUserStats(username, snoovatarUrl)
      : await updateUserStatsAfterRun(
          username,
          puzzle.dayKey,
          avgAccuracy,
          isTodayDaily,
          snoovatarUrl
        );

    const community = await getCommunityStats(
      puzzle.id,
      puzzle.rounds.length,
      (existing ?? run).avgAccuracy
    );

    return c.json<SubmitRunResponse>({
      savedRun: existing ?? run,
      userStats,
      community,
    });
  } catch (error) {
    console.error('Submit error:', error);
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: error instanceof Error ? error.message : 'Submit failed',
      },
      500
    );
  }
});

api.post('/share-comment', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'postId missing from context' },
      400
    );
  }

  try {
    const body = await c.req.json<ShareCommentRequest>();
    const { username } = await resolveCurrentUser();
    const markdown = buildSpoilerFreeMarkdown(body);

    let commentId: string | undefined;
    try {
      const comment = await reddit.submitComment({
        id: postId,
        text: markdown,
        runAs: 'USER',
      });
      commentId = comment.id;
    } catch {
      // Fallback: post via app account attributing the player cleanly
      try {
        const attributed = `**u/${username}** just completed a slice:\n\n${markdown}`;
        const comment = await reddit.submitComment({
          id: postId,
          text: attributed,
        });
        commentId = comment.id;
      } catch (fallbackErr) {
        console.warn('Comment submission unavailable:', fallbackErr);
        return c.json<ShareCommentResponse>({
          ok: false,
          message: 'Copied score card — paste it in the comments!',
          markdown,
        });
      }
    }

    const puzzleKey = body.dayKey.startsWith('ugc-')
      ? body.dayKey
      : `daily-${body.dayKey}`;
    await markRunCommented(puzzleKey, username);

    return c.json<ShareCommentResponse>({
      ok: true,
      ...(commentId ? { commentId } : {}),
      message: 'Posted your spoiler-free score card to the comments!',
      markdown,
    });
  } catch (error) {
    console.error('Share comment error:', error);
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: error instanceof Error ? error.message : 'Share failed',
      },
      500
    );
  }
});

api.post('/ugc/create', async (c) => {
  try {
    const body = await c.req.json<CreateUgcRequest>();
    const { username } = await resolveCurrentUser();

    const title = body.title.trim().slice(0, 48);
    if (title.length < 2) {
      return c.json<CreateUgcResponse>(
        { ok: false, message: 'Please name your shape (at least 2 characters).' },
        400
      );
    }

    if (!Array.isArray(body.polygon) || body.polygon.length < 3 || body.polygon.length > 24) {
      return c.json<CreateUgcResponse>(
        { ok: false, message: 'Shape must have between 3 and 24 vertices.' },
        400
      );
    }

    if (!isSimplePolygon(body.polygon)) {
      return c.json<CreateUgcResponse>(
        {
          ok: false,
          message: 'Shape edges cannot self-intersect and must have enough area.',
        },
        400
      );
    }

    const targets = body.targets.length >= 2 && body.targets.length <= 3 ? body.targets : [50, 50];
    const maxCuts = targets.length === 3 ? 2 : 1;

    const created = await createUgcChallengePost({
      id: 'pending',
      title,
      creator: username,
      polygon: body.polygon,
      targets,
      maxCuts,
      paletteId: body.paletteId || 'vermilion',
      ...(body.pin ? { pin: body.pin } : {}),
    });

    return c.json<CreateUgcResponse>({
      ok: true,
      postId: created.post.id,
      ...(created.postUrl ? { postUrl: created.postUrl } : {}),
      ugc: created.ugc,
      message: `Published "${title}" as a live Interactive Post!`,
    });
  } catch (error) {
    console.error('UGC create error:', error);
    return c.json<CreateUgcResponse>(
      {
        ok: false,
        message:
          error instanceof Error ? error.message : 'Failed to publish custom challenge',
      },
      500
    );
  }
});
