import { describe, expect, it } from "vitest";
import { addWall, createBoard, type Board } from "./boardState";
import { solve } from "./solver";

function boardWithRobots(): Board {
  const board = createBoard();
  board.robots.yellow = { x: 0, y: 15 };
  board.robots.green = { x: 15, y: 15 };
  board.robots.blue = { x: 15, y: 0 };
  return board;
}

describe("solve", () => {
  it("slides a robot until a wall stops it", () => {
    const board = boardWithRobots();
    board.robots.red = { x: 0, y: 0 };
    addWall(board, { x: 5, y: 0 }, 1);

    const result = solve(board, { color: "red", cell: { x: 5, y: 0 } });

    expect(result.moves).toHaveLength(1);
    expect(result.moves?.[0]).toMatchObject({ color: "red", to: { x: 5, y: 0 } });
  });

  it("moves a blocking robot out of the way first", () => {
    const board = boardWithRobots();
    board.robots.red = { x: 0, y: 0 };
    board.robots.blue = { x: 5, y: 0 };
    addWall(board, { x: 10, y: 0 }, 1);

    const result = solve(board, { color: "red", cell: { x: 10, y: 0 } });

    expect(result.moves).toHaveLength(2);
    expect(result.moves?.[0].color).toBe("blue");
    expect(result.moves?.[1]).toMatchObject({ color: "red", to: { x: 10, y: 0 } });
  });

  it("returns no moves when the robot already stands on the target", () => {
    const board = boardWithRobots();
    board.robots.red = { x: 3, y: 3 };

    expect(solve(board, { color: "red", cell: { x: 3, y: 3 } }).moves).toEqual([]);
  });

  it("gives up when the target robot cannot move", () => {
    const board = boardWithRobots();
    board.robots.red = { x: 3, y: 3 };
    addWall(board, { x: 3, y: 3 }, 0);
    addWall(board, { x: 3, y: 3 }, 1);
    addWall(board, { x: 3, y: 3 }, 2);
    addWall(board, { x: 3, y: 3 }, 3);

    expect(solve(board, { color: "red", cell: { x: 4, y: 3 } }, 20_000).moves).toBeNull();
  });
});
