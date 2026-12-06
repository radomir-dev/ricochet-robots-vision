import { ROBOT_COLORS, SIZE, type Board, type Cell, type RobotColor } from "../solver/boardState";
import { rgbToHsv } from "./colorSpace";

const ROBOT_SHARE = 0.26;
const MIN_BLACK_SHARE = 0.2;
const BLACK_COLOUR_LIMIT = 0.06;

interface Candidate {
  x: number;
  y: number;
  share: number;
}

export function findRobots(image: ImageData, avoid: Cell[] = []): Board["robots"] {
  const plain = detect(image, 1);
  const robots = countRobots(plain.robots) === 5 ? plain.robots : mergeLifted(image, plain.robots);
  if (robots.black) return robots;

  // Black has no colour to match, so a piece the colour pass missed is found as the one
  // cell far darker than the board around it.
  const guess = darkestCell(plain.cells, robots, avoid);
  return guess ? { ...robots, black: guess } : robots;
}

function mergeLifted(image: ImageData, robots: Board["robots"]): Board["robots"] {
  // Dim photos lose colour, so retry lifted only when the first pass came up short.
  const boost = brightnessBoost(image);
  return boost > 1 ? { ...robots, ...detect(image, boost).robots } : robots;
}

function countRobots(robots: Board["robots"]): number {
  return ROBOT_COLORS.filter((colour) => robots[colour] !== null).length;
}

interface DarkCell {
  x: number;
  y: number;
  mean: number;
}

function detect(image: ImageData, boost: number): { robots: Board["robots"]; cells: DarkCell[] } {
  const cell = image.width / SIZE;
  const robots: Board["robots"] = { red: null, yellow: null, green: null, blue: null, black: null };
  const candidates: Record<RobotColor, Candidate[]> = { red: [], yellow: [], green: [], blue: [], black: [] };
  const cells: DarkCell[] = [];

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (isCenterCell(x, y)) continue;
      const stats = cellStats(image, x * cell, (x + 1) * cell, y * cell, (y + 1) * cell, boost);
      collectCandidates(candidates, stats, x, y);
      cells.push({ x, y, mean: stats.innerMean });
    }
  }

  for (const colour of ROBOT_COLORS) robots[colour] = standingCell(candidates[colour]);
  return { robots, cells };
}

const DARKEST_MEAN = 0.12;
const DARKEST_MARGIN = 0.6;
const DIMMEST_MEAN = 0.3;
const DIMMEST_MARGIN = 0.8;

function darkestCell(cells: DarkCell[], robots: Board["robots"], avoid: Cell[]): { x: number; y: number } | null {
  const taken = new Set<string>([
    ...ROBOT_COLORS.map((colour) => robots[colour])
      .filter((cell) => cell !== null)
      .map((cell) => `${cell.x},${cell.y}`),
    ...avoid.map((cell) => `${cell.x},${cell.y}`),
  ]);
  const [best, second] = cells.filter((cell) => !taken.has(`${cell.x},${cell.y}`)).toSorted((a, b) => a.mean - b.mean);
  if (!best) return null;
  const spot = { x: best.x, y: best.y };
  if (best.mean < DARKEST_MEAN && (!second || best.mean < second.mean * DARKEST_MARGIN)) return spot;
  // A piece leaning against the border is half in the frame, so it never gets as dark as one in the open.
  if (best.mean < DIMMEST_MEAN && (!second || best.mean < second.mean * DIMMEST_MARGIN)) return spot;
  return null;
}

function collectCandidates(candidates: Record<RobotColor, Candidate[]>, stats: CellStats, x: number, y: number): void {
  for (const colour of ROBOT_COLORS) {
    if (colour === "black") continue;
    const share = stats.shares[colour];
    if (share >= ROBOT_SHARE) candidates[colour].push({ x, y, share });
  }
  if (stats.innerDark >= MIN_BLACK_SHARE && stats.innerColour <= BLACK_COLOUR_LIMIT) {
    candidates.black.push({ x, y, share: stats.innerDark });
  }
}

/**
 * A robot seen at an angle covers its own cell and the one behind it, and the
 * silhouette is bigger up the board. When two filled cells stack vertically in
 * the same column, the lower one holds the feet, so it wins; otherwise the
 * strongest cell is the robot.
 */
function standingCell(list: Candidate[]): { x: number; y: number } | null {
  if (!list.length) return null;
  const byKey = new Map(list.map((candidate) => [keyOf(candidate), candidate]));
  const best = lowestReachable(
    list.reduce((a, b) => (b.share > a.share ? b : a)),
    byKey,
  );
  return { x: best.x, y: best.y };
}

function keyOf({ x, y }: Candidate): string {
  return `${x},${y}`;
}

function lowestReachable(start: Candidate, byKey: Map<string, Candidate>): Candidate {
  const walked = new Set<string>();
  let best = start;
  while (!walked.has(keyOf(best))) {
    walked.add(keyOf(best));
    const below = belowOf(best, byKey);
    if (!below) return best;
    best = below;
  }
  return best;
}

