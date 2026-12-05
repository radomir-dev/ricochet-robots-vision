import { describe, expect, it } from "vitest";
import { detectBoardCorners } from "./corners";

function makeSyntheticPhoto(
  width: number,
  height: number,
  bg: number,
  rect: { x0: number; y0: number; x1: number; y1: number },
): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = bg;
    data[i + 1] = bg;
    data[i + 2] = bg;
    data[i + 3] = 255;
  }

  const bw = rect.x1 - rect.x0;
  const bh = rect.y1 - rect.y0;
  for (let y = rect.y0; y <= rect.y1; y++) {
    for (let x = rect.x0; x <= rect.x1; x++) {
      const rx = ((x - rect.x0) * 16) / bw;
      const ry = ((y - rect.y0) * 16) / bh;
      const onBorder = x - rect.x0 < 3 || rect.x1 - x < 3 || y - rect.y0 < 3 || rect.y1 - y < 3;
      const onGrid = Math.abs(rx - Math.round(rx)) < 0.1 || Math.abs(ry - Math.round(ry)) < 0.1;
      const shade = onBorder ? 28 : onGrid ? 85 : 220;
      const at = (y * width + x) * 4;
      data[at] = shade;
      data[at + 1] = shade;
      data[at + 2] = shade;
    }
  }
  return { width, height, data, colorSpace: "srgb" } as ImageData;
}

describe("detectBoardCorners", () => {
  it("finds a grid board on a dark table", () => {
    const rect = { x0: 36, y0: 54, x1: 204, y1: 222 };
    const image = makeSyntheticPhoto(240, 320, 42, rect);
    const corners = detectBoardCorners(image);

    expect(corners).not.toBeNull();
    expect(corners![0].x).toBeCloseTo(rect.x0, -1);
    expect(corners![0].y).toBeCloseTo(rect.y0, -1);
    expect(corners![2].x).toBeCloseTo(rect.x1, -1);
    expect(corners![2].y).toBeCloseTo(rect.y1, -1);
  });

  it("finds a grid board on a bright white table", () => {
    const rect = { x0: 32, y0: 60, x1: 208, y1: 236 };
    const image = makeSyntheticPhoto(240, 320, 242, rect);
    const corners = detectBoardCorners(image);

    expect(corners).not.toBeNull();
    expect(corners![0].x).toBeCloseTo(rect.x0, -1);
    expect(corners![0].y).toBeCloseTo(rect.y0, -1);
    expect(corners![2].x).toBeCloseTo(rect.x1, -1);
    expect(corners![2].y).toBeCloseTo(rect.y1, -1);
  });

  it("returns null on a flat image without a board", () => {
    const data = new Uint8ClampedArray(200 * 200 * 4).fill(180);
    const image = { width: 200, height: 200, data, colorSpace: "srgb" } as ImageData;
    expect(detectBoardCorners(image)).toBeNull();
  });
});
