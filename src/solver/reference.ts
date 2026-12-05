import init, { execute } from "../../vendor/ricochetrobots/ricochetrobots.js";

export interface ReferenceSolution {
  moves: number;
  visitedStates: number;
  steps: Array<{ robot: number; direction: string }>;
}

let ready: Promise<unknown> | null = null;

async function load(): Promise<void> {
  if (!ready) ready = init();
  await ready;
}

/**
 * Runs Kevin Cox's solver on a compact board string. It is the reference the
 * local search is measured against: same rules, mirrors included.
 */
export async function solveWithReference(compact: string): Promise<ReferenceSolution | null> {
  await load();
  const response = execute({ Solve: compact }) as { Solve?: { steps?: unknown[]; visited_states?: number } };
  const solution = response.Solve;
  if (!solution?.steps) return null;
  return {
    moves: solution.steps.length,
    visitedStates: solution.visited_states ?? 0,
    steps: solution.steps as ReferenceSolution["steps"],
  };
}
