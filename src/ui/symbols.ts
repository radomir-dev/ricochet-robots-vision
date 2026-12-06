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
    circle(50, 50, 36, WHITE, INK, 2),
    `<mask id="crescent"><circle cx="50" cy="50" r="27" fill="#fff"/><circle cx="61" cy="39" r="21" fill="#000"/></mask>`,
    `<g mask="url(#crescent)">`,
    circle(50, 50, 27, colour),
    circle(50, 50, 27, "none", INK, 2.6),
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

const VORTEX_WHEEL = [
  "#00c4ee",
  "#2fb4d8",
  "#ff2e00",
  "#ff6a12",
  "#ff9e00",
  "#8a5a12",
  "#d41a08",
  "#6d4a1d",
  "#22b53b",
  "#3d8f45",
  "#489eff",
  "#00c4ee",
];

const VORTEX_CORE_WHEEL = [
  "#ffe426",
  "#ffc21a",
  "#ffb800",
  "#e39a0c",
  "#ffdc1e",
  "#c8860a",
  "#f59f0a",
  "#b06a06",
  "#f2d61c",
  "#d9b116",
  "#ffc812",
  "#ffe426",
];

function arcPath(radius: number, from: number, to: number): string {
  const point = (deg: number): string => {
    const rad = (deg * Math.PI) / 180;
    return `${(50 + radius * Math.cos(rad)).toFixed(2)},${(50 + radius * Math.sin(rad)).toFixed(2)}`;
  };
  const large = Math.abs(to - from) > 180 ? 1 : 0;
  return `M${point(from)}A${radius},${radius} 0 ${large} 1 ${point(to)}`;
}

function vortex(): string {
  const segments = 12;
  const rings = 9;
  const parts: string[] = [
    `<defs>`,
    `<radialGradient id="vortex-hole"><stop offset="0%" stop-color="#000"/><stop offset="55%" stop-color="#000"/><stop offset="66%" stop-color="#2a0803"/><stop offset="78%" stop-color="#ffc40c" stop-opacity="0.25"/><stop offset="100%" stop-color="#000" stop-opacity="0"/></radialGradient>`,
    `<radialGradient id="vortex-gloss" cx="36%" cy="16%" r="80%"><stop offset="0%" stop-color="#fff" stop-opacity="0.28"/><stop offset="45%" stop-color="#fff" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="0.35"/></radialGradient>`,
    `</defs>`,
    circle(50, 50, 37, "#0a0b0e"),
  ];
  for (let ring = 0; ring < rings; ring += 1) {
    const radius = 35 - ring * 3.1;
    const core = ring >= 5;
    const wheel = core ? VORTEX_CORE_WHEEL : VORTEX_WHEEL;
    const width = Math.max(2.5, radius * 0.42);
    for (let segment = 0; segment < segments; segment += 1) {
      const from = ((segment * 360) / segments + ring * 26) % 360;
      parts.push(
        `<path d="${arcPath(radius, from, from + 30 + 4)}" fill="none" stroke="${wheel[(segment + ring * 3) % wheel.length]}" stroke-width="${width.toFixed(2)}"/>`,
      );
    }
  }
  parts.push(circle(50, 50, 20, "url(#vortex-hole)"), circle(50, 50, 37, "url(#vortex-gloss)"));
  parts.push(circle(50, 50, 13, "#050505"), circle(50, 50, 37, "none", INK, 2.4));
  return parts.join("");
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
