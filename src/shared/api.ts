import type { CutLine, ForbiddenPin, Point, RankTier } from './geometry';
import type { PuzzleSet, UgcPuzzleData } from './puzzles';

export type GhostCutRecord = {
  a: Point;
  b: Point;
  accuracy: number;
  username: string;
};

export type RoundPlayResult = {
  roundIndex: number;
  cuts: CutLine[];
  percentages: number[];
  accuracy: number;
  rank: RankTier;
};

export type DailyLeaderboardEntry = {
  rank: number;
  username: string;
  accuracy: number;
  snoovatarUrl?: string;
};

export type UserStats = {
  username: string;
  snoovatarUrl?: string;
  streak: number;
  bestStreak: number;
  gamesPlayed: number;
  avgAccuracy: number;
  lastPlayedDay?: string;
};

export type SavedRun = {
  dayKey: string;
  avgAccuracy: number;
  rank: RankTier;
  rounds: RoundPlayResult[];
  completedAt: number;
  commented?: boolean;
};

export type HistogramBucket = {
  label: string;
  min: number;
  max: number;
  count: number;
};

export type CommunityStats = {
  totalPlayers: number;
  averageAccuracy: number;
  percentile: number;
  leaderboard: DailyLeaderboardEntry[];
  histogram: HistogramBucket[];
  ghostCutsByRound: Record<number, GhostCutRecord[]>;
};

export type SplashDataResponse = {
  postId: string;
  username: string;
  snoovatarUrl?: string;
  streak: number;
  puzzle: PuzzleSet;
  totalPlayers: number;
  topAccuracy: number | null;
  hasPlayedToday: boolean;
  userTodayAccuracy: number | null;
};

export type GameInitResponse = {
  postId: string;
  subredditName: string;
  userStats: UserStats;
  puzzle: PuzzleSet;
  recentDayKeys: string[];
  savedRun: SavedRun | null;
  community: CommunityStats;
};

export type SubmitRunRequest = {
  puzzleId: string;
  dayKey: string;
  kind: 'daily' | 'archive' | 'practice' | 'ugc';
  rounds: RoundPlayResult[];
};

export type SubmitRunResponse = {
  savedRun: SavedRun;
  userStats: UserStats;
  community: CommunityStats;
};

export type ShareCommentRequest = {
  puzzleTitle: string;
  dayKey: string;
  avgAccuracy: number;
  rank: RankTier;
  streak: number;
  percentile: number;
  totalPlayers?: number;
  rounds: {
    label: string;
    accuracy: number;
  }[];
};

export type ShareCommentResponse = {
  ok: boolean;
  commentId?: string;
  message: string;
  markdown: string;
};

export type CreateUgcRequest = {
  title: string;
  polygon: Point[];
  targets: number[];
  maxCuts: number;
  paletteId: string;
  pin?: ForbiddenPin;
};

export type CreateUgcResponse = {
  ok: boolean;
  postId?: string;
  postUrl?: string;
  ugc?: UgcPuzzleData;
  message: string;
};
