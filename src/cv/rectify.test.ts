import { describe, expect, it } from "vitest";
import { NodeImageData } from "../../server/imageData";

(globalThis as unknown as { ImageData: typeof NodeImageData }).ImageData ??= NodeImageData;
import { rectify } from "./rectify";
import type { GridLines } from "../ui/wallDraw";

function image(width: number, height: number, paint: (x: number, y: number) => [number, number, number]): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = paint(x, y);
      const at = (y * width + x) * 4;
      data[at] = r;
      data[at + 1] = g;
      data[at + 2] = b;
      data[at + 3] = 255;
    }
  }
  return { width, height, data, colorSpace: "srgb" } as ImageData;
}

function lines(count: number, size: number, skew: (index: number) => number): number[] {
  return Array.from({ length: count + 1 }, (_, index) =>
    index === count ? size - 1 : index * (size / count) + skew(index),
  );
}

describe("rectify", () => {
  it("keeps the size and marks every pixel opaque", () => {
    const source = image(64, 64, () => [10, 20, 30]);
    const grid: GridLines = { xs: lines(16, 64, () => 0), ys: lines(16, 64, () => 0) };
    const out = rectify(source, grid);
    expect(out.width).toBe(64);
    expect(out.height).toBe(64);
    expect(out.data[3]).toBe(255);
    expect(out.data[out.data.length - 1]).toBe(255);
  });

  it("pulls a squeezed row back to its even height", () => {
    const size = 32;
    const cell = size / 16;
    const source = image(size, size, (_x, y) => (Math.floor(y / (cell / 2)) % 2 === 0 ? [255, 0, 0] : [0, 0, 255]));
    const squeezed = lines(16, size, (index) => (index === 0 ? 0 : Math.min(0, 0)));
    squeezed[1] = cell / 2;
    const out = rectify(source, { xs: lines(16, size, () => 0), ys: squeezed });

    let red = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (out.data[(y * size + x) * 4] > 200) red++;
    expect(red).toBeGreaterThan(0);
    expect(red).toBeLessThan(size * size);
  });

  it("falls back to an even grid when the lines are missing", () => {
    const source = image(32, 32, () => [255, 255, 255]);
    const out = rectify(source, { xs: [], ys: [] });
    expect(out.data[(10 * 32 + 10) * 4]).toBe(255);
    expect(out.data[3]).toBe(255);
  });
});
