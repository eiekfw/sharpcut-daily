import {
  ensurePositiveOrientation,
  type ForbiddenPin,
  type Point,
  type Polygon,
} from './geometry.ts';

export type ShapePalette = {
  id: string;
  fillStart: string;
  fillEnd: string;
  stroke: string;
  glow: string;
};

export type ShapeBlueprint = {
  id: string;
  name: string;
  tagline: string;
  palette: ShapePalette;
  polygon: Polygon;
  defaultPin: ForbiddenPin;
};

export type RoundSpec = {
  roundIndex: number;
  title: string;
  subtitle: string;
  shapeId: string;
  shapeName: string;
  palette: ShapePalette;
  polygon: Polygon;
  targets: number[];
  maxCuts: number;
  pin?: ForbiddenPin;
};

export type PuzzleSet = {
  id: string;
  kind: 'daily' | 'archive' | 'practice' | 'ugc';
  dayKey: string;
  dayNumber: number;
  title: string;
  creator?: string;
  rounds: RoundSpec[];
};

const PALETTES: Record<string, ShapePalette> = {
  vermilion: {
    id: 'vermilion',
    fillStart: '#FF6B35',
    fillEnd: '#E63946',
    stroke: '#FFD166',
    glow: 'rgba(255, 107, 53, 0.35)',
  },
  jade: {
    id: 'jade',
    fillStart: '#2EC4B6',
    fillEnd: '#0F766E',
    stroke: '#A7F3D0',
    glow: 'rgba(46, 196, 182, 0.35)',
  },
  cobalt: {
    id: 'cobalt',
    fillStart: '#3B82F6',
    fillEnd: '#1D4ED8',
    stroke: '#BAE6FD',
    glow: 'rgba(59, 130, 246, 0.35)',
  },
  amber: {
    id: 'amber',
    fillStart: '#FBBF24',
    fillEnd: '#D97706',
    stroke: '#FEF3C7',
    glow: 'rgba(251, 191, 36, 0.35)',
  },
  sakura: {
    id: 'sakura',
    fillStart: '#F472B6',
    fillEnd: '#BE185D',
    stroke: '#FCE7F3',
    glow: 'rgba(244, 114, 182, 0.35)',
  },
  violet: {
    id: 'violet',
    fillStart: '#8B5CF6',
    fillEnd: '#5B21B6',
    stroke: '#DDD6FE',
    glow: 'rgba(139, 92, 246, 0.35)',
  },
  coral: {
    id: 'coral',
    fillStart: '#FB7185',
    fillEnd: '#E11D48',
    stroke: '#FFE4E6',
    glow: 'rgba(251, 113, 133, 0.35)',
  },
  cyan: {
    id: 'cyan',
    fillStart: '#22D3EE',
    fillEnd: '#0284C7',
    stroke: '#CFFAFE',
    glow: 'rgba(34, 211, 238, 0.35)',
  },
};

function pal(key: string): ShapePalette {
  return PALETTES[key] ?? PALETTES['vermilion']!;
}

function makePoly(coords: [number, number][]): Polygon {
  return ensurePositiveOrientation(coords.map(([x, y]) => ({ x, y })));
}

/**
 * 24 handcrafted, visually iconic, mathematically verified simple polygons
 * centered within the [0, 1000] x [0, 1000] studio board.
 */
