import { SIZE, type Board } from "../solver/boardState";
import type { GridLines } from "./wallDraw";

let cell: HTMLCanvasElement | null = null;
const walls = new Map<string, HTMLCanvasElement>();

/** Warm cardboard tile: diagonal centre stripes, ivory plate, outline rivets. */
export function cellTexture(): HTMLCanvasElement {
  if (cell) return cell;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.fillStyle = "#d6cfc3";
  ctx.fillRect(0, 0, 128, 128);

  ctx.save();
  ctx.beginPath();
  ctx.rect(34, 34, 60, 60);
  ctx.clip();
  ctx.strokeStyle = "#b8b5ad";
  ctx.lineWidth = 7;
  for (let offset = -140; offset < 260; offset += 14) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + 140, 140);
    ctx.stroke();
  }
  ctx.strokeStyle = "#e3dec4";
  ctx.lineWidth = 3.5;
  for (let offset = -140; offset < 260; offset += 14) {
    ctx.beginPath();
    ctx.moveTo(offset + 3.5, 0);
    ctx.lineTo(offset + 143.5, 140);
    ctx.stroke();
  }
  ctx.restore();

  const plate = 128 * 0.56;
  const gradient = ctx.createLinearGradient(0, (128 - plate) / 2, 0, (128 + plate) / 2);
  gradient.addColorStop(0, "#f2efe9");
  gradient.addColorStop(1, "#ebe7df");
  ctx.fillStyle = gradient;
  ctx.fillRect((128 - plate) / 2, (128 - plate) / 2, plate, plate);
  ctx.strokeStyle = "#b7b1a6";
  ctx.lineWidth = 1;
  ctx.strokeRect((128 - plate) / 2 - 2, (128 - plate) / 2 - 2, plate + 4, plate + 4);

  for (const [x, y] of [
    [0.11, 0.09],
    [0.5, 0.09],
    [0.89, 0.09],
    [0.11, 0.5],
    [0.89, 0.5],
    [0.11, 0.91],
    [0.5, 0.91],
    [0.89, 0.91],
  ]) {
    ctx.beginPath();
    ctx.arc(x * 128, y * 128, 2, 0, Math.PI * 2);
    ctx.fillStyle = "#dfd9ce";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#7d786f";
    ctx.stroke();
  }

  ctx.strokeStyle = "#6b675f";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 126, 126);
  cell = canvas;
  return canvas;
}

/** Segmented metal wall bar with rivets, joints and a hazard node. */
function wallTexture(direction: "h" | "v"): HTMLCanvasElement {
  const cached = walls.get(direction);
  if (cached) return cached;
  const wide = direction === "h";
  const canvas = document.createElement("canvas");
  canvas.width = wide ? 128 : 24;
  canvas.height = wide ? 24 : 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const bar = wide ? ctx.createLinearGradient(0, 0, 0, 24) : ctx.createLinearGradient(0, 0, 24, 0);
  bar.addColorStop(0, "#757b82");
  bar.addColorStop(0.35, "#4c5157");
  bar.addColorStop(0.75, "#34383c");
  bar.addColorStop(1, "#232629");
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "#16181a";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);

  ctx.strokeStyle = "#1c1e21";
  ctx.lineWidth = 2;
  for (const fraction of [0.33, 0.67]) {
    ctx.beginPath();
    if (wide) {
      ctx.moveTo(fraction * 128, 0);
      ctx.lineTo(fraction * 128, 24);
    } else {
      ctx.moveTo(0, fraction * 128);
      ctx.lineTo(24, fraction * 128);
    }
    ctx.stroke();
  }

  const dot = (fraction: number, colour: string): void => {
    ctx.beginPath();
    if (wide) ctx.arc(fraction * 128, 12, 2.6, 0, Math.PI * 2);
    else ctx.arc(12, fraction * 128, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  };
  dot(0.16, "#c9ced4");
  dot(0.52, "#e05328");
  dot(0.84, "#c9ced4");

  walls.set(direction, canvas);
  return canvas;
}

export interface WallArtOptions {
  grid?: GridLines;
  skipCenterCross?: boolean;
  accent?: (x: number, y: number) => string | null;
}

export function drawWallArt(
  ctx: CanvasRenderingContext2D,
  board: Board,
  cellSize: number,
  options: WallArtOptions = {},
): void {
  const { grid, skipCenterCross = true, accent } = options;
  const thickness = Math.max(3, cellSize * 0.16);
  const gx = (index: number): number => grid?.xs[index] ?? index * cellSize;
  const gy = (index: number): number => grid?.ys[index] ?? index * cellSize;
  const horizontal = wallTexture("h");
  const vertical = wallTexture("v");

  for (let row = 0; row <= SIZE; row++) {
    for (let x = 0; x < SIZE; x++) {
      if (!(board.hWalls[row] & (1 << x))) continue;
      if (skipCenterCross && row === 8 && (x === 7 || x === 8)) continue;
      const left = gx(x);
      const right = gx(x + 1);
      const y = gy(row) - thickness / 2;
      ctx.drawImage(horizontal, left, y, right - left, thickness);
      const colour = accent?.(x, row > 0 ? row - 1 : row);
      if (colour) {
        ctx.fillStyle = colour;
        const width = (right - left) * 0.18;
        ctx.fillRect((left + right) / 2 - width / 2, y + thickness * 0.28, width, thickness * 0.44);
      }
    }
  }

  for (let col = 0; col <= SIZE; col++) {
    for (let y = 0; y < SIZE; y++) {
      if (!(board.vWalls[col] & (1 << y))) continue;
      if (skipCenterCross && col === 8 && (y === 7 || y === 8)) continue;
      const x = gx(col) - thickness / 2;
      const top = gy(y);
      const bottom = gy(y + 1);
      ctx.drawImage(vertical, x, top, thickness, bottom - top);
      const colour = accent?.(col > 0 ? col - 1 : col, y);
      if (colour) {
        ctx.fillStyle = colour;
        const height = (bottom - top) * 0.18;
        ctx.fillRect(x + thickness * 0.28, (top + bottom) / 2 - height / 2, thickness * 0.44, height);
      }
    }
  }
}
