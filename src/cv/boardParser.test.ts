import { describe, expect, it } from "vitest";
import { createBoard, hasWall, SIZE, type Cell } from "../solver/boardState";
import { parseBoardWithQuarters } from "./boardParser";
import { applyQuarter, QUARTERS, type QuadrantSlot } from "./quarters";

const PIXELS = 640;
const CELL = PIXELS / SIZE;

function renderSyntheticBoard(quarterIds: [string, string, string, string]): ImageData {
  const truth = createBoard();
  quarterIds.forEach((id, slot) => {
    const quarter = QUARTERS.find((q) => q.id === id)!;
    applyQuarter(truth, quarter, slot as QuadrantSlot);
  });

  const data = new Uint8ClampedArray(PIXELS * PIXELS * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 236;
    data[i + 1] = 232;
    data[i + 2] = 226;
    data[i + 3] = 255;
  }
  const image = { width: PIXELS, height: PIXELS, data, colorSpace: "srgb" } as ImageData;

  for (let i = 1; i < SIZE; i++) {
    const p = Math.round(i * CELL);
    paint(image, p, 0, 1, PIXELS, [160, 160, 160]);
    paint(image, 0, p, PIXELS, 1, [160, 160, 160]);
  }
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (hasWall(truth, { x, y }, 2) && y < SIZE - 1) {
        paint(image, Math.round(x * CELL), Math.round((y + 1) * CELL) - 4, Math.round(CELL), 8, [26, 26, 26]);
      }
      if (hasWall(truth, { x, y }, 1) && x < SIZE - 1) {
        paint(image, Math.round((x + 1) * CELL) - 4, Math.round(y * CELL), 8, Math.round(CELL), [26, 26, 26]);
      }
    }
  }
  return image;
}

function paint(
  image: ImageData,
  left: number,
  top: number,
  width: number,
  height: number,
  rgb: [number, number, number],
): void {
  const x1 = Math.min(image.width, left + width);
  const y1 = Math.min(image.height, top + height);
  for (let y = Math.max(0, top); y < y1; y++) {
    for (let x = Math.max(0, left); x < x1; x++) {
      const at = (y * image.width + x) * 4;
      image.data[at] = rgb[0];
      image.data[at + 1] = rgb[1];
      image.data[at + 2] = rgb[2];
    }
  }
}

function drawDisc(image: ImageData, cell: Cell, radiusFactor: number, rgb: [number, number, number]): void {
  const cx = (cell.x + 0.5) * CELL;
  const cy = (cell.y + 0.5) * CELL;
  const r = CELL * radiusFactor;
  for (let y = Math.floor(cy - r); y < cy + r; y++) {
    for (let x = Math.floor(cx - r); x < cx + r; x++) {
      if (Math.hypot(x - cx, y - cy) > r) continue;
      const at = (y * image.width + x) * 4;
      image.data[at] = rgb[0];
      image.data[at + 1] = rgb[1];
      image.data[at + 2] = rgb[2];
    }
  }
}

describe("parseBoardWithQuarters", () => {
  it("matches all four canonical quarters and picks the strongest robot cell per colour", () => {
    const expected: [string, string, string, string] = ["blue-1", "red-2", "green-0", "yellow-2"];
    const image = renderSyntheticBoard(expected);
    drawDisc(image, { x: 3, y: 2 }, 0.16, [240, 210, 20]);
    drawDisc(image, { x: 15, y: 7 }, 0.34, [240, 210, 20]);
    drawDisc(image, { x: 10, y: 2 }, 0.34, [235, 40, 40]);

    const { board, quarters } = parseBoardWithQuarters(image);

    expect(quarters.map((q) => q.id)).toEqual(expected);
    expect(hasWall(board, { x: 3, y: 2 }, 0)).toBe(true);
    expect(hasWall(board, { x: 3, y: 2 }, 3)).toBe(true);
    expect(board.robots.yellow).toEqual({ x: 15, y: 7 });
    expect(board.robots.red).toEqual({ x: 10, y: 2 });
    expect(board.robots.green).toBeNull();
  });
});
