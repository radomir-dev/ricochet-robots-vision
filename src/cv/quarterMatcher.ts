import { ROBOT_COLORS, SIZE } from "../solver/boardState";
import { QUARTERS, quarterEdgesInSlot, type EdgeList, type QuadrantSlot, type Quarter } from "./quarters";

export interface GridLines {
  xs: number[];
  ys: number[];
}

export interface QuarterMatch {
  quarters: [Quarter, Quarter, Quarter, Quarter];
  grid: GridLines;
  margin: number;
}

const SLOT_EDGES: EdgeList[][] = ([0, 1, 2, 3] as QuadrantSlot[]).map((slot) =>
  QUARTERS.map((quarter) => quarterEdgesInSlot(quarter, slot)),
);

const COLOR_PERMS: number[][] = [
  [0, 1, 2, 3], [0, 1, 3, 2], [0, 2, 1, 3], [0, 2, 3, 1], [0, 3, 1, 2], [0, 3, 2, 1],
  [1, 0, 2, 3], [1, 0, 3, 2], [1, 2, 0, 3], [1, 2, 3, 0], [1, 3, 0, 2], [1, 3, 2, 0],
  [2, 0, 1, 3], [2, 0, 3, 1], [2, 1, 0, 3], [2, 1, 3, 0], [2, 3, 0, 1], [2, 3, 1, 0],
  [3, 0, 1, 2], [3, 0, 2, 1], [3, 1, 0, 2], [3, 1, 2, 0], [3, 2, 0, 1], [3, 2, 1, 0],
];

export function matchQuarters(image: ImageData): QuarterMatch {
  const size = image.width;
  const gray = toGray(image);
  const grid = alignGrid(gray, size);
  const { h, v } = scoreSeams(gray, grid, size);

  const bySlotColor = ([0, 1, 2, 3] as QuadrantSlot[]).map((slot) => bestPerColor(slot, h, v));

  let bestPerm = COLOR_PERMS[0];
  let bestScore = -Infinity;
  let secondScore = -Infinity;
  for (const perm of COLOR_PERMS) {
    const total = perm.reduce((sum, colorIdx, slot) => sum + bySlotColor[slot][colorIdx].score, 0);
    if (total > bestScore) {
      secondScore = bestScore;
      bestScore = total;
      bestPerm = perm;
    } else if (total > secondScore) {
      secondScore = total;
    }
  }

  const quarters = bestPerm.map((colorIdx, slot) => bySlotColor[slot][colorIdx].quarter) as [Quarter, Quarter, Quarter, Quarter];
  return { quarters, grid, margin: bestScore - secondScore };
}

function toGray(image: ImageData): Float32Array {
  const out = new Float32Array(image.width * image.height);
  for (let i = 0; i < out.length; i++) {
    const at = i * 4;
    out[i] = 0.299 * image.data[at] + 0.587 * image.data[at + 1] + 0.114 * image.data[at + 2];
  }
  return out;
}

function alignGrid(gray: Float32Array, size: number): GridLines {
  const cell = size / SIZE;
  const search = Math.round(cell * 0.35);
  const pad = Math.round(size * 0.05);
  const rowProf = new Float32Array(size);
  const colProf = new Float32Array(size);
  const buf: number[] = [];

  for (let y = 0; y < size; y++) {
    buf.length = 0;
    for (let x = pad; x < size - pad; x += 2) buf.push(gray[y * size + x]);
    rowProf[y] = percentile(buf, 0.5);
  }
  for (let x = 0; x < size; x++) {
    buf.length = 0;
    for (let y = pad; y < size - pad; y += 2) buf.push(gray[y * size + x]);
    colProf[x] = percentile(buf, 0.5);
  }

  const xs = [0];
  const ys = [0];
  for (let i = 1; i < SIZE; i++) {
    const center = Math.round(i * cell);
    xs.push(argmin(colProf, Math.max(1, center - search), Math.min(size - 2, center + search)));
    ys.push(argmin(rowProf, Math.max(1, center - search), Math.min(size - 2, center + search)));
  }
  xs.push(size - 1);
  ys.push(size - 1);
  return { xs, ys };
}

