import { describe, expect, it } from "vitest";
import { solveHomography, type Point } from "./homography";

function project(h: number[], point: Point): Point {
  const w = h[6] * point.x + h[7] * point.y + h[8];
  return {
    x: (h[0] * point.x + h[1] * point.y + h[2]) / w,
    y: (h[3] * point.x + h[4] * point.y + h[5]) / w,
  };
}

describe("solveHomography", () => {
  it("maps each source corner onto its destination corner", () => {
    const from = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    const to = [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
      { x: 200, y: 200 },
      { x: 100, y: 200 },
    ];

    const h = solveHomography(from, to);
    from.forEach((corner, index) => {
      const mapped = project(h, corner);
      expect(mapped.x).toBeCloseTo(to[index].x, 6);
      expect(mapped.y).toBeCloseTo(to[index].y, 6);
    });
  });

  it("rejects corners that collapse into a line", () => {
    const line = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
      { x: 30, y: 0 },
    ];
    expect(() => solveHomography(line, line)).toThrow();
  });
});
