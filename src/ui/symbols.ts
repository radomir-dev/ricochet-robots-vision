import { drawTargetSymbol } from "./symbolDraw";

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
    `<mask id="crescent"><rect width="100" height="100" fill="#fff"/><circle cx="76.9" cy="50" r="19.1" fill="#000"/></mask>`,
    circle(50, 50, 36, WHITE, INK, 2),
    circle(50, 50, 28.8, colour, INK, 1.6),
    `<g mask="url(#crescent)">`,
    circle(49.4, 50, 24.5, INK, INK, 4),
    circle(49.4, 50, 23.4, WHITE),
    `</g>`,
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
    square(56, INK, true),
    square(53.8, WHITE, true),
    square(43.4, INK, true),
    square(41.2, colour, true),
    `<clipPath id="ring-front"><rect x="0" y="50" width="100" height="50"/></clipPath>`,
    ring(),
    circle(50, 50, 15, WHITE, INK, 1.8),
    ring("ring-front"),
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

function vortex(): string {
  return [
    circle(50, 50, 36, INK),
    `<path d="M50,50 C55,28 78,22 86,44 A36,36 0 0,0 50,14 Z" fill="#e62e25"/>`,
    `<path d="M50,50 C72,55 78,78 56,86 A36,36 0 0,0 86,50 Z" fill="#f5d019"/>`,
    `<path d="M50,50 C45,72 22,78 14,56 A36,36 0 0,0 50,86 Z" fill="#69b832"/>`,
    `<path d="M50,50 C28,45 22,22 44,14 A36,36 0 0,0 14,50 Z" fill="#1c75bc"/>`,
    circle(50, 50, 12, INK),
    circle(50, 50, 36, "none", INK, 2.4),
  ].join("");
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
    key === "star"
      ? star(colour)
      : key === "planet"
        ? planet(colour)
        : key === "sun"
          ? sun(colour)
          : key === "vortex"
            ? vortex()
            : moon(colour);
  const turn = rotation ? ` transform="rotate(${rotation} 50 50)"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g${turn}>${body}</g></svg>`;
}

export function symbolDataUrl(shape: string | undefined, colour: string, rotation = 0): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(symbolSvg(shape, colour, rotation))}`;
}

const images = new Map<string, HTMLImageElement>();

function load(shape: string, colour: string, rotation: number, onLoad?: () => void): HTMLImageElement | null {
  const key = `${shape}|${colour}|${rotation}`;
  let image = images.get(key);
  if (!image) {
    image = new Image();
    image.src = symbolDataUrl(shape, colour, rotation);
    images.set(key, image);
  }
  if (!image.complete || image.naturalWidth === 0) {
    if (onLoad) image.addEventListener("load", onLoad, { once: true });
    return null;
  }
  return image;
}

/** Draws the SVG symbol; the canvas glyph shows until the image decodes. */
export function drawSymbol(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  half: number,
  shape: string | undefined,
  colour: string,
  rotation = 0,
  onLoad?: () => void,
): void {
  const symbol = TARGET_TO_SYMBOL[shape ?? "circle"] ?? "moon";
  const image = load(symbol, colour, rotation, onLoad);
  if (!image) {
    drawTargetSymbol(ctx, cx, cy, half, shape, colour, rotation);
    return;
  }
  const size = half * 2;
  ctx.drawImage(image, cx - size / 2, cy - size / 2, size, size);
}
