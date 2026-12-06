import type { RobotColor } from "../solver/boardState";

export interface Hsv {
  h: number;
  s: number;
  v: number;
}

const RANGES: Array<{ color: RobotColor; from: number; to: number }> = [
  { color: "red", from: 345, to: 375 },
  { color: "yellow", from: 38, to: 72 },
  { color: "green", from: 88, to: 158 },
  { color: "blue", from: 195, to: 255 },
];

export function rgbToHsv(r: number, g: number, b: number): Hsv {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const delta = max - min;
  const h = delta === 0 ? 0 : hue(r, g, b, delta, max);
  return { h, s: max === 0 ? 0 : delta / max, v: max };
}

function hue(r: number, g: number, b: number, delta: number, max: number): number {
  if (max === r / 255) return (((g - b) / 255 / delta + 6) % 6) * 60;
  if (max === g / 255) return ((b - r) / 255 / delta + 2) * 60;
  return ((r - g) / 255 / delta + 4) * 60;
}

export function classifyRobotColor({ h, s, v }: Hsv): RobotColor | null {
  if (s < 0.45 || v < 0.25) return null;
  const hue = h < 15 ? h + 360 : h;
  for (const { color, from, to } of RANGES) {
    if (hue >= from && hue <= to) return color;
  }
  return null;
}
