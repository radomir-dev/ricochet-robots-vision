import type { Board, Cell, RobotColor, TargetColor } from "./solver/boardState";
import { TARGET_COLORS } from "./solver/boardState";
import type { CenterSymbol } from "./cv/centerSymbol";
import type { Point } from "./cv/homography";
import { BoardPreview, ROBOT_COLORS_CSS } from "./ui/boardPreview";
import { CornerPicker } from "./ui/cornerPicker";
import "./styles.css";

const ROBOT_ORDER: RobotColor[] = ["black", "red", "green", "yellow", "blue"];

interface Scan {
  corners: Point[];
  board: { hWalls: number[]; vWalls: number[]; robots: Board["robots"] };
  quarters: Array<{ id: string; color: string }>;
  centerSymbol: (CenterSymbol & { cell: Cell }) | null;
  centerOffset: Cell;
  targets: Array<{ label: string; cell: Cell; colour: RobotColor | "any" }>;
  chosen: number;
  link: string | null;
  solution: { moves: number; steps?: Array<{ robot: number; direction: string; path?: Cell[]; robots: Array<Cell | null> }> } | null;
  warped: string;
}

function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`${selector} is missing from the page`);
  return element;
}

const photoInput = required<HTMLInputElement>("#photo-input");
const photoCanvas = required<HTMLCanvasElement>("#photo");
const scanButton = required<HTMLButtonElement>("#scan");
const scanStatus = required<HTMLParagraphElement>("#scan-status");
const boardStep = required<HTMLElement>("#board-step");
const boardCanvas = required<HTMLCanvasElement>("#board");
const flatCanvas = required<HTMLCanvasElement>("#flat");
const colorPicker = required<HTMLDivElement>("#colors");
const solveButton = required<HTMLButtonElement>("#solve");
const solveStatus = required<HTMLParagraphElement>("#solve-status");
const solverLink = required<HTMLAnchorElement>("#solver-link");

const preview = new BoardPreview(boardCanvas);

let file: string | null = null;
let scan: Scan | null = null;
let picker: CornerPicker | null = null;
let board: Board | null = null;
let selectedColour: TargetColor = "red";
let target: { colour: RobotColor | "any"; cell: Cell } | null = null;
let timer = 0;

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, body === undefined
    ? undefined
    : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(await response.text());
  return response.json() as Promise<T>;
}

function uploadName(blob: Blob): string {
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  const type = blob.type.includes("png") ? "png" : "jpg";
  return `upload-${stamp}-${Math.random().toString(36).slice(2, 6)}.${type}`;
}

photoInput.addEventListener("change", () => {
  const picked = photoInput.files?.[0];
  if (!picked) return;
  scanStatus.textContent = "Opening photo…";
  const url = URL.createObjectURL(picked);
  const image = new Image();
  image.onload = async () => {
    photoCanvas.hidden = false;
    picker?.destroy();
    picker = new CornerPicker(photoCanvas, image, insetCorners(image.naturalWidth, image.naturalHeight), onCornersMoved);
    URL.revokeObjectURL(url);
    scanStatus.textContent = "Uploading…";
    try {
      const name = uploadName(picked);
      const response = await fetch(`/api/upload?name=${encodeURIComponent(name)}`, { method: "POST", body: picked });
      if (!response.ok) throw new Error(await response.text());
      file = name;
      await runScan(null);
    } catch (error) {
      scanStatus.textContent = `Upload failed: ${String(error)}`;
    }
  };
  image.src = url;
});

scanButton.addEventListener("click", () => {
  if (!picker) return;
  void runScan(picker.corners);
});

function onCornersMoved(): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    if (picker) void runScan(picker.corners);
  }, 250);
}

async function runScan(corners: Point[] | null): Promise<void> {
  if (!file) return;
  scanButton.disabled = true;
  scanStatus.textContent = "Reading board…";
  try {
    const result = await api<Scan>("/api/scan", { file, corners });
    scan = result;
    if (picker && corners === null) picker.corners.splice(0, 4, ...result.corners);
    board = {
      hWalls: Uint16Array.from(result.board.hWalls),
      vWalls: Uint16Array.from(result.board.vWalls),
      robots: result.board.robots,
    };
    render();
  } catch (error) {
    scanStatus.textContent = `Scan failed: ${String(error)}`;
  } finally {
    scanButton.disabled = false;
  }
}

