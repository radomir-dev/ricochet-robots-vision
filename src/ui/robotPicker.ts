import { ROBOT_COLORS, SIZE, isCellTaken, type Board, type Cell, type RobotColor } from "../solver/boardState";
import { ROBOT_COLORS_CSS } from "./boardPreview";
import type { CenterSymbol } from "../cv/centerSymbol";
import type { Quarter } from "../cv/quarters";
import { drawCenterSymbol } from "./symbolDraw";
import { drawSymbol } from "./symbols";
import { drawWalls, type GridLines } from "./wallDraw";
import { cellTexture, drawWallArt } from "./tileTextures";

type Robots = Board["robots"];

export class RobotPicker {
  private robots: Robots;
  private board: Board | null = null;
  private grid: GridLines | null = null;
  private symbol: CenterSymbol | null = null;
  private target: { x: number; y: number } | null = null;
  private targetColour: RobotColor | "any" = "any";
  private targets: Array<{
    cell: { x: number; y: number };
    colour: RobotColor | "any";
    shape?: string;
    rotation?: number;
  }> = [];
  private showTargets = false;
  private showCoords = false;
  private mirrors: Array<{ x: number; y: number; left: boolean; colour: RobotColor }> = [];
  private pulse = 0;
  private moving: { colour: RobotColor; from: Cell; to: Cell; t: number } | null = null;
  private pulseTimer: number | null = null;
  private highlighted: { colour: RobotColor; ticks: number } | null = null;
  private quarters: readonly Quarter[] | null = null;
  private showPhoto = true;
  private showParked = true;
  private image: ImageData | null = null;
  private drag: RobotColor | null = null;
  private downCell: Cell | null = null;
  private moved = false;
  private readonly listeners = new AbortController();
  private parked = {} as Record<RobotColor, Cell>;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onDrag: () => void,
    private readonly onPickUp?: () => void,
    private readonly onCenterClick?: () => void,
  ) {
    const { signal } = this.listeners;
    canvas.addEventListener("pointerdown", (event) => this.onDown(event), { signal });
    canvas.addEventListener("pointermove", (event) => this.onMove(event), { signal });
    canvas.addEventListener("pointerup", () => this.onUp(), { signal });
    canvas.addEventListener("pointercancel", () => this.onUp(), { signal });
    this.robots = emptyRobots();
  }

  destroy(): void {
    this.listeners.abort();
  }

  setMirrors(mirrors: Array<{ x: number; y: number; left: boolean; colour: RobotColor }> | null | undefined): void {
    this.mirrors = Array.isArray(mirrors) ? mirrors : [];
    this.render();
  }

  setCenterSymbol(symbol: CenterSymbol | null): void {
    this.symbol = symbol;
    this.render();
  }

  cellFromClient(clientX: number, clientY: number): Cell | null {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left) / rect.width;
    const y = (clientY - rect.top) / rect.height;
    if (x < 0 || y < 0 || x >= 1 || y >= 1) return null;
    const cell = { x: Math.floor(x * SIZE), y: Math.floor(y * SIZE) };
    if ((cell.x === 7 || cell.x === 8) && (cell.y === 7 || cell.y === 8)) return null;
    if (isCellTaken(this.robots, null, cell)) return null;
    return cell;
  }

  place(colour: RobotColor, cell: Cell): boolean {
    if (isCellTaken(this.robots, colour, cell)) return false;
    this.robots[colour] = cell;
    this.assignParking();
    this.animate();
    this.render();
    return true;
  }

  highlight(colour: RobotColor): void {
    this.highlighted = { colour, ticks: 18 };
    this.animate();
    this.render();
  }

  remove(colour: RobotColor): void {
    this.robots[colour] = null;
    this.assignParking();
    this.animate();
    this.render();
  }

  setShowParked(show: boolean): void {
    this.showParked = show;
    this.animate();
    this.render();
  }

  setShowCoords(show: boolean): void {
    this.showCoords = show;
    this.render();
  }

  setShowPhoto(show: boolean): void {
    this.showPhoto = show;
    this.render();
  }

  setRobots(
    image: ImageData,
    board: Board,
    grid?: GridLines,
    symbol?: CenterSymbol | null,
    quarters?: readonly Quarter[] | null,
  ): void {
    this.image = image;
    this.board = board;
    this.grid = grid ?? null;
    this.symbol = symbol ?? null;
    this.quarters = quarters ?? null;
    this.canvas.width = image.width;
    this.canvas.height = image.height;
    this.robots = { ...board.robots };
    this.assignParking();
    this.animate();
    this.render();
  }

  /** Walls on a printed quarter carry a small accent in that quarter's colour. */
  private quarterAccent(): ((x: number, y: number) => string | null) | undefined {
    if (!this.quarters?.length) return undefined;
    return (x, y) => {
      const slot = (y < SIZE / 2 ? 0 : 2) + (x < SIZE / 2 ? 0 : 1);
      const quarter = this.quarters?.[slot];
      return quarter ? ROBOT_COLORS_CSS[quarter.color] : null;
    };
  }

  private assignParking(): void {
    const used = new Set<string>();
    for (const colour of ROBOT_COLORS) {
      const placed = this.robots[colour];
      if (placed) used.add(`${placed.x},${placed.y}`);
    }
    this.parked = {} as Record<RobotColor, Cell>;
    let column = 0;
    for (const colour of ROBOT_COLORS) {
      if (this.robots[colour]) continue;
      while (column < SIZE && used.has(`${column},${SIZE - 1}`)) column += 1;
      const spot = { x: Math.min(column, SIZE - 1), y: SIZE - 1 };
      used.add(`${spot.x},${spot.y}`);
      this.parked[colour] = spot;
      column += 1;
    }
  }

  setTargets(
    list: Array<{ cell: { x: number; y: number }; colour: RobotColor | "any"; shape?: string }>,
    show: boolean,
  ): void {
    this.targets = list;
    this.showTargets = show;
    this.render();
  }

  setTarget(cell: { x: number; y: number } | null, colour: RobotColor | "any" = "any"): void {
    this.target = cell;
    this.targetColour = colour;
    this.animate();
    this.render();
  }

  private animate(): void {
    if (this.pulseTimer !== null) {
      window.clearInterval(this.pulseTimer);
      this.pulseTimer = null;
    }
    const missingParked = this.showParked && ROBOT_COLORS.some((colour) => this.robots[colour] === null);
    if (!this.target && !missingParked && !this.highlighted) return;
    this.pulseTimer = window.setInterval(() => {
      this.pulse = (this.pulse + 1) % 20;
      if (this.highlighted && --this.highlighted.ticks <= 0) this.highlighted = null;
      this.render();
    }, 90);
  }

  getRobots(): Robots {
    return { ...this.robots };
  }

  reset(): void {
    this.robots = emptyRobots();
    this.parked = {} as Record<RobotColor, Cell>;
    this.board = null;
    this.symbol = null;
    this.mirrors = [];
    this.targets = [];
    this.target = null;
    this.image = null;
    this.render();
  }

  setRobotsOnly(robots: Robots): void {
    this.robots = { ...robots };
    this.render();
  }

  setMoving(moving: { colour: RobotColor; from: Cell; to: Cell; t: number } | null): void {
    const valid = moving?.from && moving.to && Number.isFinite(moving.t);
    this.moving = valid ? moving : null;
    this.render();
  }

  render(): void {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    if (!this.image) {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      return;
    }
    const size = this.canvas.width;
    const cell = size / SIZE;

    const grid = this.showPhoto ? this.grid : null;
    const gx = (index: number): number => grid?.xs[index] ?? index * cell;
    const gy = (index: number): number => grid?.ys[index] ?? index * cell;

    if (this.showPhoto) {
      ctx.putImageData(this.image, 0, 0);
    } else {
      const tile = cellTexture();
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          ctx.drawImage(tile, gx(x), gy(y), gx(x + 1) - gx(x), gy(y + 1) - gy(y));
        }
      }
    }

    ctx.strokeStyle = this.showPhoto ? "rgba(148, 163, 184, 0.25)" : "rgba(107, 103, 95, 0.35)";
    ctx.lineWidth = 1;
    for (let i = 1; i < SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(gx(i), 0);
      ctx.lineTo(gx(i), size);
      ctx.moveTo(0, gy(i));
      ctx.lineTo(size, gy(i));
      ctx.stroke();
    }

    if (this.board && this.showPhoto) {
      drawWalls(ctx, this.board, cell, "rgba(14, 165, 233, 0.85)", 0.18, {
        grid: grid ?? undefined,
        skipCenterCross: true,
      });
    } else if (this.board) {
      drawWallArt(ctx, this.board, cell, {
        grid: grid ?? undefined,
        skipCenterCross: true,
        accent: this.quarterAccent(),
      });
    }
    if (!this.showPhoto) {
      ctx.lineWidth = Math.max(2, cell * 0.12);
      for (const mirror of this.mirrors) {
        const x0 = gx(mirror.x);
        const x1 = gx(mirror.x + 1);
        const y0 = gy(mirror.y);
        const y1 = gy(mirror.y + 1);
        ctx.strokeStyle = ROBOT_COLORS_CSS[mirror.colour];
        ctx.beginPath();
        if (mirror.left) {
          ctx.moveTo(x0 + cell * 0.18, y1 - cell * 0.18);
          ctx.lineTo(x1 - cell * 0.18, y0 + cell * 0.18);
        } else {
          ctx.moveTo(x0 + cell * 0.18, y0 + cell * 0.18);
          ctx.lineTo(x1 - cell * 0.18, y1 - cell * 0.18);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 0.85;
    }

    const block = { x0: gx(7), y0: gy(7), x1: gx(9), y1: gy(9) };
    drawCenterSymbol(ctx, null, block, ROBOT_COLORS_CSS);
    if (this.symbol) {
      const cx = (block.x0 + block.x1) / 2;
      const cy = (block.y0 + block.y1) / 2;
      const colour = this.symbol.shape === "vortex" ? "#ffffff" : ROBOT_COLORS_CSS[this.symbol.color as RobotColor];
      drawSymbol(ctx, cx, cy, (block.x1 - block.x0) * 0.27, this.symbol.shape, colour, 0, () => this.render());
    }
    ctx.globalAlpha = 1;

    if (this.quarters) {
      const thick = Math.min(block.x1 - block.x0, block.y1 - block.y0) * 0.11;
      const long = Math.min(block.x1 - block.x0, block.y1 - block.y0) * 0.55;
      const marks = [
        { corner: { x: block.x0, y: block.y0 }, dx: 1, dy: 1 },
        { corner: { x: block.x1, y: block.y0 }, dx: -1, dy: 1 },
        { corner: { x: block.x1, y: block.y1 }, dx: -1, dy: -1 },
        { corner: { x: block.x0, y: block.y1 }, dx: 1, dy: -1 },
      ];
      this.quarters.forEach((quarter, index) => {
        const mark = marks[index];
        if (!mark) return;
        const { x, y } = mark.corner;
        ctx.fillStyle = ROBOT_COLORS_CSS[quarter.color];
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = Math.max(1, thick * 0.25);
        ctx.beginPath();
        ctx.rect(mark.dx > 0 ? x : x - long, mark.dy > 0 ? y - thick : y, long, thick);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.rect(mark.dx > 0 ? x - thick : x, mark.dy > 0 ? y : y - long, thick, long);
        ctx.fill();
        ctx.stroke();
      });
    }

    if (this.showTargets && !this.showPhoto) {
      ctx.globalAlpha = 0.9;
      for (const mark of this.targets) {
        const cx = (gx(mark.cell.x) + gx(mark.cell.x + 1)) / 2;
        const cy = (gy(mark.cell.y) + gy(mark.cell.y + 1)) / 2;
        const colour = mark.colour === "any" ? "#f472b6" : ROBOT_COLORS_CSS[mark.colour];
        drawSymbol(ctx, cx, cy, cell * 0.3, mark.shape, colour, mark.rotation ?? 0, () => this.render());
      }
      ctx.globalAlpha = 1;
    }

    for (const color of ROBOT_COLORS) {
      const placed = this.robots[color];
      if (!placed && !this.showParked) continue;
      const position = placed ?? this.parked[color];
      if (!position) continue;
      const moving = this.moving && this.moving.colour === color ? this.moving : null;
      const centre = this.cellCenter(position);
      let center = centre;
      if (moving) {
        const from = this.cellCenter(moving.from);
        const to = this.cellCenter(moving.to);
        center = { x: from.x + (to.x - from.x) * moving.t, y: from.y + (to.y - from.y) * moving.t };
      }

      const beat = Math.abs(Math.sin((this.pulse / 20) * Math.PI));
      ctx.beginPath();
      ctx.arc(center.x, center.y, cell * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = ROBOT_COLORS_CSS[color];
      ctx.globalAlpha = placed ? 0.85 : 0.45 + 0.45 * beat;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = Math.max(2, cell * (placed ? 0.05 : 0.05 + 0.05 * beat));
      ctx.strokeStyle = placed ? "#f8fafc" : "#f8fafc";
      ctx.setLineDash(placed ? [] : [cell * 0.12, cell * 0.1]);
      ctx.stroke();
      ctx.setLineDash([]);
      if (this.highlighted?.colour === color && placed) {
        const progress = 1 - this.highlighted.ticks / 18;
        ctx.beginPath();
        ctx.arc(center.x, center.y, cell * (0.36 + 0.3 * progress), 0, Math.PI * 2);
        ctx.globalAlpha = 0.9 - 0.7 * progress;
        ctx.lineWidth = Math.max(3, cell * 0.06);
        ctx.strokeStyle = "#f8fafc";
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (!placed) {
        ctx.beginPath();
        ctx.arc(center.x, center.y, cell * (0.42 + 0.08 * beat), 0, Math.PI * 2);
        ctx.globalAlpha = 0.25 + 0.4 * beat;
        ctx.lineWidth = Math.max(2, cell * 0.03);
        ctx.strokeStyle = ROBOT_COLORS_CSS[color];
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    if (this.target) {
      const x0 = gx(this.target.x);
      const x1 = gx(this.target.x + 1);
      const y0 = gy(this.target.y);
      const y1 = gy(this.target.y + 1);
      const colour = this.targetColour === "any" ? "#f472b6" : ROBOT_COLORS_CSS[this.targetColour];
      const beat = Math.abs(Math.sin((this.pulse / 20) * Math.PI));
      const grow = cell * 0.06 * beat;
      ctx.lineWidth = Math.max(3, cell * (0.09 + 0.04 * beat));
      ctx.strokeStyle = "#0f172a";
      ctx.strokeRect(x0 + 1 - grow, y0 + 1 - grow, x1 - x0 - 2 + grow * 2, y1 - y0 - 2 + grow * 2);
      ctx.globalAlpha = 0.6 + 0.4 * beat;
      ctx.strokeStyle = colour;
      ctx.strokeRect(x0 + 4 - grow, y0 + 4 - grow, x1 - x0 - 8 + grow * 2, y1 - y0 - 8 + grow * 2);
      ctx.globalAlpha = 1;
    }

    if (!this.showCoords) return;

    ctx.font = `${Math.round(cell * 0.26)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < SIZE; i++) {
      const cx = (gx(i) + gx(i + 1)) / 2;
      const cy = (gy(i) + gy(i + 1)) / 2;
      for (const [text, px, py] of [
        [String(i), cx, cell * 0.22],
        [String(i), cell * 0.22, cy],
      ] as const) {
        ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
        ctx.fillRect(px - cell * 0.17, py - cell * 0.15, cell * 0.34, cell * 0.3);
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText(text, px, py);
      }
    }
    ctx.textAlign = "start";
    ctx.textBaseline = "alphabetic";
  }

  private onDown(event: PointerEvent): void {
    const cell = this.canvas.width / SIZE;
    const point = this.toCanvas(event);
    const x = Math.min(SIZE - 1, Math.max(0, Math.floor(point.x / cell)));
    const y = Math.min(SIZE - 1, Math.max(0, Math.floor(point.y / cell)));
    this.downCell = { x, y };
    this.moved = false;
    let nearest: RobotColor | null = null;
    let best = cell * 0.9;

    for (const color of ROBOT_COLORS) {
      const position = this.robots[color] ?? (this.showParked ? this.parked[color] : null);
      if (!position) continue;
      const center = this.cellCenter(position);
      const distance = Math.hypot(center.x - point.x, center.y - point.y);
      if (distance < best) {
        best = distance;
        nearest = color;
      }
    }
    if (!nearest) return;

    this.onPickUp?.();
    this.robots[nearest] = this.robots[nearest] ?? { ...this.parked[nearest] };
    this.drag = nearest;
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic events have no capture handle; dragging still works.
    }
    this.render();
  }

  private onMove(event: PointerEvent): void {
    this.moved = true;
    if (!this.drag) return;
    const point = this.toCanvas(event);
    const cell = this.canvas.width / SIZE;
    const x = Math.min(SIZE - 1, Math.max(0, Math.floor(point.x / cell)));
    const y = Math.min(SIZE - 1, Math.max(0, Math.floor(point.y / cell)));
    if ((x === 7 || x === 8) && (y === 7 || y === 8)) return;
    if (isCellTaken(this.robots, this.drag, { x, y })) return;
    this.robots[this.drag] = { x, y };
    this.render();
  }

  private onUp(): void {
    if (this.drag) {
      this.drag = null;
      this.onDrag();
      return;
    }
    const cell = this.downCell;
    this.downCell = null;
    if (this.moved || !cell) return;
    const inCentre = (cell.x === 7 || cell.x === 8) && (cell.y === 7 || cell.y === 8);
    if (inCentre) this.onCenterClick?.();
  }

  private cellCenter(position: Cell | null | undefined): { x: number; y: number } {
    const cell = this.canvas.width / SIZE;
    if (!position) return { x: cell / 2, y: cell / 2 };
    const grid = this.showPhoto ? this.grid : null;
    const left = grid?.xs[position.x] ?? position.x * cell;
    const right = grid?.xs[position.x + 1] ?? (position.x + 1) * cell;
    const top = grid?.ys[position.y] ?? position.y * cell;
    const bottom = grid?.ys[position.y + 1] ?? (position.y + 1) * cell;
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  }

  private toCanvas(event: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * this.canvas.height,
    };
  }
}

function emptyRobots(): Robots {
  return { red: null, yellow: null, green: null, blue: null, black: null };
}
