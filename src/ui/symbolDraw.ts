import type { CenterSymbol } from "../cv/centerSymbol";
import type { RobotColor } from "../solver/boardState";

export interface SymbolBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function drawCenterSymbol(
  ctx: CanvasRenderingContext2D,
  symbol: CenterSymbol | null,
  box: SymbolBox,
  colors: Record<RobotColor, string>,
): void {
  const width = box.x1 - box.x0;
  const height = box.y1 - box.y0;
  const cx = box.x0 + width / 2;
  const cy = box.y0 + height / 2;
  const r = Math.min(width, height) * 0.31;

  ctx.fillStyle = "#1e293b";
  ctx.fillRect(box.x0, box.y0, width, height);

  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = Math.max(2, Math.min(width, height) * 0.025);
  ctx.strokeRect(box.x0, box.y0, width, height);

  if (!symbol) return;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#0f172a";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#cbd5e1";
  ctx.stroke();

  drawSymbolGlyph(ctx, cx, cy, r * 0.72, symbol.shape, colors[symbol.color as RobotColor], "#f8fafc");
}

/** The printed symbol itself, without the centre plate, so targets can reuse it. */
function drawSymbolGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  shape: CenterSymbol["shape"],
  colour: string,
  outline: string,
): void {
  if (shape === "vortex") {
    const palette = ["#ef4444", "#eab308", "#22c55e", "#3b82f6"];
    palette.forEach((fill, index) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, (index * Math.PI) / 2, ((index + 1) * Math.PI) / 2);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    });
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = outline;
    ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.stroke();
    return;
  }

  ctx.fillStyle = colour;
  ctx.strokeStyle = outline;
  ctx.lineWidth = Math.max(2, r * 0.16);

  if (shape === "moon") {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - r * 0.16, cy, r * 0.44, Math.PI * 0.55, Math.PI * 1.45);
    ctx.fillStyle = outline;
    ctx.fill();
  } else if (shape === "triangle") {
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = Math.max(2, r * 0.16);
    for (let ray = 0; ray < 8; ray += 1) {
      const angle = (ray * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * r * 0.8, cy + Math.sin(angle) * r * 0.8);
      ctx.lineTo(cx + Math.cos(angle) * r * 0.97, cy + Math.sin(angle) * r * 0.97);
      ctx.stroke();
    }
    ctx.strokeStyle = outline;
    drawPolygon(ctx, cx, cy, r * 0.66, 3, -Math.PI / 2);
    ctx.fill();
    ctx.stroke();
  } else if (shape === "star") {
    drawPolygon(ctx, cx, cy, r * 0.7, 6, 0);
    ctx.fill();
    ctx.stroke();
    drawStar(ctx, cx, cy, r * 0.52, r * 0.18, 4);
    ctx.fillStyle = outline;
    ctx.fill();
  } else {
    const half = r * 0.82;
    ctx.beginPath();
    ctx.rect(cx - half, cy - half, half * 2, half * 2);
    ctx.fill();
    ctx.stroke();

    const ball = r * 0.4;
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.04, ball, 0, Math.PI * 2);
    ctx.fillStyle = lighten(colour);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy - r * 0.04, ball * 1.5, ball * 0.42, -0.35, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(1, r * 0.09);
    ctx.stroke();
  }
}

function lighten(hex: string, amount = 0.45): string {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  const mix = (channel: number): number => Math.round(channel + (255 - channel) * amount);
  const r = mix((value >> 16) & 255);
  const g = mix((value >> 8) & 255);
  const b = mix(value & 255);
  return `rgb(${r} ${g} ${b})`;
}

const TARGET_SYMBOL: Record<string, CenterSymbol["shape"]> = {
  circle: "moon",
  triangle: "triangle",
  square: "planet",
  hex: "star",
  vortex: "vortex",
};

export function drawTargetSymbol(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  shape: string | undefined,
  colour: string,
): void {
  drawSymbolGlyph(ctx, cx, cy, r, TARGET_SYMBOL[shape ?? "circle"] ?? "moon", colour, "#0f172a");
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  sides: number,
  offset: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = offset + (i * Math.PI * 2) / sides;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  points: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
