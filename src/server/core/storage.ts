import { redis } from '@devvit/web/server';
import type {
  CommunityStats,
  DailyLeaderboardEntry,
  GhostCutRecord,
  HistogramBucket,
  RoundPlayResult,
  SavedRun,
  UserStats,
} from '../../shared/api';
import type { UgcPuzzleData } from '../../shared/puzzles';

const PREFIX = 'sc:v1';

const BUCKETS: { key: string; label: string; min: number; max: number }[] = [
  { key: 'b0', label: '<75%', min: 0, max: 75 },
  { key: 'b1', label: '75-85%', min: 75, max: 85 },
  { key: 'b2', label: '85-90%', min: 85, max: 90 },
  { key: 'b3', label: '90-95%', min: 90, max: 95 },
  { key: 'b4', label: '95-98.5%', min: 95, max: 98.5 },
  { key: 'b5', label: '98.5%+', min: 98.5, max: 100.1 },
];

function getBucketKey(accuracy: number): string {
  for (const b of BUCKETS) {
    if (accuracy >= b.min && accuracy < b.max) return b.key;
  }
  return 'b5';
}

function isYesterdayUtc(prevDay: string, currDay: string): boolean {
  const p = prevDay.split('-').map((v) => Number.parseInt(v, 10));
  const c = currDay.split('-').map((v) => Number.parseInt(v, 10));
  const pMs = Date.UTC(p[0] ?? 2026, (p[1] ?? 1) - 1, p[2] ?? 1);
  const cMs = Date.UTC(c[0] ?? 2026, (c[1] ?? 1) - 1, c[2] ?? 1);
  return Math.round((cMs - pMs) / 86400000) === 1;
}

export async function savePostDayKey(postId: string, dayKey: string): Promise<void> {
  await redis.set(`${PREFIX}:post:${postId}:dayKey`, dayKey);
}

export async function getPostDayKey(postId: string): Promise<string | null> {
  const val = await redis.get(`${PREFIX}:post:${postId}:dayKey`);
  return val ?? null;
}

export async function saveUgcPuzzle(postId: string, ugc: UgcPuzzleData): Promise<void> {
  await redis.set(`${PREFIX}:post:${postId}:ugc`, JSON.stringify(ugc));
}

export async function getUgcPuzzle(postId: string): Promise<UgcPuzzleData | null> {
  const raw = await redis.get(`${PREFIX}:post:${postId}:ugc`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UgcPuzzleData;
  } catch {
    return null;
  }
}

export async function markDailyAutoPosted(dayKey: string): Promise<boolean> {
  const key = `${PREFIX}:autoposted:${dayKey}`;
  const existing = await redis.get(key);
  if (existing) return false;
  await redis.set(key, '1');
  return true;
}

export async function cacheUserSnoovatar(
  username: string,
  snoovatarUrl?: string
): Promise<void> {
  if (!snoovatarUrl) return;
  await redis.hSet(`${PREFIX}:avatars`, { [username]: snoovatarUrl });
}

export async function getUserStats(
  username: string,
  snoovatarUrl?: string
): Promise<UserStats> {
  const raw = await redis.hGetAll(`${PREFIX}:user:${username}:stats`);
  const streak = Number.parseInt(raw['streak'] ?? '0', 10) || 0;
  const bestStreak = Number.parseInt(raw['bestStreak'] ?? '0', 10) || 0;
  const gamesPlayed = Number.parseInt(raw['gamesPlayed'] ?? '0', 10) || 0;
  const totalAcc = Number.parseFloat(raw['totalAcc'] ?? '0') || 0;
  const lastPlayedDay = raw['lastPlayedDay'];
  const savedAvatar = raw['snoovatarUrl'] || snoovatarUrl;

  if (snoovatarUrl && snoovatarUrl !== raw['snoovatarUrl']) {
    await Promise.all([
      redis.hSet(`${PREFIX}:user:${username}:stats`, { snoovatarUrl }),
      cacheUserSnoovatar(username, snoovatarUrl),
    ]);
  }

  return {
    username,
    ...(savedAvatar ? { snoovatarUrl: savedAvatar } : {}),
    streak,
    bestStreak,
    gamesPlayed,
    avgAccuracy: gamesPlayed > 0 ? Math.round((totalAcc / gamesPlayed) * 100) / 100 : 0,
    ...(lastPlayedDay ? { lastPlayedDay } : {}),
  };
}

