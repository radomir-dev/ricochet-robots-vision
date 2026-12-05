import type { CenterSymbol } from "../cv/centerSymbol";
import {
  ROBOT_COLORS,
  SIZE,
  type Board,
  type Cell,
  type RobotColor,
  type Target,
} from "../solver/boardState";
import type { Move } from "../solver/solver";
import { drawCenterSymbol } from "./symbolDraw";
import { drawWalls } from "./wallDraw";

export const ROBOT_COLORS_CSS: Record<RobotColor, string> = {
  red: "#ef4444",
  yellow: "#eab308",
  green: "#22c55e",
  blue: "#3b82f6",
  black: "#1e293b",
};

export class BoardPreview {
  board: Board | null = null;
  target: Target | null = null;
  centerSymbol: CenterSymbol | null = null;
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

  setCenterSymbol(symbol: CenterSymbol | null): void {
    this.centerSymbol = symbol;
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

    if (this.board) drawWalls(ctx, this.board, cell, "#334155", 0.14, { skipCenterCross: true });
    drawCenterSymbol(ctx, this.centerSymbol, { x0: 7 * cell, y0: 7 * cell, x1: 9 * cell, y1: 9 * cell }, ROBOT_COLORS_CSS);
    if (this.target) this.drawTarget(ctx, this.target, cell);
    if (this.board) this.drawRobots(ctx, this.board, cell);
    if (this.path.length) this.drawPath(ctx, this.path, cell);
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
      ctx.strokeStyle = color === "black" ? "#e2e8f0" : "#0f172a";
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

