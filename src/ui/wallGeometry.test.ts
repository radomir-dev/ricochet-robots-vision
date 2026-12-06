import { describe, expect, it } from "vitest";
import type { Board } from "../solver/boardState";
import { horizontalJoints, verticalJoints, WALL_THICKNESS, wallExtent } from "./wallGeometry";

function board(hWalls: Record<number, number[]>, vWalls: Record<number, number[]>): Board {
  return {
    hWalls: Array.from({ length: 17 }, (_, row) => (hWalls[row] ?? []).reduce((mask, x) => mask | (1 << x), 0)),
    vWalls: Array.from({ length: 17 }, (_, col) => (vWalls[col] ?? []).reduce((mask, y) => mask | (1 << y), 0)),
    robots: { red: null, green: null, yellow: null, blue: null, black: null },
  } as unknown as Board;
}

describe("wallExtent", () => {
  it("extends a joined end by half a wall thickness", () => {
    expect(wallExtent(10, 20, true, true)).toEqual({ start: 10 - WALL_THICKNESS / 2, end: 20 + WALL_THICKNESS / 2 });
  });

  it("leaves a dead end flush", () => {
    expect(wallExtent(10, 20, false, false)).toEqual({ start: 10, end: 20 });
  });

  it("extends only the end that meets another wall", () => {
    expect(wallExtent(10, 20, false, true)).toEqual({ start: 10, end: 20 + WALL_THICKNESS / 2 });
  });
});

describe("horizontalJoints", () => {
  it("grows towards a vertical wall above the row", () => {
    const joints = horizontalJoints(board({}, { 3: [2] }), 3, 3);
    expect(joints.start).toBe(true);
  });

  it("grows towards a vertical wall below the row", () => {
    const joints = horizontalJoints(board({}, { 3: [3] }), 3, 3);
    expect(joints.start).toBe(true);
  });

  it("stays flush with no perpendicular wall", () => {
    expect(horizontalJoints(board({}, { 9: [3] }), 3, 3)).toEqual({ start: false, end: false });
  });

  it("checks the far end of the segment", () => {
    expect(horizontalJoints(board({}, { 4: [5] }), 3, 5).end).toBe(true);
  });
});

describe("verticalJoints", () => {
  it("grows towards a horizontal wall left of the column", () => {
    expect(verticalJoints(board({ 4: [2] }, {}), 3, 4).start).toBe(true);
  });

  it("grows towards a horizontal wall right of the column", () => {
    expect(verticalJoints(board({ 4: [3] }, {}), 3, 4).start).toBe(true);
  });

  it("stays flush on an open column", () => {
    expect(verticalJoints(board({ 7: [2] }, {}), 3, 4)).toEqual({ start: false, end: false });
  });

  it("checks the bottom end of the segment", () => {
    expect(verticalJoints(board({ 9: [2] }, {}), 3, 8).end).toBe(true);
  });
});
