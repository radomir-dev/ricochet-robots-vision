import { parseBoardWithQuarters } from "./cv/boardParser";
import { warp } from "./cv/homography";
import { TARGET_COLORS, type Board, type Target, type TargetColor } from "./solver/boardState";
import type { SolveRequest, SolveResponse } from "./solver/solver";
import { BoardPreview, ROBOT_COLORS_CSS, robotCount } from "./ui/boardPreview";
import { CornerPicker } from "./ui/cornerPicker";
import "./styles.css";

const WORK_SIZE = 800;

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

const preview = new BoardPreview(boardCanvas);
const worker = new Worker(new URL("./solver/solver.worker.ts", import.meta.url), { type: "module" });

let picker: CornerPicker | null = null;
let board: Board | null = null;
let target: Target | null = null;
let selectedColor: TargetColor = "red";
let requestId = 0;

photoInput.addEventListener("change", () => {
  const file = photoInput.files?.[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    photoCanvas.hidden = false;
    picker?.destroy();
    picker = new CornerPicker(photoCanvas, image);
    scanButton.disabled = false;
    scanStatus.textContent = "Drag the four handles onto the board corners, then scan.";
    URL.revokeObjectURL(url);
  };
  image.src = url;
});

scanButton.addEventListener("click", () => {
  if (!picker) return;

  let flat: ImageData;
  try {
    flat = warp(picker.sourceImageData(), picker.corners, WORK_SIZE);
  } catch {
    scanStatus.textContent = "The corners overlap — drag them apart and scan again.";
    return;
  }

  flatCanvas.width = WORK_SIZE;
  flatCanvas.height = WORK_SIZE;
  flatCanvas.getContext("2d")?.putImageData(flat, 0, 0);

  const parsed = parseBoardWithQuarters(flat);
  board = parsed.board;
  target = null;
  preview.setBoard(board);
  preview.setCenterSymbol(parsed.centerSymbol);
  boardStep.hidden = false;
  solveStatus.textContent = "";
  const symbol = parsed.centerSymbol;
  const symbolLabel = !symbol ? "none" : symbol.shape === "vortex" ? "vortex" : `${symbol.color} ${symbol.shape}`;
  const off = Math.max(Math.abs(parsed.centerOffset.x), Math.abs(parsed.centerOffset.y));
  const warning = off > 0.5 ? ` The centre block sits ${off.toFixed(1)} cells off centre, so the corners are probably wrong — drag them and rescan.` : "";
  scanStatus.textContent = `Detected ${robotCount(board)} of 5 robots · center: ${symbolLabel}.${warning}`;
  updateControls();
});

for (const color of TARGET_COLORS) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "swatch";
  button.style.background = ROBOT_COLORS_CSS[color];
  button.ariaLabel = color;
  button.addEventListener("click", () => {
    selectedColor = color;
    markSelectedColor();
    if (target) {
      target = { color, cell: target.cell };
      preview.setTarget(target);
    }
    updateControls();
  });
  colorPicker.append(button);
}
markSelectedColor();

preview.onPick = (cell) => {
  if (!board) return;
  target = { color: selectedColor, cell };
  preview.setTarget(target);
  preview.setPath([]);
  solveStatus.textContent = "";
  updateControls();
};

solveButton.addEventListener("click", () => {
  if (!board || !target) return;
  const missing = TARGET_COLORS.some((color) => board!.robots[color] === null);
  if (missing) {
    solveStatus.textContent = "All four robots must be visible — tighten the corners and rescan.";
    return;
  }
  requestId += 1;
  solveButton.disabled = true;
  solveStatus.textContent = "Searching…";
  worker.postMessage({ id: requestId, board, target } satisfies SolveRequest);
});

worker.onmessage = (event: MessageEvent<SolveResponse>) => {
  const { id, moves, states } = event.data;
  if (id !== requestId) return;
  solveButton.disabled = false;

  if (!moves) {
    preview.setPath([]);
    solveStatus.textContent = `No solution found after ${states.toLocaleString()} states.`;
    return;
  }
  preview.setPath(moves);
  solveStatus.textContent = moves.length === 0
    ? "That robot is already on the target."
    : `${moves.length} moves: ${moves.map((move) => move.color).join(" → ")}.`;
};

function markSelectedColor(): void {
  for (const button of colorPicker.children) {
    button.classList.toggle("selected", (button as HTMLElement).ariaLabel === selectedColor);
  }
}

function updateControls(): void {
  solveButton.disabled = !board || !target;
}
