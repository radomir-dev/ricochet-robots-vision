const SVG_NS = "http://www.w3.org/2000/svg";
const FADE = 700;

export interface Point {
  x: number;
  y: number;
}

/**
 * The line a robot drags behind itself while it moves. It follows the piece every frame
 * and fades out where the move ended, in the piece's own colour.
 */
export class TrailCue {
  private readonly line: SVGPathElement;
  private points: Point[] = [];
  private paint = "";
  private fade: Animation | null = null;

  constructor(layer: SVGSVGElement) {
    this.line = document.createElementNS(SVG_NS, "path");
    this.line.setAttribute("class", "hb-trail");
    layer.append(this.line);
  }

  follow(at: Point, colour: string): void {
    const jumped = !this.points.length || this.paint !== colour || farFrom(this.points.at(-1) as Point, at);
    if (jumped) {
      this.cancelFade();
      this.points = [at];
      this.paint = colour;
      this.line.style.stroke = colour;
      this.line.style.opacity = "1";
    } else {
      this.points.push(at);
    }
    this.line.setAttribute("d", this.points.map((point, i) => `${i ? "L" : "M"}${point.x} ${point.y}`).join(" "));
  }

  /** Fades the finished line out; the next move cancels it and starts a fresh one. */
  end(): void {
    if (!this.points.length) return;
    this.fade = this.line.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE, fill: "forwards" });
    this.points = [];
  }

  hide(): void {
    this.cancelFade();
    this.points = [];
    this.line.setAttribute("d", "");
  }

  private cancelFade(): void {
    this.fade?.cancel();
    this.fade = null;
  }
}

function farFrom(a: Point, b: Point): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) > 1.5;
}
