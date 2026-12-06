import "./imageData";
import { initReference, solveWithReference } from "../src/solver/reference";
import { boardTargets, solverLink, type BoardTarget } from "../src/cv/shareLink";
import type { Board } from "../src/solver/boardState";
import { QUARTERS, type Quarter } from "../src/cv/quarters";
import { boardMirrors, slidePath } from "../src/cv/mirrorPath";
import type { Cell, Direction, RobotColor } from "../src/solver/boardState";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "./store";

export interface SolveRequest {
  board: { hWalls: ArrayLike<number>; vWalls: ArrayLike<number>; robots: Board["robots"] };
  quarters: Array<{ id: string; color?: string }>;
  target?: unknown;
}

let loaded: Promise<void> | null = null;

const DIRECTIONS: Record<string, Direction> = { N: 0, E: 1, S: 2, W: 3 };
const ROBOT_ORDER: RobotColor[] = ["black", "red", "green", "yellow", "blue"];

type Step = { robot: number; direction: string; robots: Array<Cell | null> };

/**
 * Adds the cells each move crosses so the client can animate bounces off
 * mirrors instead of a straight diagonal.
 */
function withPaths(board: Board, quarters: Quarter[], solution: { steps?: unknown[] }): unknown {
  const steps = solution.steps as Step[] | undefined;
  if (!steps) return solution;

  const mirrors = boardMirrors(quarters);
  let state = ROBOT_ORDER.map((colour) => board.robots[colour]);

  const withPath = steps.map((step) => {
    const cells = pathOf(board, mirrors, step, state);
    state = step.robots;
    return Object.assign({}, step, { path: cells });
  });

  return { ...solution, steps: withPath };
}

function pathOf(board: Board, mirrors: ReturnType<typeof boardMirrors>, step: Step, state: Array<Cell | null>): Cell[] {
  const from = state[step.robot];
  const to = step.robots[step.robot];
  if (!from || !to) return [];

  const route = slidePath(
    board,
    mirrors,
    ROBOT_ORDER[step.robot],
    from,
    DIRECTIONS[step.direction] ?? 0,
    occupiedCells(state, from),
  );
  const last = route[route.length - 1];
  return last && last.x === to.x && last.y === to.y ? route : [from, to];
}

function occupiedCells(state: Array<Cell | null>, from: Cell): Set<string> {
  const occupied = new Set<string>();
  for (const cell of state) if (cell) occupied.add(`${cell.x},${cell.y}`);
  occupied.delete(`${from.x},${from.y}`);
  return occupied;
}

function referenceWasm(): Buffer {
  return readFileSync(path.join(ROOT, "vendor/ricochetrobots/ricochetrobots_bg.wasm"));
}

async function loadSolver(): Promise<void> {
  if (!loaded) loaded = initReference(new Uint8Array(referenceWasm()));
  await loaded;
}

export async function solveBoard(request: SolveRequest): Promise<unknown> {
  await loadSolver();
  const board: Board = {
    hWalls: Uint16Array.from(request.board.hWalls),
    vWalls: Uint16Array.from(request.board.vWalls),
    robots: request.board.robots,
  };
  const quarters = request.quarters
    .map((quarter) => QUARTERS.find((known) => known.id === quarter.id))
    .filter((quarter): quarter is Quarter => Boolean(quarter));
  const targets: BoardTarget[] = boardTargets(quarters);
  const chosen = ((request.target as BoardTarget | undefined) ?? targets[0]) as BoardTarget;
  const complete = Object.values(board.robots).every((cell) => cell !== null);
  if (!complete) return { targets, link: null, solution: null, missing: true };

  const link = solverLink(board, quarters, chosen);
  const solution = link ? await solveWithReference(link.split("#s=")[1]) : null;
  return { targets, link, solution: solution ? withPaths(board, quarters, solution) : null, missing: false };
}
