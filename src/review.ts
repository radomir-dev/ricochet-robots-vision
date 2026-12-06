import "./styles.css";
import "./review.css";
import { isCellTaken, type Board, type Cell, type RobotColor, type TargetColor } from "./solver/boardState";
import type { CenterSymbol } from "./cv/centerSymbol";
import type { Point } from "./cv/homography";
import type { Quarter } from "./cv/quarters";
import { locateTarget, type BoardTarget } from "./cv/shareLink";
import type { TargetShape } from "./cv/quarterTargets";
import { ROBOT_COLORS_CSS, robotCount } from "./ui/boardPreview";
import { useCheckbox, useLocalStorage } from "./ui/userPrefs";
import { CornerPicker } from "./ui/cornerPicker";
import { HtmlBoard } from "./ui/htmlBoard";
import "./htmlBoard.css";
import { SolutionPlayer, type Solution } from "./ui/solutionPlayer";

interface Sample {
  file: string;
  created?: string;
}

type CenterOverride = { colour: TargetColor | "any"; shape: TargetShape | "vortex" };

interface Note {
  note: string;
  updatedAt?: string;
  remove?: boolean;
  verified?: boolean;
  corners: Point[] | null;
  autoCorners?: Point[] | null;
  robots?: Board["robots"] | null;
  detected?: { corners: Point[] | null; robots: Board["robots"] | null } | null;
  center?: CenterOverride | null;
}

interface Target {
  label: string;
  cell: Cell;
  colour: RobotColor | "any";
}

interface Scan {
  corners: Point[];
  autoCorners: Point[] | null;
  board: { hWalls: number[]; vWalls: number[]; robots: Board["robots"] };
  quarters: Array<{ id: string; color: string }>;
  centerSymbol: (CenterSymbol & { cell: Cell }) | null;
  centerOffset: Cell;
  grid: { xs: number[]; ys: number[] };
  mirrors: Array<{ x: number; y: number; left: boolean; colour: RobotColor }>;
  targets: Target[];
  chosen: number;
  link: string | null;
  solution: Solution | null;
  local?: boolean;
  warped: string;
}

const pickerCanvas = required<HTMLCanvasElement>("#picker");
const nameLabel = required<HTMLParagraphElement>("#sample-name");
const counter = required<HTMLSpanElement>("#counter");
const recognizedLabel = required<HTMLParagraphElement>("#recognized");
const prevButton = required<HTMLButtonElement>("#prev");
const nextButton = required<HTMLButtonElement>("#next");
const saveStatus = required<HTMLSpanElement>("#save-status");
const showPhoto = required<HTMLInputElement>("#show-photo");
const removeButton = required<HTMLButtonElement>("#remove");
const removeConfirm = required<HTMLSpanElement>("#remove-confirm");
const removeYes = required<HTMLButtonElement>("#remove-yes");
const removeNo = required<HTMLButtonElement>("#remove-no");
const verifiedInput = required<HTMLInputElement>("#verified");
const coordsInput = required<HTMLInputElement>("#coords");
const solverAnchor = required<HTMLAnchorElement>("#solver-link");
const credit = required<HTMLParagraphElement>("#credit");
const fileInput = required<HTMLInputElement>("#file-input");
const pickPasteButton = required<HTMLButtonElement>("#pick-paste");
const pickLinkButton = required<HTMLButtonElement>("#pick-link");
const pickCameraButton = required<HTMLButtonElement>("#pick-camera");
const cameraDialog = required<HTMLDialogElement>("#camera");
const cameraVideo = required<HTMLVideoElement>("#camera-video");
const cameraShot = required<HTMLButtonElement>("#camera-shot");
const cameraCancel = required<HTMLButtonElement>("#camera-cancel");
const playback = required<HTMLDivElement>("#playback");
const solving = required<HTMLSpanElement>("#solving");
const boardCover = required<HTMLDivElement>("#board-cover");
const boardMissing = required<HTMLDivElement>("#board-missing");
const recoverBar = required<HTMLDivElement>("#recover");
const recoverText = required<HTMLSpanElement>("#recover-text");
const recoverSkip = required<HTMLButtonElement>("#recover-skip");
const recoverReload = required<HTMLButtonElement>("#recover-reload");
const symbolPopup = required<HTMLDivElement>("#symbol-popup");
const symbolGrid = required<HTMLDivElement>("#symbol-grid");
const resetRobots = required<HTMLButtonElement>("#reset-robots");
const robotTray = required<HTMLDivElement>("#robot-tray");
const prevState = required<HTMLSpanElement>("#prev-state");
const nextState = required<HTMLSpanElement>("#next-state");

