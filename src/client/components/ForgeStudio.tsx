import { useMemo, useState, type MouseEvent } from 'react';
import { safeNavigateTo, safeShowToast } from '../devvitSafe';
import {
  BOARD_SIZE,
  isSimplePolygon,
  pointInPolygon,
  type ForbiddenPin,
  type Point,
} from '../../shared/geometry';
import type { CreateUgcRequest, CreateUgcResponse } from '../../shared/api';
import {
  AVAILABLE_PALETTES,
  getPaletteById,
  ugcToPuzzleSet,
  type PuzzleSet,
} from '../../shared/puzzles';

type ForgeStudioProps = {
  username: string;
  onPlayLocalUgc: (puzzle: PuzzleSet) => void;
};

const PRESETS: { name: string; points: Point[]; pin?: ForbiddenPin }[] = [
  {
    name: 'Crystal Shard',
    points: [
      { x: 300, y: 170 },
      { x: 740, y: 240 },
      { x: 840, y: 580 },
      { x: 520, y: 840 },
      { x: 180, y: 610 },
    ],
  },
  {
    name: 'Stepped L-Blade',
    points: [
      { x: 200, y: 180 },
      { x: 470, y: 180 },
      { x: 470, y: 540 },
      { x: 820, y: 540 },
      { x: 820, y: 810 },
      { x: 200, y: 810 },
    ],
    pin: { x: 330, y: 360, r: 36 },
  },
  {
    name: 'Twin Fang',
    points: [
      { x: 170, y: 220 },
      { x: 420, y: 220 },
      { x: 500, y: 490 },
      { x: 580, y: 220 },
      { x: 830, y: 220 },
      { x: 750, y: 800 },
      { x: 250, y: 800 },
    ],
  },
];

const TARGET_MODES: { id: string; label: string; targets: number[]; maxCuts: number }[] = [
  { id: '50-50', label: '50 / 50 (1 Cut)', targets: [50, 50], maxCuts: 1 },
  { id: '70-30', label: '70 / 30 (1 Cut)', targets: [70, 30], maxCuts: 1 },
  { id: '33-33-33', label: '33 / 33 / 33 (2 Cuts)', targets: [33.33, 33.33, 33.34], maxCuts: 2 },
];