function belowOf(best: Candidate, byKey: Map<string, Candidate>): Candidate | null {
  const below = byKey.get(`${best.x},${best.y + 1}`);
  return below && below.share >= best.share * 0.35 ? below : null;
}

function isCenterCell(x: number, y: number): boolean {
  return (x === 7 || x === 8) && (y === 7 || y === 8);
}

interface CellStats {
  shares: Record<RobotColor, number>;
  innerDark: number;
  innerColour: number;
  innerMean: number;
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Tally {
  counts: Record<RobotColor, number>;
  total: number;
  innerTotal: number;
  innerSum: number;
  innerColour: number;
}

/** Dim photos lose the colour thresholds; lift the value channel back before classifying. */
function brightnessBoost(image: ImageData): number {
  let sum = 0;
  let count = 0;
  for (let y = 0; y < image.height; y += 8) {
    for (let x = 0; x < image.width; x += 8) {
      sum += sample(image, x, y).v;
      count += 1;
    }
  }
  const mean = sum / Math.max(1, count);
  return mean < 0.4 ? Math.min(2.6, 0.45 / Math.max(mean, 0.12)) : 1;
}

function cellStats(
  image: ImageData,
  left: number,
  right: number,
  top: number,
  bottom: number,
  boost: number,
): CellStats {
  const box = { left, right, top, bottom };
  const inner = innerBox(box);
  const tally = tallyCells(image, box, inner, boost);
  const innerMean = tally.innerSum / Math.max(1, tally.innerTotal);
  const innerDark = countDark(image, box, inner, boost, innerMean);

  return {
    shares: {
      red: tally.counts.red / Math.max(1, tally.total),
      yellow: tally.counts.yellow / Math.max(1, tally.total),
      green: tally.counts.green / Math.max(1, tally.total),
      blue: tally.counts.blue / Math.max(1, tally.total),
      black: 0,
    },
    innerDark: innerDark / Math.max(1, tally.innerTotal),
    innerColour: tally.innerColour / Math.max(1, tally.innerTotal),
    innerMean,
  };
}

function innerBox({ left, right, top, bottom }: Box): Box {
  const width = right - left;
  const height = bottom - top;
  return {
    left: left + width * 0.22,
    right: right - width * 0.22,
    top: top + height * 0.22,
    bottom: bottom - height * 0.22,
  };
}

function inside(x: number, y: number, box: Box): boolean {
  return x >= box.left && x < box.right && y >= box.top && y < box.bottom;
}

function tallyCells(image: ImageData, box: Box, inner: Box, boost: number): Tally {
  const counts: Record<RobotColor, number> = { red: 0, yellow: 0, green: 0, blue: 0, black: 0 };
  let total = 0;
  let innerSum = 0;
  let innerTotal = 0;
  let innerColour = 0;

  for (let y = Math.round(box.top); y < Math.round(box.bottom); y += 2) {
    for (let x = Math.round(box.left); x < Math.round(box.right); x += 2) {
      const { h, s, v } = sample(image, x, y);
      const colour = classify(h, s, v * boost);
      total++;
      if (colour) counts[colour]++;
      if (!inside(x, y, inner)) continue;
      innerTotal++;
      innerSum += v;
      if (colour) innerColour++;
    }
  }
  return { counts, total, innerTotal, innerSum, innerColour };
}

// Black sits far below the cell it stands in; a fixed threshold breaks on dim photos.
function countDark(image: ImageData, box: Box, inner: Box, boost: number, innerMean: number): number {
  let dark = 0;
  for (let y = Math.round(box.top); y < Math.round(box.bottom); y += 2) {
    for (let x = Math.round(box.left); x < Math.round(box.right); x += 2) {
      if (inside(x, y, inner) && isDeepDark(image, x, y, boost, innerMean)) dark++;
    }
  }
  return dark;
}

function isDeepDark(image: ImageData, x: number, y: number, boost: number, innerMean: number): boolean {
  const { s, v } = sample(image, x, y);
  const value = v * boost;
  return isDark(s, value) && value < innerMean * 0.6;
}

function sample(image: ImageData, x: number, y: number): { h: number; s: number; v: number } {
  const at = (y * image.width + x) * 4;
  return rgbToHsv(image.data[at], image.data[at + 1], image.data[at + 2]);
}

function classify(h: number, s: number, v: number): RobotColor | null {
  if (s <= 0.3) return null;
  // A navy piece on a bright board sits below the value floor the lit pieces need.
  if (v <= 0.2 && !(s > 0.5 && v > 0.08)) return null;
  if (h >= 335 || h < 24) return "red";
  if (h < 60) return "yellow";
  if (h < 170) return "green";
  if (h < 275) return "blue";
  return null;
}

function isDark(s: number, v: number): boolean {
  return v < 0.3 && s < 0.45;
}
