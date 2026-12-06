import { createBoard, type Board } from "../solver/boardState";
import { detectCenterSymbol, type CenterSymbol } from "./centerSymbol";
import { matchQuarters } from "./quarterMatcher";
import type { GridLines } from "./grid";
import { applyQuarter, type QuadrantSlot, type Quarter } from "./quarters";
import { boardMirrors } from "./mirrorPath";
import { findRobots } from "./robotDetect";
import { boardTargets } from "./shareLink";
import { centerBlockOffset } from "./tokenLocate";

export interface ParsedBoard {
  board: Board;
  quarters: [Quarter, Quarter, Quarter, Quarter];
  centerSymbol: CenterSymbol | null;
  centerOffset: { x: number; y: number };
  grid: GridLines;
  margin: number;
}

export function parseBoardWithQuarters(image: ImageData): ParsedBoard {
  const board = createBoard();
  const { quarters, grid, margin } = matchQuarters(image);

  quarters.forEach((quarter, slot) => applyQuarter(board, quarter, slot as QuadrantSlot));
  // A printed target or mirror is dark too, so the black search must not mistake one for a robot.
  const printed = [
    ...[...boardMirrors(quarters).values()].map((mirror) => mirror.cell),
    ...boardTargets(quarters).map((target) => target.cell),
  ];
  board.robots = findRobots(image, printed);
  const centerSymbol = detectCenterSymbol(image);

  return { board, quarters, centerSymbol, centerOffset: centerBlockOffset(image), grid, margin };
}
