import { ROBOT_COLORS, SIZE, type Board, type RobotColor } from "../solver/boardState";
import { rgbToHsv } from "./colorSpace";

const ROBOT_SHARE = 0.26;
const MIN_BLACK_SHARE = 0.4;
const BLACK_COLOUR_LIMIT = 0.06;

interface Candidate {
  x: number;
  y: number;
  share: number;
}

export function findRobots(image: ImageData): Board["robots"] {
  const cell = image.width / SIZE;
  const robots: Board["robots"] = { red: null, yellow: null, green: null, blue: null, black: null };
  const candidates: Record<RobotColor, Candidate[]> = { red: [], yellow: [], green: [], blue: [], black: [] };

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (isCenterCell(x, y)) continue;
      const stats = cellStats(image, x * cell, (x + 1) * cell, y * cell, (y + 1) * cell);

      for (const colour of ROBOT_COLORS) {
        if (colour === "black") continue;
        const share = stats.shares[colour];
        if (share >= ROBOT_SHARE) candidates[colour].push({ x, y, share });
      }

      if (stats.innerDark >= MIN_BLACK_SHARE && stats.innerColour <= BLACK_COLOUR_LIMIT) {
        candidates.black.push({ x, y, share: stats.innerDark });
      }
    }
  }

  for (const colour of ROBOT_COLORS) robots[colour] = standingCell(candidates[colour]);
  return robots;
}

/**
 * A robot seen at an angle covers its own cell and the one behind it, and the
 * silhouette is bigger up the board. When two filled cells stack vertically in
 * the same column, the lower one holds the feet, so it wins; otherwise the
 * strongest cell is the robot.
 */
function standingCell(list: Candidate[]): { x: number; y: number } | null {
  if (!list.length) return null;
  const byKey = new Map(list.map((candidate) => [`${candidate.x},${candidate.y}`, candidate]));

  let best = list.reduce((a, b) => (b.share > a.share ? b : a));
  const walked = new Set<string>();
  while (true) {
    const key = `${best.x},${best.y}`;
    if (walked.has(key)) break;
    walked.add(key);
    const below = byKey.get(`${best.x},${best.y + 1}`);
    if (!below || below.share < best.share * 0.5) break;
    best = below;
  }
  return { x: best.x, y: best.y };
}

function isCenterCell(x: number, y: number): boolean {
  return (x === 7 || x === 8) && (y === 7 || y === 8);
}

interface CellStats {
  shares: Record<RobotColor, number>;
  innerDark: number;
  innerColour: number;
}

function cellStats(image: ImageData, left: number, right: number, top: number, bottom: number): CellStats {
  const width = right - left;
  const height = bottom - top;
  const counts: Record<RobotColor, number> = { red: 0, yellow: 0, green: 0, blue: 0, black: 0 };
  let total = 0;
  let innerDark = 0;
  let innerColour = 0;
  let innerTotal = 0;

  const innerLeft = left + width * 0.22;
  const innerRight = right - width * 0.22;
  const innerTop = top + height * 0.22;
  const innerBottom = bottom - height * 0.22;

  for (let y = Math.round(top); y < Math.round(bottom); y += 2) {
    for (let x = Math.round(left); x < Math.round(right); x += 2) {
      const { h, s, v } = sample(image, x, y);
      const colour = classify(h, s, v);
      total++;
      if (colour) counts[colour]++;

      if (x < innerLeft || x >= innerRight || y < innerTop || y >= innerBottom) continue;
      innerTotal++;
      if (isDark(s, v)) innerDark++;
      if (colour) innerColour++;
    }
  }

  return {
    shares: {
      red: counts.red / Math.max(1, total),
      yellow: counts.yellow / Math.max(1, total),
      green: counts.green / Math.max(1, total),
      blue: counts.blue / Math.max(1, total),
      black: 0,
    },
    innerDark: innerDark / Math.max(1, innerTotal),
    innerColour: innerColour / Math.max(1, innerTotal),
  };
}

function sample(image: ImageData, x: number, y: number): { h: number; s: number; v: number } {
  const at = (y * image.width + x) * 4;
  return rgbToHsv(image.data[at], image.data[at + 1], image.data[at + 2]);
}

function classify(h: number, s: number, v: number): RobotColor | null {
  if (s <= 0.3 || v <= 0.2) return null;
  if (h >= 335 || h < 24) return "red";
  if (h < 60) return "yellow";
  if (h < 170) return "green";
  if (h < 275) return "blue";
  return null;
}

function isDark(s: number, v: number): boolean {
  return v < 0.3 && s < 0.45;
}
