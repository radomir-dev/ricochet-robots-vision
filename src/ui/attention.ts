import { SIZE, type Cell } from "../solver/boardState";

export interface Arc {
  points: Array<{ x: number; y: number }>;
  length: number;
}

const CENTRE = { x: SIZE / 2, y: SIZE / 2 };
const BEND = 0.18;
const STEPS = 20;

export function cellCentre(cell: Cell): { x: number; y: number } {
  return { x: cell.x + 0.5, y: cell.y + 0.5 };
}

/**
 * The cue travels from the robot that just moved (or the middle of the board when
 * there is none yet) to the one about to move, bent slightly upwards so it reads as
 * a throw rather than a straight line.
 */
export function arc(from: Cell | null, to: Cell): Arc {
  const start = from ? cellCentre(from) : CENTRE;
  const end = cellCentre(to);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const span = Math.hypot(dx, dy);
  if (span < 1e-6) return { points: [start], length: 0 };

  const bend = BEND * span;
  const control = controlPoint(start, end, span, dx, dy, bend);
  const points = Array.from({ length: STEPS + 1 }, (_, i) => bezier(start, control, end, i / STEPS));
  return { points, length: polyline(points) };
}

function controlPoint(
  start: { x: number; y: number },
  end: { x: number; y: number },
  span: number,
  dx: number,
  dy: number,
  bend: number,
): { x: number; y: number } {
  const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  const pole = { x: -dy / span, y: dx / span };
  const candidates = [1, -1].map((sign) => ({
    x: mid.x + pole.x * bend * sign,
    y: mid.y + pole.y * bend * sign,
  }));
  const inward = candidates.filter((point) => !offBoard(point));
  return (inward.length ? inward : candidates).reduce((a, b) => (b.y < a.y ? b : a));
}

function offBoard({ x, y }: { x: number; y: number }): boolean {
  const margin = 0.5;
  return x < margin || y < margin || x > SIZE - margin || y > SIZE - margin;
}

function bezier(
  a: { x: number; y: number },
  control: { x: number; y: number },
  b: { x: number; y: number },
  t: number,
): { x: number; y: number } {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * control.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * control.y + t * t * b.y,
  };
}

function polyline(points: Array<{ x: number; y: number }>): number {
  let total = 0;
  for (let i = 1; i < points.length; i++)
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return total;
}