const htmlBoardRoot = required<HTMLDivElement>("#flat-html");

const htmlBoard = new HtmlBoard(
  htmlBoardRoot,
  () => dragBoard(),
  () => {
    player.stop();
    htmlBoard.setRobotsOnly(robots);
  },
  () => openSymbolPopup(),
);

const player = new SolutionPlayer(
  playback,
  {
    setRobotsOnly: (next, syncPlacks = true) => {
      // Playback only moves the tokens; `robots` stays the puzzle the solution was built from.
      htmlBoard.setRobotsOnly(next, syncPlacks);
    },
    setPlacks: (placks) => {
      htmlBoard.setPlacks(placks);
    },
    setMoving: (moving) => {
      htmlBoard.setMoving(moving);
    },
    attention: (from, to, colour) => htmlBoard.attention(from, to, colour),
  },
  () => robots,
);

function dragBoard(): void {
  unverify();
  const picked = htmlBoard.getRobots();
  player.stop();
  robots = picked;
  htmlBoard.setRobotsOnly(picked);
  renderTray();
  updateResetState();
  void resolve();
  scheduleSave();
}

let samples: Sample[] = [];
let notes: Record<string, Note> = {};
let current = 0;
let picker: CornerPicker | null = null;
let scan: Scan | null = null;
let robots: Board["robots"] = emptyRobots();
let detectedRobots: Board["robots"] | null = null;
let dirty = false;
let timer = 0;
let saveTimer = 0;
let loadToken = 0;
let manualCorners = false;

function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`${selector} is missing from the page`);
  return element;
}

function emptyRobots(): Board["robots"] {
  return { red: null, yellow: null, green: null, blue: null, black: null };
}

const API_TIMEOUT = 30_000;

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    ...(body === undefined
      ? {}
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(API_TIMEOUT),
  });
  if (!response.ok) throw new Error(await response.text());
  return response.json() as Promise<T>;
}

async function boot(): Promise<void> {
  [samples, notes] = await Promise.all([api<Sample[]>("/api/samples"), api<Record<string, Note>>("/api/notes")]);
  const requested = Number.parseInt(new URLSearchParams(location.search).get("sample") ?? "1", 10);
  show(Number.isFinite(requested) ? requested - 1 : 0);
}

function show(index: number): void {
  if (!samples.length) return;
  current = Math.min(Math.max(index, 0), samples.length - 1);
  const sample = samples[current];
  const entry = notes[sample.file];
  centerOverride = entry?.center ?? null;

  nameLabel.textContent = sample.file + (sample.created ? ` · ${sample.created.slice(0, 10)}` : "");
  counter.textContent = `${current + 1} / ${samples.length}`;
  const url = new URL(location.href);
  url.searchParams.set("sample", String(current + 1));
  history.replaceState(null, "", url);
  prevButton.disabled = current === 0;
  nextButton.disabled = current === samples.length - 1;
  coordsInput.checked = coordsPref.get();
  htmlBoard.setShowCoords(coordsPref.get());
  htmlBoardRoot.hidden = false;
  pickerCanvas.hidden = false;
  detectedRobots = null;
  updateResetState();
  verifiedInput.checked = entry?.verified ?? false;
  document.body.classList.toggle("marked-remove", entry?.remove ?? false);
  setRemoveConfirm(false);
  window.clearTimeout(saveTimer);
  dirty = false;
  saveStatus.textContent = "";
  recognizedLabel.textContent = "Reading board…";

  // Hide the previous sample behind a neutral cover while the next one loads.
  picker?.destroy();
  picker = null;
  player.setSolution(null);
  playback.hidden = true;
  credit.hidden = true;
  scan = null;
  robots = emptyRobots();
  armedColour = null;
  renderTray();
  setSolving(true);

  const token = ++loadToken;
  const corners = entry?.corners ?? null;
  const readyNow = imageCache.has(sample.file) && scanCache.has(scanKey(sample.file, corners));
  if (!readyNow) boardCover.hidden = false;

  window.clearTimeout(recoverTimer);
  recoverTimer = window.setTimeout(() => {
    if (token === loadToken) showRecovery("Reading this board is taking unusually long.");
  }, 20_000);

  loadImage(sample.file)
    .then((image) => {
      if (token !== loadToken) return;
      picker?.destroy();
      const initial = corners ?? insetCorners(image.naturalWidth, image.naturalHeight);
      picker = new CornerPicker(pickerCanvas, image, initial, onCornersMoved);
      void rescan(corners ? picker.corners : null);
    })
    .catch(() => {
      if (token !== loadToken) return;
      nameLabel.textContent = `${sample.file} — photo is missing`;
      recognizedLabel.textContent = "This photo is no longer on disk.";
      setSolving(false);
      boardCover.hidden = true;
      showRecovery(`${sample.file} could not be loaded.`);
    });
}

