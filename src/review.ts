import "./styles.css";
import "./review.css";
import type { Board, Cell, RobotColor } from "./solver/boardState";
import type { CenterSymbol } from "./cv/centerSymbol";
import type { Point } from "./cv/homography";
import type { Quarter } from "./cv/quarters";
import { ROBOT_COLORS_CSS, robotCount } from "./ui/boardPreview";
import { CornerPicker } from "./ui/cornerPicker";
import { RobotPicker } from "./ui/robotPicker";

interface Sample {
  file: string;
  created?: string;
}

interface Note {
  note: string;
  updatedAt?: string;
  remove?: boolean;
  verified?: boolean;
  corners: Point[] | null;
  robots?: Board["robots"] | null;
  detected?: { corners: Point[] | null; robots: Board["robots"] | null } | null;
}

interface Target {
  label: string;
  cell: Cell;
  colour: RobotColor | "any";
}

interface MoveStep {
  robot: number;
  direction: string;
  robots: Array<Cell | null>;
  path?: Cell[];
}

interface Solution {
  moves: number;
  visitedStates: number;
  steps?: MoveStep[];
}

interface Scan {
  corners: Point[];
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
const flatCanvas = required<HTMLCanvasElement>("#flat");
const nameLabel = required<HTMLParagraphElement>("#sample-name");
const counter = required<HTMLSpanElement>("#counter");
const recognizedLabel = required<HTMLParagraphElement>("#recognized");
const prevButton = required<HTMLButtonElement>("#prev");
const nextButton = required<HTMLButtonElement>("#next");
const saveStatus = required<HTMLSpanElement>("#save-status");
const showPhoto = required<HTMLInputElement>("#show-photo");
const removeInput = required<HTMLInputElement>("#remove");
const verifiedInput = required<HTMLInputElement>("#verified");
const targetsInput = required<HTMLInputElement>("#targets");
const coordsInput = required<HTMLInputElement>("#coords");
const solverAnchor = required<HTMLAnchorElement>("#solver-link");
const fileInput = required<HTMLInputElement>("#file-input");
const pickFileButton = required<HTMLButtonElement>("#pick-file");
const pickLinkButton = required<HTMLButtonElement>("#pick-link");
const pickCameraButton = required<HTMLButtonElement>("#pick-camera");
const cameraDialog = required<HTMLDialogElement>("#camera");
const cameraVideo = required<HTMLVideoElement>("#camera-video");
const cameraShot = required<HTMLButtonElement>("#camera-shot");
const cameraCancel = required<HTMLButtonElement>("#camera-cancel");
const playback = required<HTMLDivElement>("#playback");
const playButton = required<HTMLButtonElement>("#play");
const resetButton = required<HTMLButtonElement>("#step-reset");
const stepPrev = required<HTMLButtonElement>("#step-prev");
const stepNext = required<HTMLButtonElement>("#step-next");
const stepLabel = required<HTMLSpanElement>("#step-label");
const stepList = required<HTMLOListElement>("#steps");

const robotPicker = new RobotPicker(flatCanvas, () => {
  unverify();
  const picked = robotPicker.getRobots();
  stopPlayback();
  robots = picked;
  robotPicker.setRobotsOnly(picked);
  void resolve();
  scheduleSave();
});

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

function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`${selector} is missing from the page`);
  return element;
}

function emptyRobots(): Board["robots"] {
  return { red: null, yellow: null, green: null, blue: null, black: null };
}

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, body === undefined
    ? undefined
    : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(await response.text());
  return response.json() as Promise<T>;
}

async function boot(): Promise<void> {
  if (window.matchMedia("(max-width: 900px)").matches) {
    showPhoto.checked = false;
    robotPicker.setShowPhoto(false);
  }
  [samples, notes] = await Promise.all([api<Sample[]>("/api/samples"), api<Record<string, Note>>("/api/notes")]);
  const requested = Number.parseInt(new URLSearchParams(location.search).get("sample") ?? "1", 10);
  show(Number.isFinite(requested) ? requested - 1 : 0);
}

