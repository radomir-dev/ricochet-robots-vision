import { describe, expect, it } from "vitest";
import { QUARTERS } from "./quarters";
import { QUARTER_TARGETS } from "./quarterTargets";

const COLOURS = ["red", "yellow", "green", "blue"];
const SHAPES = ["circle", "triangle", "hex", "square"];

describe("quarter targets", () => {
  it("covers every quarter once", () => {
    expect(Object.keys(QUARTER_TARGETS).sort()).toEqual(QUARTERS.map((quarter) => quarter.id).sort());
  });

  it("gives each quarter all four colours and all four shapes", () => {
    for (const [id, entry] of Object.entries(QUARTER_TARGETS)) {
      const colours = entry.targets.map((target) => target.colour).sort();
      const shapes = entry.targets.map((target) => target.shape).sort();
      expect(colours, `${id} colours`).toEqual([...COLOURS].sort());
      expect(shapes, `${id} shapes`).toEqual([...SHAPES].sort());
    }
  });

  it("keeps every symbol on its own cell inside the quarter", () => {
    for (const [id, entry] of Object.entries(QUARTER_TARGETS)) {
      const cells = entry.targets.map((target) => `${target.x},${target.y}`);
      if (entry.vortex) cells.push(`${entry.vortex.x},${entry.vortex.y}`);
      expect(new Set(cells).size, `${id} has two symbols on one cell`).toBe(cells.length);
      for (const cell of cells) {
        const [x, y] = cell.split(",").map(Number);
        expect(x, `${id} x`).toBeGreaterThanOrEqual(0);
        expect(x, `${id} x`).toBeLessThan(8);
        expect(y, `${id} y`).toBeGreaterThanOrEqual(0);
        expect(y, `${id} y`).toBeLessThan(8);
      }
    }
  });

  it("puts the vortex on the yellow quarters only", () => {
    for (const [id, entry] of Object.entries(QUARTER_TARGETS))
      expect(Boolean(entry.vortex), `${id} vortex`).toBe(id.startsWith("yellow-"));
  });
});
