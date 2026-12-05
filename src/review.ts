import "./styles.css";
import "./review.css";
import { parseBoardWithQuarters } from "./cv/boardParser";
import type { Quarter } from "./cv/quarters";
import { solveWithReference } from "./solver/reference";
import { boardTargets, locateTarget, solverLink, type BoardTarget } from "./cv/shareLink";
import { warp, type Point } from "./cv/homography";
import type { Board } from "./solver/boardState";
import { robotCount } from "./ui/boardPreview";
import { CornerPicker } from "./ui/cornerPicker";
import { RobotPicker } from "./ui/robotPicker";

const WORK_SIZE = 800;

interface Sample {
  file: string;
  created?: string;
}

interface Detected {
  corners: Point[] | null;
  robots: Board["robots"] | null;
}

interface Note {
  note: string;
  remove?: boolean;
  verified?: boolean;
  corners: Point[] | null;
  robots?: Board["robots"] | null;
  detected?: Detected | null;
  updatedAt?: string;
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
const solverAnchor = required<HTMLAnchorElement>("#solver-link");
const solutionLabel = required<HTMLSpanElement>("#solution");
const targetSelect = required<HTMLSelectElement>("#target");
const fileInput = required<HTMLInputElement>("#file-input");
const pickFileButton = required<HTMLButtonElement>("#pick-file");
const pickLinkButton = required<HTMLButtonElement>("#pick-link");
const pickCameraButton = required<HTMLButtonElement>("#pick-camera");
const cameraDialog = required<HTMLDialogElement>("#camera");
const cameraVideo = required<HTMLVideoElement>("#camera-video");
const cameraShot = required<HTMLButtonElement>("#camera-shot");
const cameraCancel = required<HTMLButtonElement>("#camera-cancel");

const robotPicker = new RobotPicker(flatCanvas, () => {
  unverify();
  if (lastBoard) {
    lastBoard.robots = robotPicker.getRobots();
    updateLink(lastBoard, lastQuarters);
  }
  scheduleSave();
});

let samples: Sample[] = [];
let notes: Record<string, Note> = {};
let current = 0;
let picker: CornerPicker | null = null;
let detectedRobots: Board["robots"] | null = null;
let detectedCorners: Point[] | null = null;
const imageCache = new Map<string, HTMLImageElement>();
const CACHE_LIMIT = 8;
let dirty = false;
let timer = 0;
let saveTimer = 0;
let loadToken = 0;

function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`${selector} is missing from the page`);
  return element;
}

async function boot(): Promise<void> {
  samples = await fetch("/api/samples").then((response) => response.json() as Promise<Sample[]>);
  const requested = Number.parseInt(new URLSearchParams(location.search).get("sample") ?? "1", 10);
  show(Number.isFinite(requested) ? requested - 1 : 0);
  notes = await fetch("/api/notes").then((response) => response.json() as Promise<Record<string, Note>>);
  if (notes[samples[current].file]) show(current);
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
  imageCache.clear();
  show(0);
}

function firstImage(fileList: FileList | null): Blob | null {
  for (const file of Array.from(fileList ?? [])) if (file.type.startsWith("image/")) return file;
  return null;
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

let cameraStream: MediaStream | null = null;

function stopCamera(): void {
  for (const track of cameraStream?.getTracks() ?? []) track.stop();
  cameraStream = null;
  cameraVideo.srcObject = null;
  if (cameraDialog.open) cameraDialog.close();
}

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

function loadImage(file: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(file);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      imageCache.set(file, image);
      while (imageCache.size > CACHE_LIMIT) {
        const oldest = imageCache.keys().next().value;
        if (oldest === undefined) break;
        imageCache.delete(oldest);
      }
      resolve(image);
    };
    image.onerror = () => reject(new Error(`Could not load ${file}`));
    image.src = `/api/image/${encodeURIComponent(file)}`;
  });
}

function prefetchAround(index: number): void {
  const neighbours = [index + 1, index - 1, index + 2, index - 2]
    .filter((i) => i >= 0 && i < samples.length)
    .map((i) => samples[i].file);

  const run = (): void => {
    for (const file of neighbours) {
      if (!imageCache.has(file)) void loadImage(file).catch(() => undefined);
    }
  };
  const idle = (window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => void }).requestIdleCallback;
  if (idle) idle(run, { timeout: 2000 });
  else window.setTimeout(run, 300);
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
  removeInput.checked = entry?.remove ?? false;
  verifiedInput.checked = entry?.verified ?? false;
  document.body.classList.toggle("marked-remove", removeInput.checked);
  window.clearTimeout(saveTimer);
  dirty = false;
  saveStatus.textContent = "";
  recognizedLabel.textContent = "";

  const token = ++loadToken;
  loadImage(sample.file)
    .then((image) => {
      if (token !== loadToken) return;
      picker?.destroy();
      picker = new CornerPicker(pickerCanvas, image, onCornersMoved, entry?.corners);
      detectedCorners = picker.corners.map(({ x, y }) => ({ x, y }));
      recognize();
      prefetchAround(current);
    })
    .catch(() => {
      if (token === loadToken) nameLabel.textContent = `${sample.file} — failed to load`;
    });
}

function onCornersMoved(): void {
  unverify();
  window.clearTimeout(timer);
  timer = window.setTimeout(recognize, 150);
  scheduleSave();
}

