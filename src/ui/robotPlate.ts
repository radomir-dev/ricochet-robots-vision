import { darken } from "./shade";

/** The square start plate a robot stands on: a coloured tile with the robot outline in a darker shade. */
export function robotPlateDataUrl(fill: string): string {
  const edge = darken(fill, 0.55);
  const line = darken(fill, 0.78);
  const base = darken(fill, 0.18);
  const collar = darken(fill, 0.35);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<rect x="2" y="2" width="96" height="96" rx="8" ry="8" fill="${fill}" stroke="${edge}" stroke-width="1.5"/>
<g stroke="${line}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
<path d="M 35 72 L 65 72 L 70 80 L 30 80 Z" fill="${base}"/>
<path d="M 34 40 C 22 50, 22 64, 34 72 L 66 72 C 78 64, 78 50, 66 40 Z" fill="${fill}"/>
<path d="M 39 45 C 30 51, 30 61, 39 67 L 61 67 C 70 61, 70 51, 61 45 Z" fill="${fill}"/>
<rect x="42.5" y="49.5" width="15" height="13" rx="6" ry="6" fill="${fill}"/>
<ellipse cx="52.5" cy="54.5" rx="1.8" ry="2.8" fill="#ffffff" opacity="0.55" stroke="none"/>
<path d="M 32 37 L 68 37 L 66 40 L 34 40 Z" fill="${collar}"/>
<path d="M 32 37 C 35 23, 44 13, 50 13 C 56 13, 65 23, 68 37 Z" fill="${fill}"/>
<path d="M 42 22 L 58 22 L 60 25.5 L 40 25.5 Z" fill="${base}" stroke-width="2"/>
<path d="M 39 28.5 L 61 28.5 L 63 32 L 37 32 Z" fill="${base}" stroke-width="2"/>
<path d="M 55 17 C 58 22, 60 29, 61 36 L 57.5 36 C 56.5 29, 54.5 22, 52.5 17 Z" fill="#ffffff" opacity="0.3" stroke="none"/>
<path d="M 58 46 C 64 51, 64 60, 58 65 L 56 64 C 61 59.5, 61 51.5, 56 47 Z" fill="#ffffff" opacity="0.3" stroke="none"/>
</g>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
