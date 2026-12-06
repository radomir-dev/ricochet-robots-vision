const MIN_ENERGY = 4;
const MIN_BLOB_SHARE = 0.1;

export interface BoardRegion {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  tight: boolean;
  mask: Uint8Array;
}

export function locateBoardRegion(gray: Float32Array, width: number, height: number): BoardRegion | null {
  const energy = gridEnergy(gray, width, height);
  if (!energy) return null;
  return regionFromEnergy(energy, width, height);
}

function regionFromEnergy(energy: Uint8Array, width: number, height: number): BoardRegion | null {
  const { threshold, darkMean, brightMean } = otsu(energy);
  const nearSquare = isSquareish(width / height);
  if (nearSquare && borderEnergyRatio(energy, width, height) > 0.45) return fullFrame(width, height);

  const blob = largestComponent(energy, width, height, threshold);
  if (!blob) return blankBoard(nearSquare, width, height);

  const box = boxBounds(blob.pixels, width);
  return smallOnSquare(box, nearSquare, width, height, darkMean, brightMean)
    ? fullFrame(width, height)
    : { ...box, tight: false, mask: blob.mask };
}

function blankBoard(nearSquare: boolean, width: number, height: number): BoardRegion | null {
  return nearSquare ? fullFrame(width, height) : null;
}

function isSquareish(ratio: number): boolean {
  return ratio >= 0.78 && ratio <= 1.28;
}

function smallOnSquare(
  box: { x0: number; x1: number; y0: number; y1: number },
  nearSquare: boolean,
  width: number,
  height: number,
  darkMean: number,
  brightMean: number,
): boolean {
  if (!nearSquare) return false;
  return (box.x1 - box.x0) * (box.y1 - box.y0) < width * height * 0.55 && darkMean > brightMean * 0.4;
}

export function regionMedian(
  data: ArrayLike<number>,
  width: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
): number {
  const values: number[] = [];
  for (let y = Math.max(0, y0); y < y1; y++) {
    for (let x = Math.max(0, x0); x < x1; x++) values.push(data[y * width + x]);
  }
  if (!values.length) return 0;
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[sorted.length >> 1];
}

function fullFrame(width: number, height: number): BoardRegion {
  return { x0: 0, x1: width - 1, y0: 0, y1: height - 1, tight: true, mask: new Uint8Array(width * height).fill(1) };
}

function gridEnergy(gray: Float32Array, width: number, height: number): Uint8Array | null {
  const { gx, gy } = gradients(gray, width);
  const radius = Math.max(4, Math.round(Math.min(width, height) / 28));
  const mx = boxMean(gx, width, height, radius);
  const my = boxMean(gy, width, height, radius);
  return normalise(mx, my);
}

function gradients(gray: Float32Array, width: number): { gx: Float32Array; gy: Float32Array } {
  const gx = new Float32Array(gray.length);
  const gy = new Float32Array(gray.length);
  for (let i = 0; i < gray.length; i++) {
    const x = i % width;
    gx[i] = x > 0 ? Math.abs(gray[i] - gray[i - 1]) : 0;
    gy[i] = i >= width ? Math.abs(gray[i] - gray[i - width]) : 0;
  }
  return { gx, gy };
}

function normalise(mx: Float32Array, my: Float32Array): Uint8Array | null {
  const raw = new Float32Array(mx.length);
  let max = 0;
  for (let i = 0; i < raw.length; i++) {
    raw[i] = Math.sqrt(mx[i] * my[i]);
    max = Math.max(max, raw[i]);
  }
  if (max < MIN_ENERGY) return null;
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = Math.min(255, Math.round((raw[i] * 255) / max));
  return out;
}

function boxMean(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const span = 2 * radius + 1;
  return columnMeans(rowMeans(src, width, height, radius, span), width, height, radius, span);
}

function rowMeans(src: Float32Array, width: number, height: number, radius: number, span: number): Float32Array {
  const hor = new Float32Array(src.length);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = src[row] * (radius + 1);
    for (let k = 1; k <= radius; k++) sum += src[row + Math.min(width - 1, k)];
    for (let x = 0; x < width; x++) {
      hor[row + x] = sum / span;
      sum += src[row + Math.min(width - 1, x + radius + 1)] - src[row + Math.max(0, x - radius)];
    }
  }
  return hor;
}

function columnMeans(src: Float32Array, width: number, height: number, radius: number, span: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let x = 0; x < width; x++) {
    let sum = src[x] * (radius + 1);
    for (let k = 1; k <= radius; k++) sum += src[Math.min(height - 1, k) * width + x];
    for (let y = 0; y < height; y++) {
      out[y * width + x] = sum / span;
      sum += src[Math.min(height - 1, y + radius + 1) * width + x] - src[Math.max(0, y - radius) * width + x];
    }
  }
  return out;
}