export async function updateUserStatsAfterRun(
  username: string,
  dayKey: string,
  avgAccuracy: number,
  isTodayDaily: boolean,
  snoovatarUrl?: string
): Promise<UserStats> {
  const key = `${PREFIX}:user:${username}:stats`;
  const raw = await redis.hGetAll(key);
  const prevStreak = Number.parseInt(raw['streak'] ?? '0', 10) || 0;
  const prevBest = Number.parseInt(raw['bestStreak'] ?? '0', 10) || 0;
  const prevGames = Number.parseInt(raw['gamesPlayed'] ?? '0', 10) || 0;
  const prevTotalAcc = Number.parseFloat(raw['totalAcc'] ?? '0') || 0;
  const lastPlayedDay = raw['lastPlayedDay'];

  let nextStreak = prevStreak;
  let nextLastDay = lastPlayedDay;

  if (isTodayDaily) {
    if (!lastPlayedDay) {
      nextStreak = 1;
      nextLastDay = dayKey;
    } else if (lastPlayedDay === dayKey) {
      nextStreak = Math.max(1, prevStreak);
    } else if (isYesterdayUtc(lastPlayedDay, dayKey)) {
      nextStreak = prevStreak + 1;
      nextLastDay = dayKey;
    } else if (dayKey > lastPlayedDay) {
      nextStreak = 1;
      nextLastDay = dayKey;
    }
  }

  const nextBest = Math.max(prevBest, nextStreak);
  const nextGames = prevGames + 1;
  const nextTotalAcc = Math.round((prevTotalAcc + avgAccuracy) * 100) / 100;

  const updateFields: Record<string, string> = {
    streak: String(nextStreak),
    bestStreak: String(nextBest),
    gamesPlayed: String(nextGames),
    totalAcc: String(nextTotalAcc),
  };
  if (nextLastDay) {
    updateFields['lastPlayedDay'] = nextLastDay;
  }
  if (snoovatarUrl) {
    updateFields['snoovatarUrl'] = snoovatarUrl;
  }

  await Promise.all([
    redis.hSet(key, updateFields),
    cacheUserSnoovatar(username, snoovatarUrl),
  ]);

  return {
    username,
    ...(snoovatarUrl || raw['snoovatarUrl']
      ? { snoovatarUrl: snoovatarUrl || raw['snoovatarUrl'] }
      : {}),
    streak: nextStreak,
    bestStreak: nextBest,
    gamesPlayed: nextGames,
    avgAccuracy: Math.round((nextTotalAcc / nextGames) * 100) / 100,
    ...(nextLastDay ? { lastPlayedDay: nextLastDay } : {}),
  };
}

export async function getSavedRun(
  puzzleKey: string,
  username: string
): Promise<SavedRun | null> {
  const raw = await redis.hGet(`${PREFIX}:runs:${puzzleKey}`, username);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SavedRun;
  } catch {
    return null;
  }
}

export async function savePuzzleRun(
  puzzleKey: string,
  username: string,
  run: SavedRun
): Promise<void> {
  const existing = await getSavedRun(puzzleKey, username);

  // Store the player's official first run for daily integrity, or save if none exists
  if (!existing) {
    const scoreInt = Math.round(run.avgAccuracy * 100);
    const ops: Promise<unknown>[] = [
      redis.hSet(`${PREFIX}:runs:${puzzleKey}`, {
        [username]: JSON.stringify(run),
      }),
      redis.zAdd(`${PREFIX}:lb:${puzzleKey}`, {
        member: username,
        score: scoreInt,
      }),
      redis.hIncrBy(`${PREFIX}:hist:${puzzleKey}`, getBucketKey(run.avgAccuracy), 1),
      redis.hIncrBy(`${PREFIX}:meta:${puzzleKey}`, 'sumScoreInt', scoreInt),
      redis.hIncrBy(`${PREFIX}:meta:${puzzleKey}`, 'count', 1),
    ];

    // Persist each round's first cut for the Community Ghost Cuts Overlay
    for (const r of run.rounds) {
      const firstCut = r.cuts[0];
      if (!firstCut) continue;
      const ghost: GhostCutRecord = {
        a: {
          x: Math.round(firstCut.a.x * 10) / 10,
          y: Math.round(firstCut.a.y * 10) / 10,
        },
        b: {
          x: Math.round(firstCut.b.x * 10) / 10,
          y: Math.round(firstCut.b.y * 10) / 10,
        },
        accuracy: r.accuracy,
        username,
      };
      ops.push(
        redis.hSet(`${PREFIX}:ghosts:${puzzleKey}:r${r.roundIndex}`, {
          [username]: JSON.stringify(ghost),
        })
      );
    }

    await Promise.all(ops);
  }
}

