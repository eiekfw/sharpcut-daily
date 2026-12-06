import { useState } from 'react';
import { safeShowToast } from '../devvitSafe';
import type {
  CommunityStats,
  SavedRun,
  ShareCommentRequest,
  ShareCommentResponse,
  UserStats,
} from '../../shared/api';
import type { PuzzleSet } from '../../shared/puzzles';

type SummaryPanelProps = {
  puzzle: PuzzleSet;
  run: SavedRun;
  userStats: UserStats;
  community: CommunityStats;
  onInspectRound: (roundIdx: number) => void;
  onOpenArchive: () => void;
  onOpenForge: () => void;
  onPlayPractice: () => void;
};

const RANK_LABELS: Record<string, { title: string; color: string; bg: string }> = {
  'S+': {
    title: 'Master Blade',
    color: 'text-amber-300',
    bg: 'from-amber-500/25 to-orange-500/20 border-amber-400/50',
  },
  S: {
    title: 'Razor Sharp',
    color: 'text-emerald-300',
    bg: 'from-emerald-500/25 to-teal-500/20 border-emerald-400/50',
  },
  A: {
    title: 'Clean Cut',
    color: 'text-sky-300',
    bg: 'from-sky-500/25 to-blue-500/20 border-sky-400/50',
  },
  B: {
    title: 'Steady Hand',
    color: 'text-violet-300',
    bg: 'from-violet-500/25 to-purple-500/20 border-violet-400/50',
  },
  C: {
    title: 'Rough Edge',
    color: 'text-slate-300',
    bg: 'from-slate-700/40 to-slate-800/40 border-slate-600/50',
  },
};

