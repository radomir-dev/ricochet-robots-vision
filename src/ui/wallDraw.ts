import { SIZE, type Board } from "../solver/boardState";

export interface GridLines {
  xs: number[];
  ys: number[];
}

export function drawWalls(
  ctx: CanvasRenderingContext2D,
  board: Board,
  cell: number,
  stroke: string,
  widthFactor = 0.14,
  options: { grid?: GridLines; skipCenterCross?: boolean } = {},
): void {
  const { grid, skipCenterCross = false } = options;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(2, cell * widthFactor);
  ctx.lineCap = "square";

  const gx = (index: number): number => grid?.xs[index] ?? index * cell;
  const gy = (index: number): number => grid?.ys[index] ?? index * cell;

  for (let row = 0; row <= SIZE; row++) {
    for (let x = 0; x < SIZE; x++) {
      if (!(board.hWalls[row] & (1 << x))) continue;
      if (skipCenterCross && row === 8 && (x === 7 || x === 8)) continue;
      ctx.beginPath();
      ctx.moveTo(gx(x), gy(row));
      ctx.lineTo(gx(x + 1), gy(row));
      ctx.stroke();
    }
  }
  for (let col = 0; col <= SIZE; col++) {
    for (let y = 0; y < SIZE; y++) {
      if (!(board.vWalls[col] & (1 << y))) continue;
      if (skipCenterCross && col === 8 && (y === 7 || y === 8)) continue;
      ctx.beginPath();
      ctx.moveTo(gx(col), gy(y));
      ctx.lineTo(gx(col), gy(y + 1));
      ctx.stroke();
    }
  }
}
