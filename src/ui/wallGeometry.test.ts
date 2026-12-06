import { describe, expect, it } from "vitest";
import type { Board } from "../solver/boardState";
import { horizontalJoints, keepsCentreAccent, verticalJoints, WALL_THICKNESS, wallExtent } from "./wallGeometry";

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

describe("keepsCentreAccent", () => {
  const corners = [
    { name: "top-left", horizontal: { x: 7, y: 7 }, vertical: { x: 7, y: 7 } },
    { name: "top-right", horizontal: { x: 8, y: 7 }, vertical: { x: 9, y: 7 } },
    { name: "bottom-right", horizontal: { x: 8, y: 9 }, vertical: { x: 9, y: 8 } },
    { name: "bottom-left", horizontal: { x: 7, y: 9 }, vertical: { x: 7, y: 8 } },
  ];

  it("keeps exactly one ornament per corner", () => {
    for (const corner of corners) {
      const kept = [
        keepsCentreAccent({ horizontal: true, ...corner.horizontal }),
        keepsCentreAccent({ horizontal: false, ...corner.vertical }),
      ].filter(Boolean);
      expect(kept, corner.name).toHaveLength(1);
    }
  });

  it("keeps the segment that continues clockwise out of the corner", () => {
    expect(keepsCentreAccent({ horizontal: true, x: 7, y: 7 })).toBe(true);
    expect(keepsCentreAccent({ horizontal: false, x: 7, y: 7 })).toBe(false);

    expect(keepsCentreAccent({ horizontal: false, x: 9, y: 7 })).toBe(true);
    expect(keepsCentreAccent({ horizontal: true, x: 8, y: 7 })).toBe(false);

    expect(keepsCentreAccent({ horizontal: true, x: 8, y: 9 })).toBe(true);
    expect(keepsCentreAccent({ horizontal: false, x: 9, y: 8 })).toBe(false);

    expect(keepsCentreAccent({ horizontal: false, x: 7, y: 8 })).toBe(true);
    expect(keepsCentreAccent({ horizontal: true, x: 7, y: 9 })).toBe(false);
  });
});