const imageCache = new Map<string, HTMLImageElement>();
const IMAGE_CACHE_LIMIT = 6;

function loadImage(file: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(file);
  if (cached) return Promise.resolve(cached);

  return new Promise((done, reject) => {
    const image = new Image();
    image.onload = () => {
      imageCache.set(file, image);
      while (imageCache.size > IMAGE_CACHE_LIMIT) imageCache.delete(imageCache.keys().next().value as string);
      done(image);
    };
    image.onerror = () => reject(new Error("image failed"));
    image.src = `/api/image/${encodeURIComponent(file)}`;
  });
}

const scanCache = new Map<string, Scan>();
const solveCache = new Map<string, SolveResult>();
const SCAN_CACHE_LIMIT = 10;
const SOLVE_CACHE_LIMIT = 40;

type SolveResult = { link: string | null; solution: Solution | null; missing?: boolean };

function scanKey(file: string, corners: Point[] | null): string {
  const shape = corners ? corners.map((corner) => `${Math.round(corner.x)},${Math.round(corner.y)}`).join(";") : "auto";
  return `${file}|${shape}`;
}

async function loadScan(file: string, corners: Point[] | null): Promise<Scan> {
  const key = scanKey(file, corners);
  const cached = scanCache.get(key);
  if (cached) return cached;

  const result = await api<Scan>("/api/scan", { file, corners });
  scanCache.set(key, result);
  while (scanCache.size > SCAN_CACHE_LIMIT) scanCache.delete(scanCache.keys().next().value as string);
  return result;
}

async function solveCached(
  source: Scan,
  positions: Board["robots"],
  target: Scan["targets"][number],
): Promise<SolveResult> {
  const key = JSON.stringify({ robots: positions, target, quarters: source.quarters.map((quarter) => quarter.id) });
  const cached = solveCache.get(key);
  if (cached) return cached;

  const result = await api<SolveResult>("/api/solve", {
    board: {
      hWalls: source.board.hWalls,
      vWalls: source.board.vWalls,
      robots: positions,
    },
    quarters: source.quarters,
    target,
  });
  solveCache.set(key, result);
  while (solveCache.size > SOLVE_CACHE_LIMIT) solveCache.delete(solveCache.keys().next().value as string);
  return result;
}

async function rescan(corners?: Point[] | null): Promise<void> {
  if (!samples.length) return;
  const token = ++loadToken;
  manualCorners = Boolean(corners?.length === 4);
  recognizedLabel.textContent = "Reading board…";
  try {
    const result = await loadScan(samples[current].file, corners ?? null);
    if (token !== loadToken) return;
    if (!corners && picker) picker.setCorners(result.corners);
    scan = result;
    detectedRobots = { ...result.board.robots };
    robots = { ...result.board.robots };
    const saved = notes[samples[current].file]?.robots;
    if (saved) robots = { ...saved };
    updateResetState();
    await paint();
  } catch (error) {
    recognizedLabel.textContent = `Recognition failed: ${String(error)}`;
    setSolving(false);
    boardCover.hidden = true;
    showRecovery(`Recognition failed: ${String(error)}`);
  }
}

