import { describe, expect, it } from "vitest";
import { hasWall, type Cell } from "../solver/boardState";
import { parseBoard } from "./boardParser";

const SIZE = 16;
const PIXELS = 800;
const CELL = PIXELS / SIZE;

function blankBoard(): ImageData {
  const data = new Uint8ClampedArray(PIXELS * PIXELS * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 236;
    data[i + 1] = 232;
    data[i + 2] = 226;
    data[i + 3] = 255;
  }
  return { width: PIXELS, height: PIXELS, data, colorSpace: "srgb" } as ImageData;
}

function paint(image: ImageData, left: number, top: number, width: number, height: number, rgb: [number, number, number]): void {
  for (let y = top; y < top + height; y++) {
    for (let x = left; x < left + width; x++) {
      const at = (y * image.width + x) * 4;
      image.data[at] = rgb[0];
      image.data[at + 1] = rgb[1];
      image.data[at + 2] = rgb[2];
    }
  }
}

function drawWall(image: ImageData, cell: Cell, side: "top" | "bottom"): void {
  const left = Math.round(cell.x * CELL + CELL * 0.2);
  const width = Math.round(CELL * 0.6);
  const top = side === "top" ? Math.round(cell.y * CELL) : Math.round((cell.y + 1) * CELL) - 6;
  paint(image, left, top, width, 6, [24, 24, 24]);
}

function drawRobot(image: ImageData, cell: Cell, rgb: [number, number, number]): void {
  const centerX = (cell.x + 0.5) * CELL;
  const centerY = (cell.y + 0.5) * CELL;
  const radius = CELL * 0.3;
  for (let y = Math.floor(centerY - radius); y < centerY + radius; y++) {
    for (let x = Math.floor(centerX - radius); x < centerX + radius; x++) {
      if (Math.hypot(x - centerX, y - centerY) > radius) continue;
      const at = (y * image.width + x) * 4;
      image.data[at] = rgb[0];
      image.data[at + 1] = rgb[1];
      image.data[at + 2] = rgb[2];
    }
  }
}

describe("parseBoard", () => {
  it("reads walls and robot colours from a rectified board", () => {
    const image = blankBoard();
    drawWall(image, { x: 3, y: 3 }, "bottom");
    drawRobot(image, { x: 8, y: 8 }, [235, 40, 40]);

    const board = parseBoard(image);

    expect(hasWall(board, { x: 3, y: 3 }, 2)).toBe(true);
    expect(hasWall(board, { x: 3, y: 4 }, 0)).toBe(true);
    expect(hasWall(board, { x: 3, y: 4 }, 2)).toBe(false);
    expect(board.robots.red).toEqual({ x: 8, y: 8 });
    expect(board.robots.blue).toBeNull();
  });
});