export const ForgeStudio = ({ username, onPlayLocalUgc }: ForgeStudioProps) => {
  const [points, setPoints] = useState<Point[]>(PRESETS[0]!.points);
  const [pin, setPin] = useState<ForbiddenPin | undefined>(undefined);
  const [tool, setTool] = useState<'vertex' | 'pin'>('vertex');
  const [title, setTitle] = useState('Crystal Shard');
  const [paletteId, setPaletteId] = useState('vermilion');
  const [targetModeId, setTargetModeId] = useState('50-50');
  const [submitting, setSubmitting] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);

  const palette = getPaletteById(paletteId);
  const targetMode =
    TARGET_MODES.find((t) => t.id === targetModeId) ?? TARGET_MODES[0]!;
  const validPolygon = useMemo(() => isSimplePolygon(points), [points]);

  const handleSvgClick = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rawX = ((e.clientX - rect.left) / rect.width) * BOARD_SIZE;
    const rawY = ((e.clientY - rect.top) / rect.height) * BOARD_SIZE;
    // Snap gently to 20px drafting grid
    const x = Math.max(80, Math.min(920, Math.round(rawX / 20) * 20));
    const y = Math.max(80, Math.min(920, Math.round(rawY / 20) * 20));

    if (tool === 'pin') {
      if (!validPolygon || !pointInPolygon({ x, y }, points)) {
        safeShowToast('Place the red pin inside your completed shape.');
        return;
      }
      setPin({ x, y, r: 36 });
      setPublishedUrl(null);
      return;
    }

    if (points.length >= 20) {
      safeShowToast('Maximum 20 vertices reached.');
      return;
    }
    setPoints((prev) => [...prev, { x, y }]);
    setPublishedUrl(null);
  };

  const handleApplyPreset = (idx: number) => {
    const preset = PRESETS[idx];
    if (!preset) return;
    setPoints(preset.points);
    setPin(preset.pin);
    setTitle(preset.name);
    setPublishedUrl(null);
  };

  const handlePlaytest = () => {
    if (!validPolygon) {
      safeShowToast('Draw a valid non-overlapping shape first.');
      return;
    }
    const puzzle = ugcToPuzzleSet({
      id: `ugc-preview-${Date.now()}`,
      title: title.trim() || 'My Custom Shape',
      creator: username,
      polygon: points,
      targets: targetMode.targets,
      maxCuts: targetMode.maxCuts,
      paletteId,
      ...(pin ? { pin } : {}),
    });
    onPlayLocalUgc(puzzle);
  };

  const handlePublish = async () => {
    if (!validPolygon) {
      safeShowToast('Shape edges cannot overlap and must have enough area.');
      return;
    }
    if (title.trim().length < 2) {
      safeShowToast('Give your challenge a name (at least 2 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const payload: CreateUgcRequest = {
        title: title.trim(),
        polygon: points,
        targets: targetMode.targets,
        maxCuts: targetMode.maxCuts,
        paletteId,
        ...(pin ? { pin } : {}),
      };

      const res = await fetch('/api/ugc/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as CreateUgcResponse;
      if (!res.ok || !json.ok) {
        safeShowToast(json.message || 'Could not publish custom post.');
        return;
      }
      safeShowToast(json.message);
      setPublishedUrl(json.postUrl ?? null);
    } catch {
      safeShowToast('Publish requires running inside Reddit — try Playtest now!');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col md:flex-row gap-3.5 w-full max-w-4xl mx-auto items-start">
      {/* Left: Interactive Forge Drafting Canvas */}
      <div className="flex flex-col items-center w-full md:w-[360px] shrink-0">
        <div className="relative w-full max-w-[350px] aspect-square rounded-2xl border border-slate-700/80 bg-[#0D1323] overflow-hidden shadow-2xl">
          <svg
            viewBox="0 0 1000 1000"
            onClick={handleSvgClick}
            className="w-full h-full cursor-crosshair select-none"
          >
            <defs>
              <linearGradient id="forgeFill" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={palette.fillStart} />
                <stop offset="100%" stopColor={palette.fillEnd} />
              </linearGradient>
            </defs>

            {/* Grid */}
            {Array.from({ length: 9 }, (_, i) => (i + 1) * 100).map((g) => (
              <g key={g} stroke="rgba(148,163,184,0.1)" strokeWidth="2">
                <line x1={g} y1={0} x2={g} y2={1000} />
                <line x1={0} y1={g} x2={1000} y2={g} />
              </g>
            ))}

            {/* Polygon Preview */}
            {points.length >= 3 && (
              <polygon
                points={points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="url(#forgeFill)"
                fillOpacity={validPolygon ? 0.85 : 0.3}
                stroke={validPolygon ? palette.stroke : '#F43F5E'}
                strokeWidth="8"
                strokeLinejoin="round"
              />
            )}

            {/* Open polyline for < 3 points */}
            {points.length === 2 && (
              <line
                x1={points[0]!.x}
                y1={points[0]!.y}
                x2={points[1]!.x}
                y2={points[1]!.y}
                stroke={palette.stroke}
                strokeWidth="6"
              />
            )}

            {/* Vertex handles */}
            {points.map((pt, idx) => (
              <g key={`${pt.x}-${pt.y}-${idx}`}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={15}
                  fill="#0B0F1A"
                  stroke={idx === 0 ? '#FBBF24' : '#38BDF8'}
                  strokeWidth="6"
                />
                <text
                  x={pt.x}
                  y={pt.y + 6}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="18"
                  fontWeight="700"
                >
                  {idx + 1}
                </text>
              </g>
            ))}

            {/* Optional Forbidden Pin */}
            {pin && (
              <g>
                <circle
                  cx={pin.x}
                  cy={pin.y}
                  r={pin.r}
                  fill="#0F172A"
                  stroke="#F43F5E"
                  strokeWidth="8"
                />
                <line
                  x1={pin.x - 14}
                  y1={pin.y - 14}
                  x2={pin.x + 14}
                  y2={pin.y + 14}
                  stroke="#FDA4AF"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
                <line
                  x1={pin.x + 14}
                  y1={pin.y - 14}
                  x2={pin.x - 14}
                  y2={pin.y + 14}
                  stroke="#FDA4AF"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
              </g>
            )}
          </svg>

          {/* Status overlay badge */}
          <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between text-[11px]">
            <span
              className={`px-2.5 py-1 rounded-full font-bold border ${
                validPolygon
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                  : 'bg-rose-500/20 border-rose-400/40 text-rose-200'
              }`}
            >
              {validPolygon
                ? `✓ Valid Shape (${points.length} pts)`
                : points.length < 3
                  ? `Tap ${3 - points.length} more corners`
                  : '✕ Edges overlap or too small'}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-slate-900/80 border border-slate-700 text-slate-300 font-semibold">
              {tool === 'vertex' ? 'Click: Add Corner' : 'Click: Place Pin'}
            </span>
          </div>
        </div>

        {/* Drawing Controls */}
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={() => setTool('vertex')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border transition ${
              tool === 'vertex'
                ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            + Add Corners
          </button>
          <button
            type="button"
            onClick={() => setTool('pin')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border transition ${
              tool === 'pin'
                ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            ✕ {pin ? 'Move Pin' : 'Add Pin'}
          </button>
          {pin && (
            <button
              type="button"
              onClick={() => setPin(undefined)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800/80 border border-slate-700 text-rose-300 hover:bg-slate-700 cursor-pointer"
            >
              Remove Pin
            </button>
          )}
          <button
            type="button"
            onClick={() => setPoints((prev) => prev.slice(0, -1))}
            disabled={points.length === 0}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800/80 border border-slate-700 text-slate-300 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={() => {
              setPoints([]);
              setPin(undefined);
            }}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800/80 border border-slate-700 text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Right: Metadata + Publish as Live Interactive Post */}
      <div className="flex flex-col justify-between flex-1 bg-slate-900/70 border border-slate-800 rounded-2xl p-4 gap-3">
        <div className="space-y-3">
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <span>🛠️ Community Shape Forge</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Design a custom polygon and publish it directly to the subreddit as a live playable Interactive Post!
            </p>
          </div>

          {/* Starter presets */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Quick Presets
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p, idx) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => handleApplyPreset(idx)}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {/* Shape Name */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Challenge Title
            </label>
            <input
              type="text"
              maxLength={48}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Impossible Boomerang"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-orange-500"
            />
          </div>

          {/* Target Split */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Target Ratio
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {TARGET_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setTargetModeId(m.id)}
                  className={`px-2 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition ${
                    targetModeId === m.id
                      ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                      : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Color Palette */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Material Color
            </div>
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_PALETTES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-label={p.id}
                  onClick={() => setPaletteId(p.id)}
                  className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                    paletteId === p.id
                      ? 'ring-2 ring-white scale-110'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{
                    background: `linear-gradient(135deg, ${p.fillStart}, ${p.fillEnd})`,
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-2 pt-2 border-t border-slate-800">
          {publishedUrl && (
            <button
              type="button"
              onClick={() => safeNavigateTo(publishedUrl)}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
            >
              🎉 Published! Open Your Live Challenge Post →
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handlePlaytest}
              disabled={!validPolygon}
              className="py-2.5 px-3 rounded-xl font-bold text-xs bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white disabled:opacity-40 cursor-pointer"
            >
              ▶ Playtest Now
            </button>
            <button
              type="button"
              onClick={() => void handlePublish()}
              disabled={!validPolygon || submitting}
              className="py-2.5 px-3 rounded-xl font-extrabold text-xs text-white bg-gradient-to-r from-[#FF4500] to-amber-500 hover:brightness-110 disabled:opacity-40 shadow-lg shadow-orange-600/25 cursor-pointer"
            >
              {submitting ? 'Publishing…' : '🚀 Post to Reddit'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
