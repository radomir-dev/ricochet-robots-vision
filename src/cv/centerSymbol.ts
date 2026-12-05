import { SIZE, TARGET_COLORS, type Cell, type TargetColor } from "../solver/boardState";
import { extractCenterToken, percentile, type TokenPatch } from "./tokenLocate";

type SymbolShape = "moon" | "triangle" | "star" | "planet" | "vortex";

export interface CenterSymbol {
  color: TargetColor | "vortex";
  shape: SymbolShape;
  /** Board cell the symbol is printed on, after the quarter's rotation. */
  cell: Cell;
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
  const { radius, size } = patch;
  const bins: Record<TargetColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
  let total = 0;
  let white = 0;

  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius) continue;
      const idx = (dy + radius) * size + (dx + radius);
      const hv = patch.h[idx],
        sv = patch.s[idx],
        vv = patch.v[idx];
      total++;
      if (vv > 0.65 && sv < 0.25) white++;
      if (sv <= 0.24 || vv <= 0.18) continue;
      if (hv >= 335 || hv < 24) bins.red += sv;
      else if (hv < 60) bins.yellow += sv;
      else if (hv < 170) bins.green += sv;
      else if (hv < 275) bins.blue += sv;
    }
  }

  const ranked = (Object.entries(bins) as Array<[TargetColor, number]>).toSorted((a, b) => b[1] - a[1]);
  const whiteShare = white / Math.max(1, total);
  const [top, second, third] = ranked;
  if ((second[1] > top[1] * 0.26 && whiteShare < 0.08) || (third[1] > top[1] * 0.1 && whiteShare < 0.12)) {
    return "vortex";
  }
  return TARGET_COLORS.includes(top[0]) ? top[0] : "red";
}

function classifyShape(patch: TokenPatch): Exclude<SymbolShape, "vortex"> {
  const { radius, size } = patch;
  const ringV: number[] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const r = Math.hypot(dx, dy);
      if (r >= radius * 0.75 && r <= radius) ringV.push(patch.v[(dy + radius) * size + (dx + radius)]);
    }
  }
  const puckDark = percentile(ringV, 0.25);
  const whThr = Math.max(0.55, puckDark + 0.3);

  const n = size * size;
  const fg = new Uint8Array(n);
  const wh = new Uint8Array(n);
  const col = new Uint8Array(n);
  let ox = 0,
    oy = 0,
    fCount = 0;

  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const idx = (dy + radius) * size + (dx + radius);
      const sv = patch.s[idx],
        vv = patch.v[idx];
      if (vv > puckDark + 0.16 || (sv > 0.24 && vv > puckDark + 0.08)) fg[idx] = 1;
      if (vv > whThr && sv < 0.28) wh[idx] = 1;
      if (sv > 0.24 && vv > 0.16) col[idx] = 1;
      if (fg[idx] && dx * dx + dy * dy <= (radius * 0.85) ** 2) {
        ox += dx;
        oy += dy;
        fCount++;
      }
    }
  }
  if (fCount > 10) {
    ox /= fCount;
    oy /= fCount;
  } else {
    ox = 0;
    oy = 0;
  }

  const samples = 72;
  const rMax = new Float32Array(samples);
  const whAng = new Float32Array(samples);
  const colAng = new Float32Array(samples);
  const rLo = Math.max(2, Math.round(radius * 0.22));
  const rHi = Math.round(radius * 0.72);

  for (let t = 0; t < samples; t++) {
    const angle = (t * Math.PI * 2) / samples;
    const ct = Math.cos(angle),
      st = Math.sin(angle);
    let furthest = 0;
    for (let r = 2; r < radius; r++) {
      const px = Math.round(radius + ox + r * ct);
      const py = Math.round(radius + oy + r * st);
      if (px < 0 || py < 0 || px >= size || py >= size) continue;
      const idx = py * size + px;
      if (fg[idx]) furthest = r;
      if (r >= rLo && r <= rHi) {
        whAng[t] += wh[idx];
        colAng[t] += col[idx];
      }
    }
    rMax[t] = furthest;
  }

  let rSum = 0,
    wcSum = 0,
    wSum = 0;
  const diffAng = new Float32Array(samples);
  for (let t = 0; t < samples; t++) {
    rSum += rMax[t];
    diffAng[t] = whAng[t] - colAng[t];
    wcSum += whAng[t] + colAng[t];
    wSum += whAng[t];
  }

  const k3r = harmonic(rMax, 3) / (rSum + 1e-6);
  const k4r = harmonic(rMax, 4) / (rSum + 1e-6);
  const k1d = harmonic(diffAng, 1) / (wcSum + 1e-6);
  const k4w = harmonic(whAng, 4) / (wSum + 1e-6);
  const cw = centerWhiteShare(wh, size, radius, ox, oy);

  if (k3r >= 0.07) return "triangle";
  if (cw >= 0.45) return k4w >= 0.14 && k4r < 0.035 ? "star" : "planet";
  if (k1d >= 0.18) return "moon";
  return k3r > k4r ? "triangle" : "planet";
}

function harmonic(values: Float32Array, k: number): number {
  let re = 0,
    im = 0;
  for (let t = 0; t < values.length; t++) {
    const angle = (2 * Math.PI * k * t) / values.length;
    re += values[t] * Math.cos(angle);
    im -= values[t] * Math.sin(angle);
  }
  return Math.hypot(re, im);
}

function centerWhiteShare(wh: Uint8Array, size: number, radius: number, ox: number, oy: number): number {
  const lim = (radius * 0.26) ** 2;
  let hits = 0,
    total = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if ((dx - ox) ** 2 + (dy - oy) ** 2 > lim) continue;
      hits += wh[(dy + radius) * size + (dx + radius)];
      total++;
    }
  }
  return total > 0 ? hits / total : 0;
}
