import {
  ROBOT_COLORS,
  SIZE,
  cellOf,
  indexOf,
  step,
  type Board,
  type Cell,
  type Direction,
  type RobotColor,
  type Target,
} from "./boardState";

export interface Move {
  color: RobotColor;
  from: Cell;
  to: Cell;
}

export interface SolveResult {
  moves: Move[] | null;
  states: number;
}

export interface SolveRequest {
  id: number;
  board: Board;
  target: Target;
}

export interface SolveResponse extends SolveResult {
  id: number;
}

const MAX_STATES = 500_000;
const STRIDE = 256;

export function solve(board: Board, target: Target, maxStates = MAX_STATES): SolveResult {
  const order = ROBOT_COLORS.filter((color) => board.robots[color] !== null);
  const goalRobot = order.indexOf(target.color);
  if (goalRobot < 0) return { moves: null, states: 0 };

  const start = order.map((color) => indexOf(board.robots[color] as Cell));
  const goalIndex = indexOf(target.cell);
  if (start[goalRobot] === goalIndex) return { moves: [], states: 1 };

  const keys = [encode(start)];
  const parents = [-1];
  const movedRobot = [-1];
  const movedFrom = [-1];
  const movedTo = [-1];
  const seen = new Set<number>(keys);
  const occupied = new Uint8Array(SIZE * SIZE);

  for (let head = 0; head < keys.length && seen.size <= maxStates; head++) {
    const cells = decode(keys[head], order.length);
    occupied.fill(0);
    for (const index of cells) occupied[index] = 1;

    for (let robot = 0; robot < cells.length; robot++) {
      for (let dir = 0 as Direction; dir < 4; dir++) {
        const to = slide(board, cells[robot], dir, occupied);
        if (to === cells[robot]) continue;

        const next = cells.slice();
        next[robot] = to;
        const key = encode(next);
        if (seen.has(key)) continue;

        seen.add(key);
        keys.push(key);
        parents.push(head);
        movedRobot.push(robot);
        movedFrom.push(cells[robot]);
        movedTo.push(to);

        if (robot === goalRobot && to === goalIndex) {
          return { moves: buildPath(order, parents, movedRobot, movedFrom, movedTo, keys.length - 1), states: seen.size };
        }
      }
    }
  }
  return { moves: null, states: seen.size };
}

function slide(board: Board, from: number, dir: Direction, occupied: Uint8Array): number {
  let current = cellOf(from);
  while (true) {
    const next = step(board, current, dir);
    if (!next || occupied[indexOf(next)]) return indexOf(current);
    current = next;
  }
}

function buildPath(
  order: RobotColor[],
  parents: number[],
  movedRobot: number[],
  movedFrom: number[],
  movedTo: number[],
  last: number,
): Move[] {
  const moves: Move[] = [];
  for (let node = last; node > 0; node = parents[node]) {
    moves.push({
      color: order[movedRobot[node]],
      from: cellOf(movedFrom[node]),
      to: cellOf(movedTo[node]),
    });
  }
  return moves.reverse();
}

function encode(positions: number[]): number {
  let key = 0;
  for (let i = positions.length - 1; i >= 0; i--) key = key * STRIDE + positions[i];
  return key;
}

function decode(key: number, count: number): number[] {
  const positions: number[] = [];
  let rest = key;
  for (let i = 0; i < count; i++) {
    positions.push(rest % STRIDE);
    rest = Math.floor(rest / STRIDE);
  }
  return positions;
}
