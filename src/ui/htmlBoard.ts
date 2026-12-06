import { ROBOT_COLORS, SIZE, isCellTaken, type Board, type Cell, type RobotColor } from "../solver/boardState";
import type { CenterSymbol } from "../cv/centerSymbol";
import type { Quarter } from "../cv/quarters";
import { quadrantSlot } from "../cv/quarters";
import { ROBOT_COLORS_CSS } from "./boardPreview";
import { arc, cellCentre } from "./attention";
import { HandCue } from "./handCue";
import { TrailCue } from "./trailCue";
import type { RobotSurface } from "./solutionPlayer";
import { symbolDataUrl } from "./symbols";
import { tokenTiltFor } from "./robotTilt";
import { robotPlateDataUrl } from "./robotPlate";
import { robotTokenDataUrl } from "./robotToken";
import { horizontalJoints, keepsCentreAccent, verticalJoints, wallExtent } from "./wallGeometry";

type Robots = Board["robots"];

const TARGET_SCALE = 0.7;
const LARGER_TARGETS = new Set(["circle", "moon", "square", "planet"]);

function targetScale(shape: string | undefined): number {
  const key = shape ?? "";
  if (key === "vortex") return 0.85;
  return LARGER_TARGETS.has(key) ? 0.82 : TARGET_SCALE;
}

const WALL_PLATE = "#5b6169";

const PLACK_SCALE = 0.9;
const ROBOT_SCALE = 0.94;

const RIM = 4;
const TRAVEL = 420;
const FADE = 160;
const SVG_NS = "http://www.w3.org/2000/svg";
const CUE_COLOUR = "#38bdf8";

function cueMode(): "trail" | "particle" | "hand" {
  const asked = new URLSearchParams(window.location.search).get("cue");
  return asked === "particle" || asked === "hand" ? asked : "trail";
}

function reduceMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function bordersCentre(x: number, y: number, horizontal: boolean): boolean {
  return horizontal ? y >= 7 && y <= 9 && x >= 7 && x <= 8 : x >= 7 && x <= 9 && y >= 7 && y <= 8;
}

function outerPercent(value: number): number {
  return RIM + (value * (100 - 2 * RIM)) / 100;
}

function lightSide(x: number, y: number): string {
  return `${x < SIZE / 2 ? "l" : "r"}${y < SIZE / 2 ? "t" : "b"}`;
}

interface TargetMark {
  cell: { x: number; y: number };
  colour: RobotColor | "any";
  shape?: string;
  rotation?: number;
}

function imageUrl(image: ImageData): string {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d")?.putImageData(image, 0, 0);
  return canvas.toDataURL("image/jpeg", 0.8);
}

/**
 * The board as DOM: a cell grid, walls, targets and robots as elements, so the
 * look can come from CSS and a robot is dragged by dragging its element.
 */
export class HtmlBoard implements RobotSurface {
  private robots: Robots = { red: null, yellow: null, black: null, green: null, blue: null };
  private placks: Robots = { red: null, yellow: null, black: null, green: null, blue: null };
  private plackTokens = new Map<RobotColor, HTMLElement>();
  private robotTokens = new Map<RobotColor, HTMLImageElement>();
  private board: Board | null = null;
  private symbol: CenterSymbol | null = null;
  private quarters: readonly Quarter[] | null = null;
  private targets: TargetMark[] = [];
  private target: { cell: { x: number; y: number }; colour: RobotColor | "any" } | null = null;
  private mirrors: Array<{ x: number; y: number; left: boolean; colour: RobotColor }> = [];
  private showPhoto = true;
  private showCoords = false;
  private showParked = true;
  private showTargets = false;
  private moving: { colour: RobotColor; from: Cell; to: Cell; t: number } | null = null;
  private parked = {} as Record<RobotColor, Cell>;
  private field: HTMLElement | null = null;
  private drag: { colour: RobotColor; from: Cell; moved: boolean; token: HTMLImageElement; parked: boolean } | null =
    null;
  private centreDown = false;
  private attentionLayer: SVGSVGElement | null = null;
  private hand: HandCue | null = null;
  private trail: TrailCue | null = null;
  private trailFadeMs = 1200;
  private attentionRun = 0;
  private readonly layers = {
    photo: "hb-photo",
    cells: "hb-cells",
    walls: "hb-walls",
    centres: "hb-centre",
    targets: "hb-targets",
    frame: "hb-frame",
    coords: "hb-coords",
    mirrors: "hb-mirrors",
    placks: "hb-placks",
    robots: "hb-robots",
  };

