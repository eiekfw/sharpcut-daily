import { useEffect, useRef, type PointerEvent } from 'react';
import {
  BOARD_SIZE,
  evaluateSliceState,
  extendLineToBounds,
  findLinePolygonIntersections,
  lineIntersectsPin,
  visualLabelPoint,
  type CutLine,
  type Point,
  type Polygon,
} from '../../shared/geometry';
import type { GhostCutRecord } from '../../shared/api';
import type { RoundSpec } from '../../shared/puzzles';
import { playAimTick, playBlockedBuzz, playSliceWhoosh } from '../sound';

type SparkParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
};

type ConfettiRibbon = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  w: number;
  h: number;
  color: string;
  life: number;
  maxLife: number;
};

type SliceCanvasProps = {
  round: RoundSpec;
  cuts: CutLine[];
  locked: boolean;
  celebrateBurst?: number;
  ghostCuts: GhostCutRecord[];
  showGhosts: boolean;
  optimalCut: CutLine | null;
  showOptimal: boolean;
  onCommitCut: (cut: CutLine) => void;
  onMissHint: (message: string) => void;
};

const PIECE_TINTS = [
  'rgba(255, 255, 255, 0.08)',
  'rgba(15, 23, 42, 0.14)',
  'rgba(56, 189, 248, 0.14)',
  'rgba(250, 204, 21, 0.12)',
];

function drawPolygonPath(ctx: CanvasRenderingContext2D, poly: Polygon): void {
  if (poly.length < 3) return;
  const first = poly[0];
  if (!first) return;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < poly.length; i++) {
    const pt = poly[i];
    if (pt) ctx.lineTo(pt.x, pt.y);
  }
  ctx.closePath();
}