function show(index: number): void {
  if (!samples.length) return;
  current = Math.min(Math.max(index, 0), samples.length - 1);
  const sample = samples[current];
  const entry = notes[sample.file];

  nameLabel.textContent = sample.file + (sample.created ? ` · ${sample.created.slice(0, 10)}` : "");
  counter.textContent = `${current + 1} / ${samples.length}`;
  const url = new URL(location.href);
  url.searchParams.set("sample", String(current + 1));
  history.replaceState(null, "", url);
  prevButton.disabled = current === 0;
  nextButton.disabled = current === samples.length - 1;
  coordsInput.checked = false;
  robotPicker.setShowCoords(false);
  removeInput.checked = entry?.remove ?? false;
  verifiedInput.checked = entry?.verified ?? false;
  document.body.classList.toggle("marked-remove", removeInput.checked);
  window.clearTimeout(saveTimer);
  dirty = false;
  saveStatus.textContent = "";
  recognizedLabel.textContent = "Reading board…";

  const token = ++loadToken;
  const image = new Image();
  image.onload = () => {
    if (token !== loadToken) return;
    picker?.destroy();
    const corners = entry?.corners ?? insetCorners(image.naturalWidth, image.naturalHeight);
    picker = new CornerPicker(pickerCanvas, image, corners, onCornersMoved);
    void rescan(picker.corners);
  };
  image.onerror = () => {
    if (token === loadToken) nameLabel.textContent = `${sample.file} — failed to load`;
  };
  image.src = `/api/image/${encodeURIComponent(sample.file)}`;
}

async function rescan(corners?: Point[] | null): Promise<void> {
  if (!samples.length) return;
  const token = ++loadToken;
  recognizedLabel.textContent = "Reading board…";
  try {
    const result = await api<Scan>("/api/scan", { file: samples[current].file, corners: corners ?? null });
    if (token !== loadToken) return;
    scan = result;
    detectedRobots = { ...result.board.robots };
    robots = { ...result.board.robots };
    const saved = notes[samples[current].file]?.robots;
    if (saved) robots = { ...saved };
    await paint();
  } catch (error) {
    recognizedLabel.textContent = `Recognition failed: ${String(error)}`;
  }
}

async function paint(): Promise<void> {
  if (!scan) return;
  const board: Board = {
    hWalls: Uint16Array.from(scan.board.hWalls),
    vWalls: Uint16Array.from(scan.board.vWalls),
    robots,
  };
  const image = await warpedImage(scan.warped);
  robotPicker.setRobots(image, board, scan.grid, scan.centerSymbol, scan.quarters as unknown as Quarter[]);
  robotPicker.setMirrors(scan.mirrors);
  syncTarget();

  const labels = scan.quarters.map((q) => q.id).join(" · ");
  const symbol = scan.centerSymbol;
  const symbolLabel = !symbol
    ? "none"
    : `${symbol.shape === "vortex" ? "vortex" : `${symbol.color} ${symbol.shape}`} @ (${symbol.cell.x},${symbol.cell.y})`;
  const off = Math.max(Math.abs(scan.centerOffset.x), Math.abs(scan.centerOffset.y));
  const warning = off > 0.5 ? ` · ⚠ centre block off by ${off.toFixed(1)} cells — corners likely wrong` : "";
  const missing = 5 - robotCount(board);
  const hint = missing > 0 ? ` · ${missing} robot${missing === 1 ? "" : "s"} absent — drag one in if you need it` : "";
  recognizedLabel.textContent = `${robotCount(board)}/5 robots · center: ${symbolLabel} · quarters: ${labels}${warning}${hint}`;

  await resolve();
}

async function resolve(): Promise<void> {
  if (!scan) return;
  const target = scan.targets[scan.chosen] ?? scan.targets[0];
  if (!target) return;
  try {
    const result = await api<{ link: string | null; solution: Solution | null; missing?: boolean }>("/api/solve", {
      board: {
        hWalls: Array.from(Uint16Array.from(scan.board.hWalls)),
        vWalls: Array.from(Uint16Array.from(scan.board.vWalls)),
        robots,
      },
      quarters: scan.quarters,
      target,
    });
    solverAnchor.hidden = !result.link;
    if (result.link) solverAnchor.href = result.link;
    setSolution(result.solution);
  } catch (error) {
    console.error(error);
  }
}

