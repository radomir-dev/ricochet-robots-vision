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
  options: { grid?: GridLines; skipCenterCross?: boolean; accent?: (x: number, y: number) => string | null } = {},
): void {
  const { grid, skipCenterCross = false, accent } = options;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(2, cell * widthFactor);
  ctx.lineCap = "square";

  const gx = (index: number): number => grid?.xs[index] ?? index * cell;
  const gy = (index: number): number => grid?.ys[index] ?? index * cell;

  const strokeSegment = (x0: number, x1: number, y0: number, y1: number): void => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };

  for (let row = 0; row <= SIZE; row++) {
    for (let x = 0; x < SIZE; x++) {
      if (!(board.hWalls[row] & (1 << x))) continue;
      if (skipCenterCross && row === 8 && (x === 7 || x === 8)) continue;
      const left = gx(x);
      const right = gx(x + 1);
      const y = gy(row);
      strokeSegment(left, right, y, y);

      const colour = accent?.(x, row > 0 ? row - 1 : row);
      if (colour) {
        const from = left + (right - left) * 0.36;
        const to = left + (right - left) * 0.64;
        ctx.strokeStyle = colour;
        ctx.lineWidth = Math.max(1, cell * widthFactor * 0.45);
        ctx.beginPath();
        ctx.moveTo(from, y);
        ctx.lineTo(to, y);
        ctx.stroke();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = Math.max(2, cell * widthFactor);
      }
    }
  }
  for (let col = 0; col <= SIZE; col++) {
    for (let y = 0; y < SIZE; y++) {
      if (!(board.vWalls[col] & (1 << y))) continue;
      if (skipCenterCross && col === 8 && (y === 7 || y === 8)) continue;
      const x = gx(col);
      const top = gy(y);
      const bottom = gy(y + 1);
      strokeSegment(x, x, top, bottom);

      const colour = accent?.(col > 0 ? col - 1 : col, y);
      if (colour) {
        const from = top + (bottom - top) * 0.36;
        const to = top + (bottom - top) * 0.64;
        ctx.strokeStyle = colour;
        ctx.lineWidth = Math.max(1, cell * widthFactor * 0.45);
        ctx.beginPath();
        ctx.moveTo(x, from);
        ctx.lineTo(x, to);
        ctx.stroke();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = Math.max(2, cell * widthFactor);
      }
    }
  }
}
