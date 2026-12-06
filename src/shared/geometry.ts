export type Point = {
  x: number;
  y: number;
};

export type Polygon = Point[];

export type CutLine = {
  a: Point;
  b: Point;
};

export type ForbiddenPin = {
  x: number;
  y: number;
  r: number;
};

export type RankTier = 'S+' | 'S' | 'A' | 'B' | 'C';

export type SliceEvaluation = {
  pieces: Polygon[];
  areas: number[];
  percentages: number[];
  accuracy: number;
  rank: RankTier;
  didSplit: boolean;
  hitPin: boolean;
};

export const BOARD_SIZE = 1000;

/**
 * Signed area of a simple polygon using the Shoelace formula.
 * Positive when vertices are ordered counter-clockwise (math coords),
 * or clockwise in screen-down Y coords. We normalize consistently using signedArea > 0.
 */
export function signedArea(poly: Polygon): number {
  const n = poly.length;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % n];
    if (!p1 || !p2) continue;
    sum += p1.x * p2.y - p2.x * p1.y;
  }
  return sum * 0.5;
}

export function polygonArea(poly: Polygon): number {
  return Math.abs(signedArea(poly));
}

export function ensurePositiveOrientation(poly: Polygon): Polygon {
  if (signedArea(poly) < 0) {
    return [...poly].reverse();
  }
  return poly;
}

export function polygonCentroid(poly: Polygon): Point {
  const n = poly.length;
  if (n === 0) return { x: 500, y: 500 };
  const area = signedArea(poly);
  if (Math.abs(area) < 1e-6) {
    let sx = 0;
    let sy = 0;
    for (const p of poly) {
      sx += p.x;
      sy += p.y;
    }
    return { x: sx / n, y: sy / n };
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % n];
    if (!p1 || !p2) continue;
    const cross = p1.x * p2.y - p2.x * p1.y;
    cx += (p1.x + p2.x) * cross;
    cy += (p1.y + p2.y) * cross;
  }
  const factor = 1 / (6 * area);
  return { x: cx * factor, y: cy * factor };
}