const warpedCache = new Map<string, ImageData>();

function warpedImage(source: string): Promise<ImageData> {
  const cached = warpedCache.get(source);
  if (cached) return Promise.resolve(cached);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("no 2d context"));
      ctx.drawImage(image, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      warpedCache.clear();
      warpedCache.set(source, data);
      resolve(data);
    };
    image.onerror = () => reject(new Error("warped image failed"));
    image.src = source;
  });
}

const ROBOT_ORDER: RobotColor[] = ["black", "red", "green", "yellow", "blue"];
const ARROWS: Record<string, string> = { N: "↑", E: "→", S: "↓", W: "←" };

let steps: MoveStep[] = [];
let stepIndex = 0;
let playing = false;
let animation = 0;
let animationToken = 0;

function setSolution(solution: Solution | null): void {
  stopPlayback();
  steps = solution?.steps ?? [];
  playback.hidden = steps.length === 0;
  stepList.replaceChildren();
  steps.forEach((step, index) => {
    const colour = ROBOT_ORDER[step.robot];
    const item = document.createElement("li");
    const swatch = document.createElement("span");
    swatch.className = "move-swatch";
    swatch.style.background = ROBOT_COLORS_CSS[colour];
    const name = document.createElement("span");
    name.className = "move-colour";
    if (colour !== "black") name.style.color = ROBOT_COLORS_CSS[colour];
    name.textContent = colour;
    const arrow = document.createElement("span");
    arrow.className = "move-arrow";
    if (colour !== "black") arrow.style.color = ROBOT_COLORS_CSS[colour];
    arrow.textContent = ARROWS[step.direction] ?? step.direction;
    item.append(`${index + 1}. `, swatch, name, " ", arrow);
    item.addEventListener("click", () => {
      stopPlayback();
      void goTo(index + 1, false);
    });
    stepList.append(item);
  });
  renderStep(0);
}

function positionsAt(index: number): Board["robots"] {
  const source = index === 0 ? startRobots() : steps[index - 1]?.robots;
  const out = emptyRobots();
  if (!source) return out;
  ROBOT_ORDER.forEach((colour, i) => {
    const cell = source[i];
    out[colour] = cell ? { x: cell.x, y: cell.y } : null;
  });
  return out;
}

function startRobots(): Array<Cell | null> {
  return ROBOT_ORDER.map((colour) => robots[colour]);
}

function commit(index: number): void {
  stepIndex = Math.min(Math.max(index, 0), steps.length);
  stepLabel.textContent = `${stepIndex} / ${steps.length}`;
  Array.from(stepList.children).forEach((item, i) => item.classList.toggle("active", i === stepIndex - 1));
  const active = stepList.children[stepIndex - 1] as HTMLElement | undefined;
  active?.scrollIntoView({ block: "nearest" });
}

function renderStep(index: number): void {
  commit(index);
  robotPicker.setMoving(null);
  robotPicker.setRobotsOnly(positionsAt(stepIndex));
}

function cancelAnimation(): void {
  animationToken++;
  if (animation) cancelAnimationFrame(animation);
  animation = 0;
  robotPicker.setMoving(null);
  robotPicker.setRobotsOnly(positionsAt(stepIndex));
}

function stopPlayback(): void {
  playing = false;
  playButton.textContent = "▶";
  cancelAnimation();
}

async function goTo(index: number, animate: boolean): Promise<void> {
  cancelAnimation();
  const to = Math.min(Math.max(index, 0), steps.length);
  if (to === stepIndex) return;
  const from = stepIndex;
  commit(to);
  if (!animate || Math.abs(to - from) !== 1) {
    robotPicker.setRobotsOnly(positionsAt(to));
    return;
  }
  await animateStep(Math.max(to, from), animationToken);
}

