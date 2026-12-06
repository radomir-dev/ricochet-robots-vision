const SCALE = 1.6 / 24;
const SVG_NS = "http://www.w3.org/2000/svg";

// Tabler icons (MIT, iconify.design): hand-stop and hand-grab, inlined so no network
// is needed while the app plays a solution.
const OPEN = `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12m0-6.5v-2a1.5 1.5 0 1 1 3 0V12m0-6.5a1.5 1.5 0 0 1 3 0V12"/><path d="M17 7.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-2h.208a6 6 0 0 1-5.012-2.7L7 19q-.468-.718-3.286-5.728a1.5 1.5 0 0 1 .536-2.022a1.87 1.87 0 0 1 2.28.28L8 13"/></g>`;
const CLOSED = `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M8 11V7.5a1.5 1.5 0 0 1 3 0V10m0-.5v-3a1.5 1.5 0 0 1 3 0V10m0-2.5a1.5 1.5 0 0 1 3 0V10"/><path d="M17 9.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-2h.208a6 6 0 0 1-5.012-2.7L7 17q-.468-.718-3.286-5.728A1.5 1.5 0 0 1 4.25 9.25a1.87 1.87 0 0 1 2.28.28L8 11"/></g>`;

export interface Point {
  x: number;
  y: number;
}

export function placeHand(group: SVGGElement, at: Point): void {
  group.style.transform = `translate(${at.x}px, ${at.y}px) scale(${SCALE})`;
}

/**
 * A pointer that flies to the piece that is about to move, closes on it, rides along
 * while it moves and opens again when it stops.
 */
export class HandCue {
  private readonly icon: SVGGElement;
  private gripping = false;

  constructor(private readonly group: SVGGElement) {
    this.icon = document.createElementNS(SVG_NS, "g");
    this.icon.setAttribute("transform", "translate(-12 -12)");
    this.icon.innerHTML = OPEN;
    this.group.append(this.icon);
    this.group.setAttribute("class", "hb-hand");
  }

  get element(): SVGGElement {
    return this.group;
  }

  get isGripping(): boolean {
    return this.gripping;
  }

  show(): void {
    this.group.style.opacity = "1";
  }

  hide(): void {
    this.group.style.opacity = "0";
    this.release();
  }

  place(at: Point): void {
    placeHand(this.group, at);
  }

  travel(from: Point, to: Point): Promise<void> {
    this.release();
    const start = `translate(${from.x}px, ${from.y}px) scale(${SCALE})`;
    const end = `translate(${to.x}px, ${to.y}px) scale(${SCALE})`;
    placeHand(this.group, to);
    const move = this.group.animate([{ transform: start }, { transform: end }], {
      duration: 380,
      easing: "ease-in-out",
      fill: "backwards",
    });
    return move.finished.then(
      () => undefined,
      () => undefined,
    );
  }

  grip(): void {
    this.gripping = true;
    this.icon.innerHTML = CLOSED;
    this.icon.animate(
      [{ transform: "translate(-12px, -14px) scale(1)" }, { transform: "translate(-12px, -12px) scale(1)" }],
      {
        duration: 140,
        easing: "ease-out",
      },
    );
  }

  release(): void {
    this.gripping = false;
    this.icon.innerHTML = OPEN;
  }
}
