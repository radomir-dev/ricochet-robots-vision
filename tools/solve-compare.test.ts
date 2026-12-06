import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { describe, it } from "vitest";
import { parseBoardWithQuarters } from "../src/cv/boardParser";
import { warp } from "../src/cv/homography";
import { boardTargets, solverLink } from "../src/cv/shareLink";
import { solve } from "../src/solver/solver";

class FakeImageData {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  colorSpace = "srgb";
  constructor(width: number, height: number, data?: Uint8ClampedArray) {
    this.width = width;
    this.height = height;
    this.data = data ?? new Uint8ClampedArray(width * height * 4);
  }
}
(globalThis as unknown as { ImageData: typeof FakeImageData }).ImageData = FakeImageData;

const ROOT = process.cwd();
const WORK = 1000;
const SAMPLE_DIRS = [path.join(ROOT, "samples/board-games"), path.join(ROOT, "samples/custom")];

function samplePath(file: string): string | null {
  for (const dir of SAMPLE_DIRS) {
    const candidate = path.join(dir, file);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

describe("compare", () => {
  it("writes our length and the reference link for each sample", async () => {
    const notes = JSON.parse(readFileSync(path.join(ROOT, "review-notes.json"), "utf8")) as Record<
      string,
      { corners: Array<{ x: number; y: number }> | null; robots?: Record<string, { x: number; y: number } | null> }
    >;
    const rows: unknown[] = [];
    const files = Object.keys(notes).toSorted().slice(0, 12);

    for (const file of files) {
      const note = notes[file];
      if (!note.corners) continue;
      const filePath = samplePath(file);
      if (!filePath) continue;
      // oxlint-disable-next-line no-await-in-loop
      const { data, info } = await sharp(filePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const image = {
        width: info.width,
        height: info.height,
        data: new Uint8ClampedArray(data),
        colorSpace: "srgb",
      } as ImageData;
      const warped = warp(image, note.corners, WORK);
      const { board, quarters } = parseBoardWithQuarters(warped);
      if (note.robots) board.robots = { ...note.robots } as typeof board.robots;
      if (Object.values(board.robots).some((cell) => cell === null)) continue;

      const target = boardTargets(quarters)[1];
      const link = solverLink(board, quarters, target);
      if (!link) continue;

      const result = solve(board, { color: target.colour as never, cell: target.cell });
      rows.push({
        file,
        target: target.label,
        cell: target.cell,
        ours: result.moves?.length ?? null,
        b64: link.split("#s=")[1],
      });
    }
    const report = path.join(tmpdir(), "solve-compare.json");
    writeFileSync(report, JSON.stringify(rows, null, 1) + "\n");
  }, 300_000);
});
