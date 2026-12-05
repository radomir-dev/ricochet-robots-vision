import { describe, expect, it } from "vitest";
import { createBoard, hasWall, type Board } from "../solver/boardState";
import { applyQuarter, QUARTERS, type QuadrantSlot } from "./quarters";
import { boardTargets, solverLink } from "./shareLink";

function decodeLink(link: string): { h: number[]; v: number[]; robots: number[]; target: number[]; mirrors: number } {
  const encoded = link.slice(link.indexOf("#s=") + 3);
  const binary = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Array.from(binary, (char) => char.charCodeAt(0));

  let at = 2;
  const h: number[] = [];
  const v: number[] = [];
  for (let i = 0; i < 16; i++) h.push(bytes[at++] | (bytes[at++] << 8));
  for (let i = 0; i < 16; i++) v.push(bytes[at++] | (bytes[at++] << 8));
  const mirrors = bytes[at++];
  at += mirrors * 2;
  at += 1;
  const robots = bytes.slice(at, at + 5);
  at += 5;
  return { h, v, robots, target: bytes.slice(at, at + 2), mirrors };
}

describe("solverLink", () => {
  it("round-trips walls and robots into the reference compact format", () => {
    const board = createBoard();
    const ids: Array<[string, QuadrantSlot]> = [["red-0", 0], ["green-1", 1], ["yellow-2", 2], ["blue-3", 3]];
    for (const [id, slot] of ids) applyQuarter(board, QUARTERS.find((q) => q.id === id)!, slot);

    board.robots.black = { x: 0, y: 15 };
    board.robots.red = { x: 3, y: 4 };
    board.robots.green = { x: 12, y: 7 };
    board.robots.yellow = { x: 9, y: 2 };
    board.robots.blue = { x: 15, y: 15 };

    const quarters = [QUARTERS.find((q) => q.id === "red-0")!, QUARTERS.find((q) => q.id === "green-1")!, QUARTERS.find((q) => q.id === "yellow-2")!, QUARTERS.find((q) => q.id === "blue-3")!];
    const link = solverLink(board, quarters);

    expect(link).not.toBeNull();
    const decoded = decodeLink(link!);

    expect(decoded.robots).toEqual([15, 0x34, 0xc7, 0x92, 0xff]);
    expect(decoded.mirrors).toBe(2);
    const fallback = boardTargets(quarters)[0];
    expect(decoded.target).toEqual([(fallback.cell.x << 4) | fallback.cell.y, 255]);

    expect(decoded.h.every((word) => (word & 1) !== 0)).toBe(true);
    expect(decoded.v.every((word) => (word & 1) !== 0)).toBe(true);

    for (const [cell, dir] of [
      [{ x: 3, y: 2 }, 0],
      [{ x: 10, y: 5 }, 2],
      [{ x: 6, y: 9 }, 1],
      [{ x: 1, y: 12 }, 3],
    ] as Array<[{ x: number; y: number }, 0 | 1 | 2 | 3]>) {
      const expected = hasWall(board, cell, dir);
      const actual = dir === 0 || dir === 2
        ? Boolean((decoded.h[cell.x] >> (dir === 0 ? cell.y : cell.y + 1)) & 1)
        : Boolean((decoded.v[cell.y] >> (dir === 3 ? cell.x : cell.x + 1)) & 1);
      expect(actual).toBe(expected);
    }
  });

  it("writes a chosen target and its robot colour", () => {
    const board = createBoard();
    const quarters = [QUARTERS[0], QUARTERS[4], QUARTERS[8], QUARTERS[12]];
    for (const [index, quarter] of quarters.entries()) applyQuarter(board, quarter, index as QuadrantSlot);
    board.robots.black = { x: 0, y: 0 };
    board.robots.red = { x: 1, y: 1 };
    board.robots.green = { x: 2, y: 2 };
    board.robots.yellow = { x: 3, y: 3 };
    board.robots.blue = { x: 4, y: 4 };

    const link = solverLink(board, quarters, { cell: { x: 5, y: 6 }, colour: "green", label: "green hex" });
    const decoded = decodeLink(link!);
    expect(decoded.target).toEqual([0x56, 2]);
  });

  it("offers four targets per quarter plus the vortex", () => {
    const quarters = [QUARTERS[0], QUARTERS[4], QUARTERS[8], QUARTERS[12]];
    const targets = boardTargets(quarters);
    expect(targets).toHaveLength(17);
    expect(targets[0].label).toBe("vortex");
    expect(targets[0].cell).not.toEqual({ x: 7, y: 7 });
    expect(new Set(targets.slice(1).map((target) => `${target.cell.x},${target.cell.y}`)).size).toBeGreaterThan(8);
  });

  it("refuses to build a link when a robot is missing", () => {
    const board: Board = createBoard();
    expect(solverLink(board, [])).toBeNull();
  });
});
