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

  if (symbol.shape === "vortex") {
    const palette = ["#ef4444", "#eab308", "#22c55e", "#3b82f6"];
    palette.forEach((fill, index) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r * 0.72, (index * Math.PI) / 2, ((index + 1) * Math.PI) / 2);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    });
    return;
  }

  ctx.fillStyle = colors[symbol.color as RobotColor];
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = Math.max(2, Math.min(width, height) * 0.03);

  if (symbol.shape === "moon") {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - r * 0.16, cy, r * 0.44, Math.PI * 0.55, Math.PI * 1.45);
    ctx.fillStyle = "#f8fafc";
    ctx.fill();
  } else if (symbol.shape === "triangle") {
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = Math.max(2, Math.min(width, height) * 0.03);
    for (let ray = 0; ray < 8; ray += 1) {
      const angle = (ray * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * r * 0.8, cy + Math.sin(angle) * r * 0.8);
      ctx.lineTo(cx + Math.cos(angle) * r * 0.97, cy + Math.sin(angle) * r * 0.97);
      ctx.stroke();
    }
    ctx.strokeStyle = "#f8fafc";
    drawPolygon(ctx, cx, cy, r * 0.66, 3, -Math.PI / 2);
    ctx.fill();
    ctx.stroke();
  } else if (symbol.shape === "star") {
    drawPolygon(ctx, cx, cy, r * 0.7, 6, 0);
    ctx.fill();
    ctx.stroke();
    drawStar(ctx, cx, cy, r * 0.52, r * 0.18, 4);
    ctx.fillStyle = "#f8fafc";
    ctx.fill();
  } else {
    drawPolygon(ctx, cx, cy, r * 0.66, 4, 0);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.68, r * 0.22, -0.3, 0, Math.PI * 2);
    ctx.stroke();
  }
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
