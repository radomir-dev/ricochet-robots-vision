import { describe, expect, it } from "vitest";
import { detectCenterSymbol } from "./centerSymbol";

const SIZE = 800;

function makeBoardWithCenter(
  drawToken: (set: (x: number, y: number, r: number, g: number, b: number) => void, cx: number, cy: number) => void,
  ox = 0,
  oy = 0,
): ImageData {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 228;
    data[i + 1] = 224;
    data[i + 2] = 218;
    data[i + 3] = 255;
  }
  const set = (x: number, y: number, r: number, g: number, b: number): void => {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= SIZE || py >= SIZE) return;
    const at = (py * SIZE + px) * 4;
    data[at] = r;
    data[at + 1] = g;
    data[at + 2] = b;
  };
  for (let y = 350; y < 450; y++) {
    for (let x = 350; x < 450; x++) set(x, y, 52, 54, 58);
  }
  const cx = 400 + ox;
  const cy = 400 + oy;
  for (let dy = -18; dy <= 18; dy++) {
    for (let dx = -18; dx <= 18; dx++) {
      if (dx * dx + dy * dy <= 18 * 18) set(cx + dx, cy + dy, 24, 24, 28);
    }
  }
  drawToken(set, cx, cy);
  return { width: SIZE, height: SIZE, data, colorSpace: "srgb" } as ImageData;
}

describe("detectCenterSymbol", () => {
  it("detects the multicolor vortex", () => {
    const image = makeBoardWithCenter((set, cx, cy) => {
      const palette: Array<[number, number, number]> = [
        [220, 45, 35],
        [235, 200, 30],
        [40, 185, 70],
        [45, 110, 225],
      ];
      for (let dy = -12; dy <= 12; dy++) {
        for (let dx = -12; dx <= 12; dx++) {
          const r = Math.hypot(dx, dy);
          if (r < 2 || r > 12) continue;
          const q = (dx >= 0 ? 0 : 1) + (dy >= 0 ? 0 : 2);
          const [cr, cg, cb] = palette[q];
          set(cx + dx, cy + dy, cr, cg, cb);
        }
      }
    });
    expect(detectCenterSymbol(image)).toEqual({ color: "vortex", shape: "vortex", cell: { x: 7, y: 7 } });
  });

  it("detects a rotated blue moon off-center inside the center block", () => {
    const image = makeBoardWithCenter(
      (set, cx, cy) => {
        for (let dy = -12; dy <= 12; dy++) {
          for (let dx = -12; dx <= 12; dx++) {
            if (dx * dx + dy * dy > 12 * 12) continue;
            const whiteCrescent = dx < -2 && Math.hypot(dx - 3, dy) > 9;
            if (whiteCrescent) set(cx + dx, cy + dy, 245, 245, 245);
            else set(cx + dx, cy + dy, 45, 105, 220);
          }
        }
      },
      10,
      -8,
    );
    expect(detectCenterSymbol(image)).toEqual({ color: "blue", shape: "moon", cell: { x: 8, y: 7 } });
  });

  it("detects a red triangle", () => {
    const image = makeBoardWithCenter((set, cx, cy) => {
      for (let dy = -14; dy <= 14; dy++) {
        for (let dx = -14; dx <= 14; dx++) {
          // Equilateral triangle centered at (0,0)
          const inside = dy <= 7 && dy >= -13 && Math.abs(dx) <= (dy + 13) * 0.58;
          if (!inside) continue;
          set(cx + dx, cy + dy, 220, 45, 45);
        }
      }
    });
    expect(detectCenterSymbol(image)).toEqual({ color: "red", shape: "triangle", cell: { x: 8, y: 8 } });
  });

  it("detects a yellow star", () => {
    const image = makeBoardWithCenter((set, cx, cy) => {
      for (let dy = -12; dy <= 12; dy++) {
        for (let dx = -12; dx <= 12; dx++) {
          if (dx * dx + dy * dy > 12 * 12) continue;
          const onCross = (Math.abs(dx) <= 3 && Math.abs(dy) <= 10) || (Math.abs(dy) <= 3 && Math.abs(dx) <= 10);
          if (onCross) set(cx + dx, cy + dy, 245, 245, 245);
          else set(cx + dx, cy + dy, 235, 195, 30);
        }
      }
    });
    expect(detectCenterSymbol(image)).toEqual({ color: "yellow", shape: "star", cell: { x: 8, y: 8 } });
  });

  it("reports no symbol for an empty centre block", () => {
    const image = makeBoardWithCenter(() => undefined);
    expect(detectCenterSymbol(image)).toBeNull();
  });

  it("detects a green planet", () => {
    const image = makeBoardWithCenter((set, cx, cy) => {
      for (let dy = -13; dy <= 13; dy++) {
        for (let dx = -13; dx <= 13; dx++) {
          if (Math.abs(dx) + Math.abs(dy) > 13) continue;
          const centerWhite = dx * dx + dy * dy <= 25;
          if (centerWhite) set(cx + dx, cy + dy, 245, 245, 245);
          else set(cx + dx, cy + dy, 55, 175, 70);
        }
      }
    });
    expect(detectCenterSymbol(image)).toEqual({ color: "green", shape: "planet", cell: { x: 8, y: 8 } });
  });
});
