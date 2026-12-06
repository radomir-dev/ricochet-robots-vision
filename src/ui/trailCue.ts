const SVG_NS = "http://www.w3.org/2000/svg";
const DEFAULT_SPAN = 4000;
const MAX_SEGMENTS = 40;
const START_OPACITY = 0.85;
const MIN_FADE = 120;

export interface Point {
  x: number;
  y: number;
}

interface Segment {
  path: SVGPathElement;
  points: Point[];
  paint: string;
  fade: Animation | null;
}

/**
 * The line each robot drags behind itself. Every finished move keeps its own stroke and
 * fades over the length of the whole animation, so the first moves are faint by the end
 * and the last one is still bright.
 */
export class TrailCue {
  private readonly segments: Segment[] = [];
  private current: Segment | null = null;
  private span = DEFAULT_SPAN;

  constructor(private readonly layer: SVGSVGElement) {}

  /** How long one finished stroke takes to fade out — a third of the whole playback. */
  setSpan(ms: number): void {
    this.span = Math.max(600, Math.round(ms));
  }

  follow(at: Point, colour: string): void {
    const last = this.current?.points.at(-1);
    if (!this.current || this.current.paint !== colour || !last || farFrom(last, at)) {
      this.seal();
      this.current = { path: this.create(colour), points: [at], paint: colour, fade: null };
      this.layer.append(this.current.path);
    } else {
      this.current.points.push(at);
    }
    this.current.path.setAttribute("d", pathData(this.current.points));
  }

  /** The move ended: its stroke starts fading while the next one draws beside it. */
  end(): void {
    this.seal();
  }

  hide(): void {
    for (const segment of this.segments) {
      segment.fade?.cancel();
      segment.path.remove();
    }
    this.segments.length = 0;
    this.current = null;
  }

  private create(colour: string): SVGPathElement {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("class", "hb-trail");
    path.style.stroke = colour;
    path.style.opacity = String(START_OPACITY);
    return path;
  }

  private seal(): void {
    const segment = this.current;
    this.current = null;
    if (!segment) return;
    segment.fade = segment.path.animate([{ opacity: START_OPACITY }, { opacity: 0 }], {
      duration: Math.max(MIN_FADE, Math.round(this.span / 3)),
      easing: "linear",
      fill: "forwards",
    });
    this.segments.push(segment);
    while (this.segments.length > MAX_SEGMENTS) this.segments.shift()?.path.remove();
  }
}

function pathData(points: Point[]): string {
  return points.map((point, i) => `${i ? "L" : "M"}${point.x} ${point.y}`).join(" ");
}

function farFrom(a: Point, b: Point): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) > 1.5;
}