  constructor(
    private readonly root: HTMLElement,
    private readonly onDrag: () => void,
    private readonly onPickUp?: () => void,
    private readonly onCenterClick?: () => void,
  ) {
    root.classList.add("html-board");
    root.addEventListener("pointerdown", (event) => this.onDown(event));
    root.addEventListener("pointermove", (event) => this.onMove(event));
    root.addEventListener("pointerup", () => this.onUp());
    root.addEventListener("pointercancel", () => this.onUp());
  }

  destroy(): void {
    this.root.replaceChildren();
  }

  setRobots(image: ImageData, board: Board, symbol?: CenterSymbol | null, quarters?: readonly Quarter[] | null): void {
    this.board = board;
    this.symbol = symbol ?? null;
    this.quarters = quarters ?? null;
    this.robots = { ...board.robots };
    this.placks = { ...board.robots };
    this.assignParking();
    this.root.style.aspectRatio = `${image.width} / ${image.height}`;
    this.build(imageUrl(image));
    this.render();
  }

  setRobotsOnly(robots: Robots, syncPlacks = true): void {
    this.robots = { ...robots };
    if (syncPlacks) this.placks = { ...robots };
    this.assignParking();
    // A rebuild mid-drag replaces the captured element and freezes the token.
    if (this.drag) return;
    if (syncPlacks) this.renderPlacks();
    this.renderRobots();
  }

  setPlacks(placks: Robots): void {
    this.placks = { ...placks };
    this.renderPlacks();
  }

  getRobots(): Robots {
    return { ...this.robots };
  }

  reset(): void {
    this.robots = { red: null, yellow: null, black: null, green: null, blue: null };
    this.placks = { red: null, yellow: null, black: null, green: null, blue: null };
    this.plackTokens.clear();
    this.robotTokens.clear();
    this.parked = {} as Record<RobotColor, Cell>;
    this.board = null;
    this.field = null;
    this.root.replaceChildren();
  }

  setMirrors(list: Array<{ x: number; y: number; left: boolean; colour: RobotColor }> | null | undefined): void {
    this.mirrors = Array.isArray(list) ? list : [];
    this.render();
  }

  setCenterSymbol(symbol: CenterSymbol | null): void {
    this.symbol = symbol;
    this.render();
  }

  setShowPhoto(show: boolean): void {
    this.showPhoto = show;
    this.render();
  }

  setShowCoords(show: boolean): void {
    this.showCoords = show;
    this.render();
  }

  setShowParked(show: boolean): void {
    this.showParked = show;
    this.render();
  }

  setTargets(list: TargetMark[], show: boolean): void {
    this.targets = list;
    this.showTargets = show;
    this.render();
  }

  setTarget(cell: { x: number; y: number } | null, colour: RobotColor | "any" = "any"): void {
    this.target = cell ? { cell, colour } : null;
    this.render();
  }

  /**
   * A dot flies from the robot that just moved to the one about to move, leaving a
   * trail that fades after it lands, so the eye is already on the right piece.
   */
  attention(from: Cell | null, to: Cell): Promise<void> {
    const layer = this.attentionLayer;
    if (!layer || reduceMotion() || cueMode() === "trail") return Promise.resolve();
    if (cueMode() === "hand") return this.handCue(from, to);
    const run = ++this.attentionRun;
    for (const running of layer.getAnimations({ subtree: true })) running.cancel();
    const { points } = arc(from, to);
    const head = points[0];
    const paint = CUE_COLOUR;

    const trail = document.createElementNS(SVG_NS, "path");
    trail.setAttribute("d", points.map((point, i) => `${i ? "L" : "M"}${point.x} ${point.y}`).join(" "));
    trail.setAttribute("class", "hb-attention-trail");
    trail.style.stroke = paint;

    const dot = document.createElementNS(SVG_NS, "circle");
    dot.setAttribute("r", "0.17");
    dot.setAttribute("cx", String(head.x));
    dot.setAttribute("cy", String(head.y));
    dot.setAttribute("class", "hb-attention-head");
    dot.style.fill = paint;

    layer.replaceChildren(trail, dot);
    const length = trail.getTotalLength();
    trail.style.strokeDasharray = `${length}`;
    const travel = dot.animate(
      points.map((point) => ({
        transform: `translate(${point.x - head.x}px, ${point.y - head.y}px)`,
      })),
      { duration: TRAVEL, easing: "ease-in-out", fill: "forwards" },
    );
    trail.animate([{ strokeDashoffset: `${length}` }, { strokeDashoffset: "0" }], {
      duration: TRAVEL,
      easing: "ease-in-out",
      fill: "forwards",
    });
    return travel.finished.then(
      () => this.fadeAttention(layer, [trail, dot], run),
      () => undefined,
    );
  }

