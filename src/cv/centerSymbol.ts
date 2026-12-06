import { SIZE, TARGET_COLORS, type Cell, type TargetColor } from "../solver/boardState";
import { extractCenterToken, percentile, type TokenPatch } from "./tokenLocate";

type SymbolShape = "moon" | "triangle" | "star" | "planet" | "vortex";

export interface CenterSymbol {
  color: TargetColor | "vortex";
  shape: SymbolShape;
  /** Board cell the symbol is printed on, after the quarter's rotation. */
  cell: Cell;
}

interface DiscCell {
  dx: number;
  dy: number;
  idx: number;
}

interface Masks {
  fg: Uint8Array;
  wh: Uint8Array;
  col: Uint8Array;
}

interface Geometry {
  radius: number;
  size: number;
  ox: number;
  oy: number;
}

const MIN_TOKEN_MASS = 0.15;

export function detectCenterSymbol(image: ImageData): CenterSymbol | null {
  const patch = extractCenterToken(image);
  if (patch.mass < MIN_TOKEN_MASS) return null;

  const cell = cellOf(patch, image.width);
  const color = classifyColor(patch);
  // The vortex is the plate shared by the four centre cells: snapping keeps the
  // exported target stable across photos of the same board.
  if (color === "vortex") return { color: "vortex", shape: "vortex", cell: { x: 7, y: 7 } };
  return { color, shape: classifyShape(patch), cell };
}

function cellOf(patch: { cx: number; cy: number }, width: number): Cell {
  const side = width / SIZE;
  return { x: clamp(Math.floor(patch.cx / side)), y: clamp(Math.floor(patch.cy / side)) };
}

function clamp(value: number): number {
  return Math.min(SIZE - 1, Math.max(0, value));
}

function classifyColor(patch: TokenPatch): TargetColor | "vortex" {
  const { bins, total, white } = tallyColors(patch);
  const ranked = (Object.entries(bins) as Array<[TargetColor, number]>).toSorted((a, b) => b[1] - a[1]);
  const whiteShare = white / Math.max(1, total);
  if (looksMixed(ranked, whiteShare)) return "vortex";
  return TARGET_COLORS.includes(ranked[0][0]) ? ranked[0][0] : "red";
}

function tallyColors(patch: TokenPatch): { bins: Record<TargetColor, number>; total: number; white: number } {
  const bins: Record<TargetColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
  let total = 0;
  let white = 0;

  for (const { idx } of discCells(patch.radius, patch.size)) {
    const { h, s, v } = sampleAt(patch, idx);
    total++;
    if (isWhitePixel(s, v)) white++;
    const colour = hueColour(h, s, v);
    if (colour) bins[colour] += s;
  }
  return { bins, total, white };
}

function sampleAt(patch: TokenPatch, idx: number): { h: number; s: number; v: number } {
  return { h: patch.h[idx], s: patch.s[idx], v: patch.v[idx] };
}

function isWhitePixel(s: number, v: number): boolean {
  return v > 0.65 && s < 0.25;
}

function hueColour(h: number, s: number, v: number): TargetColor | null {
  if (s <= 0.24 || v <= 0.18) return null;
  if (h >= 335 || h < 24) return "red";
  if (h < 60) return "yellow";
  if (h < 170) return "green";
  if (h < 275) return "blue";
  return null;
}

function looksMixed(ranked: Array<[TargetColor, number]>, whiteShare: number): boolean {
  const [top, second, third] = ranked;
  const secondStrong = second[1] > top[1] * 0.26 && whiteShare < 0.08;
  const thirdStrong = third[1] > top[1] * 0.1 && whiteShare < 0.12;
  return secondStrong || thirdStrong;
}

function classifyShape(patch: TokenPatch): Exclude<SymbolShape, "vortex"> {
  const puckDark = percentile(ringValues(patch), 0.25);
  const masks = classifyPixels(patch, puckDark);
  const centroid = massCentre(masks.fg, patch.radius, patch.size);
  const geometry = { radius: patch.radius, size: patch.size, ...centroid };
  const profile = radialProfile(masks, geometry);
  const cw = centerWhiteShare(masks.wh, patch.size, patch.radius, geometry.ox, geometry.oy);
  return chooseShape({ ...shapeStats(profile), cw });
}

function ringValues(patch: TokenPatch): number[] {
  const { radius, size } = patch;
  return discCells(radius, size)
    .filter(({ dx, dy }) => {
      const r = Math.hypot(dx, dy);
      return r >= radius * 0.75 && r <= radius;
    })
    .map(({ idx }) => patch.v[idx]);
}

function classifyPixels(patch: TokenPatch, puckDark: number): Masks {
  const { radius, size } = patch;
  const whThr = Math.max(0.55, puckDark + 0.3);
  const cells = discCells(radius, size);
  return {
    fg: maskOf(cells, size, ({ idx }) => isForeground(patch.s[idx], patch.v[idx], puckDark)),
    wh: maskOf(cells, size, ({ idx }) => isWhiteMark(patch.s[idx], patch.v[idx], whThr)),
    col: maskOf(cells, size, ({ idx }) => isColoured(patch.s[idx], patch.v[idx])),
  };
}

function maskOf(cells: DiscCell[], size: number, test: (cell: DiscCell) => boolean): Uint8Array {
  const out = new Uint8Array(size * size);
  for (const cell of cells) if (test(cell)) out[cell.idx] = 1;
  return out;
}

function isForeground(s: number, v: number, puckDark: number): boolean {
  return v > puckDark + 0.16 || (s > 0.24 && v > puckDark + 0.08);
}

