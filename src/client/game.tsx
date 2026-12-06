import './index.css';

import { StrictMode, useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { getSafeUsername, safeShowToast } from './devvitSafe';
import type {
  CommunityStats,
  GameInitResponse,
  RoundPlayResult,
  SavedRun,
  SubmitRunRequest,
  SubmitRunResponse,
  UserStats,
} from '../shared/api';
import {
  evaluateSliceState,
  findOptimalSingleCut,
  getRankTier,
  type CutLine,
} from '../shared/geometry';
import {
  dayKeyToNumber,
  getDailyPuzzleSet,
  getPracticePuzzleSet,
  getRecentDayKeys,
  getUtcDayKey,
  type PuzzleSet,
} from '../shared/puzzles';
import { ForgeStudio } from './components/ForgeStudio';
import { SliceCanvas } from './components/SliceCanvas';
import { SummaryPanel } from './components/SummaryPanel';
import {
  isSoundMuted,
  playRankChime,
  playVictoryFanfare,
  setSoundMuted,
} from './sound';

type TabMode = 'play' | 'archive' | 'forge' | 'ranks';

const EMPTY_COMMUNITY: CommunityStats = {
  totalPlayers: 0,
  averageAccuracy: 0,
  percentile: 100,
  leaderboard: [],
  histogram: [
    { label: '<75%', min: 0, max: 75, count: 0 },
    { label: '75-85%', min: 75, max: 85, count: 0 },
    { label: '85-90%', min: 85, max: 90, count: 0 },
    { label: '90-95%', min: 90, max: 95, count: 0 },
    { label: '95-98.5%', min: 95, max: 98.5, count: 0 },
    { label: '98.5%+', min: 98.5, max: 100.1, count: 0 },
  ],
  ghostCutsByRound: {},
};

export const GameApp = () => {
  const [tab, setTab] = useState<TabMode>('play');
  const [loading, setLoading] = useState(true);
  const [muted, setMuted] = useState(isSoundMuted());
  const [showHelp, setShowHelp] = useState(false);

  const [userStats, setUserStats] = useState<UserStats>(() => ({
    username: getSafeUsername(),
    streak: 0,
    bestStreak: 0,
    gamesPlayed: 0,
    avgAccuracy: 0,
  }));
  const [puzzle, setPuzzle] = useState<PuzzleSet>(() =>
    getDailyPuzzleSet(getUtcDayKey(), 'daily')
  );
  const [recentDayKeys, setRecentDayKeys] = useState<string[]>(() =>
    getRecentDayKeys(7)
  );
  const [community, setCommunity] = useState<CommunityStats>(EMPTY_COMMUNITY);
  const [savedRun, setSavedRun] = useState<SavedRun | null>(null);

  // Active gameplay state
  const [roundIdx, setRoundIdx] = useState(0);
  const [cutsByRound, setCutsByRound] = useState<Record<number, CutLine[]>>({});
  const [resultsByRound, setResultsByRound] = useState<
    Record<number, RoundPlayResult>
  >({});
  const [showSummary, setShowSummary] = useState(false);
  const [showGhosts, setShowGhosts] = useState(true);
  const [showOptimal, setShowOptimal] = useState(false);
  const [hintBanner, setHintBanner] = useState<string | null>(null);
  const [practiceCounter, setPracticeCounter] = useState(1);
  const [celebrateBurst, setCelebrateBurst] = useState(0);

  const applyLoadedPayload = useCallback((data: GameInitResponse) => {
    setUserStats(data.userStats);
    setPuzzle(data.puzzle);
    setRecentDayKeys(data.recentDayKeys);
    setCommunity(data.community);
    setSavedRun(data.savedRun);
    setTab('play');
    setShowOptimal(false);

    if (data.savedRun) {
      const mappedCuts: Record<number, CutLine[]> = {};
      const mappedResults: Record<number, RoundPlayResult> = {};
      for (const r of data.savedRun.rounds) {
        mappedCuts[r.roundIndex] = r.cuts;
        mappedResults[r.roundIndex] = r;
      }
      setCutsByRound(mappedCuts);
      setResultsByRound(mappedResults);
      setRoundIdx(0);
      setShowSummary(true);
    } else {
      setCutsByRound({});
      setResultsByRound({});
      setRoundIdx(0);
      setShowSummary(false);
    }
  }, []);

  const applyLocalFallback = useCallback((dayKey?: string) => {
    const targetDay = dayKey ?? getUtcDayKey();
    const localPuzzle = getDailyPuzzleSet(
      targetDay,
      targetDay === getUtcDayKey() ? 'daily' : 'archive'
    );
    setPuzzle(localPuzzle);
    setRecentDayKeys(getRecentDayKeys(7));
    setSavedRun(null);
    setCutsByRound({});
    setResultsByRound({});
    setRoundIdx(0);
    setShowSummary(false);
    setTab('play');
  }, []);

  const loadFromServer = useCallback(
    async (dayKey?: string) => {
      setLoading(true);
      try {
        const url = dayKey
          ? `/api/init?dayKey=${encodeURIComponent(dayKey)}`
          : '/api/init';
        const res = await fetch(url);
        if (!res.ok) throw new Error('Init API unavailable');
        const data = (await res.json()) as GameInitResponse;
        applyLoadedPayload(data);
      } catch {
        applyLocalFallback(dayKey);
      } finally {
        setLoading(false);
      }
    },
    [applyLoadedPayload, applyLocalFallback]
  );

  useEffect(() => {
    let active = true;
    const initialLoad = async () => {
      try {
        const res = await fetch('/api/init');
        if (!res.ok) throw new Error('Init API unavailable');
        const data = (await res.json()) as GameInitResponse;
        if (active) applyLoadedPayload(data);
      } catch {
        if (active) applyLocalFallback();
      } finally {
        if (active) setLoading(false);
      }
    };
    void initialLoad();
    return () => {
      active = false;
    };
  }, [applyLoadedPayload, applyLocalFallback]);

  const currentRound = puzzle.rounds[roundIdx] ?? puzzle.rounds[0]!;
  const currentCuts = useMemo(
    () => cutsByRound[roundIdx] ?? [],
    [cutsByRound, roundIdx]
  );
  const currentResult = resultsByRound[roundIdx] ?? null;
  const roundDone = currentResult !== null;

  const optimalCut = useMemo(() => {
    if (!roundDone) return null;
    return findOptimalSingleCut(
      currentRound.polygon,
      currentRound.targets,
      currentRound.pin
    );
  }, [roundDone, currentRound]);

  const ghostCutsForRound = community.ghostCutsByRound[roundIdx] ?? [];

  const triggerHint = useCallback((msg: string) => {
    setHintBanner(msg);
    window.setTimeout(() => {
      setHintBanner((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  const finishEntireSet = useCallback(
    async (allResults: Record<number, RoundPlayResult>) => {
      const ordered = puzzle.rounds
        .map((r) => allResults[r.roundIndex])
        .filter((x): x is RoundPlayResult => x !== undefined);

      const avgAccuracy =
        ordered.length > 0
          ? Math.round(
              (ordered.reduce((sum, r) => sum + r.accuracy, 0) / ordered.length) *
                100
            ) / 100
          : 0;

      const localRun: SavedRun = {
        dayKey: puzzle.dayKey,
        avgAccuracy,
        rank: getRankTier(avgAccuracy),
        rounds: ordered,
        completedAt: Date.now(),
      };

      playVictoryFanfare();

      if (puzzle.kind === 'practice') {
        setSavedRun(localRun);
        setShowSummary(true);
        return;
      }

      try {
        const payload: SubmitRunRequest = {
          puzzleId: puzzle.id,
          dayKey: puzzle.dayKey,
          kind: puzzle.kind,
          rounds: ordered,
        };
        const res = await fetch('/api/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error('Submit unavailable');
        const json = (await res.json()) as SubmitRunResponse;
        setSavedRun(json.savedRun);
        setUserStats(json.userStats);
        setCommunity(json.community);
        setShowSummary(true);
      } catch {
        // Local fallback when outside Reddit
        setSavedRun(localRun);
        setCommunity((prev) => ({
          ...prev,
          totalPlayers: Math.max(1, prev.totalPlayers + 1),
          averageAccuracy: localRun.avgAccuracy,
          histogram: prev.histogram.map((b) =>
            localRun.avgAccuracy >= b.min && localRun.avgAccuracy < b.max
              ? { ...b, count: b.count + 1 }
              : b
          ),
          leaderboard: [
            {
              rank: 1,
              username: userStats.username,
              accuracy: localRun.avgAccuracy,
            },
          ],
        }));
        setShowSummary(true);
      }
    },
    [puzzle, userStats.username]
  );

  const handleCommitCut = useCallback(
    (cut: CutLine) => {
      if (roundDone) return;
      const nextCuts = [...currentCuts, cut];
      const nextCutsMap = { ...cutsByRound, [roundIdx]: nextCuts };
      setCutsByRound(nextCutsMap);
      setHintBanner(null);

      if (nextCuts.length >= currentRound.maxCuts) {
        const evaluation = evaluateSliceState(
          currentRound.polygon,
          nextCuts,
          currentRound.targets,
          currentRound.pin
        );
        const result: RoundPlayResult = {
          roundIndex: currentRound.roundIndex,
          cuts: nextCuts,
          percentages: evaluation.percentages,
          accuracy: evaluation.accuracy,
          rank: evaluation.rank,
        };
        const nextResults = { ...resultsByRound, [roundIdx]: result };
        setResultsByRound(nextResults);
        playRankChime(evaluation.rank);
        if (evaluation.rank === 'S+' || evaluation.rank === 'S') {
          setCelebrateBurst((n) => n + 1);
        }

        // If this was the final round in a 1-round UGC puzzle, still let user admire the slice before clicking View Results
      }
    },
    [currentCuts, currentRound, cutsByRound, resultsByRound, roundDone, roundIdx]
  );

  const handleNextOrFinish = () => {
    setShowOptimal(false);
    if (roundIdx + 1 < puzzle.rounds.length) {
      setRoundIdx(roundIdx + 1);
    } else if (savedRun) {
      setShowSummary(true);
    } else {
      void finishEntireSet(resultsByRound);
    }
  };

  const handleStartPractice = () => {
    const nextSeed = practiceCounter + 1;
    setPracticeCounter(nextSeed);
    const practice = getPracticePuzzleSet(nextSeed);
    setPuzzle(practice);
    setSavedRun(null);
    setCutsByRound({});
    setResultsByRound({});
    setRoundIdx(0);
    setShowSummary(false);
    setShowOptimal(false);
    setTab('play');
    safeShowToast(`Practice Studio #${nextSeed} ready!`);
  };

  const canRetryCurrentRound =
    puzzle.kind === 'practice' || puzzle.id.startsWith('ugc-preview-');

  const handleRetryCurrentRound = () => {
    setCutsByRound((prev) => {
      const next = { ...prev };
      delete next[roundIdx];
      return next;
    });
    setResultsByRound((prev) => {
      const next = { ...prev };
      delete next[roundIdx];
      return next;
    });
    setShowOptimal(false);
    setHintBanner(null);
  };

  const handlePlayLocalUgc = (customPuzzle: PuzzleSet) => {
    setPuzzle(customPuzzle);
    setSavedRun(null);
    setCutsByRound({});
    setResultsByRound({});
    setRoundIdx(0);
    setShowSummary(false);
    setShowOptimal(false);
    setTab('play');
  };

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const targetsFormatted = currentRound.targets
    .map((t) => `${Math.round(t)}%`)
    .join(' · ');

  return (
    <div className="flex flex-col h-full w-full bg-[#0B0F1A] text-slate-100 overflow-hidden">
      {/* Compact Top Studio HUD (responsive 2-row on mobile so titles never truncate) */}
      <header className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-3 sm:px-5 py-2 border-b border-slate-800/90 bg-slate-950/80 backdrop-blur">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#FF4500] to-amber-500 flex items-center justify-center text-sm font-black shadow shadow-orange-600/30 shrink-0">
              ✦
            </span>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black tracking-tight text-white truncate">
                {puzzle.title}
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                {puzzle.kind === 'ugc'
                  ? `Forged by u/${puzzle.creator ?? 'Redditor'}`
                  : puzzle.kind === 'practice'
                    ? 'Endless Practice · Unranked'
                    : `u/${userStats.username}${userStats.streak > 0 ? ` · 🔥 ${userStats.streak} streak` : ''}`}
              </div>
            </div>
          </div>

          {/* Mobile-only right utility buttons */}
          <div className="flex sm:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleSound}
              title={muted ? 'Unmute SFX' : 'Mute SFX'}
              className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 text-xs flex items-center justify-center cursor-pointer"
            >
              {muted ? '🔇' : '🔊'}
            </button>
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              title="How to Play"
              className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 text-xs font-extrabold text-slate-300 flex items-center justify-center cursor-pointer"
            >
              ?
            </button>
          </div>
        </div>

        {/* Navigation Pills */}
        <nav className="grid grid-cols-4 sm:flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800">
          {(
            [
              { id: 'play', label: 'Slice' },
              { id: 'archive', label: 'Archive' },
              { id: 'forge', label: 'Forge' },
              { id: 'ranks', label: 'Ranks' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer text-center ${
                tab === item.id
                  ? 'bg-[#FF4500] text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Desktop Utility Buttons */}
        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleSound}
            title={muted ? 'Unmute SFX' : 'Mute SFX'}
            className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-600 text-xs flex items-center justify-center cursor-pointer"
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            title="How to Play"
            className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-600 text-xs font-extrabold text-slate-300 flex items-center justify-center cursor-pointer"
          >
            ?
          </button>
        </div>
      </header>

      {/* Main Scrollable Content Stage */}
      <main className="flex-1 overflow-y-auto px-3 sm:px-5 py-3 flex flex-col">
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-400">
            <div className="w-10 h-10 rounded-full border-2 border-orange-500 border-t-transparent animate-spin" />
            <div className="text-xs font-semibold tracking-wide">
              Sharpening today’s blade…
            </div>
          </div>
        ) : tab === 'forge' ? (
          <ForgeStudio
            username={userStats.username}
            onPlayLocalUgc={handlePlayLocalUgc}
          />
        ) : tab === 'archive' ? (
          <div className="w-full max-w-2xl mx-auto space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black text-white">
                  📅 Daily Archive & Practice
                </h2>
                <p className="text-xs text-slate-400">
                  Play any of the past 7 daily sets or jump into unlimited Practice Studio rounds.
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartPractice}
                className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-sky-500 to-indigo-500 hover:brightness-110 cursor-pointer shrink-0"
              >
                ⚡ Practice Studio
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {recentDayKeys.map((dk, idx) => {
                const previewSet = getDailyPuzzleSet(
                  dk,
                  idx === 0 ? 'daily' : 'archive'
                );
                const isSelected = puzzle.dayKey === dk;
                return (
                  <button
                    key={dk}
                    type="button"
                    onClick={() => void loadFromServer(dk)}
                    className={`flex items-center justify-between p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-orange-500/15 border-orange-400/60'
                        : 'bg-slate-900/80 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-white">
                          SharpCut #{dayKeyToNumber(dk)}
                        </span>
                        {idx === 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FF4500] text-white">
                            TODAY
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {dk} · {previewSet.rounds.map((r) => r.shapeName).join(' · ')}
                      </div>
                    </div>
                    <span className="text-sm text-orange-400 font-bold">→</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : tab === 'ranks' ? (
          <div className="w-full max-w-2xl mx-auto space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black text-white">
                  🏆 {puzzle.title} Leaderboard
                </h2>
                <p className="text-xs text-slate-400">
                  Live Redditors ranked by 3-round average precision · Powered by Devvit Redis
                </p>
              </div>
              <div className="text-right text-xs">
                <div className="font-extrabold text-amber-300">
                  🔥 {userStats.streak} Streak
                </div>
                <div className="text-slate-400 tabular-nums">
                  Career Avg: {userStats.avgAccuracy > 0 ? `${userStats.avgAccuracy.toFixed(1)}%` : '—'}
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 space-y-2">
              {community.leaderboard.length === 0 ? (
                <div className="text-center py-10 text-sm text-slate-400">
                  No slices recorded yet for this puzzle — finish your run to take #1!
                </div>
              ) : (
                community.leaderboard.map((entry) => {
                  const isMe = entry.username === userStats.username;
                  return (
                    <div
                      key={entry.username}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm ${
                        isMe
                          ? 'bg-orange-500/20 border border-orange-400/40'
                          : 'bg-slate-950/60 border border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-7 font-black tabular-nums text-amber-300">
                          #{entry.rank}
                        </span>
                        {entry.snoovatarUrl ? (
                          <img
                            src={entry.snoovatarUrl}
                            alt={entry.username}
                            className="w-7 h-7 rounded-full object-cover bg-slate-800"
                          />
                        ) : (
                          <span className="w-7 h-7 rounded-full bg-slate-800 text-xs font-bold flex items-center justify-center text-slate-300">
                            {entry.username.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <span className="font-bold text-white">
                          u/{entry.username}
                        </span>
                      </div>
                      <span className="font-black text-emerald-300 tabular-nums">
                        {entry.accuracy.toFixed(2)}%
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : showSummary && savedRun ? (
          <SummaryPanel
            puzzle={puzzle}
            run={savedRun}
            userStats={userStats}
            community={community}
            onInspectRound={(idx) => {
              setRoundIdx(idx);
              setShowSummary(false);
              setShowGhosts(true);
            }}
            onOpenArchive={() => setTab('archive')}
            onOpenForge={() => setTab('forge')}
            onPlayPractice={handleStartPractice}
          />
        ) : (
          /* ACTIVE SLICE STAGE */
          <div className="flex-1 flex flex-col items-center justify-between max-w-xl w-full mx-auto gap-2.5">
            {/* Round Progress & Objective Bar */}
            <div className="w-full flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                {/* Round pills */}
                <div className="flex items-center gap-1.5">
                  {puzzle.rounds.map((r) => {
                    const res = resultsByRound[r.roundIndex];
                    const active = r.roundIndex === roundIdx;
                    const canJump = Boolean(res) || Boolean(savedRun);
                    return (
                      <button
                        key={r.roundIndex}
                        type="button"
                        disabled={!canJump}
                        onClick={() => {
                          if (canJump) {
                            setRoundIdx(r.roundIndex);
                            setShowOptimal(false);
                          }
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition tabular-nums ${
                          active
                            ? 'bg-orange-500/25 border-orange-400 text-orange-200'
                            : res
                              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300 cursor-pointer'
                              : 'bg-slate-900 border-slate-800 text-slate-500'
                        }`}
                      >
                        R{r.roundIndex + 1}
                        {res ? ` · ${res.accuracy.toFixed(1)}%` : ''}
                      </button>
                    );
                  })}
                </div>

                {/* Target Ratio Pill */}
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-slate-900 border border-slate-700 text-slate-200 font-bold tabular-nums">
                    🎯 {targetsFormatted}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-slate-900 border border-slate-700 text-sky-300 font-bold tabular-nums">
                    ✂ {currentRound.maxCuts - currentCuts.length}/{currentRound.maxCuts}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 text-xs px-0.5">
                <span className="font-bold text-white">
                  {currentRound.shapeName}
                  {currentRound.pin && (
                    <span className="ml-2 text-[11px] text-rose-400 font-bold">
                      • Dodge Red Pin
                    </span>
                  )}
                </span>
                <span className="text-[11px] text-slate-400">
                  {currentRound.subtitle}
                </span>
              </div>
            </div>

            {/* Center Interactive Canvas */}
            <div className="relative w-full max-w-[390px] sm:max-w-[430px] aspect-square flex-shrink-0">
              <SliceCanvas
                round={currentRound}
                cuts={currentCuts}
                locked={roundDone}
                celebrateBurst={celebrateBurst}
                ghostCuts={ghostCutsForRound}
                showGhosts={roundDone && showGhosts}
                optimalCut={optimalCut}
                showOptimal={roundDone && showOptimal}
                onCommitCut={handleCommitCut}
                onMissHint={triggerHint}
              />

              {/* Miss / Pin Blocked Toast Banner inside board */}
              {hintBanner && (
                <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-rose-950/90 border border-rose-400/60 text-rose-100 text-xs font-bold shadow-lg whitespace-nowrap animate-pop-in">
                  {hintBanner}
                </div>
              )}

              {/* Live Result Badge Overlay once round completes */}
              {currentResult && (
                <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between animate-pop-in">
                  <div className="px-3 py-1.5 rounded-xl bg-slate-950/90 border border-white/15 backdrop-blur flex items-center gap-2 shadow-xl">
                    <span className="text-lg font-black text-amber-300">
                      {currentResult.rank}
                    </span>
                    <span className="text-sm font-black text-white tabular-nums">
                      {currentResult.accuracy.toFixed(2)}%
                    </span>
                  </div>
                  <div className="px-2.5 py-1 rounded-xl bg-slate-950/85 border border-slate-700/80 text-[11px] font-semibold text-slate-300 tabular-nums">
                    {currentResult.percentages
                      .map((p) => `${p.toFixed(1)}%`)
                      .join(' / ')}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Controls: Pre-Slice Status OR Post-Slice Ghost Overlay + Next Button */}
            <div className="w-full max-w-[430px] flex flex-col gap-2">
              {roundDone ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowGhosts((v) => !v)}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                          showGhosts
                            ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                      >
                        👻 Ghosts ({ghostCutsForRound.length})
                      </button>
                      {optimalCut && (
                        <button
                          type="button"
                          onClick={() => setShowOptimal((v) => !v)}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                            showOptimal
                              ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                              : 'bg-slate-900 border-slate-700 text-slate-400'
                          }`}
                        >
                          ✦ Par Line
                        </button>
                      )}
                      {canRetryCurrentRound && (
                        <button
                          type="button"
                          onClick={handleRetryCurrentRound}
                          className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border bg-slate-900 border-slate-700 text-slate-200 hover:border-slate-500 transition cursor-pointer"
                        >
                          ↺ Retry
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleNextOrFinish}
                      className="px-5 py-2 rounded-xl font-extrabold text-xs sm:text-sm text-white bg-gradient-to-r from-[#FF4500] to-amber-500 hover:brightness-110 active:scale-[0.98] shadow-lg shadow-orange-600/30 cursor-pointer"
                    >
                      {savedRun
                        ? 'Back to Summary →'
                        : roundIdx + 1 < puzzle.rounds.length
                          ? `Next: Round ${roundIdx + 2} →`
                          : 'See Results & Rank →'}
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/75 border border-slate-800 text-xs text-slate-300">
                  <span>
                    {currentRound.maxCuts === 2 && currentCuts.length === 1
                      ? '✨ Nice first slice! Make 1 more cut to finish all 3 pieces.'
                      : 'Drag a straight line across the shape to slice.'}
                  </span>
                  {currentCuts.length > 0 && (
                    <span className="text-[11px] font-bold text-sky-300 shrink-0 ml-2">
                      1 cut left
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Quick How-to-Play Overlay Modal */}
      {showHelp && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="max-w-sm w-full rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-3 shadow-2xl animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-white">
                🔪 How to Play SharpCut Daily
              </h3>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="text-slate-400 hover:text-white text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <ul className="text-xs text-slate-300 space-y-2 leading-relaxed">
              <li>
                <strong className="text-white">1. Drag to Slice:</strong> Draw a
                laser line across each daily shape to match the exact target area
                ratio (50/50, 33/33/33, or 70/30).
              </li>
              <li>
                <strong className="text-white">2. Dodge the Red Pin:</strong> In
                Round 3, your blade cannot touch the crimson core pin — find a
                clever angle around it!
              </li>
              <li>
                <strong className="text-white">3. Community Ghost Blades:</strong>{' '}
                After slicing, toggle <em>Ghosts</em> to see every Redditor’s real
                cut lines and <em>Par Line</em> to see mathematical perfection.
              </li>
              <li>
                <strong className="text-white">4. Forge & Share:</strong> Post your
                spoiler-free score card straight to the comments or forge your own
                shape as a new interactive Reddit post!
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="w-full py-2.5 rounded-xl font-extrabold text-xs text-white bg-[#FF4500] hover:brightness-110 cursor-pointer"
            >
              Got It — Let’s Slice!
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameApp />
  </StrictMode>
);
