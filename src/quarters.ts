import "./styles.css";
import "./review.css";

import { QUARTERS, type Quarter } from "./cv/quarters";
import { TARGET_FILL, drawQuarter, targetAt, withTarget, type TargetMap } from "./ui/quarterPreview";

interface Shot {
  quarter: string;
  targets: TargetMap;
  verified: boolean;
}

const photoCanvas = required<HTMLCanvasElement>("#photo");
const modelCanvas = required<HTMLCanvasElement>("#model");
const nameLabel = required<HTMLParagraphElement>("#shot-name");
const counter = required<HTMLSpanElement>("#counter");
const status = required<HTMLSpanElement>("#save-status");
const verifiedInput = required<HTMLInputElement>("#verified");
const overlayInput = required<HTMLInputElement>("#overlay");
const quarterSelect = required<HTMLSelectElement>("#quarter");
const palette = required<HTMLDivElement>("#colours");

const COLOURS = ["red", "yellow", "green", "blue", "vortex"] as const;

let files: string[] = [];
let shots: Record<string, Shot> = {};
let current = 0;
let selected: (typeof COLOURS)[number] = "red";
let saveTimer = 0;

function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

for (const quarter of QUARTERS) {
  const option = document.createElement("option");
  option.value = quarter.id;
  option.textContent = quarter.id;
  quarterSelect.append(option);
}

for (const colour of COLOURS) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `swatch ${colour}`;
  button.textContent = colour;
  button.addEventListener("click", () => {
    selected = colour;
    paintPalette();
  });
  palette.append(button);
}
paintPalette();

function paintPalette(): void {
  for (const button of palette.querySelectorAll("button"))
    button.classList.toggle("active", button.textContent === selected);
}

function entry(): Shot {
  const file = files[current];
  return shots[file] ?? { quarter: "red-0", targets: {}, verified: false };
}

function selectQuarter(value: string): Quarter {
  return QUARTERS.find((quarter) => quarter.id === value) ?? QUARTERS[0];
}

async function load(): Promise<void> {
  const response = await fetch("/api/quarters");
  const data = (await response.json()) as { shots: Record<string, Shot> };
  shots = data.shots;
  files = Object.keys(shots).toSorted((a, b) => quarterOrder(a).localeCompare(quarterOrder(b)));
  show(0);
}

function quarterOrder(file: string): string {
  return shots[file]?.quarter ?? file;
}

function show(index: number): void {
  if (!files.length) return;
  current = Math.min(Math.max(index, 0), files.length - 1);
  const file = files[current];
  const shot = entry();

  nameLabel.textContent = file;
  counter.textContent = `${current + 1} / ${files.length}`;
  verifiedInput.checked = shot.verified;
  quarterSelect.value = shot.quarter;
  status.textContent = "";
  render();
}

function render(): void {
  drawQuarter(modelCanvas, selectQuarter(entry().quarter), entry().targets);
  void drawPhoto(files[current]);
}

async function drawPhoto(file: string): Promise<void> {
  const image = new Image();
  image.src = `/api/quarters/image/${encodeURIComponent(file)}`;
  await image.decode().catch(() => undefined);
  const ctx = photoCanvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(image, 0, 0, photoCanvas.width, photoCanvas.height);
  if (!overlayInput.checked) return;

  ctx.strokeStyle = "rgba(20, 120, 220, 0.55)";
  ctx.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    const at = (i * photoCanvas.width) / 8;
    ctx.beginPath();
    ctx.moveTo(at, 0);
    ctx.lineTo(at, photoCanvas.height);
    ctx.moveTo(0, at);
    ctx.lineTo(photoCanvas.width, at);
    ctx.stroke();
  }

  const cell = photoCanvas.width / 8;
  ctx.lineWidth = 4;
  for (const [colour, [x, y]] of Object.entries(entry().targets)) {
    ctx.strokeStyle = TARGET_FILL[colour] ?? "#000";
    ctx.beginPath();
    ctx.arc(x * cell + cell / 2, y * cell + cell / 2, cell * 0.32, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function cellFromEvent(event: MouseEvent, canvas: HTMLCanvasElement): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * 8);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * 8);
  return { x: Math.min(7, Math.max(0, x)), y: Math.min(7, Math.max(0, y)) };
}

function place(event: MouseEvent): void {
  const cell = cellFromEvent(event, photoCanvas);
  const shot = entry();
  const existing = targetAt(shot.targets, cell);
  const next = existing === selected ? null : selected;
  shots[files[current]] = { ...shot, targets: withTarget(shot.targets, cell, next), verified: false };
  verifiedInput.checked = false;
  render();
  scheduleSave();
}

function scheduleSave(): void {
  status.textContent = "Saving…";
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void save(), 500);
}

async function save(): Promise<void> {
  const file = files[current];
  const shot = shots[file];
  const response = await fetch("/api/quarters", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file, quarter: shot.quarter, targets: shot.targets, verified: shot.verified }),
  });
  status.textContent = response.ok ? "Saved" : `Save failed: ${await response.text()}`;
}

overlayInput.addEventListener("change", () => render());

photoCanvas.addEventListener("click", place);
modelCanvas.addEventListener("click", place);

verifiedInput.addEventListener("change", () => {
  shots[files[current]] = { ...entry(), verified: verifiedInput.checked };
  scheduleSave();
});

quarterSelect.addEventListener("change", () => {
  shots[files[current]] = { ...entry(), quarter: quarterSelect.value, verified: false };
  verifiedInput.checked = false;
  render();
  scheduleSave();
});

required<HTMLButtonElement>("#prev").addEventListener("click", () => show(current - 1));
required<HTMLButtonElement>("#next").addEventListener("click", () => show(current + 1));

window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowRight") show(current + 1);
  if (event.key === "ArrowLeft") show(current - 1);
});

void load();
