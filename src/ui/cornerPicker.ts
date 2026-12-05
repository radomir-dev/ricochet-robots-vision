import { detectBoardCorners } from "../cv/corners";
import type { Point } from "../cv/homography";

const INSET = 0.06;
const DETECT_SIDE = 320;
const MAX_ZOOM = 8;

export class CornerPicker {
  readonly corners: Point[];
  private drag = -1;
  private zoom = 1;
  private offset = { x: 0, y: 0 };
  private pan: { x: number; y: number } | null = null;
  private readonly listeners = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly image: HTMLImageElement,
    private readonly onChange?: () => void,
    initialCorners?: Point[] | null,
  ) {
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    this.corners = initialCorners?.length === 4
      ? initialCorners.map((corner) => ({ ...corner }))
      : detectInitialCorners(image) ?? defaultCorners(canvas.width, canvas.height);

    const { signal } = this.listeners;
    canvas.addEventListener("wheel", (event) => this.onWheel(event), { signal, passive: false });
    canvas.addEventListener("pointerdown", (event) => this.onDown(event), { signal });
    canvas.addEventListener("pointermove", (event) => this.onMove(event), { signal });
    canvas.addEventListener("pointerup", () => this.onUp(), { signal });
    canvas.addEventListener("pointercancel", () => this.onUp(), { signal });
    this.render();
  }

  destroy(): void {
    this.listeners.abort();
  }

  sourceImageData(): ImageData {
    const buffer = document.createElement("canvas");
    buffer.width = this.image.naturalWidth;
    buffer.height = this.image.naturalHeight;
    const ctx = buffer.getContext("2d");
    if (!ctx) throw new Error("2d context unavailable");
    ctx.drawImage(this.image, 0, 0);
    return ctx.getImageData(0, 0, buffer.width, buffer.height);
  }

  private get viewWidth(): number {
    return this.canvas.width / this.zoom;
  }

  private get viewHeight(): number {
    return this.canvas.height / this.zoom;
  }

  private onWheel(event: WheelEvent): void {
    if (!event.ctrlKey) return;
    event.preventDefault();

    const rect = this.canvas.getBoundingClientRect();
    const fx = (event.clientX - rect.left) / rect.width;
    const fy = (event.clientY - rect.top) / rect.height;
    const anchorX = this.offset.x + fx * this.viewWidth;
    const anchorY = this.offset.y + fy * this.viewHeight;
    const zoom = clamp(this.zoom * (event.deltaY < 0 ? 1.2 : 1 / 1.2), 1, MAX_ZOOM);

    this.zoom = zoom;
    this.offset = zoom === 1
      ? { x: 0, y: 0 }
      : {
          x: clamp(anchorX - fx * this.viewWidth, 0, this.canvas.width - this.viewWidth),
          y: clamp(anchorY - fy * this.viewHeight, 0, this.canvas.height - this.viewHeight),
        };
    this.render();
  }

  private onDown(event: PointerEvent): void {
    const point = this.toImage(event);
    const radius = this.hitRadius();
    let nearest = -1;
    let best = radius;
    this.corners.forEach((corner, index) => {
      const handle = this.handlePosition(corner);
      const distance = Math.hypot(handle.x - point.x, handle.y - point.y);
      if (distance < best) {
        best = distance;
        nearest = index;
      }
    });

    this.drag = nearest;
    this.pan = nearest < 0 && this.zoom > 1 ? { x: event.clientX, y: event.clientY } : null;
    if (nearest >= 0 || this.pan) this.canvas.setPointerCapture(event.pointerId);
  }

  private onMove(event: PointerEvent): void {
    if (this.pan) {
      const rect = this.canvas.getBoundingClientRect();
      const scale = this.canvas.width / rect.width / this.zoom;
      this.offset = {
        x: clamp(this.offset.x - (event.clientX - this.pan.x) * scale, 0, this.canvas.width - this.viewWidth),
        y: clamp(this.offset.y - (event.clientY - this.pan.y) * scale, 0, this.canvas.height - this.viewHeight),
      };
      this.pan = { x: event.clientX, y: event.clientY };
      this.render();
      return;
    }
    if (this.drag < 0) return;

    const point = this.toImage(event);
    this.corners[this.drag] = { x: point.x, y: point.y };
    this.render();
    this.onChange?.();
  }

  private onUp(): void {
    this.drag = -1;
    this.pan = null;
  }

  private toImage(event: PointerEvent): Point {
    const rect = this.canvas.getBoundingClientRect();
    const fx = (event.clientX - rect.left) / rect.width;
    const fy = (event.clientY - rect.top) / rect.height;
    return {
      x: this.offset.x + fx * this.viewWidth,
      y: this.offset.y + fy * this.viewHeight,
    };
  }

  private handlePosition(corner: Point): Point {
    return {
      x: clamp(corner.x, 0, this.canvas.width),
      y: clamp(corner.y, 0, this.canvas.height),
    };
  }

  private hitRadius(): number {
    return (Math.min(this.canvas.width, this.canvas.height) * 0.04) / this.zoom;
  }

  render(): void {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    const { width, height } = this.canvas;
    const zoom = this.zoom;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(zoom, 0, 0, zoom, -this.offset.x * zoom, -this.offset.y * zoom);
    ctx.drawImage(this.image, 0, 0, width, height);

    ctx.lineWidth = Math.max(2, Math.min(width, height) * 0.004) / zoom;
    ctx.strokeStyle = "#38bdf8";
    ctx.beginPath();
    this.corners.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    ctx.stroke();

    const radius = (Math.min(width, height) * 0.024) / zoom;
    for (const corner of this.corners) {
      const point = this.handlePosition(corner);
      const outside = point.x !== corner.x || point.y !== corner.y;
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = outside ? "rgba(56, 189, 248, 0.35)" : "rgba(56, 189, 248, 0.85)";
      ctx.fill();
      ctx.lineWidth = Math.max(2, radius * 0.3) / zoom;
      ctx.strokeStyle = "#f8fafc";
      if (outside) ctx.setLineDash([radius * 0.8, radius * 0.6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}

function defaultCorners(width: number, height: number): Point[] {
  return [
    { x: width * INSET, y: height * INSET },
    { x: width * (1 - INSET), y: height * INSET },
    { x: width * (1 - INSET), y: height * (1 - INSET) },
    { x: width * INSET, y: height * (1 - INSET) },
  ];
}

function detectInitialCorners(image: HTMLImageElement): Point[] | null {
  const scale = Math.min(1, DETECT_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const small = document.createElement("canvas");
  small.width = width;
  small.height = height;
  const ctx = small.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, width, height);
  const found = detectBoardCorners(ctx.getImageData(0, 0, width, height));
  if (!found) return null;
  const sx = image.naturalWidth / width;
  const sy = image.naturalHeight / height;
  return found.map(({ x, y }) => ({ x: x * sx, y: y * sy }));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}
