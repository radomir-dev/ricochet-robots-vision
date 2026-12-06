import { createBoard, hasWall, type Cell } from "../solver/boardState";
import { applyQuarter, type Quarter } from "../cv/quarters";
import { QUARTER_TARGETS, type TargetShape } from "../cv/quarterTargets";

export const TARGET_FILL: Record<string, string> = {
  red: "#e04040",
  yellow: "#e0b81e",
  green: "#28a860",
  blue: "#3a68e0",
  vortex: "#b040c0",
};

export function drawQuarter(
  canvas: HTMLCanvasElement,
  quarter: Quarter,
  targets: Record<string, [number, number]>,
): void {
  const size = canvas.width;
  const cell = size / 8;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const board = createBoard();
  applyQuarter(board, quarter, 0);

  ctx.fillStyle = "#ddd8cd";
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "#9aa2ad";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cell, 0);
    ctx.lineTo(i * cell, size);
    ctx.moveTo(0, i * cell);
    ctx.lineTo(size, i * cell);
    ctx.stroke();
  }

  ctx.strokeStyle = "#1d232c";
  ctx.lineWidth = cell * 0.14;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const at: Cell = { x, y };
      for (const dir of [0, 1, 2, 3] as const) if (hasWall(board, at, dir)) segment(ctx, at, dir, cell);
    }
  }

  ctx.lineWidth = cell * 0.08;
  for (const mirror of quarter.mirrors) {
    const x0 = mirror.x * cell;
    const y0 = mirror.y * cell;
    ctx.strokeStyle = TARGET_FILL[mirror.color] ?? "#000";
    ctx.beginPath();
    const [ax, ay, bx, by] = mirror.left
      ? [x0 + cell * 0.15, y0 + cell * 0.15, x0 + cell * 0.85, y0 + cell * 0.85]
      : [x0 + cell * 0.15, y0 + cell * 0.85, x0 + cell * 0.85, y0 + cell * 0.15];
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  const shapes = shapeMap(quarter.id);
  for (const [colour, [x, y]] of Object.entries(targets)) {
    ctx.fillStyle = TARGET_FILL[colour] ?? "#000";
    drawTargetShape(
      ctx,
      x * cell + cell / 2,
      y * cell + cell / 2,
      cell * 0.3,
      colour === "vortex" ? "vortex" : shapes[colour],
      TARGET_FILL[colour] ?? "#000",
    );
  }

  ctx.fillStyle = "#1d232c";
  ctx.font = `${Math.round(cell * 0.24)}px sans-serif`;
  ctx.fillText(quarter.id, 6, cell * 0.36);
}

function segment(ctx: CanvasRenderingContext2D, at: Cell, dir: 0 | 1 | 2 | 3, cell: number): void {
  const x0 = at.x * cell;
  const y0 = at.y * cell;
  ctx.beginPath();
  if (dir === 0 || dir === 2) {
    const y = dir === 0 ? y0 : y0 + cell;
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + cell, y);
  } else {
    const x = dir === 3 ? x0 : x0 + cell;
    ctx.moveTo(x, y0);
    ctx.lineTo(x, y0 + cell);
  }
  ctx.stroke();
}

function shapeMap(quarterId: string): Record<string, TargetShape | "vortex" | undefined> {
  const entry = QUARTER_TARGETS[quarterId];
  const out: Record<string, TargetShape | "vortex" | undefined> = {};
  for (const target of entry?.targets ?? []) out[target.colour] = target.shape;
  if (entry?.vortex) out.vortex = "vortex";
  return out;
}

export function drawTargetShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  shape: TargetShape | "vortex" | undefined,
  colour: string,
): void {
  ctx.fillStyle = colour;
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = Math.max(1, r * 0.12);

  if (shape === "vortex") {
    ["#ef4444", "#eab308", "#22c55e", "#3b82f6"].forEach((fill, index) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, (index * Math.PI) / 2, ((index + 1) * Math.PI) / 2);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    });
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }

  ctx.beginPath();
  let hollow = false;
  switch (shape) {
    case "circle":
    case undefined:
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      break;
    case "square":
      ctx.rect(cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7);
      break;
    case "triangle":
      ctx.moveTo(cx, cy - r * 1.1);
      ctx.lineTo(cx + r, cy + r * 0.8);
      ctx.lineTo(cx - r, cy + r * 0.8);
      ctx.closePath();
      break;
    case "hex":
      hexPath(ctx, cx, cy, r, 1);
      hexPath(ctx, cx, cy, r * 0.5, -1);
      hollow = true;
      break;
  }
  ctx.fill(hollow ? "evenodd" : "nonzero");
  ctx.stroke();
}

/** Six-sided contour; direction -1 winds the other way so even-odd fill leaves a hole. */
function hexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, direction: 1 | -1): void {
  for (let i = 0; i < 6; i++) {
    const step = direction === 1 ? i : 5 - i;
    const angle = (Math.PI / 3) * step - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export type TargetMap = Record<string, [number, number]>;

export function targetAt(targets: TargetMap, cell: Cell): string | null {
  for (const [colour, [x, y]] of Object.entries(targets)) if (x === cell.x && y === cell.y) return colour;
  return null;
}

export function withTarget(targets: TargetMap, cell: Cell, colour: string | null): TargetMap {
  const next: TargetMap = {};
  for (const [key, value] of Object.entries(targets)) if (value[0] !== cell.x || value[1] !== cell.y) next[key] = value;
  if (colour) next[colour] = [cell.x, cell.y];
  return next;
}
