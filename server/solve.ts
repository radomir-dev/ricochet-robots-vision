import "./imageData";
import { initReference, solveWithReference } from "../src/solver/reference";
import { boardTargets, solverLink, type BoardTarget } from "../src/cv/shareLink";
import { solve } from "../src/solver/solver";
import type { Board } from "../src/solver/boardState";
import { QUARTERS, type Quarter } from "../src/cv/quarters";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "./store";

export interface SolveRequest {
  board: { hWalls: ArrayLike<number>; vWalls: ArrayLike<number>; robots: Board["robots"] };
  quarters: Array<{ id: string; color?: string }>;
  target?: unknown;
}

let loaded: Promise<void> | null = null;

/**
 * The reference format always carries five robots, so a board missing one is
 * searched locally. Ours ignores mirrors, which is why it is a fallback.
 */
function localSolve(board: Board, target: BoardTarget): { moves: number; visitedStates: number } | null {
  const colours = target.colour === "any"
    ? (["red", "yellow", "green", "blue"] as const).filter((colour) => board.robots[colour] !== null)
    : [target.colour];
  let best: { moves: number; visitedStates: number } | null = null;
  for (const colour of colours) {
    const result = solve(board, { color: colour, cell: target.cell });
    if (!result.moves) continue;
    if (!best || result.moves.length < best.moves) best = { moves: result.moves.length, visitedStates: result.states };
  }
  return best;
}

function referenceWasm(): Buffer {
  return readFileSync(path.join(ROOT, "vendor/ricochetrobots/ricochetrobots_bg.wasm"));
}

export async function loadSolver(): Promise<void> {
  if (!loaded) loaded = initReference(referenceWasm());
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

  if (!complete) return { targets, link: null, solution: localSolve(board, chosen), local: true };

  const link = solverLink(board, quarters, chosen);
  const solution = link ? await solveWithReference(link.split("#s=")[1]) : null;
  return { targets, link, solution, local: false };
}