async function paint(): Promise<void> {
  if (!scan) return;
  // An older API does not send autoCorners at all; only an explicit null means "not found".
  const lost = scan.autoCorners === null && !manualCorners;
  boardMissing.hidden = !lost;
  htmlBoardRoot.hidden = lost;
  if (lost) {
    recognizedLabel.textContent = "No board found in this photo — drag the corner handles to its edges.";
    player.setSolution(null);
    playback.hidden = true;
    credit.hidden = true;
    setSolving(false);
    boardCover.hidden = true;
    return;
  }
  const board: Board = {
    hWalls: Uint16Array.from(scan.board.hWalls),
    vWalls: Uint16Array.from(scan.board.vWalls),
    robots,
  };
  const image = await warpedImage(scan.warped);
  const symbol = overrideSymbol(scan.centerSymbol);
  htmlBoard.setRobots(image, board, symbol, scan.quarters as unknown as Quarter[]);
  htmlBoard.setMirrors(scan.mirrors);
  syncTarget();

  const labels = scan.quarters
    .map((q) => q.id.replace(/^([a-z])[a-z]*-/, (_match, initial: string) => initial.toUpperCase()))
    .join("·");
  const symbolLabel = !symbol
    ? "none"
    : `${
        symbol.shape === "vortex" ? "vortex" : `${symbol.color} ${SHAPE_NAME[symbol.shape]}`
      } @ (${symbol.cell.x},${symbol.cell.y})`;
  const off = Math.max(Math.abs(scan.centerOffset.x), Math.abs(scan.centerOffset.y));
  const warning = off > 0.5 ? ` · ⚠ centre block off by ${off.toFixed(1)} cells — corners likely wrong` : "";
  const missing = 5 - robotCount(board);
  const hint = missing > 0 ? ` · ${missing} robot${missing === 1 ? "" : "s"} absent — drag one in if you need it` : "";
  recognizedLabel.textContent = `${robotCount(board)}/5 robots · center: ${symbolLabel} · quarters: ${labels}${warning}${hint}`;

  await resolve();
  setSolving(false);
  boardCover.hidden = true;
  hideRecovery();
  renderTray();
  warmAround();
}

const prefetchState = new Map<string, "warming" | "ready">();

function markPrefetch(element: HTMLSpanElement, offset: number): void {
  const index = current + offset;
  if (index < 0 || index >= samples.length) {
    element.className = "prefetch";
    element.title = "";
    return;
  }
  const file = samples[index].file;
  const state = prefetchState.get(scanKey(file, notes[file]?.corners ?? null));
  element.className = state === "ready" ? "prefetch ready" : state === "warming" ? "prefetch warming" : "prefetch";
  element.title = state === "ready" ? "Next photo is ready" : state === "warming" ? "Preparing the next photo…" : "";
}

function updatePrefetch(): void {
  markPrefetch(prevState, -1);
  markPrefetch(nextState, 1);
}

function warmAround(): void {
  const neighbours = [current + 1, current - 1].filter((index) => index >= 0 && index < samples.length);
  updatePrefetch();
  if (!neighbours.length) return;
  const run = (): void => {
    for (const index of neighbours) void warm(samples[index].file);
  };
  const idle = (
    window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }
  ).requestIdleCallback;
  if (idle) idle(run, { timeout: 1500 });
  else window.setTimeout(run, 400);
}

async function warm(file: string): Promise<void> {
  const corners = notes[file]?.corners ?? null;
  const key = scanKey(file, corners);
  if (prefetchState.get(key) === "ready" || prefetchState.get(key) === "warming") return;

  prefetchState.set(key, "warming");
  updatePrefetch();
  try {
    await loadImage(file);
    const cached = await loadScan(file, corners);
    await warpedImage(cached.warped);
    const saved = notes[file]?.robots;
    const positions = saved ? { ...cached.board.robots, ...saved } : cached.board.robots;
    const target = targetFor(cached, notes[file]?.center ?? null);
    if (target) await solveCached(cached, positions, target);
    prefetchState.set(key, "ready");
  } catch {
    prefetchState.delete(key);
  }
  updatePrefetch();
}

async function resolve(): Promise<void> {
  if (!scan) return;
  const target = targetFor(scan, centerOverride);
  if (!target) return;
  setSolving(true);
  try {
    const result = await solveCached(scan, robots, target);
    credit.hidden = !result.link;
    if (result.link) solverAnchor.href = result.link;
    player.setSolution(result.solution ?? null);
    playback.hidden = !player.visible;
  } catch (error) {
    console.error(error);
  } finally {
    setSolving(false);
  }
}