function render(): void {
  if (!scan || !board) return;
  boardStep.hidden = false;
  flatCanvas.width = 800;
  flatCanvas.height = 800;
  const image = new Image();
  image.onload = () => {
    const ctx = flatCanvas.getContext("2d");
    ctx?.drawImage(image, 0, 0, flatCanvas.width, flatCanvas.height);
  };
  image.src = scan.warped;

  preview.setBoard(board);
  preview.setCenterSymbol(scan.centerSymbol);

  const chosen = scan.targets[scan.chosen];
  target = chosen ? { colour: chosen.colour, cell: chosen.cell } : null;
  if (target) {
    const colour = target.colour === "any" || target.colour === "black" ? targetRobot(board) : target.colour;
    preview.setTarget({ color: colour, cell: target.cell });
  }

  const symbol = scan.centerSymbol;
  const label = !symbol ? "none" : symbol.shape === "vortex" ? "vortex" : `${symbol.color} ${symbol.shape}`;
  const off = Math.max(Math.abs(scan.centerOffset.x), Math.abs(scan.centerOffset.y));
  const warning = off > 0.5 ? " The centre block sits off centre, so the corners are probably wrong." : "";
  scanStatus.textContent = `Detected ${Object.values(board.robots).filter(Boolean).length} of 5 robots · center: ${label}.${warning}`;

  applySolution(scan.solution);
  updateControls();
}

function targetRobot(current: Board): TargetColor {
  return TARGET_COLORS.find((colour) => current.robots[colour] !== null) ?? "red";
}

function applySolution(solution: Scan["solution"]): void {
  solverLink.hidden = !scan?.link;
  if (scan?.link) solverLink.href = scan.link;
  const steps = solution?.steps ?? [];
  if (!solution) {
    preview.setPath([]);
    solveStatus.textContent = "";
    return;
  }
  preview.setPath(steps.map((step) => ({
    color: ROBOT_ORDER[step.robot],
    from: step.path?.[0] ?? scan!.board.robots[ROBOT_ORDER[step.robot]] ?? { x: 0, y: 0 },
    to: step.path?.[step.path.length - 1] ?? { x: 0, y: 0 },
  })));
  solveStatus.textContent = solution.moves === 0 ? "That robot is already on the target." : `${solution.moves} moves`;
}

for (const colour of TARGET_COLORS) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "swatch";
  button.style.background = ROBOT_COLORS_CSS[colour];
  button.ariaLabel = colour;
  button.addEventListener("click", () => {
    selectedColour = colour;
    paintPicker();
    if (target) {
      target = { ...target, colour: selectedColour };
      preview.setTarget({ color: selectedColour, cell: target.cell });
      void resolveTarget();
    }
    updateControls();
  });
  colorPicker.append(button);
}
paintPicker();

preview.onPick = (cell) => {
  if (!board) return;
  target = { colour: selectedColour, cell };
  preview.setTarget({ color: selectedColour, cell });
  void resolveTarget();
  updateControls();
};

solveButton.addEventListener("click", () => void resolveTarget());

async function resolveTarget(): Promise<void> {
  if (!scan || !target) return;
  solveButton.disabled = true;
  solveStatus.textContent = "Solving…";
  try {
    const result = await api<{ link: string | null; solution: Scan["solution"] }>("/api/solve", {
      board: { hWalls: scan.board.hWalls, vWalls: scan.board.vWalls, robots: scan.board.robots },
      quarters: scan.quarters,
      target: { label: `${target.colour}`, cell: target.cell, colour: target.colour },
    });
    scan.link = result.link;
    scan.solution = result.solution;
    applySolution(result.solution);
  } catch (error) {
    solveStatus.textContent = `Solve failed: ${String(error)}`;
  } finally {
    solveButton.disabled = false;
  }
}

function paintPicker(): void {
  for (const button of colorPicker.children)
    button.classList.toggle("selected", (button as HTMLElement).ariaLabel === selectedColour);
}

function updateControls(): void {
  solveButton.disabled = !board || !target;
}

function insetCorners(width: number, height: number): Point[] {
  const inset = 0.06;
  return [
    { x: width * inset, y: height * inset },
    { x: width * (1 - inset), y: height * inset },
    { x: width * (1 - inset), y: height * (1 - inset) },
    { x: width * inset, y: height * (1 - inset) },
  ];
}