function isWhiteMark(s: number, v: number, whThr: number): boolean {
  return v > whThr && s < 0.28;
}

function isColoured(s: number, v: number): boolean {
  return s > 0.24 && v > 0.16;
}

function massCentre(fg: Uint8Array, radius: number, size: number): { ox: number; oy: number } {
  const lim = (radius * 0.85) ** 2;
  let ox = 0;
  let oy = 0;
  let count = 0;

  for (const { dx, dy, idx } of discCells(radius, size)) {
    if (!fg[idx] || dx * dx + dy * dy > lim) continue;
    ox += dx;
    oy += dy;
    count++;
  }
  if (count <= 10) return { ox: 0, oy: 0 };
  return { ox: ox / count, oy: oy / count };
}

function radialProfile(masks: Masks, geometry: Geometry): Profile {
  const samples = 72;
  const rMax = new Float32Array(samples);
  const whAng = new Float32Array(samples);
  const colAng = new Float32Array(samples);
  const rLo = Math.max(2, Math.round(geometry.radius * 0.22));
  const rHi = Math.round(geometry.radius * 0.72);

  for (let t = 0; t < samples; t++) {
    const angle = (t * Math.PI * 2) / samples;
    const ray = rayStats(masks, geometry, Math.cos(angle), Math.sin(angle), rLo, rHi);
    rMax[t] = ray.furthest;
    whAng[t] = ray.white;
    colAng[t] = ray.colour;
  }
  return { rMax, whAng, colAng };
}

function rayStats(
  masks: Masks,
  geometry: Geometry,
  ct: number,
  st: number,
  rLo: number,
  rHi: number,
): { furthest: number; white: number; colour: number } {
  let furthest = 0;
  let white = 0;
  let colour = 0;

  for (let r = 2; r < geometry.radius; r++) {
    const hit = sampleRay(masks, geometry, r, ct, st, rLo, rHi);
    furthest = Math.max(furthest, hit.furthest);
    white += hit.white;
    colour += hit.colour;
  }
  return { furthest, white, colour };
}

function sampleRay(
  masks: Masks,
  { radius, size, ox, oy }: Geometry,
  r: number,
  ct: number,
  st: number,
  rLo: number,
  rHi: number,
): { furthest: number; white: number; colour: number } {
  const px = Math.round(radius + ox + r * ct);
  const py = Math.round(radius + oy + r * st);
  if (!inPatch(px, py, size)) return { furthest: 0, white: 0, colour: 0 };

  const idx = py * size + px;
  const inBand = r >= rLo && r <= rHi;
  return {
    furthest: masks.fg[idx] ? r : 0,
    white: inBand ? masks.wh[idx] : 0,
    colour: inBand ? masks.col[idx] : 0,
  };
}

function inPatch(px: number, py: number, size: number): boolean {
  return px >= 0 && py >= 0 && px < size && py < size;
}

interface Profile {
  rMax: Float32Array;
  whAng: Float32Array;
  colAng: Float32Array;
}

function shapeStats({ rMax, whAng, colAng }: Profile): HarmonicStats {
  const diffAng = new Float32Array(rMax.length);
  let rSum = 0;
  let wcSum = 0;
  let wSum = 0;

  for (let t = 0; t < rMax.length; t++) {
    rSum += rMax[t];
    diffAng[t] = whAng[t] - colAng[t];
    wcSum += whAng[t] + colAng[t];
    wSum += whAng[t];
  }

  return {
    k3r: harmonic(rMax, 3) / (rSum + 1e-6),
    k4r: harmonic(rMax, 4) / (rSum + 1e-6),
    k1d: harmonic(diffAng, 1) / (wcSum + 1e-6),
    k4w: harmonic(whAng, 4) / (wSum + 1e-6),
  };
}

interface HarmonicStats {
  k3r: number;
  k4r: number;
  k1d: number;
  k4w: number;
}

function chooseShape({ k3r, k4r, k1d, k4w, cw }: HarmonicStats & { cw: number }): Exclude<SymbolShape, "vortex"> {
  if (k3r >= 0.07) return "triangle";
  if (cw >= 0.45) return k4w >= 0.14 && k4r < 0.035 ? "star" : "planet";
  if (k1d >= 0.18) return "moon";
  return k3r > k4r ? "triangle" : "planet";
}

function harmonic(values: Float32Array, k: number): number {
  let re = 0;
  let im = 0;
  for (let t = 0; t < values.length; t++) {
    const angle = (2 * Math.PI * k * t) / values.length;
    re += values[t] * Math.cos(angle);
    im -= values[t] * Math.sin(angle);
  }
  return Math.hypot(re, im);
}

function centerWhiteShare(wh: Uint8Array, size: number, radius: number, ox: number, oy: number): number {
  const lim = (radius * 0.26) ** 2;
  let hits = 0;
  let total = 0;
  for (const { dx, dy, idx } of discCells(radius, size)) {
    if ((dx - ox) ** 2 + (dy - oy) ** 2 > lim) continue;
    hits += wh[idx];
    total++;
  }
  return total > 0 ? hits / total : 0;
}

function rowCells(dy: number, radius: number, size: number): DiscCell[] {
  const cells: DiscCell[] = [];
  for (let dx = -radius; dx <= radius; dx++) {
    if (dx * dx + dy * dy <= radius * radius) cells.push({ dx, dy, idx: (dy + radius) * size + (dx + radius) });
  }
  return cells;
}

function discCells(radius: number, size: number): DiscCell[] {
  const cells: DiscCell[] = [];
  for (let dy = -radius; dy <= radius; dy++) cells.push(...rowCells(dy, radius, size));
  return cells;
}