const warpedCache = new Map<string, ImageData>();

function warpedImage(source: string): Promise<ImageData> {
  const cached = warpedCache.get(source);
  if (cached) return Promise.resolve(cached);
  return new Promise((done, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("no 2d context"));
      ctx.drawImage(image, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      warpedCache.set(source, data);
      while (warpedCache.size > 8) warpedCache.delete(warpedCache.keys().next().value as string);
      done(data);
    };
    image.onerror = () => reject(new Error("warped image failed"));
    image.src = source;
  });
}

function onCornersMoved(): void {
  unverify();
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    if (picker) void rescan(picker.corners.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) })));
  }, 200);
  scheduleSave();
}

async function save(): Promise<void> {
  const sample = samples[current];
  if (!sample) return;
  const payload = {
    file: sample.file,
    note: notes[sample.file]?.note ?? "",
    verified: verifiedInput.checked,
    corners: picker ? picker.corners.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) })) : null,
    autoCorners: scan?.autoCorners ?? null,
    robots: detectedRobots && !sameRobots(robots, detectedRobots) ? { ...robots } : null,
    center: centerOverride,
    detected: {
      corners: scan ? scan.corners.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) })) : null,
      robots: detectedRobots,
    },
  };
  saveStatus.textContent = "Saving…";
  try {
    await api<{ saved: string }>("/api/notes", { file: sample.file, entry: payload });
    notes[sample.file] = { ...payload, updatedAt: new Date().toISOString() };
    dirty = false;
    saveStatus.textContent = "Saved";
  } catch (error) {
    saveStatus.textContent = `Save failed: ${String(error)}`;
  }
}

let recoverTimer: number | undefined;

function showRecovery(message: string, skip = true): void {
  window.clearTimeout(recoverTimer);
  recoverText.textContent = message;
  recoverSkip.hidden = !skip;
  recoverBar.hidden = false;
}

function hideRecovery(): void {
  window.clearTimeout(recoverTimer);
  recoverBar.hidden = true;
}

recoverReload.addEventListener("click", () => location.reload());
recoverSkip.addEventListener("click", () => {
  hideRecovery();
  if (samples.length > 1) {
    samples.splice(current, 1);
    show(Math.min(current, samples.length - 1));
  } else {
    showRecovery("No photos left in this list.", false);
  }
});

window.addEventListener("unhandledrejection", (event) => {
  showRecovery(`Unexpected error: ${String(event.reason)}`, false);
});
window.addEventListener("error", (event) => {
  showRecovery(`Unexpected error: ${event.message}`, false);
});

let centerOverride: CenterOverride | null = null;

const SYMBOL_GLYPH: Record<TargetShape | "vortex", string> = {
  circle: "●",
  triangle: "▲",
  square: "■",
  hex: "⬢",
  vortex: "◉",
};

const SYMBOL_SHAPE: Record<TargetShape | "vortex", CenterSymbol["shape"]> = {
  circle: "moon",
  triangle: "triangle",
  square: "planet",
  hex: "star",
  vortex: "vortex",
};

const SHAPE_NAME: Record<CenterSymbol["shape"], TargetShape | "vortex"> = {
  planet: "square",
  triangle: "triangle",
  moon: "circle",
  star: "hex",
  vortex: "vortex",
};

const SYMBOL_COLOURS: Array<{ key: TargetColor; css: string }> = [
  { key: "red", css: "#ef4444" },
  { key: "yellow", css: "#eab308" },
  { key: "green", css: "#22c55e" },
  { key: "blue", css: "#3b82f6" },
];

function targetFor(source: Scan, override: CenterOverride | null): BoardTarget | undefined {
  if (!override) return source.targets[source.chosen] ?? source.targets[0];
  const found = locateTarget(source.quarters as unknown as Quarter[], override.colour, override.shape);
  if (!found) return undefined;
  return source.targets.find((t) => t.cell.x === found.cell.x && t.cell.y === found.cell.y) ?? found;
}

function overrideSymbol(base: CenterSymbol | null): CenterSymbol | null {
  if (!centerOverride) return base;
  return {
    color: centerOverride.colour === "any" ? "vortex" : centerOverride.colour,
    shape: SYMBOL_SHAPE[centerOverride.shape],
    cell: base?.cell ?? { x: 7, y: 7 },
  };
}

