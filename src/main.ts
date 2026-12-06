import type { Board, Cell, RobotColor } from "./solver/boardState";
import type { CenterSymbol } from "./cv/centerSymbol";
import type { Point } from "./cv/homography";
import type { Quarter } from "./cv/quarters";
import { CornerPicker } from "./ui/cornerPicker";
import { HtmlBoard } from "./ui/htmlBoard";
import "./htmlBoard.css";
import { SolutionPlayer, type Solution } from "./ui/solutionPlayer";
import { openSymbolPicker, type SymbolChoice } from "./ui/symbolPicker";
import { useCheckbox, useLocalStorage } from "./ui/userPrefs";
import "./styles.css";

interface Scan {
  corners: Point[];
  autoCorners: Point[] | null;
  board: { hWalls: number[]; vWalls: number[]; robots: Board["robots"] };
  quarters: Array<{ id: string; color: string }>;
  centerSymbol: (CenterSymbol & { cell: Cell }) | null;
  centerOffset: Cell;
  grid: { xs: number[]; ys: number[] };
  mirrors: Array<{ x: number; y: number; left: boolean; colour: string }>;
  targets: Array<{ label: string; cell: Cell; colour: RobotColor | "any" }>;
  chosen: number;
  link: string | null;
  solution: Solution | null;
  warped: string;
}

function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`${selector} is missing`);
  return element;
}

const cameraInput = required<HTMLInputElement>("#camera-input");
const uploadInput = required<HTMLInputElement>("#upload-input");
const photoCanvas = required<HTMLCanvasElement>("#photo");
const photoPlaceholder = required<HTMLParagraphElement>("#photo-placeholder");
const photoStatus = required<HTMLParagraphElement>("#photo-status");
const photoActions = required<HTMLDivElement>("#photo-actions");
const redoButton = required<HTMLButtonElement>("#redo");
const toBoardButton = required<HTMLButtonElement>("#to-board");
const boardStep = required<HTMLElement>("#step-board");
const photoStep = required<HTMLElement>("#step-photo");
const boardHost = required<HTMLDivElement>("#board");
const boardStatus = required<HTMLParagraphElement>("#board-status");
const showPhoto = required<HTMLInputElement>("#show-photo");
const openSolver = required<HTMLAnchorElement>("#open-solver");
const credit = required<HTMLParagraphElement>("#credit");
const backButton = required<HTMLButtonElement>("#back");
const playerHost = required<HTMLElement>("#player");
const solving = required<HTMLSpanElement>(".spinner.solving");
const hint = required<HTMLParagraphElement>("#hint");

let file: string | null = null;
let scan: Scan | null = null;
let picker: CornerPicker | null = null;
let board: Board | null = null;
let boardImage: ImageData | null = null;
let robots: Board["robots"] = { red: null, yellow: null, green: null, blue: null, black: null };
let timer = 0;

const view = new HtmlBoard(
  boardHost,
  onRobotMoved,
  () => {
    player.stop();
    view.setRobotsOnly(robots);
  },
  () => openSymbolPicker(boardHost, chooseCentreSymbol),
);
const player = new SolutionPlayer(playerHost, view, () => robots);

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(
    path,
    body === undefined
      ? undefined
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
  );
  if (!response.ok) throw new Error(await response.text());
  return response.json() as Promise<T>;
}

function uploadName(blob: Blob): string {
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  const type = blob.type.includes("png") ? "png" : "jpg";
  return `upload-${stamp}-${Math.random().toString(36).slice(2, 6)}.${type}`;
}

function chosenFile(input: HTMLInputElement): File | null {
  const picked = input.files?.[0] ?? null;
  input.value = "";
  return picked;
}

cameraInput.addEventListener("change", () => {
  const picked = chosenFile(cameraInput);
  if (picked) void startPhoto(picked);
});

uploadInput.addEventListener("change", () => {
  const picked = chosenFile(uploadInput);
  if (picked) void startPhoto(picked);
});

document.addEventListener("paste", (event) => {
  const files = Array.from(event.clipboardData?.files ?? []);
  const image = files.find((item) => item.type.startsWith("image/")) ?? files[0];
  if (!image) return;
  event.preventDefault();
  void startPhoto(image);
});

async function startPhoto(picked: File): Promise<void> {
  boardStep.hidden = true;
  photoStep.hidden = false;
  hint.textContent = "Snap the board and get the shortest route.";
  player.setSolution(null);
  playerHost.hidden = true;
  const url = URL.createObjectURL(picked);
  const image = new Image();
  image.onload = async () => {
    photoCanvas.hidden = false;
    photoPlaceholder.hidden = true;
    picker?.destroy();
    picker = new CornerPicker(
      photoCanvas,
      image,
      insetCorners(image.naturalWidth, image.naturalHeight),
      onCornersMoved,
    );
    photoStatus.textContent = "Uploading…";
    try {
      const name = uploadName(picked);
      const response = await fetch(`/api/upload?name=${encodeURIComponent(name)}`, { method: "POST", body: picked });
      if (!response.ok) throw new Error(await response.text());
      file = name;
      await runScan(null);
    } catch (error) {
      photoStatus.textContent = `Upload failed: ${String(error)}`;
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  image.src = url;
}

function onCornersMoved(): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    if (picker) void runScan(picker.corners);
  }, 250);
}

async function runScan(corners: Point[] | null): Promise<void> {
  if (!file) return;
  photoStatus.textContent = "Finding the board…";
  try {
    const result = await api<Scan>("/api/scan", { file, corners });
    scan = result;
    seedBoard(result);
    if (!corners && picker) picker.setCorners(result.corners);
    photoActions.hidden = false;
    toBoardButton.disabled = false;
    const count = Object.values(result.board.robots).filter(Boolean).length;
    photoStatus.textContent = `Board found · ${count} of 5 robots · drag the corners if it looks off.`;
    if (!photoStep.hidden) applySolution(result.solution);
  } catch (error) {
    photoStatus.textContent = `Scan failed: ${String(error)}`;
  }
}

