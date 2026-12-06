import { darken, isDark, lighten } from "./shade";

/** A robot seen from above: flat colours, dark outlines, no lighting gradients. */
export function robotTokenDataUrl(fill: string): string {
  const dark = isDark(fill);
  const lip = dark ? lighten(fill, 0.1) : darken(fill, 0.45);
  const edge = dark ? lighten(fill, 0.25) : darken(fill, 0.72);
  const plate = dark ? lighten(fill, 0.22) : lighten(fill, 0.18);
  const slit = dark ? lighten(fill, 0.35) : darken(fill, 0.5);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<circle cx="50" cy="52" r="41" fill="${lip}"/>
<circle cx="50" cy="50" r="43" fill="${fill}" stroke="${edge}" stroke-width="1"/>
<path d="M 34 86 Q 50 93 66 86 L 63 81 Q 50 86 37 81 Z" fill="${plate}" stroke="${edge}" stroke-width="1.2"/>
<ellipse cx="50" cy="87.5" rx="6" ry="2.2" fill="${fill}" stroke="${edge}" stroke-width="1.2"/>
<circle cx="50" cy="50" r="32.5" fill="none" stroke="${edge}" stroke-width="2"/>
<circle cx="50" cy="50" r="31.5" fill="${fill}"/>
<path d="M 35 71 Q 50 77 65 71" fill="none" stroke="${slit}" stroke-width="3.2" stroke-linecap="round"/>
<path d="M 39 63 Q 50 68 61 63" fill="none" stroke="${slit}" stroke-width="3" stroke-linecap="round"/>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
