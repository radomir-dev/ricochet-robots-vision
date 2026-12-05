import { SIZE, createBoard, type Board } from "../solver/boardState";
import { detectCenterSymbol, type CenterSymbol } from "./centerSymbol";
import { matchQuarters } from "./quarterMatcher";
import type { GridLines } from "../ui/wallDraw";
import { applyQuarter, type QuadrantSlot, type Quarter } from "./quarters";
import { findRobots } from "./robotDetect";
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
  board.robots = findRobots(image);
  const centerSymbol = detectCenterSymbol(image);

  return { board, quarters, centerSymbol, centerOffset: centerBlockOffset(image), grid, margin };
}

export function parseBoard(image: ImageData): Board {
  return parseBoardWithQuarters(image).board;
}

export const BOARD_SIZE = SIZE;