function borderEnergyRatio(energy: Uint8Array, width: number, height: number): number {
  const sy = Math.max(2, Math.floor(height / 20));
  const sx = Math.max(2, Math.floor(width / 20));
  const center = regionMedian(energy, width, width >> 2, (width * 3) >> 2, height >> 2, (height * 3) >> 2);
  if (center <= 0) return 0;
  const edges = [
    regionMedian(energy, width, 0, width, 0, sy),
    regionMedian(energy, width, 0, width, height - sy, height),
    regionMedian(energy, width, 0, sx, 0, height),
    regionMedian(energy, width, width - sx, width, 0, height),
  ];
  return Math.min(...edges) / center;
}

function largestComponent(
  energy: Uint8Array,
  width: number,
  height: number,
  threshold: number,
): { pixels: number[]; mask: Uint8Array } | null {
  const components = componentsAbove(energy, width, height, threshold);
  const best = components.reduce((a, b) => (b.length > a.length ? b : a), [] as number[]);
  if (best.length < width * height * MIN_BLOB_SHARE) return null;
  const mask = new Uint8Array(energy.length);
  for (const i of best) mask[i] = 1;
  return { pixels: best, mask };
}

function componentsAbove(energy: Uint8Array, width: number, height: number, threshold: number): number[][] {
  const visited = new Uint8Array(energy.length);
  const found: number[][] = [];
  for (let start = 0; start < energy.length; start++) {
    if (visited[start] === 0 && energy[start] > threshold) {
      found.push(flood(start, energy, visited, width, height, threshold));
    }
  }
  return found;
}

function flood(
  start: number,
  energy: Uint8Array,
  visited: Uint8Array,
  width: number,
  height: number,
  threshold: number,
): number[] {
  const ctx: Flood = { energy, visited, stack: [start], threshold, width, height };
  const pixels: number[] = [];
  visited[start] = 1;

  while (ctx.stack.length) {
    const i = ctx.stack.pop() as number;
    pixels.push(i);
    expand(ctx, i);
  }
  return pixels;
}

interface Flood {
  energy: Uint8Array;
  visited: Uint8Array;
  stack: number[];
  threshold: number;
  width: number;
  height: number;
}

function expand(ctx: Flood, i: number): void {
  const x = i % ctx.width;
  const y = (i - x) / ctx.width;
  add(ctx, x > 0 ? i - 1 : -1);
  add(ctx, x < ctx.width - 1 ? i + 1 : -1);
  add(ctx, y > 0 ? i - ctx.width : -1);
  add(ctx, y < ctx.height - 1 ? i + ctx.width : -1);
}

function add(ctx: Flood, n: number): void {
  if (n < 0 || ctx.visited[n] || ctx.energy[n] <= ctx.threshold) return;
  ctx.visited[n] = 1;
  ctx.stack.push(n);
}

function boxBounds(pixels: number[], width: number): { x0: number; x1: number; y0: number; y1: number } {
  const xs = pixels.map((i) => i % width).toSorted((a, b) => a - b);
  const ys = pixels.map((i) => Math.floor(i / width)).toSorted((a, b) => a - b);
  const lo = Math.floor(xs.length * 0.02);
  const hi = Math.min(xs.length - 1, Math.floor(xs.length * 0.98));
  return { x0: xs[lo], x1: xs[hi], y0: ys[lo], y1: ys[hi] };
}

function otsu(values: Uint8Array): { threshold: number; darkMean: number; brightMean: number } {
  const hist = histogram(values);
  const total = values.length;
  const totalSum = weightedSum(hist);
  let darkWeight = 0;
  let darkSum = 0;
  let best = { threshold: 0, darkMean: 0, brightMean: 1, variance: -1 };

  for (let i = 0; i < 256; i++) {
    darkWeight += hist[i];
    darkSum += i * hist[i];
    const split = splitAt(darkWeight, darkSum, total, totalSum);
    if (split && split.variance > best.variance) best = { threshold: i, ...split };
  }
  return { threshold: best.threshold, darkMean: best.darkMean, brightMean: best.brightMean };
}

function histogram(values: Uint8Array): Uint32Array {
  const hist = new Uint32Array(256);
  for (const v of values) hist[v]++;
  return hist;
}

function weightedSum(hist: Uint32Array): number {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  return sum;
}

function splitAt(
  darkWeight: number,
  darkSum: number,
  total: number,
  totalSum: number,
): { variance: number; darkMean: number; brightMean: number } | null {
  const brightWeight = total - darkWeight;
  if (darkWeight === 0 || brightWeight === 0) return null;
  const darkMean = darkSum / darkWeight;
  const brightMean = (totalSum - darkSum) / brightWeight;
  return { variance: darkWeight * brightWeight * (darkMean - brightMean) ** 2, darkMean, brightMean };
}
