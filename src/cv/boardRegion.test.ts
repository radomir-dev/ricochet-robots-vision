import { describe, expect, it } from "vitest";
import { regionMedian } from "./boardRegion";

describe("regionMedian", () => {
  it("returns the middle brightness of an unsorted window", () => {
    const row = [200, 10, 120, 30, 250, 40, 90, 60, 180];
    const gray = new Float32Array(row);
    expect(regionMedian(gray, row.length, 0, row.length, 0, 1)).toBe(90);
  });

  it("ignores everything outside the window", () => {
    const gray = new Float32Array([0, 10, 20, 30, 200, 40]);
    expect(regionMedian(gray, 3, 1, 3, 0, 2)).toBe(40);
  });
});
