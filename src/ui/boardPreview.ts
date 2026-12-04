import {
  ROBOT_COLORS,
  SIZE,
  type Board,
  type Cell,
  type RobotColor,
  type Target,
} from "../solver/boardState";
import type { Move } from "../solver/solver";

export const ROBOT_COLORS_CSS: Record<RobotColor, string> = {
  red: "#ef4444",
  yellow: "#eab308",
  green: "#22c55e",
  blue: "#3b82f6",
};

export class BoardPreview {
  board: Board | null = null;
  target: Target | null = null;
  path: Move[] = [];
  onPick?: (cell: Cell) => void;

  constructor(private readonly canvas: HTMLCanvasElement) {
    canvas.width = 640;
    canvas.height = 640;
    canvas.addEventListener("click", (event) => this.onClick(event));
    this.render();
  }

  setBoard(board: Board): void {
    this.board = board;
    this.path = [];
    this.target = null;
    this.render();
  }

  setTarget(target: Target | null): void {
    this.target = target;
    this.render();
  }

  setPath(path: Move[]): void {
    this.path = path;
    this.render();
  }

  private onClick(event: MouseEvent): void {
    const cell = this.cellAt(event);
    if (cell) this.onPick?.(cell);
  }

  private cellAt(event: MouseEvent): Cell | null {
    const rect = this.canvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * SIZE);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * SIZE);
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return null;
    return { x, y };
  }

  render(): void {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    const size = this.canvas.width;
    const cell = size / SIZE;

    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    for (let i = 1; i < SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, size);
      ctx.moveTo(0, i * cell);
      ctx.lineTo(size, i * cell);
      ctx.stroke();
    }

    if (this.board) this.drawWalls(ctx, this.board, cell);
    if (this.target) this.drawTarget(ctx, this.target, cell);
    if (this.board) this.drawRobots(ctx, this.board, cell);
    if (this.path.length) this.drawPath(ctx, this.path, cell);
  }

  private drawWalls(ctx: CanvasRenderingContext2D, board: Board, cell: number): void {
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = Math.max(3, cell * 0.14);
    ctx.lineCap = "square";

    for (let row = 0; row <= SIZE; row++) {
      for (let x = 0; x < SIZE; x++) {
        if (!(board.hWalls[row] & (1 << x))) continue;
        ctx.beginPath();
        ctx.moveTo(x * cell, row * cell);
        ctx.lineTo((x + 1) * cell, row * cell);
        ctx.stroke();
      }
    }
    for (let col = 0; col <= SIZE; col++) {
      for (let y = 0; y < SIZE; y++) {
        if (!(board.vWalls[col] & (1 << y))) continue;
        ctx.beginPath();
        ctx.moveTo(col * cell, y * cell);
        ctx.lineTo(col * cell, (y + 1) * cell);
        ctx.stroke();
      }
    }
  }

  private drawTarget(ctx: CanvasRenderingContext2D, target: Target, cell: number): void {
    const center = this.centerOf(target.cell, cell);
    ctx.beginPath();
    ctx.arc(center.x, center.y, cell * 0.36, 0, Math.PI * 2);
    ctx.strokeStyle = ROBOT_COLORS_CSS[target.color];
    ctx.lineWidth = Math.max(3, cell * 0.1);
    ctx.stroke();
  }

  private drawRobots(ctx: CanvasRenderingContext2D, board: Board, cell: number): void {
    for (const color of ROBOT_COLORS) {
      const position = board.robots[color];
      if (!position) continue;
      const center = this.centerOf(position, cell);
      ctx.beginPath();
      ctx.arc(center.x, center.y, cell * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = ROBOT_COLORS_CSS[color];
      ctx.fill();
      ctx.lineWidth = Math.max(2, cell * 0.06);
      ctx.strokeStyle = "#0f172a";
      ctx.stroke();
    }
  }

  private drawPath(ctx: CanvasRenderingContext2D, path: Move[], cell: number): void {
    ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
    ctx.lineWidth = Math.max(2, cell * 0.06);
    ctx.setLineDash([cell * 0.18, cell * 0.14]);
    ctx.font = `${Math.round(cell * 0.32)}px system-ui, sans-serif`;
    ctx.fillStyle = "#0f172a";

    path.forEach((move, index) => {
      const from = this.centerOf(move.from, cell);
      const to = this.centerOf(move.to, cell);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      ctx.fillText(String(index + 1), to.x + cell * 0.1, to.y - cell * 0.12);
    });
    ctx.setLineDash([]);
  }

  private centerOf(cellPosition: Cell, cell: number): { x: number; y: number } {
    return {
      x: (cellPosition.x + 0.5) * cell,
      y: (cellPosition.y + 0.5) * cell,
    };
  }
}

export function robotCount(board: Board): number {
  return ROBOT_COLORS.filter((color) => board.robots[color] !== null).length;
}
