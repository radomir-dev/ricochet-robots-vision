import { describe, expect, it } from "vitest";
import { arc, cellCentre } from "./attention";

describe("arc", () => {
  it("runs from the centre of the start cell to the centre of the end cell", () => {
    const { points } = arc({ x: 2, y: 3 }, { x: 9, y: 3 });
    expect(points[0]).toEqual(cellCentre({ x: 2, y: 3 }));
    expect(points.at(-1)).toEqual(cellCentre({ x: 9, y: 3 }));
  });

  it("starts in the middle of the board when there is no previous robot", () => {
    const { points } = arc(null, { x: 0, y: 0 });
    expect(points[0]).toEqual({ x: 8, y: 8 });
  });

  it("bends away from the straight line but stays on the board", () => {
    const { points } = arc({ x: 1, y: 8 }, { x: 14, y: 8 });
    const middle = points[Math.floor(points.length / 2)];
    expect(middle.y).toBeLessThan(8.5);
    expect(points.every((point) => point.x >= 0 && point.x <= 16 && point.y >= 0 && point.y <= 16)).toBe(true);
  });

  it("is longer than the straight line between the cells", () => {
    const { length } = arc({ x: 0, y: 0 }, { x: 4, y: 0 });
    expect(length).toBeGreaterThan(4);
    expect(length).toBeLessThan(6);
  });
});