function openSymbolPopup(): void {
  const rect = htmlBoardRoot.getBoundingClientRect();
  symbolPopup.style.left = `${Math.round(rect.left + rect.width / 2 - 90)}px`;
  symbolPopup.style.top = `${Math.round(rect.top + rect.height / 2 - 90)}px`;
  symbolPopup.hidden = false;
}

function chooseSymbol(next: CenterOverride): void {
  centerOverride = next;
  symbolPopup.hidden = true;
  unverify();
  void paint();
  scheduleSave();
}

function buildSymbolGrid(): void {
  for (const colour of SYMBOL_COLOURS) {
    for (const shape of ["circle", "triangle", "square", "hex"] as TargetShape[]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "symbol-option";
      button.dataset.colour = colour.key;
      button.dataset.shape = shape;
      button.textContent = SYMBOL_GLYPH[shape];
      button.style.color = colour.css;
      button.addEventListener("click", () => chooseSymbol({ colour: colour.key, shape }));
      symbolGrid.append(button);
    }
  }
  const vortex = document.createElement("button");
  vortex.type = "button";
  vortex.className = "symbol-option";
  vortex.dataset.shape = "vortex";
  vortex.textContent = `${SYMBOL_GLYPH.vortex} vortex`;
  vortex.addEventListener("click", () => chooseSymbol({ colour: "any", shape: "vortex" }));
  symbolGrid.append(vortex);
}

buildSymbolGrid();

document.addEventListener("pointerdown", (event) => {
  if (symbolPopup.hidden) return;
  if (!symbolPopup.contains(event.target as Node)) symbolPopup.hidden = true;
});
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") symbolPopup.hidden = true;
});

async function go(step: number): Promise<void> {
  if (dirty) await save();
  if (current + step >= 0 && current + step < samples.length) show(current + step);
}

function scheduleSave(): void {
  dirty = true;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void save(), 600);
}

function setSolving(active: boolean): void {
  solving.hidden = !active;
  playback.classList.toggle("solving", active);
  playback.hidden = !active && !player.visible;
}

function sameRobots(a: Board["robots"], b: Board["robots"]): boolean {
  return (Object.keys(a) as RobotColor[]).every((colour) => {
    const left = a[colour];
    const right = b[colour];
    if (!left || !right) return left === right;
    return left.x === right.x && left.y === right.y;
  });
}

function unverify(): void {
  verifiedInput.checked = false;
}

function uploadedName(blob: Blob): string {
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  const type = blob.type.includes("png") ? "png" : "jpg";
  return `upload-${stamp}-${Math.random().toString(36).slice(2, 6)}.${type}`;
}

async function addImage(blob: Blob): Promise<void> {
  if (!blob.size) {
    saveStatus.textContent = "Empty image";
    return;
  }
  const file = uploadedName(blob);
  saveStatus.textContent = "Uploading…";
  try {
    const response = await fetch(`/api/upload?name=${encodeURIComponent(file)}`, { method: "POST", body: blob });
    if (!response.ok) throw new Error(await response.text());
  } catch (error) {
    saveStatus.textContent = "Upload failed";
    console.error(error);
    return;
  }
  samples = [{ file, created: new Date().toISOString() }, ...samples];
  warpedCache.clear();
  show(0);
}

function firstImage(fileList: FileList | null): Blob | null {
  const files = Array.from(fileList ?? []);
  return (
    files.find((file) => file.type.startsWith("image/")) ??
    files.find((file) => /\.(jpe?g|png|heic|heif|webp)$/i.test(file.name)) ??
    files[0] ??
    null
  );
}

let cameraStream: MediaStream | null = null;

function stopCamera(): void {
  for (const track of cameraStream?.getTracks() ?? []) track.stop();
  cameraStream = null;
  cameraVideo.srcObject = null;
  if (cameraDialog.open) cameraDialog.close();
}

fileInput.addEventListener("change", () => {
  const blob = firstImage(fileInput.files);
  fileInput.value = "";
  if (blob) void addImage(blob);
});

