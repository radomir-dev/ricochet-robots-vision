/**
 * Where each quarter prints its four destination symbols, in the quarter's own
 * 0..7 frame (the same frame the wall masks use, so a slot rotation applies to
 * both). Read from the physical tiles; shapes follow the printed glyph.
 *
 * `vortex` is the wildcard symbol the yellow quarters carry on top of the four
 * colours.
 */
export type TargetColour = "red" | "yellow" | "green" | "blue";
export type TargetShape = "circle" | "triangle" | "hex" | "square";

export interface QuarterTarget {
  colour: TargetColour;
  shape: TargetShape;
  x: number;
  y: number;
}

export interface QuarterSymbols {
  targets: QuarterTarget[];
  vortex?: { x: number; y: number };
}

export const QUARTER_TARGETS: Record<string, QuarterSymbols> = {
  "red-0": {
    targets: [
      { colour: "red", shape: "triangle", x: 3, y: 4 },
      { colour: "yellow", shape: "square", x: 5, y: 6 },
      { colour: "green", shape: "circle", x: 2, y: 4 },
      { colour: "blue", shape: "hex", x: 6, y: 2 },
    ],
  },
  "red-1": {
    targets: [
      { colour: "red", shape: "triangle", x: 1, y: 3 },
      { colour: "yellow", shape: "square", x: 5, y: 5 },
      { colour: "green", shape: "circle", x: 4, y: 1 },
      { colour: "blue", shape: "hex", x: 3, y: 6 },
    ],
  },
  "red-2": {
    targets: [
      { colour: "red", shape: "triangle", x: 1, y: 1 },
      { colour: "yellow", shape: "square", x: 7, y: 5 },
      { colour: "green", shape: "circle", x: 6, y: 2 },
      { colour: "blue", shape: "hex", x: 2, y: 4 },
    ],
  },
  "red-3": {
    targets: [
      { colour: "red", shape: "triangle", x: 7, y: 5 },
      { colour: "yellow", shape: "square", x: 1, y: 6 },
      { colour: "green", shape: "circle", x: 2, y: 4 },
      { colour: "blue", shape: "hex", x: 5, y: 2 },
    ],
  },
  "green-0": {
    targets: [
      { colour: "red", shape: "circle", x: 1, y: 3 },
      { colour: "yellow", shape: "hex", x: 6, y: 4 },
      { colour: "green", shape: "triangle", x: 2, y: 6 },
      { colour: "blue", shape: "square", x: 3, y: 6 },
    ],
  },
  "green-1": {
    targets: [
      { colour: "red", shape: "circle", x: 1, y: 4 },
      { colour: "yellow", shape: "hex", x: 6, y: 3 },
      { colour: "green", shape: "triangle", x: 3, y: 1 },
      { colour: "blue", shape: "square", x: 4, y: 6 },
    ],
  },
  "green-2": {
    targets: [
      { colour: "red", shape: "circle", x: 3, y: 6 },
      { colour: "yellow", shape: "hex", x: 6, y: 1 },
      { colour: "green", shape: "triangle", x: 1, y: 2 },
      { colour: "blue", shape: "square", x: 6, y: 5 },
    ],
  },
  "green-3": {
    targets: [
      { colour: "red", shape: "circle", x: 4, y: 1 },
      { colour: "yellow", shape: "hex", x: 6, y: 3 },
      { colour: "green", shape: "triangle", x: 1, y: 2 },
      { colour: "blue", shape: "square", x: 3, y: 6 },
    ],
  },
  "blue-0": {
    targets: [
      { colour: "red", shape: "square", x: 1, y: 5 },
      { colour: "yellow", shape: "circle", x: 6, y: 2 },
      { colour: "green", shape: "hex", x: 5, y: 2 },
      { colour: "blue", shape: "triangle", x: 4, y: 7 },
    ],
  },
  "blue-1": {
    targets: [
      { colour: "red", shape: "square", x: 2, y: 4 },
      { colour: "yellow", shape: "circle", x: 3, y: 2 },
      { colour: "green", shape: "hex", x: 4, y: 5 },
      { colour: "blue", shape: "triangle", x: 5, y: 3 },
    ],
  },
  "blue-2": {
    targets: [
      { colour: "red", shape: "square", x: 4, y: 5 },
      { colour: "yellow", shape: "circle", x: 2, y: 1 },
      { colour: "green", shape: "hex", x: 1, y: 6 },
      { colour: "blue", shape: "triangle", x: 6, y: 3 },
    ],
  },
  "blue-3": {
    targets: [
      { colour: "red", shape: "square", x: 1, y: 2 },
      { colour: "yellow", shape: "circle", x: 6, y: 4 },
      { colour: "green", shape: "hex", x: 5, y: 1 },
      { colour: "blue", shape: "triangle", x: 2, y: 6 },
    ],
  },
  "yellow-0": {
    targets: [
      { colour: "red", shape: "hex", x: 1, y: 5 },
      { colour: "yellow", shape: "triangle", x: 6, y: 2 },
      { colour: "green", shape: "square", x: 3, y: 3 },
      { colour: "blue", shape: "circle", x: 2, y: 3 },
    ],
    vortex: { x: 5, y: 7 },
  },
  "yellow-1": {
    targets: [
      { colour: "red", shape: "hex", x: 3, y: 4 },
      { colour: "yellow", shape: "triangle", x: 1, y: 6 },
      { colour: "green", shape: "square", x: 6, y: 5 },
      { colour: "blue", shape: "circle", x: 5, y: 1 },
    ],
    vortex: { x: 7, y: 2 },
  },
  "yellow-2": {
    targets: [
      { colour: "red", shape: "hex", x: 2, y: 1 },
      { colour: "yellow", shape: "triangle", x: 6, y: 4 },
      { colour: "green", shape: "square", x: 1, y: 3 },
      { colour: "blue", shape: "circle", x: 5, y: 6 },
    ],
    vortex: { x: 3, y: 7 },
  },
  "yellow-3": {
    targets: [
      { colour: "red", shape: "hex", x: 2, y: 5 },
      { colour: "yellow", shape: "triangle", x: 1, y: 3 },
      { colour: "green", shape: "square", x: 5, y: 4 },
      { colour: "blue", shape: "circle", x: 6, y: 1 },
    ],
    vortex: { x: 7, y: 5 },
  },
};

export function targetCells(quarterId: string): Record<string, [number, number]> {
  const entry = QUARTER_TARGETS[quarterId];
  if (!entry) return {};
  const out: Record<string, [number, number]> = {};
  for (const target of entry.targets) out[target.colour] = [target.x, target.y];
  if (entry.vortex) out.vortex = [entry.vortex.x, entry.vortex.y];
  return out;
}
