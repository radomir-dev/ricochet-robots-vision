import { describe, expect, it } from "vitest";
import { createBoard, isCellTaken } from "./boardState";

describe("isCellTaken", () => {
  it("reports a cell held by another robot", () => {
    const board = createBoard();
    board.robots.red = { x: 3, y: 4 };
    board.robots.green = { x: 5, y: 6 };

    expect(isCellTaken(board.robots, "green", { x: 3, y: 4 })).toBe(true);
    expect(isCellTaken(board.robots, "green", { x: 5, y: 6 })).toBe(false);
    expect(isCellTaken(board.robots, "green", { x: 1, y: 1 })).toBe(false);
  });

  it("ignores robots that are parked off the board", () => {
    const board = createBoard();
    board.robots.blue = null;

    expect(isCellTaken(board.robots, "red", { x: 0, y: 0 })).toBe(false);
  });
});
