import { describe, expect, it } from "vitest";
import { findRobots } from "./robotDetect";

const SIZE = 16;

/** A pale board with an optional dark patch painted into one cell. */
function board(shade: number, patch?: { x: number; y: number; value: number }): ImageData {
  const pixels = SIZE * 24;
  const data = new Uint8ClampedArray(pixels * pixels * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = shade;
    data[i + 1] = shade;
    data[i + 2] = shade;
    data[i + 3] = 255;
  }
  if (patch) {
    const cell = pixels / SIZE;
    const x0 = Math.round(patch.x * cell + cell * 0.25);
    const x1 = Math.round((patch.x + 1) * cell - cell * 0.25);
    const y0 = Math.round(patch.y * cell + cell * 0.25);
    const y1 = Math.round((patch.y + 1) * cell - cell * 0.25);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const at = (y * pixels + x) * 4;
        data[at] = patch.value;
        data[at + 1] = patch.value;
        data[at + 2] = patch.value;
      }
    }
  }
  return { width: pixels, height: pixels, data, colorSpace: "srgb" } as ImageData;
}

describe("findRobots black fallback", () => {
  it("takes a dark cell as the black robot", () => {
    const robots = findRobots(board(225, { x: 4, y: 9, value: 18 }));
    expect(robots.black).toEqual({ x: 4, y: 9 });
  });

  it("still finds a piece that never gets fully dark", () => {
    const robots = findRobots(board(225, { x: 7, y: 0, value: 62 }));
    expect(robots.black).toEqual({ x: 7, y: 0 });
  });

  it("leaves black empty when nothing stands out", () => {
    const robots = findRobots(board(225, { x: 2, y: 2, value: 190 }));
    expect(robots.black).toBeNull();
  });
});
