import type { TargetColor } from "../solver/boardState";
import type { TargetShape } from "../cv/quarterTargets";

export type SymbolChoice = { colour: TargetColor | "any"; shape: TargetShape | "vortex" };

const GLYPH: Record<TargetShape | "vortex", string> = {
  circle: "●",
  triangle: "▲",
  square: "■",
  hex: "⬢",
  vortex: "◉",
};

const COLOURS: Array<{ key: TargetColor; css: string }> = [
  { key: "red", css: "#ef4444" },
  { key: "yellow", css: "#eab308" },
  { key: "green", css: "#22c55e" },
  { key: "blue", css: "#3b82f6" },
];

const SHAPES: TargetShape[] = ["circle", "triangle", "square", "hex"];

let popup: HTMLDivElement | null = null;
let choose: ((choice: SymbolChoice) => void) | null = null;

/** Floating grid of centre symbols, opened over whatever the board is showing. */
export function openSymbolPicker(anchor: Element, onChoose: (choice: SymbolChoice) => void): void {
  choose = onChoose;
  const panel = ensurePopup();
  const rect = anchor.getBoundingClientRect();
  panel.style.left = `${Math.round(rect.left + rect.width / 2 - 90)}px`;
  panel.style.top = `${Math.round(rect.top + rect.height / 2 - 90)}px`;
  panel.hidden = false;
}

export function closeSymbolPicker(): void {
  if (popup) popup.hidden = true;
}

function pick(choice: SymbolChoice): void {
  closeSymbolPicker();
  choose?.(choice);
}

function ensurePopup(): HTMLDivElement {
  if (popup) return popup;
  const panel = document.createElement("div");
  panel.className = "symbol-popup";
  panel.hidden = true;
  const title = document.createElement("p");
  title.className = "symbol-popup-title";
  title.textContent = "Centre symbol";
  const grid = document.createElement("div");
  grid.className = "symbol-grid";
  for (const colour of COLOURS) {
    for (const shape of SHAPES) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "symbol-option";
      button.dataset.colour = colour.key;
      button.dataset.shape = shape;
      button.textContent = GLYPH[shape];
      button.style.color = colour.css;
      button.addEventListener("click", () => pick({ colour: colour.key, shape }));
      grid.append(button);
    }
  }
  const vortex = document.createElement("button");
  vortex.type = "button";
  vortex.className = "symbol-option";
  vortex.dataset.shape = "vortex";
  vortex.textContent = `${GLYPH.vortex} vortex`;
  vortex.addEventListener("click", () => pick({ colour: "any", shape: "vortex" }));
  grid.append(vortex);
  panel.append(title, grid);
  document.body.append(panel);
  document.addEventListener("pointerdown", (event) => {
    if (panel.hidden) return;
    if (!panel.contains(event.target as Node)) panel.hidden = true;
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") panel.hidden = true;
  });
  popup = panel;
  return panel;
}