pickLinkButton.addEventListener("click", () => {
  const url = window.prompt("Image URL");
  if (!url) return;
  saveStatus.textContent = "Fetching…";
  void fetch(url)
    .then((response) => {
      if (!response.ok) throw new Error(response.statusText);
      return response.blob();
    })
    .then((blob) => addImage(blob))
    .catch((error: Error) => {
      saveStatus.textContent = "Link failed";
      console.error(error);
    });
});

pickPasteButton.addEventListener("click", () => {
  const clipboard = navigator.clipboard as Clipboard & { read?: () => Promise<ClipboardItem[]> };
  if (!clipboard.read) {
    saveStatus.textContent = "Press Ctrl+V to paste";
    return;
  }
  saveStatus.textContent = "Reading the clipboard…";
  void clipboard
    .read()
    .then(async (items) => {
      const item = items.find((candidate) => candidate.types.some((type) => type.startsWith("image/")));
      const type = item?.types.find((candidate) => candidate.startsWith("image/"));
      if (!item || !type) {
        saveStatus.textContent = "No image in the clipboard";
        return;
      }
      const blob = await item.getType(type);
      saveStatus.textContent = "";
      await addImage(blob);
    })
    .catch(() => {
      saveStatus.textContent = "Press Ctrl+V to paste";
    });
});

document.addEventListener("paste", (event) => {
  const blob = firstImage(event.clipboardData?.files ?? null);
  if (!blob) return;
  event.preventDefault();
  void addImage(blob);
});

pickCameraButton.addEventListener("click", () => {
  void navigator.mediaDevices
    .getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 4000 } } })
    .then(async (stream) => {
      cameraStream = stream;
      cameraVideo.srcObject = stream;
      await cameraVideo.play();
      cameraDialog.showModal();
    })
    .catch((error: Error) => {
      saveStatus.textContent = "No camera";
      console.error(error);
    });
});

cameraCancel.addEventListener("click", () => stopCamera());
cameraShot.addEventListener("click", () => {
  const width = cameraVideo.videoWidth;
  const height = cameraVideo.videoHeight;
  if (!width || !height) return;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")?.drawImage(cameraVideo, 0, 0, width, height);
  canvas.toBlob(
    (blob) => {
      if (blob) void addImage(blob);
    },
    "image/jpeg",
    0.92,
  );
  stopCamera();
});

const ROBOT_LABELS: Record<RobotColor, string> = {
  red: "red",
  yellow: "yellow",
  green: "green",
  blue: "blue",
  black: "black",
};

let armedColour: RobotColor | null = null;

function commitRobots(): void {
  unverify();
  updateResetState();
  void resolve();
  scheduleSave();
}

function dropRobot(colour: RobotColor, event: PointerEvent): void {
  const cell = htmlBoard.cellFromClient(event.clientX, event.clientY);
  if (!cell || isCellTaken(robots, colour, cell)) return;
  placeRobot(colour, cell);
}

function placeRobot(colour: RobotColor, cell: Cell): void {
  armedColour = null;
  robots = { ...robots, [colour]: cell };
  htmlBoard.setRobotsOnly(robots);
  renderTray();
  commitRobots();
}

function removeRobot(colour: RobotColor): void {
  armedColour = null;
  robots = { ...robots, [colour]: null };
  htmlBoard.setRobotsOnly(robots);
  renderTray();
  commitRobots();
}

function renderTray(): void {
  robotTray.textContent = "";
  for (const colour of ["black", "red", "green", "yellow", "blue"] as RobotColor[]) {
    const placed = robots[colour] !== null;
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = `robot-chip ${placed ? "placed" : "missing"}`;
    if (armedColour === colour) chip.classList.add("armed");
    chip.title = placed
      ? "Click to flash it on the board, right-click to remove"
      : "Drag onto the board, or click then click a cell";

    const dot = document.createElement("span");
    dot.className = "dot";
    dot.style.background = ROBOT_COLORS_CSS[colour];
    chip.append(dot, document.createTextNode(ROBOT_LABELS[colour]));

    chip.addEventListener("click", () => {
      if (placed) {
        htmlBoard.highlight(colour);
        return;
      }
      armedColour = armedColour === colour ? null : colour;
      renderTray();
    });

    chip.addEventListener("contextmenu", (event) => {
      if (!placed) return;
      event.preventDefault();
      removeRobot(colour);
    });

    chip.addEventListener("pointerdown", (event) => {
      if (placed || event.button !== 0) return;
      try {
        chip.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic events have no capture handle; the drag still works.
      }
      const move = (moveEvent: PointerEvent): void => {
        if (htmlBoard.cellFromClient(moveEvent.clientX, moveEvent.clientY)) chip.classList.add("armed");
        else chip.classList.remove("armed");
      };
      const up = (upEvent: PointerEvent): void => {
        chip.removeEventListener("pointermove", move);
        chip.removeEventListener("pointerup", up);
        dropRobot(colour, upEvent);
      };
      chip.addEventListener("pointermove", move);
      chip.addEventListener("pointerup", up);
    });

    robotTray.append(chip);
  }
}

