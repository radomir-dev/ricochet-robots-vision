import { SIZE } from "../solver/boardState";
import { rgbToHsv } from "./colorSpace";

export interface TokenPatch {
  size: number;
  radius: number;
  cx: number;
  cy: number;
  mass: number;
  h: Float32Array;
  s: Float32Array;
  v: Float32Array;
}

export function centerBlockOffset(image: ImageData): { x: number; y: number } {
  const box = findDarkCenter(image);
  const cell = image.width / SIZE;
  return {
    x: (box.x0 + box.span / 2) / cell - SIZE / 2,
    y: (box.y0 + box.span / 2) / cell - SIZE / 2,
  };
}

export function extractCenterToken(image: ImageData): TokenPatch {
  const wb = whiteBalance(image);
  const box = findDarkCenter(image);
  const center = findTokenCenter(wb, image.width, box);
  const radius = Math.max(8, Math.round((image.width / SIZE) * 0.34));
  return samplePatch(wb, image.width, image.height, center.x, center.y, radius);
}

export function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  values.sort((a, b) => a - b);
  return values[Math.min(values.length - 1, Math.floor(values.length * p))];
}

function whiteBalance(image: ImageData): Float32Array {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  for (let y = 0; y < image.height; y += 4) {
    for (let x = 0; x < image.width; x += 4) {
      const at = (y * image.width + x) * 4;
      rs.push(image.data[at]);
      gs.push(image.data[at + 1]);
      bs.push(image.data[at + 2]);
    }
  }
  const scaleR = 225 / Math.max(30, percentile(rs, 0.8));
  const scaleG = 225 / Math.max(30, percentile(gs, 0.8));
  const scaleB = 225 / Math.max(30, percentile(bs, 0.8));

  const out = new Float32Array(image.width * image.height * 3);
  for (let i = 0, j = 0; i < image.data.length; i += 4, j += 3) {
    out[j] = Math.min(255, image.data[i] * scaleR);
    out[j + 1] = Math.min(255, image.data[i + 1] * scaleG);
    out[j + 2] = Math.min(255, image.data[i + 2] * scaleB);
  }
  return out;
}

function findDarkCenter(image: ImageData): { x0: number; y0: number; span: number } {
  const size = image.width;
  const span = Math.round((size / SIZE) * 1.8);
  const stride = size + 1;
  const integral = new Float64Array(stride * stride);

  for (let y = 0; y < size; y++) {
    let rowSum = 0;
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4;
      rowSum += 0.299 * image.data[at] + 0.587 * image.data[at + 1] + 0.114 * image.data[at + 2];
      integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + rowSum;
    }
  }

  const lo = Math.round(size * 0.3);
  const hi = Math.round(size * 0.7) - span;
  let best = Infinity;
  let bestX = Math.round((size - span) / 2);
  let bestY = bestX;
  for (let y = lo; y <= hi; y++) {
    for (let x = lo; x <= hi; x++) {
      const sum =
        integral[(y + span) * stride + (x + span)] -
        integral[y * stride + (x + span)] -
        integral[(y + span) * stride + x] +
        integral[y * stride + x];
      if (sum < best) {
        best = sum;
        bestX = x;
        bestY = y;
      }
    }
  }
  return { x0: bestX, y0: bestY, span };
}

function findTokenCenter(
  wb: Float32Array,
  width: number,
  box: { x0: number; y0: number; span: number },
): { x: number; y: number } {
  const { x0, y0, span } = box;
  const feat = new Float32Array(span * span);
  for (let y = 0; y < span; y++) {
    for (let x = 0; x < span; x++) {
      const at = ((y0 + y) * width + (x0 + x)) * 3;
      const { s, v } = rgbToHsv(wb[at], wb[at + 1], wb[at + 2]);
      let score = 0;
      if (s > 0.24 && v > 0.18) score += s * 2;
      if (v > 0.65 && s < 0.28) score += 1.2;
      feat[y * span + x] = score;
    }
  }

  const r = Math.max(8, Math.round((width / SIZE) * 0.28));
  const pad = Math.round(span * 0.22);
  let best = -1;
  let cx = span >> 1;
  let cy = span >> 1;

  for (let y = pad; y < span - pad; y += 2) {
    for (let x = pad; x < span - pad; x += 2) {
      if (y - r < 0 || y + r >= span || x - r < 0 || x + r >= span) continue;
      let sum = 0;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy <= r * r) sum += feat[(y + dy) * span + (x + dx)];
        }
      }
      if (sum > best) {
        best = sum;
        cx = x;
        cy = y;
      }
    }
  }

  const refineR = Math.round((width / SIZE) * 0.3);
  for (let pass = 0; pass < 2; pass++) {
    let sx = 0,
      sy = 0,
      sw = 0;
    for (let dy = -refineR; dy <= refineR; dy++) {
      for (let dx = -refineR; dx <= refineR; dx++) {
        const px = cx + dx,
          py = cy + dy;
        if (px < 0 || py < 0 || px >= span || py >= span || dx * dx + dy * dy > refineR * refineR) continue;
        const w = feat[py * span + px];
        sx += dx * w;
        sy += dy * w;
        sw += w;
      }
    }
    if (sw > 1e-3) {
      cx = Math.round(cx + sx / sw);
      cy = Math.round(cy + sy / sw);
    }
  }
  return { x: x0 + cx, y: y0 + cy };
}

function samplePatch(
  wb: Float32Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
): TokenPatch {
  const size = radius * 2 + 1;
  const h = new Float32Array(size * size);
  const s = new Float32Array(size * size);
  const v = new Float32Array(size * size);
  const safeX = Math.min(width - radius - 1, Math.max(radius, cx));
  const safeY = Math.min(height - radius - 1, Math.max(radius, cy));

  let painted = 0;
  let counted = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const at = ((safeY + dy) * width + (safeX + dx)) * 3;
      const hsv = rgbToHsv(wb[at], wb[at + 1], wb[at + 2]);
      const idx = (dy + radius) * size + (dx + radius);
      h[idx] = hsv.h;
      s[idx] = hsv.s;
      v[idx] = hsv.v;
      if (dx * dx + dy * dy > (radius * 0.9) ** 2) continue;
      counted++;
      if ((hsv.s > 0.24 && hsv.v > 0.18) || (hsv.v > 0.65 && hsv.s < 0.28)) painted++;
    }
  }
  return { size, radius, cx: safeX, cy: safeY, mass: painted / Math.max(1, counted), h, s, v };
}