export const SummaryPanel = ({
  puzzle,
  run,
  userStats,
  community,
  onInspectRound,
  onOpenArchive,
  onOpenForge,
  onPlayPractice,
}: SummaryPanelProps) => {
  const [sharing, setSharing] = useState(false);
  const [shared, setShared] = useState(Boolean(run.commented));

  const rankMeta = RANK_LABELS[run.rank] ?? RANK_LABELS['C']!;
  const maxHistCount = Math.max(
    1,
    ...community.histogram.map((b) => b.count)
  );

  const handleShareComment = async () => {
    setSharing(true);
    try {
      const payload: ShareCommentRequest = {
        puzzleTitle: puzzle.title,
        dayKey: puzzle.dayKey,
        avgAccuracy: run.avgAccuracy,
        rank: run.rank,
        streak: userStats.streak,
        percentile: community.percentile,
        totalPlayers: community.totalPlayers,
        rounds: run.rounds.map((r) => {
          const spec = puzzle.rounds[r.roundIndex];
          return {
            label: spec ? spec.shapeName : `Round ${r.roundIndex + 1}`,
            accuracy: r.accuracy,
          };
        }),
      };

      const res = await fetch('/api/share-comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as ShareCommentResponse;

      if (navigator.clipboard && json.markdown) {
        try {
          await navigator.clipboard.writeText(json.markdown);
        } catch {
          // Clipboard optional inside iframe
        }
      }

      if (json.ok) {
        setShared(true);
        safeShowToast('Posted spoiler-free score card to comments!');
      } else {
        safeShowToast(json.message || 'Score card copied to clipboard!');
      }
    } catch {
      const fallbackText = `🔪 ${puzzle.title} — ${run.avgAccuracy.toFixed(2)}% (${run.rank})`;
      try {
        await navigator.clipboard.writeText(fallbackText);
      } catch {
        // Ignore
      }
      safeShowToast('Score card copied to clipboard!');
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto space-y-3 animate-pop-in">
      {/* Hero Score Card */}
      <div
        className={`rounded-2xl border bg-gradient-to-br p-4 sm:p-5 ${rankMeta.bg}`}
      >
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-slate-950/80 border border-white/15 flex flex-col items-center justify-center shadow-xl">
              <span className={`text-2xl font-black leading-none ${rankMeta.color}`}>
                {run.rank}
              </span>
              <span className="text-[10px] text-slate-400 font-semibold mt-0.5">
                RANK
              </span>
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                {puzzle.title} · {rankMeta.title}
              </div>
              <div className="text-3xl sm:text-4xl font-black text-white tabular-nums tracking-tight">
                {run.avgAccuracy.toFixed(2)}%
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                {userStats.streak > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 font-bold">
                    🔥 {userStats.streak}-Day Streak
                  </span>
                )}
                {community.totalPlayers === 1 ? (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 font-bold">
                    👑 #1 on today’s board
                  </span>
                ) : community.totalPlayers > 1 ? (
                  <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200 font-semibold tabular-nums">
                    ⚡ Sharper than {community.percentile}% of {community.totalPlayers} blades
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleShareComment()}
            disabled={sharing || puzzle.kind === 'practice'}
            className="w-full sm:w-auto px-5 py-3 rounded-xl font-extrabold text-xs sm:text-sm text-white bg-gradient-to-r from-[#FF4500] to-amber-500 hover:brightness-110 active:scale-[0.98] disabled:opacity-50 shadow-lg shadow-orange-600/30 cursor-pointer transition"
          >
            {puzzle.kind === 'practice'
              ? 'Practice Run Complete'
              : sharing
                ? 'Posting…'
                : shared
                  ? '✓ Shared to Comments (Post Again)'
                  : '💬 Post Score to Comments'}
          </button>
        </div>

        {/* Clickable Per-Round Breakdown (jump directly to Ghost Heatmap!) */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          {run.rounds.map((r) => {
            const spec = puzzle.rounds[r.roundIndex];
            const ghosts = community.ghostCutsByRound[r.roundIndex]?.length ?? 0;
            return (
              <button
                key={r.roundIndex}
                type="button"
                onClick={() => onInspectRound(r.roundIndex)}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/65 hover:bg-slate-950/90 border border-white/10 text-left transition cursor-pointer group"
              >
                <div>
                  <div className="text-[11px] text-slate-400 font-semibold">
                    R{r.roundIndex + 1} · {spec?.shapeName ?? 'Shape'}
                  </div>
                  <div className="text-sm font-extrabold text-white tabular-nums">
                    {r.accuracy.toFixed(2)}%{' '}
                    <span className="text-xs text-amber-300">({r.rank})</span>
                  </div>
                </div>
                <span className="text-[10px] font-bold text-sky-300 group-hover:translate-x-0.5 transition">
                  {ghosts > 0 ? `${ghosts} ghosts →` : 'Inspect →'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Two-Column Community Insights: Bell Curve Histogram + Snoovatar Leaderboard */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Precision Bell Curve */}
        <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              📊 Community Precision Curve
            </h3>
            <span className="text-[11px] text-slate-400 tabular-nums">
              Avg: {community.averageAccuracy > 0 ? `${community.averageAccuracy.toFixed(1)}%` : '—'}
            </span>
          </div>
          <div className="flex items-end gap-2 h-28 pt-2">
            {community.histogram.map((b) => {
              const isUserBucket =
                run.avgAccuracy >= b.min && run.avgAccuracy < b.max;
              const heightPct = Math.max(
                8,
                Math.round((b.count / maxHistCount) * 100)
              );
              return (
                <div
                  key={b.label}
                  className="flex-1 flex flex-col items-center justify-end h-full gap-1"
                >
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {b.count > 0 ? b.count : ''}
                  </span>
                  <div
                    className={`w-full rounded-t-lg transition-all ${
                      isUserBucket
                        ? 'bg-gradient-to-t from-[#FF4500] to-amber-400 shadow-[0_0_14px_rgba(255,69,0,0.5)]'
                        : 'bg-slate-700/80'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                  <span
                    className={`text-[9px] font-bold whitespace-nowrap ${
                      isUserBucket ? 'text-orange-300' : 'text-slate-500'
                    }`}
                  >
                    {b.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Blades Leaderboard */}
        <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              🏆 Top Blades Today
            </h3>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {community.totalPlayers} total
            </span>
          </div>
          {community.leaderboard.length === 0 ? (
            <div className="text-xs text-slate-400 py-8 text-center">
              Play today’s puzzle to claim the #1 blade!
            </div>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {community.leaderboard.slice(0, 6).map((entry) => {
                const isMe = entry.username === userStats.username;
                return (
                  <div
                    key={entry.username}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs ${
                      isMe
                        ? 'bg-orange-500/20 border border-orange-400/40'
                        : 'bg-slate-950/60 border border-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-5 text-center font-black tabular-nums ${
                          entry.rank === 1
                            ? 'text-amber-300'
                            : entry.rank === 2
                              ? 'text-slate-200'
                              : entry.rank === 3
                                ? 'text-orange-400'
                                : 'text-slate-500'
                        }`}
                      >
                        #{entry.rank}
                      </span>
                      {entry.snoovatarUrl ? (
                        <img
                          src={entry.snoovatarUrl}
                          alt={entry.username}
                          className="w-5 h-5 rounded-full object-cover bg-slate-800 shrink-0"
                        />
                      ) : (
                        <span className="w-5 h-5 rounded-full bg-slate-800 text-[10px] font-bold flex items-center justify-center text-slate-300 shrink-0">
                          {entry.username.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <span className="font-semibold text-slate-100 truncate">
                        u/{entry.username}
                      </span>
                    </div>
                    <span className="font-extrabold text-emerald-300 tabular-nums shrink-0">
                      {entry.accuracy.toFixed(2)}%
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Next Actions Footer */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={onOpenArchive}
          className="py-2.5 px-3 rounded-xl text-xs font-bold bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
        >
          📅 7-Day Archive
        </button>
        <button
          type="button"
          onClick={onPlayPractice}
          className="py-2.5 px-3 rounded-xl text-xs font-bold bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
        >
          ⚡ Endless Practice
        </button>
        <button
          type="button"
          onClick={onOpenForge}
          className="py-2.5 px-3 rounded-xl text-xs font-bold bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 cursor-pointer"
        >
          🛠️ Forge a Shape
        </button>
      </div>
    </div>
  );
};
