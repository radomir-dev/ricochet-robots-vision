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

  const ratio = width / height;
  const nearSquare = ratio >= 0.78 && ratio <= 1.28;
  const { threshold, darkMean, brightMean } = otsu(energy);

  if (nearSquare && borderEnergyRatio(energy, width, height) > 0.45) return fullFrame(width, height);

  const blob = largestComponent(energy, width, height, threshold);
  if (!blob) return nearSquare ? fullFrame(width, height) : null;

  const { x0, x1, y0, y1 } = boxBounds(blob.pixels, width);
  const smallOnSquare = nearSquare && (x1 - x0) * (y1 - y0) < width * height * 0.55 && darkMean > brightMean * 0.4;
  return smallOnSquare ? fullFrame(width, height) : { x0, x1, y0, y1, tight: false, mask: blob.mask };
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
  values.toSorted((a, b) => a - b);
  return values[values.length >> 1];
}

function fullFrame(width: number, height: number): BoardRegion {
  return { x0: 0, x1: width - 1, y0: 0, y1: height - 1, tight: true, mask: new Uint8Array(width * height).fill(1) };
}

function gridEnergy(gray: Float32Array, width: number, height: number): Uint8Array | null {
  const gx = new Float32Array(width * height);
  const gy = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      gx[i] = x > 0 ? Math.abs(gray[i] - gray[i - 1]) : 0;
      gy[i] = y > 0 ? Math.abs(gray[i] - gray[i - width]) : 0;
    }
  }
  const radius = Math.max(4, Math.round(Math.min(width, height) / 28));
  const mx = boxMean(gx, width, height, radius);
  const my = boxMean(gy, width, height, radius);
  let max = 0;
  const raw = new Float32Array(width * height);
  for (let i = 0; i < raw.length; i++) {
    raw[i] = Math.sqrt(mx[i] * my[i]);
    if (raw[i] > max) max = raw[i];
  }
  if (max < MIN_ENERGY) return null;
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = Math.min(255, Math.round((raw[i] * 255) / max));
  return out;
}

function boxMean(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const hor = new Float32Array(width * height);
  const out = new Float32Array(width * height);
  const span = 2 * radius + 1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = src[row] * (radius + 1);
    for (let k = 1; k <= radius; k++) sum += src[row + Math.min(width - 1, k)];
    for (let x = 0; x < width; x++) {
      hor[row + x] = sum / span;
      sum += src[row + Math.min(width - 1, x + radius + 1)] - src[row + Math.max(0, x - radius)];
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = hor[x] * (radius + 1);
    for (let k = 1; k <= radius; k++) sum += hor[Math.min(height - 1, k) * width + x];
    for (let y = 0; y < height; y++) {
      out[y * width + x] = sum / span;
      sum += hor[Math.min(height - 1, y + radius + 1) * width + x] - hor[Math.max(0, y - radius) * width + x];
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
  const visited = new Uint8Array(energy.length);
  const stack: number[] = [];
  let best: number[] = [];

  for (let start = 0; start < energy.length; start++) {
    if (visited[start] || energy[start] <= threshold) continue;
    const pixels: number[] = [];
    visited[start] = 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop() as number;
      pixels.push(i);
      const x = i % width;
      const y = (i - x) / width;
      if (x > 0 && !visited[i - 1] && energy[i - 1] > threshold) {
        visited[i - 1] = 1;
        stack.push(i - 1);
      }
      if (x < width - 1 && !visited[i + 1] && energy[i + 1] > threshold) {
        visited[i + 1] = 1;
        stack.push(i + 1);
      }
      if (y > 0 && !visited[i - width] && energy[i - width] > threshold) {
        visited[i - width] = 1;
        stack.push(i - width);
      }
      if (y < height - 1 && !visited[i + width] && energy[i + width] > threshold) {
        visited[i + width] = 1;
        stack.push(i + width);
      }
    }
    if (pixels.length > best.length) best = pixels;
  }
  if (best.length < width * height * MIN_BLOB_SHARE) return null;
  const mask = new Uint8Array(energy.length);
  for (const i of best) mask[i] = 1;
  return { pixels: best, mask };
}

function boxBounds(pixels: number[], width: number): { x0: number; x1: number; y0: number; y1: number } {
  const xs = pixels.map((i) => i % width).toSorted((a, b) => a - b);
  const ys = pixels.map((i) => Math.floor(i / width)).toSorted((a, b) => a - b);
  const lo = Math.floor(xs.length * 0.02);
  const hi = Math.min(xs.length - 1, Math.floor(xs.length * 0.98));
  return { x0: xs[lo], x1: xs[hi], y0: ys[lo], y1: ys[hi] };
}

function otsu(values: Uint8Array): { threshold: number; darkMean: number; brightMean: number } {
  const hist = new Uint32Array(256);
  for (const v of values) hist[v]++;
  let totalSum = 0;
  for (let i = 0; i < 256; i++) totalSum += i * hist[i];
  let darkWeight = 0,
    darkSum = 0,
    threshold = 0,
    best = 0,
    darkMean = 0,
    brightMean = 1;
  for (let i = 0; i < 256; i++) {
    darkWeight += hist[i];
    if (darkWeight === 0) continue;
    const brightWeight = values.length - darkWeight;
    if (brightWeight === 0) break;
    darkSum += i * hist[i];
    const dm = darkSum / darkWeight;
    const bm = (totalSum - darkSum) / brightWeight;
    const variance = darkWeight * brightWeight * (dm - bm) ** 2;
    if (variance > best) {
      best = variance;
      threshold = i;
      darkMean = dm;
      brightMean = bm;
    }
  }
  return { threshold, darkMean, brightMean };
}