export const SliceCanvas = ({
  round,
  cuts,
  locked,
  celebrateBurst = 0,
  ghostCuts,
  showGhosts,
  optimalCut,
  showOptimal,
  onCommitCut,
  onMissHint,
}: SliceCanvasProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef<{ start: Point; current: Point; pointerId: number } | null>(
    null
  );
  const particlesRef = useRef<SparkParticle[]>([]);
  const confettiRef = useRef<ConfettiRibbon[]>([]);
  const flashAlphaRef = useRef(0);
  const lastCutLineRef = useRef<CutLine | null>(null);
  const shakeRef = useRef(0);
  const separationRef = useRef(0);
  const prevCutCountRef = useRef(0);

  // Trigger celebratory golden-vermilion confetti ribbons on S / S+ ranks
  useEffect(() => {
    if (celebrateBurst <= 0) return;
    const colors = ['#FF4500', '#FBBF24', '#38BDF8', '#10B981', '#F472B6', '#FFFFFF'];
    const burst: ConfettiRibbon[] = [];
    for (let i = 0; i < 46; i++) {
      const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.1;
      const speed = 7 + Math.random() * 14;
      burst.push({
        x: 500 + (Math.random() - 0.5) * 160,
        y: 360 + (Math.random() - 0.5) * 90,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.28,
        w: 11 + Math.random() * 10,
        h: 6 + Math.random() * 6,
        color: colors[i % colors.length] ?? '#FBBF24',
        life: 1,
        maxLife: 65 + Math.random() * 35,
      });
    }
    confettiRef.current = [...confettiRef.current, ...burst];
  }, [celebrateBurst]);

  // Trigger dramatic separation spring & spark burst whenever a new cut lands
  useEffect(() => {
    if (cuts.length > prevCutCountRef.current) {
      const latest = cuts[cuts.length - 1];
      if (latest) {
        lastCutLineRef.current = latest;
        flashAlphaRef.current = 1;
        shakeRef.current = 1;
        const hits = findLinePolygonIntersections(round.polygon, latest);
        const sparks: SparkParticle[] = [];
        const origins =
          hits.length > 0
            ? hits
            : [
                {
                  x: (latest.a.x + latest.b.x) * 0.5,
                  y: (latest.a.y + latest.b.y) * 0.5,
                },
              ];

        for (const origin of origins) {
          for (let i = 0; i < 14; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 2.5 + Math.random() * 7.5;
            sparks.push({
              x: origin.x,
              y: origin.y,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              life: 1,
              maxLife: 24 + Math.random() * 18,
              color: i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? '#38BDF8' : '#FBBF24',
              size: 3 + Math.random() * 5,
            });
          }
        }
        particlesRef.current = [...particlesRef.current, ...sparks];
      }
    } else if (cuts.length === 0) {
      separationRef.current = 0;
      particlesRef.current = [];
      confettiRef.current = [];
      lastCutLineRef.current = null;
      flashAlphaRef.current = 0;
    }
    prevCutCountRef.current = cuts.length;
  }, [cuts, round.polygon]);

  // Reset animation state on round change
  useEffect(() => {
    draggingRef.current = null;
    separationRef.current = cuts.length > 0 ? 1 : 0;
    prevCutCountRef.current = cuts.length;
  }, [round.shapeId, round.roundIndex, cuts.length]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frameId = 0;
    let time = 0;

    const evaluation = evaluateSliceState(
      round.polygon,
      cuts,
      round.targets,
      round.pin
    );

    const render = () => {
      time += 0.035;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelSize = Math.max(200, Math.round(rect.width * dpr));
      if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
        canvas.width = pixelSize;
        canvas.height = pixelSize;
      }

      const scale = pixelSize / BOARD_SIZE;
      ctx.save();
      ctx.scale(scale, scale);

      // Smooth spring towards separated pieces when cuts exist
      const targetSep = cuts.length > 0 ? 1 : 0;
      separationRef.current += (targetSep - separationRef.current) * 0.16;

      // Damped micro-shake
      let shakeX = 0;
      let shakeY = 0;
      if (shakeRef.current > 0.02) {
        shakeX = (Math.random() - 0.5) * 14 * shakeRef.current;
        shakeY = (Math.random() - 0.5) * 14 * shakeRef.current;
        shakeRef.current *= 0.82;
      } else {
        shakeRef.current = 0;
      }

      ctx.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);
      ctx.translate(shakeX, shakeY);

      // 1. Studio radial backdrop + drafting grid
      const bgGrad = ctx.createRadialGradient(500, 480, 60, 500, 500, 620);
      bgGrad.addColorStop(0, '#162038');
      bgGrad.addColorStop(1, '#0A0E19');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(-30, -30, BOARD_SIZE + 60, BOARD_SIZE + 60);

      // Drafting grid hairlines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
      ctx.lineWidth = 1.5;
      for (let g = 100; g < BOARD_SIZE; g += 100) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, BOARD_SIZE);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, g);
        ctx.lineTo(BOARD_SIZE, g);
        ctx.stroke();
      }

      // Subtle center crosshair ticks
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(482, 500);
      ctx.lineTo(518, 500);
      ctx.moveTo(500, 482);
      ctx.lineTo(500, 518);
      ctx.stroke();

      // 2. Render polygon pieces (either intact or physically separated along cut normals)
      const piecesToDraw = evaluation.pieces.length > 0 ? evaluation.pieces : [round.polygon];
      const baseGrad = ctx.createLinearGradient(150, 150, 850, 850);
      baseGrad.addColorStop(0, round.palette.fillStart);
      baseGrad.addColorStop(1, round.palette.fillEnd);

      const boardCenter = visualLabelPoint(round.polygon);

      piecesToDraw.forEach((piece, idx) => {
        const pieceCenter = visualLabelPoint(piece);
        // Push each piece gently away from the original centroid proportional to separation
        let offsetX = 0;
        let offsetY = 0;
        if (piecesToDraw.length > 1 && separationRef.current > 0.005) {
          const vx = pieceCenter.x - boardCenter.x;
          const vy = pieceCenter.y - boardCenter.y;
          const dist = Math.hypot(vx, vy) || 1;
          const push = 24 * separationRef.current;
          offsetX = (vx / dist) * push;
          offsetY = (vy / dist) * push;
        }

        ctx.save();
        ctx.translate(offsetX, offsetY);

        // Soft studio drop shadow
        ctx.shadowColor = round.palette.glow;
        ctx.shadowBlur = 28;
        ctx.shadowOffsetY = 12;

        drawPolygonPath(ctx, piece);
        ctx.fillStyle = baseGrad;
        ctx.fill();

        // Subtle per-piece tint so separated slices visually pop
        ctx.shadowColor = 'transparent';
        if (piecesToDraw.length > 1) {
          ctx.fillStyle = PIECE_TINTS[idx % PIECE_TINTS.length] ?? 'transparent';
          ctx.fill();
        }

        // Crisp bevel stroke
        ctx.strokeStyle = round.palette.stroke;
        ctx.lineWidth = 6;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      });

      // 3. Community Ghost Cuts Overlay (real Redis player cuts!)
      if (showGhosts && ghostCuts.length > 0) {
        ctx.save();
        for (const ghost of ghostCuts) {
          const ext = extendLineToBounds({ a: ghost.a, b: ghost.b }, BOARD_SIZE);
          const alpha = ghost.accuracy >= 96 ? 0.42 : 0.22;
          ctx.strokeStyle =
            ghost.accuracy >= 96
              ? `rgba(56, 189, 248, ${alpha})`
              : `rgba(148, 163, 184, ${alpha})`;
          ctx.lineWidth = ghost.accuracy >= 96 ? 3.5 : 2.2;
          ctx.beginPath();
          ctx.moveTo(ext.a.x, ext.a.y);
          ctx.lineTo(ext.b.x, ext.b.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4. Exact Optimal Reference ("Par") Cut Line
      if (showOptimal && optimalCut) {
        const ext = extendLineToBounds(optimalCut, BOARD_SIZE);
        ctx.save();
        ctx.setLineDash([16, 12]);
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 4.5;
        ctx.shadowColor = 'rgba(253, 224, 71, 0.7)';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(ext.a.x, ext.a.y);
        ctx.lineTo(ext.b.x, ext.b.y);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Committed User Cuts
      for (const cut of cuts) {
        const ext = extendLineToBounds(cut, BOARD_SIZE);
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 4;
        ctx.shadowColor = 'rgba(56, 189, 248, 0.8)';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(ext.a.x, ext.a.y);
        ctx.lineTo(ext.b.x, ext.b.y);
        ctx.stroke();
        ctx.restore();
      }

      // 6. Forbidden Core Pin (Round 3 / UGC)
      if (round.pin) {
        const pin = round.pin;
        const dragging = draggingRef.current;
        const blockedNow =
          dragging !== null &&
          Math.hypot(
            dragging.current.x - dragging.start.x,
            dragging.current.y - dragging.start.y
          ) > 25 &&
          lineIntersectsPin({ a: dragging.start, b: dragging.current }, pin);

        const pulse = 1 + Math.sin(time * 2.2) * 0.08;
        ctx.save();
        // Danger aura
        ctx.beginPath();
        ctx.arc(pin.x, pin.y, pin.r * (blockedNow ? 1.48 : 1.25 * pulse), 0, Math.PI * 2);
        ctx.fillStyle = blockedNow
          ? 'rgba(244, 63, 94, 0.36)'
          : 'rgba(244, 63, 94, 0.16)';
        ctx.fill();

        // Obsidian metallic pin core
        ctx.beginPath();
        ctx.arc(pin.x, pin.y, pin.r, 0, Math.PI * 2);
        ctx.fillStyle = '#0F172A';
        ctx.fill();
        ctx.lineWidth = 7;
        ctx.strokeStyle = blockedNow ? '#FB7185' : '#F43F5E';
        ctx.stroke();

        // Crisp X emblem
        const cr = pin.r * 0.38;
        ctx.strokeStyle = '#FDA4AF';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pin.x - cr, pin.y - cr);
        ctx.lineTo(pin.x + cr, pin.y + cr);
        ctx.moveTo(pin.x + cr, pin.y - cr);
        ctx.lineTo(pin.x - cr, pin.y + cr);
        ctx.stroke();
        ctx.restore();
      }

      // 7. Live Aiming Laser while dragging
      const drag = draggingRef.current;
      if (drag && !locked) {
        const dragLen = Math.hypot(
          drag.current.x - drag.start.x,
          drag.current.y - drag.start.y
        );
        if (dragLen > 18) {
          const liveCut: CutLine = { a: drag.start, b: drag.current };
          const blocked = round.pin ? lineIntersectsPin(liveCut, round.pin) : false;
          const ext = extendLineToBounds(liveCut, BOARD_SIZE);

          ctx.save();
          // Outer laser glow
          ctx.strokeStyle = blocked
            ? 'rgba(244, 63, 94, 0.45)'
            : 'rgba(56, 189, 248, 0.45)';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.moveTo(ext.a.x, ext.a.y);
          ctx.lineTo(ext.b.x, ext.b.y);
          ctx.stroke();

          // Core sharp blade line
          ctx.setLineDash(blocked ? [18, 12] : [22, 10]);
          ctx.strokeStyle = blocked ? '#FDA4AF' : '#FFFFFF';
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(ext.a.x, ext.a.y);
          ctx.lineTo(ext.b.x, ext.b.y);
          ctx.stroke();
          ctx.setLineDash([]);

          // Perimeter intersection spark diamonds
          const hits = findLinePolygonIntersections(round.polygon, liveCut);
          for (const h of hits) {
            ctx.fillStyle = blocked ? '#F43F5E' : '#38BDF8';
            ctx.beginPath();
            ctx.arc(h.x, h.y, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(h.x, h.y, 5, 0, Math.PI * 2);
            ctx.fill();
          }

          // Finger anchor dots
          for (const anchor of [drag.start, drag.current]) {
            ctx.fillStyle = blocked ? '#F43F5E' : '#FBBF24';
            ctx.beginPath();
            ctx.arc(anchor.x, anchor.y, 9, 0, Math.PI * 2);
            ctx.fill();
          }

          // Blocked warning badge
          if (blocked && round.pin) {
            ctx.font = '800 28px Inter, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const bx = round.pin.x;
            const by = Math.max(70, round.pin.y - round.pin.r - 44);
            ctx.fillStyle = 'rgba(136, 19, 55, 0.92)';
            ctx.beginPath();
            ctx.roundRect(bx - 120, by - 24, 240, 48, 24);
            ctx.fill();
            ctx.strokeStyle = '#FB7185';
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.fillStyle = '#FFE4E6';
            ctx.fillText('BLOCKED BY PIN', bx, by + 1);
          }

          ctx.restore();
        }
      }

      // 8. Slice Flash Streak & Spark Particles
      if (flashAlphaRef.current > 0.02 && lastCutLineRef.current) {
        const ext = extendLineToBounds(lastCutLineRef.current, BOARD_SIZE);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${flashAlphaRef.current})`;
        ctx.lineWidth = 22 * flashAlphaRef.current;
        ctx.shadowColor = '#38BDF8';
        ctx.shadowBlur = 32;
        ctx.beginPath();
        ctx.moveTo(ext.a.x, ext.a.y);
        ctx.lineTo(ext.b.x, ext.b.y);
        ctx.stroke();
        ctx.restore();
        flashAlphaRef.current *= 0.84;
      }

      if (particlesRef.current.length > 0) {
        const alive: SparkParticle[] = [];
        for (const p of particlesRef.current) {
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.94;
          p.vy *= 0.94;
          p.life -= 1 / p.maxLife;
          if (p.life > 0) {
            alive.push(p);
            ctx.save();
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
        particlesRef.current = alive;
      }

      if (confettiRef.current.length > 0) {
        const aliveConfetti: ConfettiRibbon[] = [];
        for (const c of confettiRef.current) {
          c.x += c.vx;
          c.y += c.vy;
          c.vx *= 0.985;
          c.vy += 0.32;
          c.rot += c.vrot;
          c.life -= 1 / c.maxLife;
          if (c.life > 0 && c.y < BOARD_SIZE + 80) {
            aliveConfetti.push(c);
            ctx.save();
            ctx.globalAlpha = Math.min(1, c.life * 1.4);
            ctx.translate(c.x, c.y);
            ctx.rotate(c.rot);
            ctx.fillStyle = c.color;
            ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
            ctx.restore();
          }
        }
        confettiRef.current = aliveConfetti;
      }

      // 9. Exact Percentage Badges on Separated Pieces (only after at least 1 cut!)
      if (cuts.length > 0 && evaluation.pieces.length > 1 && separationRef.current > 0.25) {
        const badgeAlpha = Math.min(1, (separationRef.current - 0.25) / 0.55);
        evaluation.pieces.forEach((piece, idx) => {
          const pct = evaluation.percentages[idx] ?? 0;
          if (pct < 0.4) return;
          const pt = visualLabelPoint(piece);
          const vx = pt.x - boardCenter.x;
          const vy = pt.y - boardCenter.y;
          const dist = Math.hypot(vx, vy) || 1;
          const lx = pt.x + (vx / dist) * 24 * separationRef.current;
          const ly = pt.y + (vy / dist) * 24 * separationRef.current;

          const text = `${pct.toFixed(1)}%`;
          ctx.save();
          ctx.globalAlpha = badgeAlpha;
          ctx.font = '800 36px Inter, system-ui, sans-serif';
          const tw = ctx.measureText(text).width;
          const padX = 20;
          const boxW = tw + padX * 2;
          const boxH = 54;

          ctx.fillStyle = 'rgba(11, 15, 26, 0.86)';
          ctx.beginPath();
          ctx.roundRect(lx - boxW / 2, ly - boxH / 2, boxW, boxH, 16);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, lx, ly + 1);
          ctx.restore();
        });
      }

      // 10. Subtle "Drag anywhere to slice" onboarding hint before first cut
      if (cuts.length === 0 && !drag && !locked) {
        ctx.save();
        const hintAlpha = 0.55 + Math.sin(time * 2) * 0.2;
        ctx.globalAlpha = hintAlpha;
        ctx.font = '700 28px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#CBD5E1';
        ctx.textAlign = 'center';
        ctx.fillText('✂ Drag across the shape to slice', 500, 945);
        ctx.restore();
      }

      ctx.restore();
      frameId = window.requestAnimationFrame(render);
    };

    frameId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(frameId);
  }, [round, cuts, locked, ghostCuts, showGhosts, optimalCut, showOptimal]);

  const toBoardPoint = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * BOARD_SIZE,
      y: ((e.clientY - rect.top) / rect.height) * BOARD_SIZE,
    };
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (locked || cuts.length >= round.maxCuts) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toBoardPoint(e);
    draggingRef.current = { start: pt, current: pt, pointerId: e.pointerId };
    playAimTick();
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const drag = draggingRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    drag.current = toBoardPoint(e);
  };

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const drag = draggingRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    draggingRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const endPt = toBoardPoint(e);
    const length = Math.hypot(endPt.x - drag.start.x, endPt.y - drag.start.y);
    if (length < 36) {
      onMissHint('Drag longer across the shape to slice!');
      return;
    }

    const candidate: CutLine = { a: drag.start, b: endPt };

    if (round.pin && lineIntersectsPin(candidate, round.pin)) {
      playBlockedBuzz();
      onMissHint('Blade blocked by the red core pin — angle around it!');
      return;
    }

    const beforeEval = evaluateSliceState(
      round.polygon,
      cuts,
      round.targets,
      round.pin
    );
    const afterEval = evaluateSliceState(
      round.polygon,
      [...cuts, candidate],
      round.targets,
      round.pin
    );

    if (afterEval.pieces.length <= beforeEval.pieces.length) {
      playBlockedBuzz();
      onMissHint('Missed the shape — slice straight through it!');
      return;
    }

    playSliceWhoosh();
    onCommitCut(candidate);
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        draggingRef.current = null;
      }}
      className={`w-full h-full rounded-2xl border border-slate-700/80 shadow-2xl touch-none select-none ${
        locked ? 'cursor-default' : 'cursor-crosshair'
      }`}
    />
  );
};
