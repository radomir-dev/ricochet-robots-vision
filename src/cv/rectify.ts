import type { GridLines } from "../ui/wallDraw";

/**
 * Resamples an image so that the detected grid becomes a regular one: column i
 * is stretched to the same width as every other column, row j to the same
 * height. Keeps the photo usable next to a synthetic board.
 */
export function rectify(image: ImageData, grid: GridLines): ImageData {
  const size = image.width;
  const out = new ImageData(size, size);
  const cell = size / 16;
  const columns = edges(grid.xs, image.width);
  const rows = edges(grid.ys, image.height);

  for (let y = 0; y < size; y++) {
    const row = Math.min(15, Math.floor(y / cell));
    const sourceY = rows[row] + ((y - row * cell) / cell) * (rows[row + 1] - rows[row]);
    for (let x = 0; x < size; x++) {
      const column = Math.min(15, Math.floor(x / cell));
      const sourceX = columns[column] + ((x - column * cell) / cell) * (columns[column + 1] - columns[column]);
      sampleInto(image, sourceX, sourceY, out, (y * size + x) * 4);
    }
  }
  return out;
}

function edges(lines: number[], limit: number): number[] {
  return Array.from({ length: 17 }, (_, index) => {
    const value = lines[index];
    if (typeof value === "number" && Number.isFinite(value)) return Math.min(Math.max(value, 0), limit - 1);
    return (index / 16) * limit;
  });
}

function sampleInto(image: ImageData, x: number, y: number, out: ImageData, at: number): void {
  const x0 = Math.min(image.width - 1, Math.max(0, Math.floor(x)));
  const y0 = Math.min(image.height - 1, Math.max(0, Math.floor(y)));
  const x1 = Math.min(image.width - 1, x0 + 1);
  const y1 = Math.min(image.height - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;

  for (let channel = 0; channel < 4; channel++) {
    const a = image.data[(y0 * image.width + x0) * 4 + channel];
    const b = image.data[(y0 * image.width + x1) * 4 + channel];
    const c = image.data[(y1 * image.width + x0) * 4 + channel];
    const d = image.data[(y1 * image.width + x1) * 4 + channel];
    out.data[at + channel] = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
  }
  out.data[at + 3] = 255;
}
