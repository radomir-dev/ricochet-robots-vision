import { SIZE, ROBOT_COLORS, addWall, createBoard, type Board, type RobotColor } from "../solver/boardState";
import { classifyRobotColor, rgbToHsv } from "./colorSpace";

const DARK = 85;
const ROBOT_SHARE = 0.12;
const BAND = 0.08;
const EDGE_START = 0.25;
const EDGE_END = 0.75;

export function parseBoard(image: ImageData, threshold = DARK): Board {
  const board = createBoard();
  const cell = image.width / SIZE;

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const left = x * cell;
      const top = y * cell;
      if (isWall(image, left, top, cell, "top", threshold)) addWall(board, { x, y }, 0);
      if (isWall(image, left, top, cell, "right", threshold)) addWall(board, { x, y }, 1);
      if (isWall(image, left, top, cell, "bottom", threshold)) addWall(board, { x, y }, 2);
      if (isWall(image, left, top, cell, "left", threshold)) addWall(board, { x, y }, 3);

      const robot = findRobot(image, left, top, cell);
      if (robot && !board.robots[robot]) board.robots[robot] = { x, y };
    }
  }
  return board;
}

type Side = "top" | "right" | "bottom" | "left";

function isWall(image: ImageData, left: number, top: number, cell: number, side: Side, threshold: number): boolean {
  const band = Math.max(2, Math.round(cell * BAND));
  const from = Math.round(cell * EDGE_START);
  const to = Math.round(cell * EDGE_END);
  let dark = 0;
  let total = 0;

  for (let along = from; along < to; along++) {
    for (let depth = 0; depth < band; depth++) {
      let px = left;
      let py = top;
      if (side === "top") { px += along; py += depth; }
      if (side === "bottom") { px += along; py += cell - 1 - depth; }
      if (side === "left") { px += depth; py += along; }
      if (side === "right") { px += cell - 1 - depth; py += along; }

      const at = (py * image.width + px) * 4;
      const luminance = 0.299 * image.data[at] + 0.587 * image.data[at + 1] + 0.114 * image.data[at + 2];
      if (luminance < threshold) dark++;
      total++;
    }
  }
  return total > 0 && dark / total > 0.5;
}

function findRobot(image: ImageData, left: number, top: number, cell: number): RobotColor | null {
  const from = Math.round(cell * EDGE_START);
  const to = Math.round(cell * EDGE_END);
  const counts: Record<RobotColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
  let total = 0;

  for (let y = from; y < to; y += 2) {
    for (let x = from; x < to; x += 2) {
      const at = ((top + y) * image.width + left + x) * 4;
      const color = classifyRobotColor(rgbToHsv(image.data[at], image.data[at + 1], image.data[at + 2]));
      if (color) counts[color]++;
      total++;
    }
  }

  const best = ROBOT_COLORS.reduce((a, b) => (counts[b] > counts[a] ? b : a));
  return total > 0 && counts[best] > total * ROBOT_SHARE ? best : null;
}
