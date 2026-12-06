const STOP_ANGLES = [0, 36, 76, 114, 150, 190, 226, 266, 306, 336, 360];

const OUTER = [
  "#00c4ee",
  "#ff2e00",
  "#ff9e00",
  "#0a0b0e",
  "#d41a08",
  "#090a0d",
  "#22b53b",
  "#14b8dc",
  "#489eff",
  "#0d0e12",
  "#00c4ee",
];
const MID = [
  "#88d868",
  "#ff7b00",
  "#ffbe0a",
  "#3a2408",
  "#e86a0c",
  "#321f08",
  "#96cf2a",
  "#7cd466",
  "#bfa848",
  "#382308",
  "#88d868",
];
const CORE = [
  "#ffe426",
  "#ffb800",
  "#ffdc1e",
  "#b86e06",
  "#f59f0a",
  "#a86006",
  "#f2d61c",
  "#ffe228",
  "#ffc812",
  "#b26a06",
  "#ffe426",
];

const RINGS = 48;
const SIZE = 512;
const cache = new Map<string, string>();

function ringGradient(ctx: CanvasRenderingContext2D, centre: number, palette: string[], turn: number): CanvasGradient {
  const gradient = ctx.createConicGradient(-Math.PI / 2 + (turn * Math.PI) / 180, centre, centre);
  STOP_ANGLES.forEach((angle, index) => gradient.addColorStop(angle / 360, palette[index]!));
  return gradient;
}

function paintHole(ctx: CanvasRenderingContext2D, centre: number): void {
  const hole = ctx.createRadialGradient(centre, centre, 0, centre, centre, SIZE * 0.5);
  hole.addColorStop(0, "#000");
  hole.addColorStop(0.27, "#000");
  hole.addColorStop(0.35, "rgba(38, 6, 2, 0.94)");
  hole.addColorStop(0.43, "rgba(120, 28, 4, 0.58)");
  hole.addColorStop(0.54, "rgba(255, 196, 12, 0.22)");
  hole.addColorStop(0.72, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = hole;
  ctx.fillRect(0, 0, SIZE, SIZE);
}

function paintGloss(ctx: CanvasRenderingContext2D): void {
  const sheen = ctx.createRadialGradient(SIZE * 0.36, SIZE * 0.16, 0, SIZE * 0.36, SIZE * 0.16, SIZE * 0.42);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0.24)");
  sheen.addColorStop(0.46, "rgba(255, 255, 255, 0.06)");
  sheen.addColorStop(0.75, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, SIZE, SIZE);

  const vignette = ctx.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.32, SIZE / 2, SIZE / 2, SIZE * 0.5);
  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(0, 0, 0, 0.42)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, SIZE, SIZE);
}

/** Fades the art out at the rim so it reads as printed on the tile instead of pasted on it. */
function feather(ctx: CanvasRenderingContext2D, square: boolean): void {
  const mask = document.createElement("canvas");
  mask.width = SIZE;
  mask.height = SIZE;
  const maskCtx = mask.getContext("2d");
  if (!maskCtx) return;
  const inset = SIZE * 0.035;
  const centre = SIZE / 2;
  maskCtx.fillStyle = "#fff";
  if (square) {
    maskCtx.beginPath();
    maskCtx.roundRect(inset, inset, SIZE - 2 * inset, SIZE - 2 * inset, SIZE * 0.06);
    maskCtx.fill();
  } else {
    const rim = maskCtx.createRadialGradient(centre, centre, SIZE * 0.34, centre, centre, centre);
    rim.addColorStop(0, "#fff");
    rim.addColorStop(0.55, "#fff");
    rim.addColorStop(1, "rgba(255, 255, 255, 0)");
    maskCtx.fillStyle = rim;
    maskCtx.fillRect(0, 0, SIZE, SIZE);
  }

  ctx.save();
  ctx.globalCompositeOperation = "destination-in";
  if (square) ctx.filter = `blur(${Math.round(SIZE * 0.014)}px)`;
  ctx.drawImage(mask, 0, 0);
  ctx.restore();
}

function paint(rotation: number, square: boolean): string {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const centre = SIZE / 2;

  ctx.save();
  ctx.beginPath();
  if (square) {
    const inset = SIZE * 0.015;
    const radius = SIZE * 0.035;
    ctx.roundRect(inset, inset, SIZE - 2 * inset, SIZE - 2 * inset, radius);
  } else {
    ctx.arc(centre, centre, centre, 0, Math.PI * 2);
  }
  ctx.clip();
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, SIZE, SIZE);

  for (let i = 0; i < RINGS; i += 1) {
    const diameter = (1.48 - i * 0.0281) * SIZE;
    const palette = i >= 35 ? CORE : i >= 24 ? MID : OUTER;
    const turn = i * i * 0.235 + rotation;
    ctx.beginPath();
    ctx.arc(centre, centre, diameter / 2, 0, Math.PI * 2);
    ctx.fillStyle = ringGradient(ctx, centre, palette, turn);
    ctx.fill();
  }
  paintHole(ctx, centre);
  paintGloss(ctx);
  feather(ctx, square);
  ctx.restore();
  return canvas.toDataURL("image/png");
}

export function vortexDataUrl(rotation = 0, square = false): string {
  const key = `${((rotation % 360) + 360) % 360}:${square ? "square" : "round"}`;
  const existing = cache.get(key);
  if (existing) return existing;
  const url = paint(((rotation % 360) + 360) % 360, square);
  cache.set(key, url);
  return url;
}