export async function markRunCommented(
  puzzleKey: string,
  username: string
): Promise<void> {
  const existing = await getSavedRun(puzzleKey, username);
  if (!existing) return;
  const updated: SavedRun = { ...existing, commented: true };
  await redis.hSet(`${PREFIX}:runs:${puzzleKey}`, {
    [username]: JSON.stringify(updated),
  });
}

export async function getSplashMetrics(
  puzzleKey: string,
  username: string
): Promise<{
  totalPlayers: number;
  topAccuracy: number | null;
  hasPlayedToday: boolean;
  userTodayAccuracy: number | null;
}> {
  const [totalPlayers, topRows, savedRun] = await Promise.all([
    redis.zCard(`${PREFIX}:lb:${puzzleKey}`),
    redis.zRange(`${PREFIX}:lb:${puzzleKey}`, 0, 0, {
      by: 'rank',
      reverse: true,
    }),
    getSavedRun(puzzleKey, username),
  ]);

  const topEntry = topRows[0];
  return {
    totalPlayers,
    topAccuracy: topEntry ? Math.round(topEntry.score) / 100 : null,
    hasPlayedToday: savedRun !== null,
    userTodayAccuracy: savedRun ? savedRun.avgAccuracy : null,
  };
}

export async function getCommunityStats(
  puzzleKey: string,
  roundCount: number,
  currentAccuracy?: number
): Promise<CommunityStats> {
  const ghostPromises: Promise<Record<string, string>>[] = [];
  for (let i = 0; i < roundCount; i++) {
    ghostPromises.push(redis.hGetAll(`${PREFIX}:ghosts:${puzzleKey}:r${i}`));
  }

  const [totalPlayers, topRows, histRaw, metaRaw, avatarsRaw, ...ghostMaps] =
    await Promise.all([
      redis.zCard(`${PREFIX}:lb:${puzzleKey}`),
      redis.zRange(`${PREFIX}:lb:${puzzleKey}`, 0, 9, {
        by: 'rank',
        reverse: true,
      }),
      redis.hGetAll(`${PREFIX}:hist:${puzzleKey}`),
      redis.hGetAll(`${PREFIX}:meta:${puzzleKey}`),
      redis.hGetAll(`${PREFIX}:avatars`),
      ...ghostPromises,
    ]);

  const leaderboard: DailyLeaderboardEntry[] = topRows.map((entry, idx) => {
    const avatar = avatarsRaw[entry.member];
    return {
      rank: idx + 1,
      username: entry.member,
      accuracy: Math.round(entry.score) / 100,
      ...(avatar ? { snoovatarUrl: avatar } : {}),
    };
  });

  const histogram: HistogramBucket[] = BUCKETS.map((b) => ({
    label: b.label,
    min: b.min,
    max: b.max,
    count: Number.parseInt(histRaw[b.key] ?? '0', 10) || 0,
  }));

  const countMeta = Number.parseInt(metaRaw['count'] ?? '0', 10) || totalPlayers;
  const sumMeta = Number.parseInt(metaRaw['sumScoreInt'] ?? '0', 10) || 0;
  const averageAccuracy =
    countMeta > 0 ? Math.round((sumMeta / countMeta)) / 100 : 0;

  let percentile = 100;
  if (currentAccuracy !== undefined && totalPlayers > 0) {
    const scoreInt = Math.round(currentAccuracy * 100);
    // Estimate percentile from histogram & leaderboard cleanly
    const allLower = histogram.reduce((acc, b) => {
      if (currentAccuracy >= b.max) return acc + b.count;
      if (currentAccuracy > b.min && b.max > b.min) {
        const frac = (currentAccuracy - b.min) / (b.max - b.min);
        return acc + b.count * frac;
      }
      return acc;
    }, 0);
    const est = Math.round((allLower / Math.max(1, totalPlayers)) * 100);
    const topScore = topRows[0]?.score ?? 0;
    percentile =
      totalPlayers === 1 || scoreInt >= topScore
        ? 99
        : Math.max(1, Math.min(99, est));
  }

  const ghostCutsByRound: Record<number, GhostCutRecord[]> = {};
  ghostMaps.forEach((map, idx) => {
    const list: GhostCutRecord[] = [];
    for (const raw of Object.values(map)) {
      try {
        const parsed = JSON.parse(raw) as GhostCutRecord;
        list.push(parsed);
      } catch {
        // Ignore malformed entry
      }
    }
    ghostCutsByRound[idx] = list.slice(0, 48);
  });

  return {
    totalPlayers,
    averageAccuracy,
    percentile,
    leaderboard,
    histogram,
    ghostCutsByRound,
  };
}

export function sanitizeRoundsInput(
  rounds: RoundPlayResult[]
): RoundPlayResult[] {
  return rounds.slice(0, 5);
}