export const SHAPE_CATALOG: ShapeBlueprint[] = [
  {
    id: 'snoo-crest',
    name: 'Snoo Emblem',
    tagline: 'A stylized silhouette of Reddit’s iconic mascot',
    palette: pal('vermilion'),
    polygon: makePoly([
      [500, 145],
      [620, 145],
      [655, 220],
      [795, 295],
      [845, 425],
      [820, 585],
      [735, 735],
      [605, 830],
      [395, 830],
      [265, 735],
      [180, 585],
      [155, 425],
      [205, 295],
      [345, 220],
      [380, 145],
    ]),
    defaultPin: { x: 615, y: 495, r: 38 },
  },
  {
    id: 'origami-fox',
    name: 'Origami Fox',
    tagline: 'Sharp folded ears and a sweeping asymmetrical tail',
    palette: pal('amber'),
    polygon: makePoly([
      [210, 210],
      [390, 320],
      [610, 320],
      [790, 210],
      [760, 480],
      [875, 650],
      [680, 790],
      [500, 855],
      [310, 735],
      [180, 540],
    ]),
    defaultPin: { x: 615, y: 510, r: 38 },
  },
  {
    id: 'crescent-blade',
    name: 'Lunar Crescent',
    tagline: 'Curved asymmetric mass makes eyeballing 50/50 tricky',
    palette: pal('violet'),
    polygon: makePoly([
      [680, 150],
      [485, 195],
      [315, 315],
      [225, 495],
      [260, 685],
      [410, 825],
      [645, 855],
      [795, 775],
      [625, 725],
      [485, 635],
      [425, 495],
      [475, 345],
      [605, 240],
    ]),
    defaultPin: { x: 350, y: 410, r: 34 },
  },
  {
    id: 'ramen-bowl',
    name: 'Midnight Ramen',
    tagline: 'Steaming broth topped with dramatic chopsticks',
    palette: pal('coral'),
    polygon: makePoly([
      [165, 370],
      [460, 370],
      [760, 175],
      [810, 225],
      [595, 370],
      [845, 370],
      [815, 565],
      [720, 720],
      [620, 790],
      [620, 845],
      [380, 845],
      [380, 790],
      [280, 720],
      [185, 565],
    ]),
    defaultPin: { x: 615, y: 540, r: 38 },
  },
  {
    id: 'prism-crown',
    name: 'Prism Crown',
    tagline: 'Three jagged peaks over a wide imperial base',
    palette: pal('amber'),
    polygon: makePoly([
      [160, 760],
      [190, 290],
      [365, 480],
      [500, 185],
      [635, 480],
      [810, 290],
      [840, 760],
      [690, 820],
      [310, 820],
    ]),
    defaultPin: { x: 620, y: 615, r: 38 },
  },
  {
    id: 'manta-ray',
    name: 'Ocean Manta',
    tagline: 'Sweeping wings with a long counterbalanced tail',
    palette: pal('cyan'),
    polygon: makePoly([
      [500, 170],
      [660, 330],
      [875, 470],
      [720, 620],
      [560, 650],
      [530, 860],
      [470, 860],
      [440, 650],
      [280, 620],
      [125, 470],
      [340, 330],
    ]),
    defaultPin: { x: 625, y: 475, r: 36 },
  },
  {
    id: 'lightning-bolt',
    name: 'Volt Bolt',
    tagline: 'A jagged diagonal surge of pure geometry',
    palette: pal('amber'),
    polygon: makePoly([
      [575, 130],
      [760, 130],
      [590, 440],
      [810, 440],
      [400, 875],
      [495, 550],
      [255, 550],
    ]),
    defaultPin: { x: 615, y: 260, r: 34 },
  },
  {
    id: 'paper-plane',
    name: 'Aero Dart',
    tagline: 'High-speed swept paper wing off its center of gravity',
    palette: pal('cobalt'),
    polygon: makePoly([
      [860, 215],
      [660, 845],
      [470, 640],
      [330, 755],
      [375, 565],
      [140, 465],
    ]),
    defaultPin: { x: 655, y: 430, r: 36 },
  },
  {
    id: 'anvil-block',
    name: 'Forge Anvil',
    tagline: 'Heavy horn on the left, broad heel on the right',
    palette: pal('violet'),
    polygon: makePoly([
      [125, 360],
      [330, 305],
      [855, 305],
      [855, 455],
      [700, 495],
      [665, 655],
      [790, 745],
      [790, 825],
      [230, 825],
      [230, 745],
      [355, 655],
      [325, 495],
      [195, 445],
    ]),
    defaultPin: { x: 645, y: 390, r: 36 },
  },
  {
    id: 'pagoda-roof',
    name: 'Temple Pagoda',
    tagline: 'Tiered eaves hiding deceptive lower mass',
    palette: pal('vermilion'),
    polygon: makePoly([
      [500, 145],
      [690, 315],
      [615, 340],
      [785, 520],
      [695, 545],
      [860, 745],
      [735, 765],
      [735, 855],
      [265, 855],
      [265, 765],
      [140, 745],
      [305, 545],
      [215, 520],
      [385, 340],
      [310, 315],
    ]),
    defaultPin: { x: 605, y: 645, r: 38 },
  },
  {
    id: 'boomerang',
    name: 'Sky Boomerang',
    tagline: 'An asymmetric L-curve that defies intuition',
    palette: pal('jade'),
    polygon: makePoly([
      [205, 220],
      [355, 185],
      [455, 495],
      [840, 610],
      [815, 785],
      [365, 725],
      [265, 585],
    ]),
    defaultPin: { x: 585, y: 660, r: 34 },
  },
  {
    id: 'gemstone',
    name: 'Faceted Gem',
    tagline: 'An off-kilter emerald cut with uneven facets',
    palette: pal('jade'),
    polygon: makePoly([
      [315, 195],
      [720, 195],
      [865, 410],
      [635, 835],
      [395, 855],
      [145, 480],
    ]),
    defaultPin: { x: 635, y: 465, r: 38 },
  },
  {
    id: 'cactus-desert',
    name: 'Saguaro Cactus',
    tagline: 'Uneven arms make balancing left and right a real puzzle',
    palette: pal('jade'),
    polygon: makePoly([
      [440, 155],
      [560, 155],
      [560, 455],
      [675, 455],
      [675, 295],
      [785, 295],
      [785, 575],
      [560, 575],
      [560, 860],
      [440, 860],
      [440, 650],
      [215, 650],
      [215, 365],
      [325, 365],
      [325, 535],
      [440, 535],
    ]),
    defaultPin: { x: 500, y: 335, r: 32 },
  },
  {
    id: 'rocket-fin',
    name: 'Starship Hull',
    tagline: 'Pointed nosecone and wide booster fins',
    palette: pal('cobalt'),
    polygon: makePoly([
      [500, 130],
      [635, 330],
      [655, 575],
      [815, 755],
      [735, 845],
      [605, 745],
      [395, 745],
      [265, 845],
      [185, 755],
      [345, 575],
      [365, 330],
    ]),
    defaultPin: { x: 500, y: 375, r: 36 },
  },
  {
    id: 'teapot',
    name: 'Artisan Teapot',
    tagline: 'Spout and handle pull the balance off center',
    palette: pal('sakura'),
    polygon: makePoly([
      [375, 240],
      [615, 240],
      [645, 345],
      [795, 275],
      [855, 345],
      [710, 520],
      [730, 745],
      [595, 835],
      [355, 835],
      [255, 725],
      [155, 620],
      [155, 435],
      [275, 375],
      [330, 345],
    ]),
    defaultPin: { x: 595, y: 545, r: 36 },
  },
  {
    id: 'whale-tail',
    name: 'Whale Fluke',
    tagline: 'Twin sweeping flukes rising from the deep',
    palette: pal('cyan'),
    polygon: makePoly([
      [140, 305],
      [345, 285],
      [475, 465],
      [525, 465],
      [655, 250],
      [860, 280],
      [790, 535],
      [605, 665],
      [585, 850],
      [415, 850],
      [395, 665],
      [215, 540],
    ]),
    defaultPin: { x: 655, y: 465, r: 36 },
  },
  {
    id: 'mountain-peak',
    name: 'Twin Alpine',
    tagline: 'One soaring summit paired with a broad ridge',
    palette: pal('cobalt'),
    polygon: makePoly([
      [125, 795],
      [365, 215],
      [540, 525],
      [690, 330],
      [875, 795],
    ]),
    defaultPin: { x: 625, y: 650, r: 38 },
  },
  {
    id: 'cat-silhouette',
    name: 'Alley Cat',
    tagline: 'Perched upright with a curled tail',
    palette: pal('sakura'),
    polygon: makePoly([
      [285, 195],
      [410, 310],
      [540, 310],
      [660, 195],
      [685, 415],
      [625, 520],
      [740, 715],
      [860, 625],
      [885, 720],
      [735, 850],
      [245, 850],
      [295, 525],
      [245, 410],
    ]),
    defaultPin: { x: 590, y: 650, r: 38 },
  },
  {
    id: 'hourglass',
    name: 'Sandglass',
    tagline: 'Pinched waist with heavier bottom chamber',
    palette: pal('amber'),
    polygon: makePoly([
      [220, 165],
      [780, 165],
      [740, 335],
      [560, 485],
      [795, 705],
      [830, 845],
      [170, 845],
      [205, 705],
      [440, 485],
      [260, 335],
    ]),
    defaultPin: { x: 615, y: 745, r: 36 },
  },
  {
    id: 'arrowhead',
    name: 'Obsidian Spear',
    tagline: 'Barbed hunting point tilted off-axis',
    palette: pal('coral'),
    polygon: makePoly([
      [790, 165],
      [685, 745],
      [495, 625],
      [270, 845],
      [195, 755],
      [405, 535],
      [265, 365],
    ]),
    defaultPin: { x: 625, y: 390, r: 36 },
  },
  {
    id: 'croissant',
    name: 'Golden Croissant',
    tagline: 'Plump center tapering into curved pastry horns',
    palette: pal('amber'),
    polygon: makePoly([
      [165, 645],
      [245, 395],
      [410, 250],
      [605, 250],
      [770, 395],
      [845, 665],
      [705, 760],
      [615, 595],
      [500, 565],
      [385, 595],
      [295, 755],
    ]),
    defaultPin: { x: 645, y: 420, r: 36 },
  },
  {
    id: 'pine-crest',
    name: 'Winter Pine',
    tagline: 'Classic layered conifer with wide lower boughs',
    palette: pal('jade'),
    polygon: makePoly([
      [500, 130],
      [680, 385],
      [590, 385],
      [770, 595],
      [655, 595],
      [845, 795],
      [565, 795],
      [565, 875],
      [435, 875],
      [435, 795],
      [155, 795],
      [345, 595],
      [230, 595],
      [410, 385],
      [320, 385],
    ]),
    defaultPin: { x: 610, y: 695, r: 36 },
  },
  {
    id: 'shield-crest',
    name: 'Heraldic Shield',
    tagline: 'Notched upper crest with an asymmetrical base',
    palette: pal('violet'),
    polygon: makePoly([
      [205, 195],
      [430, 240],
      [500, 165],
      [570, 240],
      [795, 195],
      [765, 565],
      [645, 755],
      [475, 865],
      [315, 735],
      [220, 545],
    ]),
    defaultPin: { x: 615, y: 475, r: 38 },
  },
  {
    id: 'keystone-arch',
    name: 'Stepped Arch',
    tagline: 'Weighted pillars around an open courtyard notch',
    palette: pal('vermilion'),
    polygon: makePoly([
      [165, 825],
      [165, 250],
      [380, 165],
      [685, 165],
      [840, 315],
      [840, 825],
      [635, 825],
      [635, 495],
      [425, 495],
      [425, 825],
    ]),
    defaultPin: { x: 725, y: 430, r: 36 },
  },
];