function scoreSeams(gray: Float32Array, { xs, ys }: GridLines, size: number): { h: Float32Array; v: Float32Array } {
  const cell = size / SIZE;
  const band = Math.max(2, Math.round(cell * 0.1));
  const refHalf = Math.round(cell * 0.4);
  const h = new Float32Array(SIZE * SIZE);
  const v = new Float32Array(SIZE * SIZE);

  for (let row = 1; row < SIZE; row++) {
    const yc = ys[row];
    for (let x = 0; x < SIZE; x++) {
      const xa = Math.round(xs[x] + (xs[x + 1] - xs[x]) * 0.22);
      const xb = Math.round(xs[x] + (xs[x + 1] - xs[x]) * 0.78);
      h[x * SIZE + row] = seamContrast(gray, size, xa, xb, yc, band, refHalf, true);
    }
  }
  for (let col = 1; col < SIZE; col++) {
    const xc = xs[col];
    for (let y = 0; y < SIZE; y++) {
      const ya = Math.round(ys[y] + (ys[y + 1] - ys[y]) * 0.22);
      const yb = Math.round(ys[y] + (ys[y + 1] - ys[y]) * 0.78);
      v[col * SIZE + y] = seamContrast(gray, size, ya, yb, xc, band, refHalf, false);
    }
  }
  return { h, v };
}

function seamContrast(gray: Float32Array, size: number, a: number, b: number, c: number, band: number, refHalf: number, horizontal: boolean): number {
  const refVals: number[] = [];
  const r0 = Math.max(0, c - refHalf);
  const r1 = Math.min(size - 1, c + refHalf);
  for (let p = r0; p <= r1; p += 2) {
    for (let q = a; q < b; q += 2) refVals.push(horizontal ? gray[p * size + q] : gray[q * size + p]);
  }
  const ref = Math.max(40, percentile(refVals, 0.8));

  let best = 0;
  for (const offset of [-3, 0, 3]) {
    const center = Math.min(size - band - 1, Math.max(band, c + offset));
    let sum = 0;
    let count = 0;
    for (let p = center - band; p <= center + band; p++) {
      for (let q = a; q < b; q++) {
        sum += horizontal ? gray[p * size + q] : gray[q * size + p];
        count++;
      }
    }
    const score = count > 0 ? Math.max(0, (ref - sum / count) / ref) : 0;
    if (score > best) best = score;
  }
  return best;
}

export function slotScores(image: ImageData, slot: QuadrantSlot): Array<{ quarter: Quarter; score: number }> {
  const size = image.width;
  const gray = toGray(image);
  const grid = alignGrid(gray, size);
  const { h, v } = scoreSeams(gray, grid, size);
  return bestPerColor(slot, h, v).flatMap((best) => [best]);
}

function bestPerColor(slot: QuadrantSlot, h: Float32Array, v: Float32Array): Array<{ score: number; quarter: Quarter }> {
  const baseline = quadrantBaseline(slot, h, v);
  const best: Array<{ score: number; quarter: Quarter }> = ROBOT_COLORS.map((_, i) => ({
    score: -Infinity,
    quarter: QUARTERS[i * 4],
  }));

  QUARTERS.forEach((quarter, index) => {
    const edges = SLOT_EDGES[slot][index];
    let sum = 0;
    for (const [x, row] of edges.h) sum += h[x * SIZE + row] - baseline;
    for (const [col, y] of edges.v) sum += v[col * SIZE + y] - baseline;
    const score = sum / Math.max(1, edges.h.length + edges.v.length);
    const colorIdx = ROBOT_COLORS.indexOf(quarter.color);
    if (score > best[colorIdx].score) best[colorIdx] = { score, quarter };
  });
  return best;
}

function quadrantBaseline(slot: QuadrantSlot, h: Float32Array, v: Float32Array): number {
  const qx = slot === 0 || slot === 3 ? 0 : 8;
  const qy = slot === 0 || slot === 1 ? 0 : 8;
  const vals: number[] = [];
  for (let x = qx; x < qx + 8; x++) {
    for (let r = Math.max(1, qy); r < Math.min(SIZE, qy + 9); r++) {
      if ((x === 7 || x === 8) && r >= 7 && r <= 9) continue;
      vals.push(h[x * SIZE + r]);
    }
  }
  for (let c = Math.max(1, qx); c < Math.min(SIZE, qx + 9); c++) {
    for (let y = qy; y < qy + 8; y++) {
      if (c >= 7 && c <= 9 && (y === 7 || y === 8)) continue;
      vals.push(v[c * SIZE + y]);
    }
  }
  return percentile(vals, 0.65);
}

function argmin(values: Float32Array, from: number, to: number): number {
  let bestIdx = from;
  let bestVal = values[from];
  for (let i = from + 1; i <= to; i++) {
    if (values[i] < bestVal) {
      bestVal = values[i];
      bestIdx = i;
    }
  }
  return bestIdx;
}

function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  values.sort((a, b) => a - b);
  return values[Math.min(values.length - 1, Math.floor(values.length * p))];
}
