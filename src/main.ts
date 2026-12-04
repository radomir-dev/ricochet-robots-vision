import { parseBoard } from "./cv/boardParser";
import { warp } from "./cv/homography";
import { ROBOT_COLORS, type Board, type RobotColor, type Target } from "./solver/boardState";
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
let selectedColor: RobotColor = "red";
let requestId = 0;

photoInput.addEventListener("change", () => {
  const file = photoInput.files?.[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    photoCanvas.hidden = false;
    picker = new CornerPicker(photoCanvas, image);
    scanButton.disabled = false;
    scanStatus.textContent = "Drag the four handles onto the board corners, then scan.";
    URL.revokeObjectURL(url);
  };
  image.src = url;
});

scanButton.addEventListener("click", () => {
  const context = photoCanvas.getContext("2d");
  if (!picker || !context) return;

  let flat: ImageData;
  try {
    flat = warp(context.getImageData(0, 0, photoCanvas.width, photoCanvas.height), picker.corners, WORK_SIZE);
  } catch {
    scanStatus.textContent = "The corners overlap — drag them apart and scan again.";
    return;
  }

  flatCanvas.width = WORK_SIZE;
  flatCanvas.height = WORK_SIZE;
  flatCanvas.getContext("2d")?.putImageData(flat, 0, 0);

  board = parseBoard(flat);
  target = null;
  preview.setBoard(board);
  boardStep.hidden = false;
  solveStatus.textContent = "";
  scanStatus.textContent = `Detected ${robotCount(board)} of 4 robots. Tighten the corners and rescan if the board preview looks wrong.`;
  updateControls();
});

for (const color of ROBOT_COLORS) {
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
  if (robotCount(board) < 4) {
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