export function pointInPolygon(pt: Point, poly: Polygon): boolean {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const pi = poly[i];
    const pj = poly[j];
    if (!pi || !pj) continue;
    const intersect =
      pi.y > pt.y !== pj.y > pt.y &&
      pt.x < ((pj.x - pi.x) * (pt.y - pi.y)) / (pj.y - pi.y + 1e-12) + pi.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Finds a visually centered point guaranteed to lie strictly inside the polygon,
 * even for concave shapes like crescents, boomerangs, or U-shapes.
 */
export function visualLabelPoint(poly: Polygon): Point {
  const centroid = polygonCentroid(poly);
  if (pointInPolygon(centroid, poly)) {
    return centroid;
  }

  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  let bestPoint = centroid;
  let bestSpan = -1;
  const samples = 15;
  for (let s = 1; s < samples; s++) {
    const y = minY + ((maxY - minY) * s) / samples;
    const xs: number[] = [];
    const n = poly.length;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const pi = poly[i];
      const pj = poly[j];
      if (!pi || !pj) continue;
      if ((pi.y > y) !== (pj.y > y)) {
        const x = pi.x + ((y - pi.y) * (pj.x - pi.x)) / (pj.y - pi.y);
        xs.push(x);
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const left = xs[k];
      const right = xs[k + 1];
      if (left === undefined || right === undefined) continue;
      const span = right - left;
      if (span > bestSpan) {
        bestSpan = span;
        bestPoint = { x: (left + right) * 0.5, y };
      }
    }
  }

  return bestPoint;
}

export function distancePointToLine(pt: Point, cut: CutLine): number {
  const dx = cut.b.x - cut.a.x;
  const dy = cut.b.y - cut.a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return Math.hypot(pt.x - cut.a.x, pt.y - cut.a.y);
  return Math.abs((pt.x - cut.a.x) * dy - (pt.y - cut.a.y) * dx) / len;
}

export function lineIntersectsPin(cut: CutLine, pin: ForbiddenPin): boolean {
  return distancePointToLine({ x: pin.x, y: pin.y }, cut) < pin.r;
}

type CrossingPoint = {
  id: number;
  point: Point;
  t: number;
  kind: 'entry' | 'exit';
};

type PlusChain = {
  entryId: number;
  exitId: number;
  points: Point[];
};

/**
 * Extracts all exact simple sub-polygons on the positive half-plane of directed line (a -> b).
 * Positive half-plane is defined by normal n = (-dir.y, dir.x), i.e. left of dir in math coords.
 */
function clipHalfPlane(
  rawPoly: Polygon,
  origin: Point,
  dir: Point,
  normal: Point
): Polygon[] {
  const poly = ensurePositiveOrientation(rawPoly);
  const n = poly.length;
  if (n < 3) return [];

  // Deterministically nudge origin along normal if any vertex lies too close to the line,
  // eliminating degenerate vertex-on-line cases with < 1e-6 area impact.
  let shift = 0;
  for (let attempt = 0; attempt < 16; attempt++) {
    const candidateShift = attempt === 0 ? 0 : (attempt % 2 === 1 ? 1 : -1) * Math.ceil(attempt / 2) * 0.0017;
    let tooClose = false;
    for (const v of poly) {
      const s = (v.x - origin.x) * normal.x + (v.y - origin.y) * normal.y - candidateShift;
      if (Math.abs(s) < 1e-4) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) {
      shift = candidateShift;
      break;
    }
  }

  const signedDist = (p: Point): number =>
    (p.x - origin.x) * normal.x + (p.y - origin.y) * normal.y - shift;
  const lineParam = (p: Point): number =>
    (p.x - origin.x) * dir.x + (p.y - origin.y) * dir.y;

  const dists = poly.map(signedDist);
  const allPos = dists.every((d) => d > 0);
  if (allPos) return [poly];
  const allNeg = dists.every((d) => d < 0);
  if (allNeg) return [];

  // Find a starting index where vertex is strictly negative so we don't split a + chain across index 0
  let startNeg = 0;
  for (let i = 0; i < n; i++) {
    if ((dists[i] ?? 0) < 0) {
      startNeg = i;
      break;
    }
  }

  const crossings: CrossingPoint[] = [];
  const chains: PlusChain[] = [];
  let currentPoints: Point[] | null = null;
  let currentEntryId = -1;

  for (let step = 0; step < n; step++) {
    const i = (startNeg + step) % n;
    const next = (i + 1) % n;
    const p1 = poly[i];
    const p2 = poly[next];
    const d1 = dists[i];
    const d2 = dists[next];
    if (!p1 || !p2 || d1 === undefined || d2 === undefined) continue;

    if (d1 < 0 && d2 > 0) {
      // Entering positive half-plane
      const alpha = d1 / (d1 - d2);
      const inter: Point = {
        x: p1.x + alpha * (p2.x - p1.x),
        y: p1.y + alpha * (p2.y - p1.y),
      };
      const id = crossings.length;
      crossings.push({ id, point: inter, t: lineParam(inter), kind: 'entry' });
      currentEntryId = id;
      currentPoints = [inter, p2];
    } else if (d1 > 0 && d2 > 0) {
      if (currentPoints) {
        currentPoints.push(p2);
      }
    } else if (d1 > 0 && d2 < 0) {
      // Exiting positive half-plane
      const alpha = d1 / (d1 - d2);
      const inter: Point = {
        x: p1.x + alpha * (p2.x - p1.x),
        y: p1.y + alpha * (p2.y - p1.y),
      };
      const id = crossings.length;
      crossings.push({ id, point: inter, t: lineParam(inter), kind: 'exit' });
      if (currentPoints) {
        currentPoints.push(inter);
        chains.push({
          entryId: currentEntryId,
          exitId: id,
          points: currentPoints,
        });
        currentPoints = null;
      }
    }
  }

  if (chains.length === 0 || crossings.length % 2 !== 0) {
    return [];
  }

  // Sort crossings monotonically along the cut line.
  // By the Jordan curve theorem, consecutive pairs (2k, 2k+1) are interior segments of the cut line.
  const sorted = [...crossings].sort((a, b) => a.t - b.t);
  const exitToEntry = new Map<number, number>();
  for (let k = 0; k + 1 < sorted.length; k += 2) {
    const c1 = sorted[k];
    const c2 = sorted[k + 1];
    if (!c1 || !c2) continue;
    if (c1.kind === 'exit' && c2.kind === 'entry') {
      exitToEntry.set(c1.id, c2.id);
    } else if (c2.kind === 'exit' && c1.kind === 'entry') {
      exitToEntry.set(c2.id, c1.id);
    }
  }

  const chainByEntry = new Map<number, PlusChain>();
  for (const ch of chains) {
    chainByEntry.set(ch.entryId, ch);
  }

  const visitedEntries = new Set<number>();
  const result: Polygon[] = [];

  for (const startChain of chains) {
    if (visitedEntries.has(startChain.entryId)) continue;
    const loop: Point[] = [];
    let curr: PlusChain | undefined = startChain;
    let safety = 0;

    while (curr && !visitedEntries.has(curr.entryId) && safety < chains.length + 2) {
      safety++;
      visitedEntries.add(curr.entryId);
      // Append chain vertices (avoiding duplicate overlapping endpoints)
      for (const pt of curr.points) {
        const last = loop[loop.length - 1];
        if (!last || Math.hypot(last.x - pt.x, last.y - pt.y) > 1e-5) {
          loop.push(pt);
        }
      }
      const nextEntryId = exitToEntry.get(curr.exitId);
      if (nextEntryId === undefined) break;
      curr = chainByEntry.get(nextEntryId);
    }

    // Remove duplicate closing point if identical to first
    if (loop.length > 2) {
      const first = loop[0];
      const last = loop[loop.length - 1];
      if (first && last && Math.hypot(first.x - last.x, first.y - last.y) < 1e-5) {
        loop.pop();
      }
    }

    if (loop.length >= 3 && polygonArea(loop) > 1.0) {
      result.push(ensurePositiveOrientation(loop));
    }
  }

  return result;
}

/**
 * Splits a single simple polygon (convex or concave) by an infinite line.
 * Returns all resulting non-trivial sub-polygons.
 */
export function splitPolygonByLine(poly: Polygon, cut: CutLine): Polygon[] {
  const dx = cut.b.x - cut.a.x;
  const dy = cut.b.y - cut.a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return [poly];

  const dir: Point = { x: dx / len, y: dy / len };
  const normalPos: Point = { x: -dir.y, y: dir.x };
  const normalNeg: Point = { x: dir.y, y: -dir.x };
  const dirNeg: Point = { x: -dir.x, y: -dir.y };

  const posPieces = clipHalfPlane(poly, cut.a, dir, normalPos);
  const negPieces = clipHalfPlane(poly, cut.a, dirNeg, normalNeg);

  return [...posPieces, ...negPieces];
}

/**
 * Applies a sequence of cut lines to an initial polygon.
 * Every cut slices across all current pieces that intersect the line.
 */
export function applyCutsToPolygon(
  initialPoly: Polygon,
  cuts: CutLine[]
): Polygon[] {
  let pieces: Polygon[] = [ensurePositiveOrientation(initialPoly)];
  for (const cut of cuts) {
    const nextPieces: Polygon[] = [];
    for (const p of pieces) {
      const split = splitPolygonByLine(p, cut);
      nextPieces.push(...split);
    }
    pieces = nextPieces;
  }
  return pieces;
}

export function getRankTier(accuracy: number): RankTier {
  if (accuracy >= 98.5) return 'S+';
  if (accuracy >= 95.0) return 'S';
  if (accuracy >= 90.0) return 'A';
  if (accuracy >= 80.0) return 'B';
  return 'C';
}

/**
 * Computes exact accuracy (0..100) comparing sorted piece percentages against sorted target ratios.
 */
export function computeAccuracy(
  percentages: number[],
  targets: number[]
): number {
  const sortedP = [...percentages].sort((a, b) => b - a);
  const sortedT = [...targets].sort((a, b) => b - a);
  const len = Math.max(sortedP.length, sortedT.length);
  let totalError = 0;
  for (let i = 0; i < len; i++) {
    const p = sortedP[i] ?? 0;
    const t = sortedT[i] ?? 0;
    totalError += Math.abs(p - t);
  }
  const acc = Math.max(0, Math.min(100, 100 - totalError));
  return Math.round(acc * 100) / 100;
}

export function evaluateSliceState(
  initialPoly: Polygon,
  cuts: CutLine[],
  targets: number[],
  pin?: ForbiddenPin
): SliceEvaluation {
  const totalArea = polygonArea(initialPoly);
  const hitPin = pin ? cuts.some((c) => lineIntersectsPin(c, pin)) : false;
  const pieces = applyCutsToPolygon(initialPoly, cuts);
  const areas = pieces.map(polygonArea);
  const percentages = areas.map((a) =>
    totalArea > 0 ? Math.round((a / totalArea) * 10000) / 100 : 0
  );
  const accuracy = hitPin ? 0 : computeAccuracy(percentages, targets);
  return {
    pieces,
    areas,
    percentages,
    accuracy,
    rank: getRankTier(accuracy),
    didSplit: pieces.length > 1,
    hitPin,
  };
}

/**
 * Extends a line segment across the full bounding box [0, BOARD_SIZE] x [0, BOARD_SIZE]
 * so the blade visually spans the entire studio board cleanly.
 */
export function extendLineToBounds(cut: CutLine, size = BOARD_SIZE): CutLine {
  const dx = cut.b.x - cut.a.x;
  const dy = cut.b.y - cut.a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return cut;
  const ux = dx / len;
  const uy = dy / len;
  const span = size * 1.6;
  const midX = (cut.a.x + cut.b.x) * 0.5;
  const midY = (cut.a.y + cut.b.y) * 0.5;
  return {
    a: { x: midX - ux * span, y: midY - uy * span },
    b: { x: midX + ux * span, y: midY + uy * span },
  };
}

/**
 * Finds all intersection points where an infinite line enters/exits a polygon,
 * useful for rendering glowing blade entry/exit sparks on the shape perimeter.
 */
export function findLinePolygonIntersections(
  poly: Polygon,
  cut: CutLine
): Point[] {
  const dx = cut.b.x - cut.a.x;
  const dy = cut.b.y - cut.a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return [];
  const nx = -dy / len;
  const ny = dx / len;

  const hits: { pt: Point; t: number }[] = [];
  const ux = dx / len;
  const uy = dy / len;

  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % n];
    if (!p1 || !p2) continue;
    const d1 = (p1.x - cut.a.x) * nx + (p1.y - cut.a.y) * ny;
    const d2 = (p2.x - cut.a.x) * nx + (p2.y - cut.a.y) * ny;
    if ((d1 < 0 && d2 > 0) || (d1 > 0 && d2 < 0)) {
      const alpha = d1 / (d1 - d2);
      const pt: Point = {
        x: p1.x + alpha * (p2.x - p1.x),
        y: p1.y + alpha * (p2.y - p1.y),
      };
      const t = (pt.x - cut.a.x) * ux + (pt.y - cut.a.y) * uy;
      hits.push({ pt, t });
    }
  }
  hits.sort((a, b) => a.t - b.t);
  return hits.map((h) => h.pt);
}

