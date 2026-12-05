import { SIZE, step, type Board, type Cell, type Direction, type RobotColor } from "../solver/boardState";
import { rotateCell, type QuadrantSlot, type Quarter } from "./quarters";

export interface BoardMirror {
  cell: Cell;
  left: boolean;
  colour: RobotColor;
}

export function boardMirrors(quarters: readonly Quarter[]): Map<string, BoardMirror> {
  const mirrors = new Map<string, BoardMirror>();
  quarters.forEach((quarter, slot) => {
    for (const mirror of quarter.mirrors) {
      const cell = rotateCell(mirror.x, mirror.y, slot as QuadrantSlot);
      const left = (slot & 1) === 1 ? !mirror.left : mirror.left;
      mirrors.set(`${cell.x},${cell.y}`, { cell, left, colour: mirror.color });
    }
  });
  return mirrors;
}

/** A mirror turns a robot of another colour, exactly like the reference solver. */
function bounce(direction: Direction, left: boolean): Direction {
  switch (direction) {
    case 0:
      return left ? 3 : 1;
    case 1:
      return left ? 2 : 0;
    case 2:
      return left ? 1 : 3;
    case 3:
      return left ? 0 : 2;
  }
}

/**
 * The cells a robot crosses in one move, mirrors included. A fallback to the
 * straight line is used when the simulation and the reported end disagree.
 */
export function slidePath(
  board: Board,
  mirrors: Map<string, BoardMirror>,
  robot: RobotColor,
  from: Cell,
  direction: Direction,
  occupied: Set<string>,
): Cell[] {
  const path: Cell[] = [from];
  let cell = from;
  let heading = direction;

  for (let guard = 0; guard < SIZE * SIZE; guard++) {
    const next = step(board, cell, heading);
    if (!next || occupied.has(`${next.x},${next.y}`)) break;
    cell = next;
    path.push(cell);
    const mirror = mirrors.get(`${cell.x},${cell.y}`);
    if (mirror && mirror.colour !== robot) heading = bounce(heading, mirror.left);
  }
  return path;
}
