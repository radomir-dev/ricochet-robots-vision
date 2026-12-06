import type { Point } from "../cv/homography";

const MAX_ZOOM = 8;

export class CornerPicker {
  readonly corners: Point[];
  private drag = -1;
  private zoom = 1;
  private offset = { x: 0, y: 0 };
  private pan: { x: number; y: number } | null = null;
  private readonly listeners = new AbortController();
  private readonly imageWidth: number;
  private readonly imageHeight: number;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly image: HTMLImageElement,
    corners: Point[],
    private readonly onChange?: () => void,
  ) {
    this.imageWidth = Math.max(1, image.naturalWidth);
    this.imageHeight = Math.max(1, image.naturalHeight);
    // The element must keep the photo's aspect, or pointer positions no longer map onto the image.
    canvas.style.setProperty("--photo-ratio", String(this.imageWidth / this.imageHeight));
    // The element reuses the previous sample's bitmap, so start from this photo's size.
    canvas.width = this.imageWidth;
    canvas.height = this.imageHeight;
    this.corners = corners.map((corner) => ({ ...corner }));
    this.resize();

    const { signal } = this.listeners;
    canvas.addEventListener("wheel", (event) => this.onWheel(event), { signal, passive: false });
    canvas.addEventListener("pointerdown", (event) => this.onDown(event), { signal });
    canvas.addEventListener("pointermove", (event) => this.onMove(event), { signal });
    canvas.addEventListener("pointerup", () => this.onUp(), { signal });
    canvas.addEventListener("pointercancel", () => this.onUp(), { signal });
    window.addEventListener("resize", () => this.remap(), { signal });
    this.render();
  }

  setCorners(corners: Point[]): void {
    this.corners.splice(0, this.corners.length, ...corners.map((corner) => ({ ...corner })));
    this.render();
  }

  destroy(): void {
    this.listeners.abort();
  }

  sourceImageData(): ImageData {
    const buffer = document.createElement("canvas");
    buffer.width = this.imageWidth;
    buffer.height = this.imageHeight;
    const ctx = buffer.getContext("2d");
    if (!ctx) throw new Error("2d context unavailable");
    ctx.drawImage(this.image, 0, 0);
    return ctx.getImageData(0, 0, buffer.width, buffer.height);
  }

  /** The part of the photo on screen, in photo pixels; it takes the element's aspect. */
  private view(): { w: number; h: number } {
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    let w = this.imageWidth / this.zoom;
    let h = this.imageHeight / this.zoom;
    if (aspect >= w / h) w = h * aspect;
    else h = w / aspect;
    return { w: Math.min(w, this.imageWidth), h: Math.min(h, this.imageHeight) };
  }

  private clampOffset(offset: { x: number; y: number }): { x: number; y: number } {
    const { w, h } = this.view();
    return {
      x: clamp(offset.x, 0, this.imageWidth - w),
      y: clamp(offset.y, 0, this.imageHeight - h),
    };
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round((rect.width || this.imageWidth) * dpr));
    const height = Math.max(1, Math.round((rect.height || this.imageHeight) * dpr));
    if (width !== this.canvas.width || height !== this.canvas.height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  /** The element changes size when zooming, so the bitmap and the offset follow it. */
  private remap(): void {
    this.canvas.classList.toggle("zoomed", this.zoom > 1);
    this.resize();
    this.offset = this.clampOffset(this.offset);
    this.render();
  }

  private onWheel(event: WheelEvent): void {
    if (!event.ctrlKey) return;
    event.preventDefault();

    const rect = this.canvas.getBoundingClientRect();
    const before = this.view();
    const fx = (event.clientX - rect.left) / rect.width;
    const fy = (event.clientY - rect.top) / rect.height;
    const anchor = { x: this.offset.x + fx * before.w, y: this.offset.y + fy * before.h };
    this.zoom = clamp(this.zoom * (event.deltaY < 0 ? 1.2 : 1 / 1.2), 1, MAX_ZOOM);

    this.canvas.classList.toggle("zoomed", this.zoom > 1);
    this.resize();
    const after = this.view();
    this.offset = this.clampOffset({ x: anchor.x - fx * after.w, y: anchor.y - fy * after.h });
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
    if (nearest >= 0 || this.pan) {
      // A synthetic pointer has nothing to capture, and the browser throws instead of ignoring it.
      try {
        this.canvas.setPointerCapture(event.pointerId);
      } catch {
        // The gesture still works through the element's own pointer events.
      }
    }
  }

  private onMove(event: PointerEvent): void {
    if (this.pan) {
      const rect = this.canvas.getBoundingClientRect();
      const { w } = this.view();
      const scale = w / Math.max(1, rect.width);
      this.offset = this.clampOffset({
        x: this.offset.x - (event.clientX - this.pan.x) * scale,
        y: this.offset.y - (event.clientY - this.pan.y) * scale,
      });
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
    const { w, h } = this.view();
    const fx = (event.clientX - rect.left) / Math.max(1, rect.width);
    const fy = (event.clientY - rect.top) / Math.max(1, rect.height);
    return { x: this.offset.x + fx * w, y: this.offset.y + fy * h };
  }

  private handlePosition(corner: Point): Point {
    return {
      x: clamp(corner.x, 0, this.imageWidth),
      y: clamp(corner.y, 0, this.imageHeight),
    };
  }

  private hitRadius(): number {
    const { w, h } = this.view();
    return Math.min(w, h) * 0.04;
  }

  render(): void {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    const { width, height } = this.canvas;
    const view = this.view();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(this.image, this.offset.x, this.offset.y, view.w, view.h, 0, 0, width, height);

    const scaleX = width / view.w;
    const scaleY = height / view.h;
    const screen = (point: Point): Point => ({
      x: (point.x - this.offset.x) * scaleX,
      y: (point.y - this.offset.y) * scaleY,
    });

    ctx.lineWidth = Math.max(2, Math.min(width, height) * 0.004);
    ctx.strokeStyle = "#38bdf8";
    ctx.beginPath();
    this.corners.forEach((corner, index) => {
      const point = screen(corner);
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    ctx.stroke();

    const radius = Math.min(width, height) * 0.024;
    for (const corner of this.corners) {
      const point = screen(this.handlePosition(corner));
      const x = clamp(point.x, 0, width);
      const y = clamp(point.y, 0, height);
      const outside = x !== point.x || y !== point.y;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = outside ? "rgba(56, 189, 248, 0.35)" : "rgba(56, 189, 248, 0.85)";
      ctx.fill();
      ctx.lineWidth = Math.max(2, radius * 0.3);
      ctx.strokeStyle = "#f8fafc";
      if (outside) ctx.setLineDash([radius * 0.8, radius * 0.6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}