function recognize(): void {
  if (!picker) return;

  let warped: ImageData;
  try {
    warped = warp(picker.sourceImageData(), picker.corners, WORK_SIZE);
  } catch {
    recognizedLabel.textContent = "Corners overlap — recognition skipped.";
    return;
  }

  const { board, quarters, centerSymbol, centerOffset, grid } = parseBoardWithQuarters(warped);
  detectedRobots = { ...board.robots };
  const savedRobots = notes[samples[current].file]?.robots;
  if (savedRobots) board.robots = { ...savedRobots };
  robotPicker.setRobots(warped, board, grid, centerSymbol, quarters);

  const labels = quarters.map((q) => q.id).join(" · ");
  const symbolLabel = !centerSymbol
    ? "none"
    : `${centerSymbol.shape === "vortex" ? "vortex" : `${centerSymbol.color} ${centerSymbol.shape}`} @ (${centerSymbol.cell.x},${centerSymbol.cell.y})`;
  const off = Math.max(Math.abs(centerOffset.x), Math.abs(centerOffset.y));
  const warning = off > 0.5 ? ` · ⚠ centre block off by ${off.toFixed(1)} cells — corners likely wrong` : "";
  const missing = 5 - robotCount(board);
  const hint = missing > 0 ? ` · drag the missing ${missing === 1 ? "robot" : "robots"} onto the board` : "";
  recognizedLabel.textContent = `${robotCount(board)}/5 robots · center: ${symbolLabel} · quarters: ${labels}${warning}${hint}`;

  targets = boardTargets(quarters);
  fillTargets(targets);
  const found = locateTarget(
    quarters,
    centerSymbol ? (centerSymbol.color === "vortex" ? "any" : centerSymbol.color) : "any",
    centerSymbol?.shape ?? "vortex",
  );
  if (found) {
    const index = targets.findIndex((target) => target.label === found.label && target.cell.x === found.cell.x && target.cell.y === found.cell.y);
    if (index >= 0) targetSelect.selectedIndex = index;
  }
  updateLink(board, quarters);
}

let targets: BoardTarget[] = [];
let lastBoard: Board | null = null;
let lastQuarters: readonly Quarter[] = [];

function fillTargets(list: BoardTarget[]): void {
  const wanted = list.map((target) => `${target.label}@${target.cell.x},${target.cell.y}`);
  const have = Array.from(targetSelect.options, (option) => option.value);
  if (wanted.join("|") === have.join("|")) return;

  const previous = targetSelect.value;
  targetSelect.replaceChildren();
  list.forEach((target, i) => {
    const option = document.createElement("option");
    option.value = `${target.label}@${target.cell.x},${target.cell.y}`;
    option.textContent = `${target.label} (${target.cell.x},${target.cell.y})`;
    option.dataset.index = String(i);
    targetSelect.append(option);
  });
  const keep = wanted.indexOf(previous);
  targetSelect.selectedIndex = keep >= 0 ? keep : 0;
}

function updateLink(board: Board, quarters: readonly Quarter[]): void {
  lastBoard = board;
  lastQuarters = quarters;
  const chosen = targets[Number(targetSelect.selectedIndex)] ?? null;
  robotPicker.setTargets(targets.map((target) => ({ ...target, shape: target.label.split(" ")[1] })), targetsInput.checked);
  robotPicker.setTarget(chosen?.cell ?? null, chosen?.colour ?? "any");
  const link = solverLink(board, quarters, chosen);
  solverAnchor.hidden = link === null;
  if (link) solverAnchor.href = link;
  void showSolution(link);
}

let solutionToken = 0;

async function showSolution(link: string | null): Promise<void> {
  const token = ++solutionToken;
  solutionLabel.textContent = "";
  if (!link) return;
  const compact = link.split("#s=")[1];
  try {
    const solution = await solveWithReference(compact);
    if (token !== solutionToken) return;
    solutionLabel.textContent = solution ? `${solution.moves} moves` : "no solution";
    solutionLabel.title = solution ? `${solution.visitedStates} states explored` : "";
  } catch (error) {
    if (token === solutionToken) solutionLabel.textContent = "solver failed";
    console.error(error);
  }
}

targetSelect.addEventListener("change", () => {
  if (lastBoard) updateLink(lastBoard, lastQuarters);
});

async function save(): Promise<void> {
  const sample = samples[current];
  if (!sample) return;
  const payload = {
    file: sample.file,
    note: notes[sample.file]?.note ?? "",
    remove: removeInput.checked,
    verified: verifiedInput.checked,
    corners: picker ? picker.corners.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) })) : null,
    robots: detectedRobots ? robotPicker.getRobots() : null,
    detected: {
      corners: detectedCorners ? detectedCorners.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) })) : null,
      robots: detectedRobots,
    },
  };

  saveStatus.textContent = "Saving…";
  try {
    const response = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(await response.text());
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

removeInput.addEventListener("change", () => {
  document.body.classList.toggle("marked-remove", removeInput.checked);
  scheduleSave();
});

targetsInput.addEventListener("change", () => {
  if (lastBoard) updateLink(lastBoard, lastQuarters);
});

verifiedInput.addEventListener("change", () => scheduleSave());

function unverify(): void {
  verifiedInput.checked = false;
}

showPhoto.addEventListener("change", () => {
  robotPicker.setShowPhoto(showPhoto.checked);
});

function scheduleSave(): void {
  dirty = true;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void save(), 600);
}
prevButton.addEventListener("click", () => void go(-1));
nextButton.addEventListener("click", () => void go(1));

window.addEventListener("keydown", (event) => {
  const target = event.target;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) return;
  if (event.key === "ArrowRight") void go(1);
  if (event.key === "ArrowLeft") void go(-1);
});

void boot();
