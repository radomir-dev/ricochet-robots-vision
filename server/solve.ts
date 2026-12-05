import "./imageData";
import { initReference, solveWithReference } from "../src/solver/reference";
import { boardTargets, solverLink, type BoardTarget } from "../src/cv/shareLink";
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
  if (!complete) return { targets, link: null, solution: null, missing: true };

  const link = solverLink(board, quarters, chosen);
  const solution = link ? await solveWithReference(link.split("#s=")[1]) : null;
  return { targets, link, solution, missing: false };
}