// Epoch: 2026-11-01 UTC -> Day #1
const EPOCH_MS = Date.UTC(2026, 10, 1);

export function getUtcDayKey(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dayKeyToNumber(dayKey: string): number {
  const parts = dayKey.split('-').map((n) => Number.parseInt(n, 10));
  const y = parts[0] ?? 2026;
  const m = parts[1] ?? 12;
  const d = parts[2] ?? 1;
  const ms = Date.UTC(y, m - 1, d);
  return Math.max(1, Math.floor((ms - EPOCH_MS) / 86400000) + 1);
}

export function getRecentDayKeys(count = 7, now = new Date()): string[] {
  const keys: string[] = [];
  for (let i = 0; i < count; i++) {
    const dt = new Date(now.getTime() - i * 86400000);
    keys.push(getUtcDayKey(dt));
  }
  return keys;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickDistinctShapes(seed: number, count: number): ShapeBlueprint[] {
  const rng = mulberry32(seed);
  const pool = [...SHAPE_CATALOG];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    const swap = pool[j];
    if (tmp && swap) {
      pool[i] = swap;
      pool[j] = tmp;
    }
  }
  return pool.slice(0, count);
}

/**
 * Generates the deterministic 3-round Daily Challenge for a given UTC dayKey.
 * Round 1: 1 Cut -> 50 / 50 (Warm-Up)
 * Round 2: 2 Cuts -> 33.3 / 33.3 / 33.3 (or 50 / 25 / 25 on alternating days)
 * Round 3: 1 Cut -> 50 / 50 or 70 / 30 while dodging a Forbidden Pin
 */
export function getDailyPuzzleSet(
  dayKey: string,
  kind: 'daily' | 'archive' = 'daily'
): PuzzleSet {
  const dayNumber = dayKeyToNumber(dayKey);
  const seed = hashSeed(`sharpcut-v1-${dayKey}`);
  const shapes = pickDistinctShapes(seed, 3);

  const s1 = shapes[0] ?? SHAPE_CATALOG[0]!;
  const s2 = shapes[1] ?? SHAPE_CATALOG[1]!;
  const s3 = shapes[2] ?? SHAPE_CATALOG[2]!;

  const r2Targets = dayNumber % 2 === 0 ? [33.33, 33.33, 33.34] : [50, 25, 25];
  const r2Subtitle =
    dayNumber % 2 === 0
      ? 'Make 2 cuts to split into 3 equal thirds (33% · 33% · 33%)'
      : 'Make 2 cuts for one half and two quarters (50% · 25% · 25%)';

  const r3Targets = dayNumber % 3 === 0 ? [70, 30] : [50, 50];
  const r3Subtitle =
    dayNumber % 3 === 0
      ? 'Dodge the red core pin and slice a 70% / 30% split'
      : 'Dodge the red core pin and still nail a 50% / 50% split';

  return {
    id: `daily-${dayKey}`,
    kind,
    dayKey,
    dayNumber,
    title: `SharpCut Daily #${dayNumber}`,
    rounds: [
      {
        roundIndex: 0,
        title: 'Round 1 · Pure Half',
        subtitle: '1 slice to split the shape into an exact 50% / 50% pair',
        shapeId: s1.id,
        shapeName: s1.name,
        palette: s1.palette,
        polygon: s1.polygon,
        targets: [50, 50],
        maxCuts: 1,
      },
      {
        roundIndex: 1,
        title: 'Round 2 · Double Blade',
        subtitle: r2Subtitle,
        shapeId: s2.id,
        shapeName: s2.name,
        palette: s2.palette,
        polygon: s2.polygon,
        targets: r2Targets,
        maxCuts: 2,
      },
      {
        roundIndex: 2,
        title: 'Round 3 · Core Dodge',
        subtitle: r3Subtitle,
        shapeId: s3.id,
        shapeName: s3.name,
        palette: s3.palette,
        polygon: s3.polygon,
        targets: r3Targets,
        maxCuts: 1,
        pin: s3.defaultPin,
      },
    ],
  };
}

export function getPracticePuzzleSet(seedNumber: number): PuzzleSet {
  const shapes = pickDistinctShapes(seedNumber * 7919 + 17, 3);
  const s1 = shapes[0] ?? SHAPE_CATALOG[0]!;
  const s2 = shapes[1] ?? SHAPE_CATALOG[1]!;
  const s3 = shapes[2] ?? SHAPE_CATALOG[2]!;
  return {
    id: `practice-${seedNumber}`,
    kind: 'practice',
    dayKey: 'practice',
    dayNumber: seedNumber,
    title: `Practice Studio #${seedNumber}`,
    rounds: [
      {
        roundIndex: 0,
        title: 'Warm-Up · 50 / 50',
        subtitle: '1 slice for an exact 50% / 50% split',
        shapeId: s1.id,
        shapeName: s1.name,
        palette: s1.palette,
        polygon: s1.polygon,
        targets: [50, 50],
        maxCuts: 1,
      },
      {
        roundIndex: 1,
        title: 'Tri-Slice · 33 / 33 / 33',
        subtitle: '2 slices for 3 equal thirds',
        shapeId: s2.id,
        shapeName: s2.name,
        palette: s2.palette,
        polygon: s2.polygon,
        targets: [33.33, 33.33, 33.34],
        maxCuts: 2,
      },
      {
        roundIndex: 2,
        title: 'Pin Dodge · 50 / 50',
        subtitle: 'Avoid the forbidden core pin',
        shapeId: s3.id,
        shapeName: s3.name,
        palette: s3.palette,
        polygon: s3.polygon,
        targets: [50, 50],
        maxCuts: 1,
        pin: s3.defaultPin,
      },
    ],
  };
}

export type UgcPuzzleData = {
  id: string;
  title: string;
  creator: string;
  polygon: Point[];
  targets: number[];
  maxCuts: number;
  paletteId: string;
  pin?: ForbiddenPin;
};

export function ugcToPuzzleSet(ugc: UgcPuzzleData): PuzzleSet {
  const palette = pal(ugc.paletteId);
  const targetLabel = ugc.targets.map((t) => `${Math.round(t)}%`).join(' / ');
  const round: RoundSpec = {
    roundIndex: 0,
    title: `Community Cut · ${targetLabel}`,
    subtitle: ugc.pin
      ? `Avoid the pin and hit ${targetLabel} in ${ugc.maxCuts} ${ugc.maxCuts === 1 ? 'cut' : 'cuts'}`
      : `Slice u/${ugc.creator}'s custom shape into ${targetLabel}`,
    shapeId: ugc.id,
    shapeName: ugc.title,
    palette,
    polygon: ensurePositiveOrientation(ugc.polygon),
    targets: ugc.targets,
    maxCuts: ugc.maxCuts,
    ...(ugc.pin ? { pin: ugc.pin } : {}),
  };

  return {
    id: ugc.id,
    kind: 'ugc',
    dayKey: ugc.id,
    dayNumber: 0,
    title: ugc.title,
    creator: ugc.creator,
    rounds: [round],
  };
}

export function getPaletteById(id: string): ShapePalette {
  return pal(id);
}

export const AVAILABLE_PALETTES: ShapePalette[] = Object.values(PALETTES);
