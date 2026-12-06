import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCutsToPolygon,
  computeAccuracy,
  evaluateSliceState,
  findOptimalSingleCut,
  isSimplePolygon,
  pointInPolygon,
  polygonArea,
  splitPolygonByLine,
  visualLabelPoint,
  type Polygon,
} from './geometry.ts';
import { getDailyPuzzleSet, SHAPE_CATALOG } from './puzzles.ts';

describe('SharpCut Geometry Engine', () => {
  it('splits a convex square cleanly into exact 50/50 halves', () => {
    const square: Polygon = [
      { x: 200, y: 200 },
      { x: 800, y: 200 },
      { x: 800, y: 800 },
      { x: 200, y: 800 },
    ];
    const pieces = splitPolygonByLine(square, {
      a: { x: 0, y: 500 },
      b: { x: 1000, y: 500 },
    });
    assert.equal(pieces.length, 2);
    const total = polygonArea(square);
    const sum = pieces.reduce((acc, p) => acc + polygonArea(p), 0);
    assert.ok(Math.abs(sum - total) < 1e-3, `area mismatch: ${sum} vs ${total}`);
    for (const p of pieces) {
      assert.ok(Math.abs(polygonArea(p) - total / 2) < 1e-2);
    }
  });

  it('splits a concave U-shape into 3 separate bridge-free polygons when cut across both legs', () => {
    const uShape: Polygon = [
      { x: 100, y: 100 },
      { x: 900, y: 100 },
      { x: 900, y: 800 },
      { x: 700, y: 800 },
      { x: 700, y: 300 },
      { x: 300, y: 300 },
      { x: 300, y: 800 },
      { x: 100, y: 800 },
    ];
    const pieces = splitPolygonByLine(uShape, {
      a: { x: 0, y: 500 },
      b: { x: 1000, y: 500 },
    });
    assert.equal(pieces.length, 3);
    const total = polygonArea(uShape);
    const sum = pieces.reduce((acc, p) => acc + polygonArea(p), 0);
    assert.ok(Math.abs(sum - total) < 1e-2, `area mismatch: ${sum} vs ${total}`);
  });

  it('handles 2 parallel cuts on a square into exact thirds', () => {
    const square: Polygon = [
      { x: 100, y: 100 },
      { x: 700, y: 100 },
      { x: 700, y: 700 },
      { x: 100, y: 700 },
    ];
    const evalRes = evaluateSliceState(
      square,
      [
        { a: { x: 300, y: 0 }, b: { x: 300, y: 1000 } },
        { a: { x: 500, y: 0 }, b: { x: 500, y: 1000 } },
      ],
      [33.33, 33.33, 33.34]
    );
    assert.equal(evalRes.pieces.length, 3);
    assert.ok(evalRes.accuracy >= 99.9, `expected ~100, got ${evalRes.accuracy}`);
    assert.equal(evalRes.rank, 'S+');
  });

  it('computes continuous fair accuracy for matching and mismatched piece counts', () => {
    assert.equal(computeAccuracy([50, 50], [50, 50]), 100);
    assert.equal(computeAccuracy([49.5, 50.5], [50, 50]), 99);
    assert.equal(computeAccuracy([100], [50, 50]), 0);
    assert.equal(computeAccuracy([30, 30, 30, 10], [33.33, 33.33, 33.34]), 80);
  });

  it('detects forbidden pin collision accurately', () => {
    const square: Polygon = [
      { x: 200, y: 200 },
      { x: 800, y: 200 },
      { x: 800, y: 800 },
      { x: 200, y: 800 },
    ];
    const hit = evaluateSliceState(
      square,
      [{ a: { x: 500, y: 0 }, b: { x: 500, y: 1000 } }],
      [50, 50],
      { x: 500, y: 500, r: 45 }
    );
    assert.equal(hit.hitPin, true);
    assert.equal(hit.accuracy, 0);
  });

  it('validates all 24 catalog shapes are simple, have interior label points, and have >99% solvable cuts even with pins', () => {
    assert.equal(SHAPE_CATALOG.length, 24);
    for (const shape of SHAPE_CATALOG) {
      assert.equal(
        isSimplePolygon(shape.polygon),
        true,
        `Shape ${shape.id} failed isSimplePolygon`
      );
      const labelPt = visualLabelPoint(shape.polygon);
      assert.equal(
        pointInPolygon(labelPt, shape.polygon),
        true,
        `Shape ${shape.id} visualLabelPoint fell outside polygon`
      );

      // Verify exact area conservation on diagonal cut
      const total = polygonArea(shape.polygon);
      const pieces = applyCutsToPolygon(shape.polygon, [
        { a: { x: 100, y: 150 }, b: { x: 900, y: 850 } },
      ]);
      const sum = pieces.reduce((acc, p) => acc + polygonArea(p), 0);
      assert.ok(
        Math.abs(sum - total) < 5,
        `Shape ${shape.id} diagonal cut area mismatch: ${sum} vs ${total}`
      );

      // Verify optimal single cut exists with pin dodge for both 50/50 and 70/30!
      for (const targets of [[50, 50], [70, 30]]) {
        const optimal = findOptimalSingleCut(shape.polygon, targets, shape.defaultPin);
        assert.ok(
          optimal !== null,
          `Shape ${shape.id} had no pin-dodging ${targets.join('/')} cut`
        );
        if (!optimal) continue;
        const res = evaluateSliceState(shape.polygon, [optimal], targets, shape.defaultPin);
        assert.equal(res.hitPin, false, `Shape ${shape.id} optimal cut hit pin`);
        assert.ok(
          res.accuracy >= 98.5,
          `Shape ${shape.id} optimal pin-dodge (${targets.join('/')}) accuracy too low: ${res.accuracy}`
        );
      }
    }
  });

  it('generates deterministic daily sets for different UTC dates', () => {
    const d1 = getDailyPuzzleSet('2026-12-06');
    const d1Again = getDailyPuzzleSet('2026-12-06');
    const d2 = getDailyPuzzleSet('2026-12-07');
    assert.deepEqual(
      d1.rounds.map((r) => r.shapeId),
      d1Again.rounds.map((r) => r.shapeId)
    );
    assert.notEqual(d1.dayNumber, d2.dayNumber);
    assert.equal(d1.rounds.length, 3);
  });
});
