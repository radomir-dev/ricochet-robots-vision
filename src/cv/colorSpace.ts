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
  let h = 0;

  if (delta > 0) {
    if (max === r / 255) h = ((g - b) / 255 / delta + 6) % 6;
    else if (max === g / 255) h = (b - r) / 255 / delta + 2;
    else h = (r - g) / 255 / delta + 4;
    h *= 60;
  }
  return { h, s: max === 0 ? 0 : delta / max, v: max };
}

export function classifyRobotColor({ h, s, v }: Hsv): RobotColor | null {
  if (s < 0.45 || v < 0.25) return null;
  const hue = h < 15 ? h + 360 : h;
  for (const { color, from, to } of RANGES) {
    if (hue >= from && hue <= to) return color;
  }
  return null;
}
