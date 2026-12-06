import { darken, lighten } from "./shade";

const DUST = "#8f8b80";

function mixHex(hex: string, other: string, amount: number): string {
  const a = Number.parseInt(hex.replace("#", ""), 16);
  const b = Number.parseInt(other.replace("#", ""), 16);
  const channel = (shift: number): number => {
    const from = (a >> shift) & 255;
    const to = (b >> shift) & 255;
    return Math.round(from + (to - from) * amount);
  };
  return `#${[channel(16), channel(8), channel(0)].map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}

/** The faded start plate a robot stands on, worn by handling. */
export function robotPlateDataUrl(fill: string): string {
  const worn = mixHex(fill, DUST, 0.3);
  const edge = mixHex(darken(fill, 0.45), DUST, 0.25);
  const line = mixHex(darken(fill, 0.66), DUST, 0.2);
  const base = mixHex(darken(fill, 0.2), DUST, 0.2);
  const collar = mixHex(darken(fill, 0.34), DUST, 0.2);
  const speck = lighten(worn, 0.55);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<rect x="2" y="2" width="96" height="96" rx="8" ry="8" fill="${worn}" stroke="${edge}" stroke-width="1.4"/>
<g stroke="${line}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" opacity="0.9">
<path d="M 35 72 L 65 72 L 70 80 L 30 80 Z" fill="${base}"/>
<path d="M 34 40 C 22 50, 22 64, 34 72 L 66 72 C 78 64, 78 50, 66 40 Z" fill="${worn}"/>
<path d="M 39 45 C 30 51, 30 61, 39 67 L 61 67 C 70 61, 70 51, 61 45 Z" fill="${worn}"/>
<rect x="42.5" y="49.5" width="15" height="13" rx="6" ry="6" fill="${worn}"/>
<ellipse cx="52.5" cy="54.5" rx="1.8" ry="2.8" fill="#ffffff" opacity="0.35" stroke="none"/>
<path d="M 32 37 L 68 37 L 66 40 L 34 40 Z" fill="${collar}"/>
<path d="M 32 37 C 35 23, 44 13, 50 13 C 56 13, 65 23, 68 37 Z" fill="${worn}"/>
<path d="M 42 22 L 58 22 L 60 25.5 L 40 25.5 Z" fill="${base}" stroke-width="1.8"/>
<path d="M 39 28.5 L 61 28.5 L 63 32 L 37 32 Z" fill="${base}" stroke-width="1.8"/>
<path d="M 55 17 C 58 22, 60 29, 61 36 L 57.5 36 C 56.5 29, 54.5 22, 52.5 17 Z" fill="#ffffff" opacity="0.18" stroke="none"/>
<path d="M 58 46 C 64 51, 64 60, 58 65 L 56 64 C 61 59.5, 61 51.5, 56 47 Z" fill="#ffffff" opacity="0.18" stroke="none"/>
</g>
<g stroke="${speck}" stroke-width="0.9" stroke-linecap="round" opacity="0.5">
<path d="M 14 24 L 21 19"/><path d="M 78 14 L 84 20"/><path d="M 86 62 L 91 70"/>
<path d="M 9 58 L 13 65"/><path d="M 26 88 L 34 90"/><path d="M 66 84 L 74 88"/>
</g>
<g stroke="${line}" stroke-width="0.8" stroke-linecap="round" opacity="0.35">
<path d="M 18 42 L 22 46"/><path d="M 80 44 L 76 49"/><path d="M 46 92 L 52 90"/>
</g>
<rect x="2" y="2" width="96" height="96" rx="8" ry="8" fill="none" stroke="${darken(worn, 0.35)}" stroke-width="1" opacity="0.45"/>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