htmlBoardRoot.addEventListener("click", (event) => {
  if (!armedColour) return;
  const colour = armedColour;
  armedColour = null;
  dropRobot(colour, event);
});

function updateResetState(): void {
  resetRobots.disabled = !detectedRobots || sameRobots(robots, detectedRobots);
}

resetRobots.addEventListener("click", () => {
  if (!detectedRobots) return;
  player.stop();
  robots = { ...detectedRobots };
  htmlBoard.setRobotsOnly(robots);
  renderTray();
  commitRobots();
});

function syncTarget(): void {
  if (!scan) return;
  const marks = scan.targets.map((target) => ({
    ...target,
    shape: target.label === "vortex" ? "vortex" : target.label.split(" ")[1],
  }));
  const target = targetFor(scan, centerOverride);
  htmlBoard.setTargets(marks, true);
  htmlBoard.setTarget(target?.cell ?? null, target?.colour ?? "any");
}

function setRemoveConfirm(armed: boolean): void {
  removeConfirm.parentElement?.classList.toggle("armed", armed);
}

async function deleteCurrent(): Promise<void> {
  const sample = samples[current];
  if (!sample) return;
  setRemoveConfirm(false);
  window.clearTimeout(saveTimer);
  dirty = false;
  saveStatus.textContent = "Deleting…";
  try {
    await api<{ removed: boolean }>("/api/sample/delete", { file: sample.file });
  } catch (error) {
    saveStatus.textContent = `Delete failed: ${String(error)}`;
    return;
  }
  samples.splice(current, 1);
  delete notes[sample.file];
  if (!samples.length) {
    showEmpty();
    return;
  }
  show(Math.min(current, samples.length - 1));
  saveStatus.textContent = "Deleted";
}

function showEmpty(): void {
  picker?.destroy();
  picker = null;
  scan = null;
  nameLabel.textContent = "No examples left";
  recognizedLabel.textContent = "Upload or paste a photo to start again.";
  counter.textContent = "0 / 0";
  prevButton.disabled = true;
  nextButton.disabled = true;
  htmlBoardRoot.hidden = true;
  pickerCanvas.hidden = true;
  player.setSolution(null);
  playback.hidden = true;
  credit.hidden = true;
  boardCover.hidden = true;
  boardMissing.hidden = true;
  setSolving(false);
  saveStatus.textContent = "Deleted";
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

removeButton.addEventListener("click", () => setRemoveConfirm(true));
removeNo.addEventListener("click", () => setRemoveConfirm(false));
removeYes.addEventListener("click", () => void deleteCurrent());

verifiedInput.addEventListener("change", () => scheduleSave());
const showPhotoPref = useLocalStorage("show-photo", () => !window.matchMedia("(max-width: 900px)").matches);
const coordsPref = useLocalStorage("coords", false);
useCheckbox(showPhoto, showPhotoPref);
useCheckbox(coordsInput, coordsPref);
htmlBoard.setShowPhoto(showPhotoPref.get());
htmlBoard.setShowCoords(coordsPref.get());
showPhotoPref.subscribe((value) => htmlBoard.setShowPhoto(value));
coordsPref.subscribe((value) => htmlBoard.setShowCoords(value));
prevButton.addEventListener("click", () => void go(-1));
nextButton.addEventListener("click", () => void go(1));

window.addEventListener("keydown", (event) => {
  const target = event.target;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) return;
  if (event.key === "ArrowRight") void go(1);
  if (event.key === "ArrowLeft") void go(-1);
});

void boot();
