import type { Point } from "../cv/homography";

const MAX_ZOOM = 8;

interface View {
  w: number;
  h: number;
}

export class CornerPicker {
  readonly corners: Point[];
  private drag = -1;
  private zoom = 1;
  private offset = { x: 0, y: 0 };
  private pan: { x: number; y: number } | null = null;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinch: { distance: number; zoom: number; anchor: Point } | null = null;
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
    canvas.width = this.imageWidth;
    canvas.height = this.imageHeight;
    this.corners = corners.map((corner) => ({ ...corner }));

    const { signal } = this.listeners;
    canvas.addEventListener("wheel", (event) => this.onWheel(event), { signal, passive: false });
    canvas.addEventListener("pointerdown", (event) => this.onDown(event), { signal });
    canvas.addEventListener("pointermove", (event) => this.onMove(event), { signal });
    canvas.addEventListener("pointerup", (event) => this.onUp(event), { signal });
    canvas.addEventListener("pointercancel", (event) => this.onUp(event), { signal });
    window.addEventListener("resize", () => this.resize(), { signal });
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

  private view(): View {
    return { w: this.imageWidth / this.zoom, h: this.imageHeight / this.zoom };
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
    this.render();
  }

  /** Keeps the photo point under a screen fraction where it is, whatever the new zoom. */
  private anchorZoom(zoom: number, fx: number, fy: number, anchor: Point): void {
    this.zoom = clamp(zoom, 1, MAX_ZOOM);
    const { w, h } = this.view();
    this.offset = this.clampOffset({ x: anchor.x - fx * w, y: anchor.y - fy * h });
  }

  private onWheel(event: WheelEvent): void {
    if (!event.ctrlKey) return;
    event.preventDefault();

    const rect = this.canvas.getBoundingClientRect();
    const fx = (event.clientX - rect.left) / Math.max(1, rect.width);
    const fy = (event.clientY - rect.top) / Math.max(1, rect.height);
    const { w, h } = this.view();
    const anchor = { x: this.offset.x + fx * w, y: this.offset.y + fy * h };
    this.anchorZoom(this.zoom * (event.deltaY < 0 ? 1.2 : 1 / 1.2), fx, fy, anchor);
    this.render();
  }

  private onDown(event: PointerEvent): void {
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.capture(event);

    if (this.pointers.size === 2) {
      this.startPinch();
      return;
    }
    if (this.pointers.size > 2) return;

    const point = this.toImage(event);
    const radius = this.hitRadius(event.pointerType === "touch");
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
  }

  private startPinch(): void {
    const [a, b] = [...this.pointers.values()];
    if (!a || !b) return;
    const rect = this.canvas.getBoundingClientRect();
    const centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const { w, h } = this.view();
    const fx = (centre.x - rect.left) / Math.max(1, rect.width);
    const fy = (centre.y - rect.top) / Math.max(1, rect.height);
    this.pinch = {
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      zoom: this.zoom,
      anchor: { x: this.offset.x + fx * w, y: this.offset.y + fy * h },
    };
    this.drag = -1;
    this.pan = null;
  }

  private onMove(event: PointerEvent): void {
    if (this.pointers.has(event.pointerId)) this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.pinch) {
      this.movePinch();
      return;
    }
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

  private movePinch(): void {
    const [a, b] = [...this.pointers.values()];
    if (!a || !b || !this.pinch) return;
    const rect = this.canvas.getBoundingClientRect();
    const centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const fx = (centre.x - rect.left) / Math.max(1, rect.width);
    const fy = (centre.y - rect.top) / Math.max(1, rect.height);
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    this.anchorZoom(this.pinch.zoom * (distance / this.pinch.distance), fx, fy, this.pinch.anchor);
    this.render();
  }

  private onUp(event: PointerEvent): void {
    this.pointers.delete(event.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.pointers.size === 0) {
      this.drag = -1;
      this.pan = null;
    }
  }

  private capture(event: PointerEvent): void {
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // A synthetic or already ended pointer has nothing to capture.
    }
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

  private hitRadius(coarse: boolean): number {
    const { w, h } = this.view();
    return Math.min(w, h) * (coarse ? 0.07 : 0.04);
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
  return Math.min(Math.max(value, min), max);
}