  /** The hand flies to the piece, closes on it and stays for the move. */
  private handCue(from: Cell | null, to: Cell): Promise<void> {
    const hand = this.hand;
    if (!hand) return Promise.resolve();
    hand.show();
    const start = from ? cellCentre(from) : cellCentre({ x: SIZE / 2 - 0.5, y: SIZE / 2 - 0.5 });
    return hand.travel(start, cellCentre(to)).then(() => hand.grip());
  }

  /** A finished stroke lives this long; the player sets it to three moves' worth. */
  setTrailFade(ms: number): void {
    this.trailFadeMs = Math.max(120, Math.round(ms));
    this.trail?.setFade(this.trailFadeMs);
  }

  private newTrail(layer: SVGSVGElement): TrailCue {
    const trail = new TrailCue(layer);
    trail.setFade(this.trailFadeMs);
    return trail;
  }

  /** Puts the hand away when playback stops or the board jumps. */
  endCue(): void {
    this.attentionRun++;
    this.attentionLayer?.replaceChildren();
    this.trail = this.attentionLayer ? this.newTrail(this.attentionLayer) : null;
    if (this.hand) this.attentionLayer?.append(this.hand.element);
    this.hand?.hide();
  }

  /** The trail fades out as a whole, so the layer itself stays fully opaque. */
  private fadeAttention(layer: SVGSVGElement, parts: SVGElement[], run: number): Promise<void> {
    const fades = parts.map((part) =>
      part.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE, fill: "forwards" }),
    );
    return Promise.all(fades.map((fade) => fade.finished.catch(() => undefined))).then(() => {
      if (run === this.attentionRun) layer.replaceChildren();
    });
  }

  setMoving(moving: { colour: RobotColor; from: Cell; to: Cell; t: number } | null): void {
    this.moving = moving;
    this.moveHand(moving);
    if (this.drag) return;
    this.renderRobots();
  }

  private moveHand(moving: { colour: RobotColor; from: Cell; to: Cell; t: number } | null): void {
    if (moving?.from && moving.to) {
      const at = cellCentre(moving.from);
      const end = cellCentre(moving.to);
      const point = { x: at.x + (end.x - at.x) * moving.t, y: at.y + (end.y - at.y) * moving.t };
      this.hand?.place(point);
      this.trail?.follow(point, ROBOT_COLORS_CSS[moving.colour]);
      return;
    }
    if (this.hand?.isGripping) this.hand.release();
    this.trail?.end();
  }

  cellFromClient(clientX: number, clientY: number): Cell | null {
    const rect = this.fieldRect();
    const x = (clientX - rect.left) / rect.width;
    const y = (clientY - rect.top) / rect.height;
    if (x < 0 || y < 0 || x >= 1 || y >= 1) return null;
    const cell = { x: Math.floor(x * SIZE), y: Math.floor(y * SIZE) };
    if ((cell.x === 7 || cell.x === 8) && (cell.y === 7 || cell.y === 8)) return null;
    if (isCellTaken(this.robots, this.drag?.colour ?? null, cell)) return null;
    return cell;
  }

  place(colour: RobotColor, cell: Cell): boolean {
    if (isCellTaken(this.robots, colour, cell)) return false;
    this.robots[colour] = cell;
    this.placks[colour] = cell;
    this.assignParking();
    this.render();
    return true;
  }

  remove(colour: RobotColor): void {
    this.robots[colour] = null;
    this.placks[colour] = null;
    this.assignParking();
    this.render();
  }

  highlight(colour: RobotColor): void {
    const token = this.root.querySelector<HTMLElement>(`.hb-robot[data-colour="${colour}"]`);
    token?.classList.remove("flash");
    if (token) {
      void token.offsetWidth;
      token.classList.add("flash");
    }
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

  private build(photo: string): void {
    this.root.replaceChildren();
    this.plackTokens.clear();
    this.robotTokens.clear();
    this.root.style.setProperty("--rim", `${RIM}%`);
    const field = document.createElement("div");
    field.className = "hb-field";
    this.root.append(field);
    this.field = field;
    const layer = (name: string, className: string): HTMLElement => {
      const div = document.createElement("div");
      div.className = className;
      div.dataset.layer = name;
      field.append(div);
      return div;
    };
    const photoLayer = layer(this.layers.photo, "hb-layer hb-photo");
    const img = document.createElement("img");
    img.src = photo;
    img.alt = "";
    photoLayer.append(img);
    for (const name of [
      this.layers.cells,
      this.layers.targets,
      this.layers.walls,
      this.layers.mirrors,
      this.layers.centres,
      this.layers.frame,
      this.layers.placks,
      this.layers.robots,
    ]) {
      layer(name, `hb-layer ${name}`);
    }
    const attention = document.createElementNS(SVG_NS, "svg");
    attention.setAttribute("class", "hb-layer hb-attention");
    attention.setAttribute("viewBox", `0 0 ${SIZE} ${SIZE}`);
    attention.setAttribute("preserveAspectRatio", "none");
    field.append(attention);
    this.attentionLayer = attention;
    this.trail = this.newTrail(attention);
    this.hand = new HandCue(document.createElementNS(SVG_NS, "g"));
    this.hand.element.style.color = CUE_COLOUR;
    this.hand.hide();
    attention.append(this.hand.element);
    const coords = document.createElement("div");
    coords.className = `hb-layer ${this.layers.coords}`;
    coords.dataset.layer = this.layers.coords;
    this.root.append(coords);
  }

  private layer(name: string): HTMLElement | null {
    return this.root.querySelector<HTMLElement>(`.${name}`);
  }

  private render(): void {
    if (!this.board) return;
    this.renderPhoto();
    this.renderCells();
    this.renderWalls();
    this.renderMirrors();
    this.renderCentre();
    this.renderTargets();
    this.renderFrame();
    this.renderCoords();
    this.renderPlacks();
    this.renderRobots();
  }

  private axis(index: number): number {
    return (index / SIZE) * 100;
  }

  private cellRect(cell: { x: number; y: number }): { left: number; top: number; width: number; height: number } {
    const left = this.axis(cell.x);
    const right = this.axis(cell.x + 1);
    const top = this.axis(cell.y);
    const bottom = this.axis(cell.y + 1);
    return { left, top, width: right - left, height: bottom - top };
  }

  private fieldRect(): DOMRect {
    return (this.field ?? this.root).getBoundingClientRect();
  }

  private renderPhoto(): void {
    const layer = this.layer(this.layers.photo);
    layer?.classList.toggle("hidden", !this.showPhoto);
    this.root.classList.toggle("photo-view", this.showPhoto);
  }

  private renderCells(): void {
    const layer = this.layer(this.layers.cells);
    if (!layer) return;
    if (layer.childElementCount === 0) {
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const cell = document.createElement("div");
          cell.className = (x + y) % 2 === 1 ? "hb-cell alt" : "hb-cell";
          cell.dataset.quadrant = this.quarterOf(x, y) ?? "";
          cell.dataset.light = lightSide(x, y);
          this.positionCell(cell, { x, y });
          layer.append(cell);
        }
      }
    }
    layer.classList.toggle("hidden", this.showPhoto);
  }

  private quarterOf(x: number, y: number): string | null {
    if (!this.quarters?.length) return null;
    return this.quarters[quadrantSlot(x, y)]?.color ?? null;
  }

  private positionCell(element: HTMLElement, cell: { x: number; y: number }): void {
    const rect = this.cellRect(cell);
    element.style.left = `${rect.left}%`;
    element.style.top = `${rect.top}%`;
    element.style.width = `${rect.width}%`;
    element.style.height = `${rect.height}%`;
  }

  private renderWalls(): void {
    const layer = this.layer(this.layers.walls);
    if (!layer || !this.board) return;
    layer.replaceChildren();
    const board = this.board;
    const accent = (bar: HTMLElement, x: number, y: number, horizontal: boolean): HTMLElement => {
      const colour =
        bordersCentre(x, y, horizontal) && keepsCentreAccent({ horizontal, x, y })
          ? this.accentAt(Math.min(x, 8), Math.min(y, 8))
          : WALL_PLATE;
      bar.style.setProperty("--accent", colour);
      return bar;
    };

    for (let row = 0; row <= SIZE; row++) {
      for (let x = 0; x < SIZE; x++) {
        if (row !== 0 && row !== SIZE && !(board.hWalls[row] & (1 << x))) continue;
        const joints = horizontalJoints(board, x, row);
        const span = wallExtent(this.axis(x), this.axis(x + 1), joints.start, joints.end);
        const bar = document.createElement("div");
        bar.className = "hb-wall hb-wall-h";
        bar.style.left = `${span.start}%`;
        bar.style.top = `${this.axis(row)}%`;
        bar.style.width = `${span.end - span.start}%`;
        if (row === 0 || row === SIZE) bar.classList.add("hb-edge");
        layer.append(accent(bar, x, row, true));
      }
    }
    for (let col = 0; col <= SIZE; col++) {
      for (let y = 0; y < SIZE; y++) {
        if (col !== 0 && col !== SIZE && !(board.vWalls[col] & (1 << y))) continue;
        const joints = verticalJoints(board, col, y);
        const span = wallExtent(this.axis(y), this.axis(y + 1), joints.start, joints.end);
        const bar = document.createElement("div");
        bar.className = "hb-wall hb-wall-v";
        bar.style.left = `${this.axis(col)}%`;
        bar.style.top = `${span.start}%`;
        bar.style.height = `${span.end - span.start}%`;
        if (col === 0 || col === SIZE) bar.classList.add("hb-edge");
        layer.append(accent(bar, col, y, false));
      }
    }
    layer.classList.toggle("photo", this.showPhoto);
  }

  private accentAt(x: number, y: number): string {
    const quarter = this.quarterOf(x, y);
    return quarter ? ROBOT_COLORS_CSS[quarter as RobotColor] : WALL_PLATE;
  }

  private renderMirrors(): void {
    const layer = this.layer(this.layers.mirrors);
    if (!layer) return;
    layer.replaceChildren();
    layer.classList.toggle("hidden", this.showPhoto);
    for (const mirror of this.mirrors) {
      const rect = this.cellRect({ x: mirror.x, y: mirror.y });
      const line = document.createElement("div");
      line.className = "hb-mirror";
      line.style.left = `${rect.left + rect.width / 2}%`;
      line.style.top = `${rect.top + rect.height / 2}%`;
      line.style.width = `${Math.min(rect.width, rect.height) * 1.05}%`;
      line.style.setProperty("--mirror", ROBOT_COLORS_CSS[mirror.colour]);
      line.style.transform = `translate(-50%, -50%) rotate(${mirror.left ? 45 : -45}deg)`;
      layer.append(line);
    }
  }

  private renderCentre(): void {
    const layer = this.layer(this.layers.centres);
    if (!layer) return;
    layer.replaceChildren();
    const rect = this.cellRect({ x: 7, y: 7 });
    const right = this.axis(9);
    const bottom = this.axis(9);
    const block = document.createElement("div");
    block.className = "hb-centre-block";
    block.style.left = `${rect.left}%`;
    block.style.top = `${rect.top}%`;
    block.style.width = `${right - rect.left}%`;
    block.style.height = `${bottom - rect.top}%`;
    if (this.symbol) {
      const img = document.createElement("img");
      img.className = "hb-centre-symbol";
      img.src = symbolDataUrl(
        this.symbol.shape,
        ROBOT_COLORS_CSS[this.symbol.color as RobotColor] ?? "#e2e8f0",
        0,
        false,
      );
      img.alt = "";
      block.append(img);
    }
    layer.append(block);
  }

  private renderTargets(): void {
    const layer = this.layer(this.layers.targets);
    if (!layer) return;
    layer.replaceChildren();
    layer.classList.toggle("hidden", !this.showTargets || this.showPhoto);
    for (const mark of this.targets) {
      const rect = this.cellRect(mark.cell);
      const colour = mark.colour === "any" ? "#f472b6" : ROBOT_COLORS_CSS[mark.colour];
      const img = document.createElement("img");
      img.className = "hb-target";
      img.src = symbolDataUrl(mark.shape, colour, mark.rotation ?? 0);
      img.alt = "";
      img.style.left = `${rect.left + rect.width / 2}%`;
      img.style.top = `${rect.top + rect.height / 2}%`;
      img.style.width = `${Math.min(rect.width, rect.height) * targetScale(mark.shape)}%`;
      layer.append(img);
    }
  }

  private renderFrame(): void {
    const layer = this.layer(this.layers.frame);
    if (!layer) return;
    layer.replaceChildren();
    if (!this.target) return;
    const rect = this.cellRect(this.target.cell);
    const frame = document.createElement("div");
    frame.className = "hb-target-frame";
    frame.style.left = `${rect.left}%`;
    frame.style.top = `${rect.top}%`;
    frame.style.width = `${rect.width}%`;
    frame.style.height = `${rect.height}%`;
    const colour = this.target.colour === "any" ? "#f472b6" : ROBOT_COLORS_CSS[this.target.colour];
    frame.style.setProperty("--frame-colour", colour);

    const halo = document.createElement("div");
    halo.className = "hb-target-halo";
    halo.style.left = `${rect.left}%`;
    halo.style.top = `${rect.top}%`;
    halo.style.width = `${rect.width}%`;
    halo.style.height = `${rect.height}%`;
    halo.style.setProperty("--frame-colour", colour);
    layer.append(frame, halo);
  }

  private renderCoords(): void {
    const layer = this.layer(this.layers.coords);
    if (!layer) return;
    layer.replaceChildren();
    layer.classList.toggle("hidden", !this.showCoords);
    for (let i = 0; i < SIZE; i++) {
      const top = document.createElement("span");
      top.className = "hb-coord hb-coord-x";
      top.textContent = String(i);
      top.style.left = `${outerPercent((this.axis(i) + this.axis(i + 1)) / 2)}%`;
      layer.append(top);
      const side = document.createElement("span");
      side.className = "hb-coord hb-coord-y";
      side.textContent = String(i);
      side.style.top = `${outerPercent((this.axis(i) + this.axis(i + 1)) / 2)}%`;
      layer.append(side);
    }
  }

  private renderPlacks(): void {
    const layer = this.layer(this.layers.placks);
    if (!layer) return;
    for (const colour of ROBOT_COLORS) {
      const cell = this.placks[colour];
      if (!cell) {
        this.plackTokens.get(colour)?.remove();
        this.plackTokens.delete(colour);
        continue;
      }
      const plate = this.ensurePlack(colour);
      if (plate) this.positionPlack(plate, cell);
    }
  }

  private ensurePlack(colour: RobotColor): HTMLElement | null {
    const existing = this.plackTokens.get(colour);
    if (existing) return existing;
    const layer = this.layer(this.layers.placks);
    if (!layer) return null;
    const plate = document.createElement("img");
    plate.className = "hb-plack";
    plate.dataset.colour = colour;
    plate.draggable = false;
    plate.alt = "";
    plate.src = robotPlateDataUrl(ROBOT_COLORS_CSS[colour]);
    layer.append(plate);
    this.plackTokens.set(colour, plate);
    return plate;
  }

  private positionPlack(plate: HTMLElement, cell: Cell): void {
    const rect = this.cellRect(cell);
    const left = rect.left + rect.width / 2;
    const top = rect.top + rect.height / 2;
    const px = ((this.field?.clientWidth ?? this.root.clientWidth) / SIZE) * PLACK_SCALE;
    plate.style.left = `${left}%`;
    plate.style.top = `${top}%`;
    plate.style.width = `${px}px`;
    plate.style.height = `${px}px`;
  }

  private renderRobots(): void {
    const layer = this.layer(this.layers.robots);
    if (!layer) return;
    for (const colour of ROBOT_COLORS) {
      const placed = this.robots[colour];
      const position = placed ?? this.parked[colour];
      if (!position || (!placed && !this.showParked)) {
        this.robotTokens.get(colour)?.remove();
        this.robotTokens.delete(colour);
        continue;
      }
      const token = this.robotToken(layer, colour, Boolean(placed));
      this.positionRobot(token, colour, position, placed ? ROBOT_SCALE : PLACK_SCALE);
    }
  }

  private robotToken(layer: HTMLElement, colour: RobotColor, placed: boolean): HTMLImageElement {
    const kind = placed ? "robot" : "plate";
    const existing = this.robotTokens.get(colour);
    if (existing) {
      if (existing.dataset.kind !== kind) this.paintToken(existing, colour, placed);
      return existing;
    }
    const token = document.createElement("img");
    this.paintToken(token, colour, placed);
    layer.append(token);
    this.robotTokens.set(colour, token);
    return token;
  }

  private paintToken(token: HTMLImageElement, colour: RobotColor, placed: boolean): void {
    const fill = ROBOT_COLORS_CSS[colour];
    token.className = `hb-robot${placed ? "" : " parked"}`;
    token.dataset.colour = colour;
    token.dataset.kind = placed ? "robot" : "plate";
    token.draggable = false;
    token.alt = "";
    token.src = placed ? robotTokenDataUrl(fill) : robotPlateDataUrl(fill);
    token.style.setProperty("--tilt", placed ? `${tokenTiltFor(colour)}deg` : "0deg");
  }

  private positionRobot(token: HTMLElement, colour: RobotColor, fallback: Cell, scale = ROBOT_SCALE): void {
    const moving = this.moving && this.moving.colour === colour ? this.moving : null;
    const from = this.cellRect(moving?.from ?? fallback);
    const to = this.cellRect(moving?.to ?? fallback);
    const t = moving ? moving.t : 0;
    const left = from.left + from.width / 2 + (to.left + to.width / 2 - (from.left + from.width / 2)) * t;
    const top = from.top + from.height / 2 + (to.top + to.height / 2 - (from.top + from.height / 2)) * t;
    const px = ((this.field?.clientWidth ?? this.root.clientWidth) / SIZE) * scale;
    token.style.left = `${left}%`;
    token.style.top = `${top}%`;
    token.style.width = `${px}px`;
    token.style.height = `${px}px`;
  }

  private onDown(event: PointerEvent): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>(".hb-robot, .hb-plack");
    const robot = target?.dataset.colour
      ? this.root.querySelector<HTMLImageElement>(`.hb-robot[data-colour="${target.dataset.colour}"]`)
      : null;
    if (!target || !robot) {
      this.centreDown = this.centreCellAt(event.clientX, event.clientY);
      return;
    }
    this.centreDown = false;
    const colour = target.dataset.colour as RobotColor;
    const parked = this.robots[colour] === null;
    const start = this.robots[colour] ?? this.parked[colour] ?? null;
    if (!start) return;
    this.robots[colour] = start;
    if (!parked) {
      this.placks[colour] = start;
      const plate = this.plackTokens.get(colour);
      if (plate) this.positionPlack(plate, start);
    }
    this.drag = { colour, from: start, moved: false, token: robot, parked };
    this.onPickUp?.();
    try {
      robot.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that already ended, or a synthetic event, cannot be captured.
    }
  }

  private onMove(event: PointerEvent): void {
    if (!this.drag) return;
    const cell = this.cellFromClient(event.clientX, event.clientY);
    if (!cell) return;
    const { colour } = this.drag;
    this.drag.moved = true;
    if (this.drag.parked) {
      this.drag.parked = false;
      this.paintToken(this.drag.token, colour, true);
    }
    this.robots[colour] = cell;
    this.placks[colour] = cell;
    const plate = this.ensurePlack(colour);
    if (plate) this.positionPlack(plate, cell);
    // Move the captured element itself; replacing it would drop the pointer.
    const moving = this.moving;
    this.moving = null;
    this.positionRobot(this.drag.token, colour, cell);
    this.moving = moving;
  }

  private centreCellAt(clientX: number, clientY: number): boolean {
    const rect = this.fieldRect();
    const x = Math.floor(((clientX - rect.left) / rect.width) * SIZE);
    const y = Math.floor(((clientY - rect.top) / rect.height) * SIZE);
    return (x === 7 || x === 8) && (y === 7 || y === 8);
  }

  private onUp(): void {
    if (!this.drag && this.centreDown) {
      this.centreDown = false;
      this.onCenterClick?.();
      return;
    }
    this.centreDown = false;
    if (!this.drag) return;
    const { colour, moved, parked } = this.drag;
    this.drag = null;
    if (moved) this.onDrag();
    else if (parked) {
      this.robots[colour] = null;
      this.placks[colour] = null;
    }
    this.renderPlacks();
    this.renderRobots();
  }
}
