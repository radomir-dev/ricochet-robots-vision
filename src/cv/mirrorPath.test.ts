import { describe, expect, it } from "vitest";
import { addWall, createBoard } from "../solver/boardState";
import { boardMirrors, slidePath, type BoardMirror } from "./mirrorPath";
import { QUARTERS } from "./quarters";

function emptyMirrors(list: BoardMirror[] = []): Map<string, BoardMirror> {
  return new Map(list.map((mirror) => [`${mirror.cell.x},${mirror.cell.y}`, mirror]));
}

describe("slidePath", () => {
  it("stops at the wall in front of the robot", () => {
    const board = createBoard();
    addWall(board, { x: 4, y: 0 }, 1);
    const path = slidePath(board, emptyMirrors(), "red", { x: 0, y: 0 }, 1, new Set());
    expect(path.map((cell) => cell.x)).toEqual([0, 1, 2, 3, 4]);
  });

  it("stops before another robot", () => {
    const board = createBoard();
    const path = slidePath(board, emptyMirrors(), "red", { x: 0, y: 0 }, 1, new Set(["3,0"]));
    expect(path[path.length - 1]).toEqual({ x: 2, y: 0 });
  });

  it("bounces off a mirror of another colour and keeps sliding", () => {
    const board = createBoard();
    const mirrors = emptyMirrors([{ cell: { x: 2, y: 0 }, left: true, colour: "blue" }]);
    const path = slidePath(board, mirrors, "red", { x: 0, y: 0 }, 1, new Set());
    expect(path[0]).toEqual({ x: 0, y: 0 });
    expect(path).toContainEqual({ x: 2, y: 0 });
    expect(path[path.length - 1]).toEqual({ x: 2, y: 15 });
  });

  it("ignores a mirror of its own colour", () => {
    const board = createBoard();
    const mirrors = emptyMirrors([{ cell: { x: 2, y: 0 }, left: false, colour: "red" }]);
    const path = slidePath(board, mirrors, "red", { x: 0, y: 0 }, 1, new Set());
    expect(path[path.length - 1]).toEqual({ x: 15, y: 0 });
  });
});

describe("boardMirrors", () => {
  it("returns nothing for the quarters without mirrors", () => {
    const plain = QUARTERS.filter((quarter) => quarter.mirrors.length === 0);
    expect(boardMirrors(plain).size).toBe(0);
  });

  it("rotates a mirror with its slot and flips the lean on odd slots", () => {
    const quarter = QUARTERS.find((candidate) => candidate.mirrors.length > 0);
    expect(quarter).toBeTruthy();
    const mirror = quarter!.mirrors[0];

    const topLeft = boardMirrors([quarter!, QUARTERS[1], QUARTERS[2], QUARTERS[3]]);
    const bottomLeft = boardMirrors([QUARTERS[1], QUARTERS[2], QUARTERS[3], quarter!]);
    const placed = [...topLeft.values()][0];
    const rotated = [...bottomLeft.values()][0];

    expect(placed.cell).toEqual({ x: mirror.x, y: mirror.y });
    expect(placed.left).toBe(mirror.left);
    expect(rotated.cell).toEqual({ x: mirror.y, y: 15 - mirror.x });
    expect(rotated.left).toBe(!mirror.left);
  });
});

describe("bounce directions", () => {
  const cases: Array<{
    name: string;
    from: { x: number; y: number };
    dir: 0 | 1 | 2 | 3;
    left: boolean;
    expect: { x: number; y: number };
  }> = [
    { name: "north off a left mirror", from: { x: 8, y: 11 }, dir: 0, left: true, expect: { x: 0, y: 8 } },
    { name: "north off a right mirror", from: { x: 8, y: 11 }, dir: 0, left: false, expect: { x: 15, y: 8 } },
    { name: "south off a left mirror", from: { x: 8, y: 4 }, dir: 2, left: true, expect: { x: 15, y: 8 } },
    { name: "south off a right mirror", from: { x: 8, y: 4 }, dir: 2, left: false, expect: { x: 0, y: 8 } },
    { name: "east off a left mirror", from: { x: 4, y: 8 }, dir: 1, left: true, expect: { x: 8, y: 15 } },
    { name: "east off a right mirror", from: { x: 4, y: 8 }, dir: 1, left: false, expect: { x: 8, y: 0 } },
    { name: "west off a left mirror", from: { x: 11, y: 8 }, dir: 3, left: true, expect: { x: 8, y: 0 } },
    { name: "west off a right mirror", from: { x: 11, y: 8 }, dir: 3, left: false, expect: { x: 8, y: 15 } },
  ];

  for (const testCase of cases) {
    it(testCase.name, () => {
      const board = createBoard();
      const mirror = emptyMirrors([{ cell: { x: 8, y: 8 }, left: testCase.left, colour: "green" }]);
      const path = slidePath(board, mirror, "red", testCase.from, testCase.dir, new Set());
      expect(path).toContainEqual({ x: 8, y: 8 });
      expect(path[path.length - 1]).toEqual(testCase.expect);
    });
  }
});
