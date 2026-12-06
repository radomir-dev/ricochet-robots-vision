export const SIZE = 16;

export const ROBOT_COLORS = ["red", "yellow", "green", "blue", "black"] as const;
export type RobotColor = (typeof ROBOT_COLORS)[number];

export const TARGET_COLORS = ["red", "yellow", "green", "blue"] as const;
export type TargetColor = (typeof TARGET_COLORS)[number];

export type Direction = 0 | 1 | 2 | 3;

export interface Cell {
  x: number;
  y: number;
}

export interface Target {
  color: TargetColor;
  cell: Cell;
}

export interface Board {
  /** bit x of hWalls[row]: wall above cell (x, row); 17 rows. */
  hWalls: Uint16Array;
  /** bit y of vWalls[col]: wall left of cell (col, y); 17 columns. */
  vWalls: Uint16Array;
  robots: Record<RobotColor, Cell | null>;
}

const STEPS: readonly Cell[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

export function isCellTaken(robots: Board["robots"], except: RobotColor | null, cell: Cell): boolean {
  return ROBOT_COLORS.some((colour) => {
    if (colour === except) return false;
    const position = robots[colour];
    return position !== null && position.x === cell.x && position.y === cell.y;
  });
}

export function createBoard(): Board {
  return {
    hWalls: new Uint16Array(SIZE + 1),
    vWalls: new Uint16Array(SIZE + 1),
    robots: { red: null, yellow: null, green: null, blue: null, black: null },
  };
}

export function hasWall(board: Board, cell: Cell, dir: Direction): boolean {
  switch (dir) {
    case 0:
      return (board.hWalls[cell.y] & (1 << cell.x)) !== 0;
    case 1:
      return (board.vWalls[cell.x + 1] & (1 << cell.y)) !== 0;
    case 2:
      return (board.hWalls[cell.y + 1] & (1 << cell.x)) !== 0;
    case 3:
      return (board.vWalls[cell.x] & (1 << cell.y)) !== 0;
  }
}

export function addWall(board: Board, cell: Cell, dir: Direction): void {
  switch (dir) {
    case 0:
      board.hWalls[cell.y] |= 1 << cell.x;
      return;
    case 1:
      board.vWalls[cell.x + 1] |= 1 << cell.y;
      return;
    case 2:
      board.hWalls[cell.y + 1] |= 1 << cell.x;
      return;
    case 3:
      board.vWalls[cell.x] |= 1 << cell.y;
      return;
  }
}

export function step(board: Board, cell: Cell, dir: Direction): Cell | null {
  if (hasWall(board, cell, dir)) return null;
  const next = { x: cell.x + STEPS[dir].x, y: cell.y + STEPS[dir].y };
  if (next.x < 0 || next.x >= SIZE || next.y < 0 || next.y >= SIZE) return null;
  return next;
}

export function indexOf(cell: Cell): number {
  return cell.y * SIZE + cell.x;
}

export function cellOf(index: number): Cell {
  return { x: index % SIZE, y: Math.floor(index / SIZE) };
}
