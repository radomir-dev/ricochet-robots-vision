import { vortexDataUrl } from "./vortexArt";

const INK = "#000";
const WHITE = "#fff";

type Shape = "moon" | "star" | "planet" | "sun" | "vortex";

const HEX: number[][] = [
  [25, 0],
  [75, 0],
  [100, 50],
  [75, 100],
  [25, 100],
  [0, 50],
];

const STAR4: number[][] = [
  [50, 0],
  [53.5, 22],
  [59, 41],
  [78, 46.5],
  [100, 50],
  [78, 53.5],
  [59, 59],
  [53.5, 78],
  [50, 100],
  [46.5, 78],
  [41, 59],
  [22, 53.5],
  [0, 50],
  [22, 46.5],
  [41, 41],
  [46.5, 22],
];

const SUN_RAYS: number[][] = [
  [50, 0],
  [57.8, 21],
  [75, 6.7],
  [71.2, 28.8],
  [93.3, 25],
  [79, 42.2],
  [100, 50],
  [79, 57.8],
  [93.3, 75],
  [71.2, 71.2],
  [75, 93.3],
  [57.8, 79],
  [50, 100],
  [42.2, 79],
  [25, 93.3],
  [28.8, 71.2],
  [6.7, 75],
  [21, 57.8],
  [0, 50],
  [21, 42.2],
  [6.7, 25],
  [28.8, 28.8],
  [25, 6.7],
  [42.2, 21],
];

const TRIANGLES: Array<{ pts: number[][]; fill: string }> = [
  {
    pts: [
      [50, 6],
      [88.11, 72],
      [11.89, 72],
    ],
    fill: INK,
  },
  {
    pts: [
      [50, 8.2],
      [86.2, 70.9],
      [13.8, 70.9],
    ],
    fill: WHITE,
  },
  {
    pts: [
      [50, 18.8],
      [77.02, 65.6],
      [22.98, 65.6],
    ],
    fill: INK,
  },
  {
    pts: [
      [50, 21],
      [75.11, 64.5],
      [24.89, 64.5],
    ],
    fill: "THEME",
  },
];

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function centered(width: number, height: number): Box {
  return { x: 50 - width / 2, y: 50 - height / 2, w: width, h: height };
}

function polygon(points: number[][], box: Box, fill: string, stroke?: string, width = 1.6): string {
  const list = points
    .map(([px, py]) => `${(box.x + (px / 100) * box.w).toFixed(2)},${(box.y + (py / 100) * box.h).toFixed(2)}`)
    .join(" ");
  const outline = stroke ? ` stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"` : "";
  return `<polygon points="${list}" fill="${fill}"${outline}/>`;
}

function circle(cx: number, cy: number, r: number, fill: string, stroke?: string, width = 1.6): string {
  const outline = stroke ? ` stroke="${stroke}" stroke-width="${width}"` : "";
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"${outline}/>`;
}

function square(size: number, fill: string, rotate: boolean): string {
  const half = size / 2;
  const transform = rotate ? ` transform="rotate(45 50 50)"` : "";
  return `<rect x="${50 - half}" y="${50 - half}" width="${size}" height="${size}" fill="${fill}"${transform}/>`;
}

function moon(colour: string): string {
  return [
    `<clipPath id="moon-disc"><circle cx="50" cy="50" r="28"/></clipPath>`,
    `<g clip-path="url(#moon-disc)">`,
    circle(50, 50, 28, WHITE),
    circle(59, 41, 28, colour),
    `</g>`,
    circle(50, 50, 28, "none", INK, 2.2),
  ].join("");
}

function star(colour: string): string {
  const he = centered(78, 67.55);
  return [
    polygon(HEX, he, INK),
    polygon(HEX, centered(75.46, 65.35), WHITE),
    polygon(HEX, centered(63.92, 55.35), INK),
    polygon(HEX, centered(61.38, 53.15), colour),
    polygon(STAR4, centered(75.2, 75.2), WHITE, INK, 3.2),
  ].join("");
}

function planet(colour: string): string {
  const ring = (clip?: string): string => {
    const group = clip ? `<g clip-path="url(#${clip})">` : `<g>`;
    return `${group}<ellipse cx="50" cy="50" rx="32" ry="7.5" fill="${WHITE}" stroke="${INK}" stroke-width="3"/></g>`;
  };
  return [
    square(56, INK, false),
    square(53.8, WHITE, false),
    square(43.4, INK, false),
    square(41.2, colour, false),
    `<clipPath id="ring-front"><rect x="0" y="50" width="100" height="50"/></clipPath>`,
    `<g transform="rotate(-20 50 50)">`,
    ring(),
    circle(50, 50, 15, WHITE, INK, 1.8),
    ring("ring-front"),
    `</g>`,
  ].join("");
}

function sun(colour: string): string {
  const triangles = TRIANGLES.map(({ pts, fill }) =>
    polygon(pts, { x: 0, y: 0, w: 100, h: 100 }, fill === "THEME" ? colour : fill, undefined),
  ).join("");
  return [triangles, polygon(SUN_RAYS, centered(46, 46), WHITE, INK, 2.4), circle(50, 50, 10.5, colour, INK, 1.8)].join(
    "",
  );
}

const TARGET_TO_SYMBOL: Record<string, Shape> = {
  circle: "moon",
  triangle: "sun",
  square: "planet",
  hex: "star",
  vortex: "vortex",
  moon: "moon",
  sun: "sun",
  planet: "planet",
  star: "star",
};

function symbolSvg(shape: string | undefined, colour: string, rotation = 0): string {
  const key = TARGET_TO_SYMBOL[shape ?? "moon"] ?? "moon";
  const body =
    key === "star" ? star(colour) : key === "planet" ? planet(colour) : key === "sun" ? sun(colour) : moon(colour);
  const turn = rotation ? ` transform="rotate(${rotation} 50 50)"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g${turn}>${body}</g></svg>`;
}

export function symbolDataUrl(shape: string | undefined, colour: string, rotation = 0, squareTile = true): string {
  if ((TARGET_TO_SYMBOL[shape ?? ""] ?? "") === "vortex") return vortexDataUrl(rotation, squareTile);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(symbolSvg(shape, colour, rotation))}`;
}
