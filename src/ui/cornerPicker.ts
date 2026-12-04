import type { Point } from "../cv/homography";

const INSET = 0.06;

export class CornerPicker {
  readonly corners: Point[];
  private drag = -1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly image: HTMLImageElement,
    private readonly onChange?: () => void,
  ) {
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const w = canvas.width;
    const h = canvas.height;
    this.corners = [
      { x: w * INSET, y: h * INSET },
      { x: w * (1 - INSET), y: h * INSET },
      { x: w * (1 - INSET), y: h * (1 - INSET) },
      { x: w * INSET, y: h * (1 - INSET) },
    ];

    canvas.addEventListener("pointerdown", (event) => this.onDown(event));
    canvas.addEventListener("pointermove", (event) => this.onMove(event));
    canvas.addEventListener("pointerup", () => this.onUp());
    canvas.addEventListener("pointercancel", () => this.onUp());
    this.render();
  }

  private onDown(event: PointerEvent): void {
    const point = this.toImage(event);
    const radius = this.hitRadius();
    let nearest = -1;
    let best = radius;
    this.corners.forEach((corner, index) => {
      const distance = Math.hypot(corner.x - point.x, corner.y - point.y);
      if (distance < best) {
        best = distance;
        nearest = index;
      }
    });
    this.drag = nearest;
    if (nearest >= 0) this.canvas.setPointerCapture(event.pointerId);
  }

  private onMove(event: PointerEvent): void {
    if (this.drag < 0) return;
    const point = this.toImage(event);
    this.corners[this.drag] = {
      x: Math.min(Math.max(point.x, 0), this.canvas.width),
      y: Math.min(Math.max(point.y, 0), this.canvas.height),
    };
    this.render();
    this.onChange?.();
  }

  private onUp(): void {
    this.drag = -1;
  }

  private toImage(event: PointerEvent): Point {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * this.canvas.height,
    };
  }

  private hitRadius(): number {
    return Math.min(this.canvas.width, this.canvas.height) * 0.04;
  }

  render(): void {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    const { width, height } = this.canvas;
    ctx.drawImage(this.image, 0, 0, width, height);

    ctx.lineWidth = Math.max(2, Math.min(width, height) * 0.004);
    ctx.strokeStyle = "#38bdf8";
    ctx.beginPath();
    this.corners.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    ctx.stroke();

    const radius = this.hitRadius() * 0.6;
    for (const point of this.corners) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(56, 189, 248, 0.85)";
      ctx.fill();
      ctx.lineWidth = Math.max(2, radius * 0.15);
      ctx.strokeStyle = "#f8fafc";
      ctx.stroke();
    }
  }
}