function animateStep(index: number, token: number): Promise<void> {
  const step = steps[index - 1];
  const colour = ROBOT_ORDER[step.robot];
  const before = positionsAt(index - 1);
  const after = positionsAt(index);
  const start = before[colour];
  const reported = Array.isArray(step.path) ? step.path.filter((cell) => cell && typeof cell.x === "number") : [];
  const path = reported.length > 1 ? reported : start && after[colour] ? [start, after[colour] as Cell] : null;

  if (!start || !path) {
    robotPicker.setRobotsOnly(after);
    return Promise.resolve();
  }

  const segments = path.length - 1;
  const duration = Math.max(220, 90 * segments);
  return new Promise((done) => {
    const started = performance.now();
    const frame = (now: number): void => {
      if (token !== animationToken) return done();
      const progress = Math.min(1, (now - started) / duration);
      const position = progress * segments;
      const segment = Math.min(segments - 1, Math.floor(position));
      const local = position - segment;
      robotPicker.setRobotsOnly(before);
      robotPicker.setMoving({ colour, from: path[segment], to: path[segment + 1], t: local });
      if (progress < 1) {
        animation = requestAnimationFrame(frame);
        return;
      }
      robotPicker.setMoving(null);
      robotPicker.setRobotsOnly(after);
      done();
    };
    animation = requestAnimationFrame(frame);
  });
}

async function play(): Promise<void> {
  if (!steps.length) return;
  if (stepIndex >= steps.length) renderStep(0);
  playing = true;
  playButton.textContent = "⏸";
  while (playing && stepIndex < steps.length) {
    commit(stepIndex + 1);
    await animateStep(stepIndex, animationToken);
  }
  stopPlayback();
}

playButton.addEventListener("click", () => {
  if (playing) stopPlayback();
  else void play();
});

stepPrev.addEventListener("click", () => {
  stopPlayback();
  void goTo(stepIndex - 1, false);
});

stepNext.addEventListener("click", () => {
  stopPlayback();
  void goTo(stepIndex + 1, true);
});

resetButton.addEventListener("click", () => {
  stopPlayback();
  renderStep(0);
});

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
    remove: removeInput.checked,
    verified: verifiedInput.checked,
    corners: picker ? picker.corners.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) })) : null,
    robots: detectedRobots && !sameRobots(robots, detectedRobots) ? { ...robots } : null,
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

async function go(step: number): Promise<void> {
  if (dirty) await save();
  if (current + step >= 0 && current + step < samples.length) show(current + step);
}

function scheduleSave(): void {
  dirty = true;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void save(), 600);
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

pickFileButton.addEventListener("click", () => fileInput.click());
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
  canvas.toBlob((blob) => {
    if (blob) void addImage(blob);
  }, "image/jpeg", 0.92);
  stopCamera();
});

function syncTarget(): void {
  if (!scan) return;
  robotPicker.setTargets(
    scan.targets.map((target) => ({ ...target, shape: target.label.split(" ")[1] })),
    targetsInput.checked,
  );
  const target = scan.targets[scan.chosen];
  robotPicker.setTarget(target?.cell ?? null, target?.colour ?? "any");
}

targetsInput.addEventListener("change", () => syncTarget());

function insetCorners(width: number, height: number): Point[] {
  const inset = 0.06;
  return [
    { x: width * inset, y: height * inset },
    { x: width * (1 - inset), y: height * inset },
    { x: width * (1 - inset), y: height * (1 - inset) },
    { x: width * inset, y: height * (1 - inset) },
  ];
}

removeInput.addEventListener("change", () => {
  document.body.classList.toggle("marked-remove", removeInput.checked);
  scheduleSave();
});

verifiedInput.addEventListener("change", () => scheduleSave());
showPhoto.addEventListener("change", () => robotPicker.setShowPhoto(showPhoto.checked));
coordsInput.addEventListener("change", () => robotPicker.setShowCoords(coordsInput.checked));
prevButton.addEventListener("click", () => void go(-1));
nextButton.addEventListener("click", () => void go(1));

window.addEventListener("keydown", (event) => {
  const target = event.target;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) return;
  if (event.key === "ArrowRight") void go(1);
  if (event.key === "ArrowLeft") void go(-1);
});

void boot();