function seedBoard(result: Scan): void {
  board = {
    hWalls: Uint16Array.from(result.board.hWalls),
    vWalls: Uint16Array.from(result.board.vWalls),
    robots: result.board.robots,
  };
  robots = { ...result.board.robots };
}

toBoardButton.addEventListener("click", async () => {
  if (!scan) return;
  toBoardButton.disabled = true;
  boardImage = await warpedImage(scan.warped);
  paintBoard();
  photoStep.hidden = true;
  boardStep.hidden = false;
  hint.textContent = "Drag a robot to fix it, or tap the centre to change its symbol.";
  updateStatus();
  applySolution(scan.solution);
});

function paintBoard(): void {
  if (!scan || !board || !boardImage) return;
  const target = scan.targets[scan.chosen];
  view.setRobots(boardImage, board, scan.centerSymbol, scan.quarters as unknown as Quarter[]);
  view.setMirrors(scan.mirrors as never);
  view.setTargets(
    scan.targets.map((mark) => ({
      ...mark,
      shape: mark.label === "vortex" ? "vortex" : mark.label.split(" ")[1],
    })),
    true,
  );
  view.setTarget(target?.cell ?? null, target?.colour ?? "any");
}

const CENTRE_SHAPE: Record<SymbolChoice["shape"], NonNullable<Scan["centerSymbol"]>["shape"]> = {
  circle: "moon",
  triangle: "triangle",
  square: "planet",
  hex: "star",
  vortex: "vortex",
};

function chooseCentreSymbol(choice: SymbolChoice): void {
  if (!scan) return;
  const label = choice.shape === "vortex" ? "vortex" : `${choice.colour} ${choice.shape}`;
  const index = scan.targets.findIndex((target) => target.label === label);
  if (index < 0) return;
  scan.chosen = index;
  scan.centerSymbol = {
    color: choice.colour === "any" ? "vortex" : choice.colour,
    shape: CENTRE_SHAPE[choice.shape],
    cell: scan.centerSymbol?.cell ?? { x: 7, y: 7 },
  };
  paintBoard();
  void resolve();
}

backButton.addEventListener("click", () => {
  boardStep.hidden = true;
  photoStep.hidden = false;
  toBoardButton.disabled = false;
  hint.textContent = "Snap the board and get the shortest route.";
});

redoButton.addEventListener("click", () => {
  photoActions.hidden = true;
  photoStatus.textContent = "";
  photoCanvas.hidden = true;
  photoPlaceholder.hidden = false;
  picker?.destroy();
  picker = null;
  file = null;
  scan = null;
});

const showPhotoPref = useLocalStorage("show-photo", () => !window.matchMedia("(max-width: 900px)").matches);
useCheckbox(showPhoto, showPhotoPref);
view.setShowPhoto(showPhotoPref.get());
showPhotoPref.subscribe((value) => {
  view.setShowPhoto(value);
});

function onRobotMoved(): void {
  const picked = view.getRobots();
  player.stop();
  robots = picked;
  view.setRobotsOnly(picked);
  void resolve();
}

const solveCache = new Map<string, { link: string | null; solution: Solution | null; missing?: boolean }>();

async function resolve(): Promise<void> {
  if (!scan || !board) return;
  const target = scan.targets[scan.chosen];
  if (!target) return;
  const key = JSON.stringify({ robots, target });
  const cached = solveCache.get(key);
  if (cached) {
    applyResult(cached);
    return;
  }
  setSolving(true);
  try {
    const result = await api<{ link: string | null; solution: Solution | null; missing?: boolean }>("/api/solve", {
      board: { hWalls: scan.board.hWalls, vWalls: scan.board.vWalls, robots },
      quarters: scan.quarters,
      target,
    });
    solveCache.set(key, result);
    while (solveCache.size > 20) solveCache.delete(solveCache.keys().next().value as string);
    scan.link = result.link;
    scan.solution = result.solution;
    applyResult(result);
  } catch (error) {
    boardStatus.textContent = `Solve failed: ${String(error)}`;
  } finally {
    setSolving(false);
  }
}

function setSolving(active: boolean): void {
  solving.hidden = !active;
  playerHost.classList.toggle("solving", active);
  playerHost.hidden = !active && !player.visible;
}

function applyResult(result: { link: string | null; solution: Solution | null; missing?: boolean }): void {
  if (scan) {
    scan.link = result.link;
    scan.solution = result.solution;
  }
  updateStatus(result.missing ?? false);
  applySolution(result.solution);
}

function updateStatus(missing = false): void {
  if (!board) return;
  const count = Object.values(robots).filter(Boolean).length;
  boardStatus.textContent = missing
    ? `${count} of 5 robots — drag the missing one onto the board.`
    : `${count} of 5 robots · drag any of them to correct it.`;
}

function applySolution(solution: Solution | null): void {
  player.setSolution(solution);
  playerHost.hidden = !player.visible;
  credit.hidden = !scan?.link;
  if (scan?.link) openSolver.href = scan.link;
}

function warpedImage(source: string): Promise<ImageData> {
  return new Promise((done, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("no 2d context"));
      ctx.drawImage(image, 0, 0);
      done(ctx.getImageData(0, 0, canvas.width, canvas.height));
    };
    image.onerror = () => reject(new Error("warped image failed"));
    image.src = source;
  });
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