/**
 * Computes an exact optimal reference ("Par") cut line for a 1-cut puzzle
 * (respecting any forbidden pin if present) using angular sweep + binary search.
 */
export function findOptimalSingleCut(
  poly: Polygon,
  targets: number[],
  pin?: ForbiddenPin
): CutLine | null {
  if (targets.length !== 2) return null;
  const targetRatio = Math.min(targets[0] ?? 50, targets[1] ?? 50) / 100;
  const totalArea = polygonArea(poly);
  if (totalArea < 10) return null;

  let bestCut: CutLine | null = null;
  let bestScore = -1;

  const angles = 36;
  for (let k = 0; k < angles; k++) {
    const theta = (Math.PI * k) / angles;
    const dir: Point = { x: Math.cos(theta), y: Math.sin(theta) };
    const normal: Point = { x: -dir.y, y: dir.x };

    let minProj = Infinity;
    let maxProj = -Infinity;
    for (const v of poly) {
      const proj = v.x * normal.x + v.y * normal.y;
      if (proj < minProj) minProj = proj;
      if (proj > maxProj) maxProj = proj;
    }

    let lo = minProj + 1;
    let hi = maxProj - 1;
    for (let iter = 0; iter < 22; iter++) {
      const mid = (lo + hi) * 0.5;
      const origin: Point = { x: normal.x * mid, y: normal.y * mid };
      const posPieces = clipHalfPlane(poly, origin, dir, normal);
      const posArea = posPieces.reduce((acc, p) => acc + polygonArea(p), 0);
      const ratio = posArea / totalArea;
      // As mid increases along normal, positive half-plane shrinks
      if (ratio > targetRatio) {
        lo = mid;
      } else {
        hi = mid;
      }
    }

    const d = (lo + hi) * 0.5;
    const origin: Point = { x: normal.x * d, y: normal.y * d };
    const candidate: CutLine = {
      a: { x: origin.x - dir.x * 600, y: origin.y - dir.y * 600 },
      b: { x: origin.x + dir.x * 600, y: origin.y + dir.y * 600 },
    };

    if (pin && lineIntersectsPin(candidate, pin)) continue;

    const evalRes = evaluateSliceState(poly, [candidate], targets, pin);
    // Prefer exact 2-piece clean split
    const score = evalRes.accuracy - (evalRes.pieces.length === 2 ? 0 : 15);
    if (score > bestScore) {
      bestScore = score;
      bestCut = candidate;
    }
  }

  return bestCut;
}

function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const ccw = (p1: Point, p2: Point, p3: Point): number =>
    (p2.x - p1.x) * (p3.y - p1.y) - (p2.y - p1.y) * (p3.x - p1.x);
  const d1 = ccw(a, b, c);
  const d2 = ccw(a, b, d);
  const d3 = ccw(c, d, a);
  const d4 = ccw(c, d, b);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/**
 * Validates that a user-forged polygon has >= 3 vertices, meaningful area,
 * and no self-intersecting edges.
 */
export function isSimplePolygon(poly: Polygon): boolean {
  const n = poly.length;
  if (n < 3) return false;
  if (polygonArea(poly) < 12000) return false;

  for (let i = 0; i < n; i++) {
    const a1 = poly[i];
    const a2 = poly[(i + 1) % n];
    if (!a1 || !a2) return false;
    if (Math.hypot(a2.x - a1.x, a2.y - a1.y) < 12) return false;

    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const b1 = poly[j];
      const b2 = poly[(j + 1) % n];
      if (!b1 || !b2) return false;
      if (segmentsIntersect(a1, a2, b1, b2)) return false;
    }
  }

  return true;
}
