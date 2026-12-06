import type { Board } from "../solver/boardState";

export const WALL_THICKNESS = 1.4;

const SIZE = 16;

function hasBit(mask: number | undefined, index: number): boolean {
  if (mask === undefined || index < 0 || index >= SIZE) return false;
  return (mask & (1 << index)) !== 0;
}

export function wallExtent(
  start: number,
  end: number,
  growStart: boolean,
  growEnd: boolean,
): { start: number; end: number } {
  const half = WALL_THICKNESS / 2;
  return { start: growStart ? start - half : start, end: growEnd ? end + half : end };
}

export function horizontalJoints(board: Board, x: number, row: number): { start: boolean; end: boolean } {
  const meets = (col: number): boolean => hasBit(board.vWalls[col], row - 1) || hasBit(board.vWalls[col], row);
  return { start: meets(x), end: meets(x + 1) };
}

export function verticalJoints(board: Board, col: number, y: number): { start: boolean; end: boolean } {
  const meets = (row: number): boolean => hasBit(board.hWalls[row], col - 1) || hasBit(board.hWalls[row], col);
  return { start: meets(y), end: meets(y + 1) };
}

export function keepsCentreAccent(edge: { horizontal: boolean; x: number; y: number }): boolean {
  const { horizontal, x, y } = edge;
  if (horizontal) return (y === 7 && x === 7) || (y === 9 && x === 8);
  return (x === 7 && y === 8) || (x === 9 && y === 7);
}
