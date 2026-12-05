export interface Point {
  x: number;
  y: number;
}

/**
 * Homography taking `from` to `to` (4 point pairs), row-major 3x3.
 */
export function solveHomography(from: Point[], to: Point[]): number[] {
  const rows: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i];
    const { x: u, y: v } = to[i];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    rows.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  return [...gauss(rows), 1];
}

function gauss(rows: number[][]): number[] {
  const n = rows.length;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(rows[row][col]) > Math.abs(rows[pivot][col])) pivot = row;
    }
    [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
    const lead = rows[col][col];
    if (Math.abs(lead) < 1e-10) throw new Error("degenerate corners");

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = rows[row][col] / lead;
      if (factor === 0) continue;
      for (let k = col; k <= n; k++) rows[row][k] -= factor * rows[col][k];
    }
  }
  return rows.map((row, i) => row[n] / row[i]);
}

export function warp(source: ImageData, corners: Point[], size: number): ImageData {
  const square = [
    { x: 0, y: 0 },
    { x: size, y: 0 },
    { x: size, y: size },
    { x: 0, y: size },
  ];
  const h = solveHomography(square, corners);
  const out = new ImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const w = h[6] * x + h[7] * y + h[8];
      const sx = (h[0] * x + h[1] * y + h[2]) / w;
      const sy = (h[3] * x + h[4] * y + h[5]) / w;
      sampleBilinear(source, sx, sy, out.data, (y * size + x) * 4);
    }
  }
  return out;
}

function sampleBilinear(source: ImageData, x: number, y: number, out: Uint8ClampedArray, at: number): void {
  const px = Math.min(Math.max(x, 0), source.width - 1);
  const py = Math.min(Math.max(y, 0), source.height - 1);
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const x1 = Math.min(x0 + 1, source.width - 1);
  const y1 = Math.min(y0 + 1, source.height - 1);
  const fx = px - x0;
  const fy = py - y0;
  const stride = source.width * 4;

  for (let channel = 0; channel < 3; channel++) {
    const top =
      source.data[y0 * stride + x0 * 4 + channel] * (1 - fx) + source.data[y0 * stride + x1 * 4 + channel] * fx;
    const bottom =
      source.data[y1 * stride + x0 * 4 + channel] * (1 - fx) + source.data[y1 * stride + x1 * 4 + channel] * fx;
    out[at + channel] = top * (1 - fy) + bottom * fy;
  }
  out[at + 3] = 255;
}
