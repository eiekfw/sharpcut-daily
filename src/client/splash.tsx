import './index.css';

import { StrictMode, useEffect, useState, type MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { SplashDataResponse } from '../shared/api';
import { getDailyPuzzleSet, getUtcDayKey } from '../shared/puzzles';
import { getSafeUsername, safeRequestExpandedMode } from './devvitSafe';

function polygonToSvgPoints(points: { x: number; y: number }[]): string {
  return points.map((p) => `${p.x},${p.y}`).join(' ');
}

export const Splash = () => {
  const [data, setData] = useState<SplashDataResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch('/api/splash');
        if (!res.ok) throw new Error('Splash API unavailable');
        const json = (await res.json()) as SplashDataResponse;
        if (active) setData(json);
      } catch {
        if (active) {
          const fallbackPuzzle = getDailyPuzzleSet(getUtcDayKey(), 'daily');
          setData({
            postId: 'local',
            username: getSafeUsername(),
            streak: 0,
            puzzle: fallbackPuzzle,
            totalPlayers: 0,
            topAccuracy: null,
            hasPlayedToday: false,
            userTodayAccuracy: null,
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const puzzle = data?.puzzle ?? getDailyPuzzleSet(getUtcDayKey(), 'daily');
  const firstRound = puzzle.rounds[0];
  const palette = firstRound?.palette;
  const isUgc = puzzle.kind === 'ugc';

  const handleLaunch = (e: MouseEvent<HTMLButtonElement>) => {
    safeRequestExpandedMode(e.nativeEvent, 'game');
  };

  return (
    <div className="relative flex flex-col justify-between min-h-full w-full px-5 py-4 bg-[#0B0F1A] text-slate-100 overflow-hidden select-none">
      {/* Subtle studio ambient glow */}
      <div
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[420px] h-[260px] rounded-full blur-3xl opacity-25"
        style={{
          background: palette
            ? `radial-gradient(circle, ${palette.fillStart}, transparent 70%)`
            : 'radial-gradient(circle, #FF4500, transparent 70%)',
        }}
      />

      {/* Top identity bar */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-gradient-to-br from-[#FF4500] to-amber-500 text-sm font-black shadow-md shadow-orange-500/30">
            ✦
          </span>
          <div className="leading-tight">
            <div className="text-xs font-extrabold tracking-widest uppercase text-orange-400">
              SharpCut Daily
            </div>
            <div className="text-[11px] text-slate-400">
              {isUgc
                ? `Community Cut by u/${puzzle.creator ?? 'Redditor'}`
                : `Daily #${puzzle.dayNumber} · 3 Precision Rounds`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {data && data.streak > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-400/30">
              🔥 {data.streak}
            </span>
          )}
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-800/80 text-slate-300 border border-slate-700/70">
            {isUgc ? 'UGC' : `Day #${puzzle.dayNumber}`}
          </span>
        </div>
      </div>

      {/* Center hero preview */}
      <div className="relative z-10 flex flex-col sm:flex-row items-center justify-center gap-5 my-3">
        {/* Live Shape Preview with scanning laser */}
        <div className="relative w-36 h-36 sm:w-40 sm:h-40 rounded-2xl bg-slate-900/90 border border-slate-700/70 shadow-2xl flex items-center justify-center overflow-hidden shrink-0">
          <div
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          />
          {firstRound && palette && (
            <svg viewBox="0 0 1000 1000" className="w-32 h-32 relative z-10 drop-shadow-lg">
              <defs>
                <linearGradient id="splashPolyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={palette.fillStart} />
                  <stop offset="100%" stopColor={palette.fillEnd} />
                </linearGradient>
              </defs>
              <polygon
                points={polygonToSvgPoints(firstRound.polygon)}
                fill="url(#splashPolyGrad)"
                stroke={palette.stroke}
                strokeWidth="16"
                strokeLinejoin="round"
              />
              {firstRound.pin && (
                <circle
                  cx={firstRound.pin.x}
                  cy={firstRound.pin.y}
                  r={firstRound.pin.r}
                  fill="#0F172A"
                  stroke="#F43F5E"
                  strokeWidth="16"
                />
              )}
            </svg>
          )}
          {/* Animated laser sweep */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden z-20">
            <div className="animate-laser-sweep w-[220%] h-[3px] bg-gradient-to-r from-transparent via-cyan-300 to-transparent shadow-[0_0_16px_#38BDF8] absolute top-1/2 -left-1/2" />
          </div>
        </div>

        {/* Copy + Live Stats */}
        <div className="flex flex-col items-center sm:items-start text-center sm:text-left max-w-xs">
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white leading-snug">
            {isUgc ? `"${puzzle.title}"` : `Can you eyeball 50 / 50?`}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-300 leading-relaxed">
            {isUgc
              ? `Slice u/${puzzle.creator}'s custom shape and compare your blade against the community.`
              : `Drag to slice "${firstRound?.shapeName ?? 'today’s shape'}" into exact ratios — then see every Redditor’s ghost cuts!`}
          </p>

          {/* Community metrics strip */}
          <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-700/70 text-slate-200 tabular-nums">
              {loading
                ? 'Loading live board…'
                : data && data.totalPlayers > 0
                  ? `👥 ${data.totalPlayers} ${data.totalPlayers === 1 ? 'blade' : 'blades'} sliced`
                  : '⚡ Be first on today’s board'}
            </span>
            {data?.topAccuracy !== null && data?.topAccuracy !== undefined && (
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-semibold tabular-nums">
                🏆 Top {data.topAccuracy.toFixed(2)}%
              </span>
            )}
            {data?.hasPlayedToday && data.userTodayAccuracy !== null && (
              <span className="px-2.5 py-1 rounded-lg bg-orange-500/20 border border-orange-400/40 text-orange-200 font-bold tabular-nums">
                ✓ Your Cut: {data.userTodayAccuracy.toFixed(2)}%
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Primary Action CTA */}
      <div className="relative z-10 flex items-center justify-center pt-1">
        <button
          type="button"
          onClick={handleLaunch}
          className="group inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full font-extrabold text-sm sm:text-base tracking-wide text-white bg-gradient-to-r from-[#FF4500] via-orange-500 to-amber-500 hover:brightness-110 active:scale-[0.98] transition-all shadow-lg shadow-orange-600/35 cursor-pointer"
        >
          <span>
            {data?.hasPlayedToday
              ? 'View Ghost Heatmap & Archive'
              : isUgc
                ? 'Slice Community Challenge'
                : "Slice Today's Puzzle"}
          </span>
          <span className="transition-transform group-hover:translate-x-0.5">→</span>
        </button>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
