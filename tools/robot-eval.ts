import "../server/imageData";
import sharp from "sharp";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { detectBoardCorners } from "../src/cv/corners";
import { warp } from "../src/cv/homography";
import { rectify } from "../src/cv/rectify";
import { parseBoardWithQuarters } from "../src/cv/boardParser";
import { findRobots } from "../src/cv/robotDetect";
import { ROOT } from "../server/store";

const DIRS = [path.join(ROOT, "samples/board-games"), path.join(ROOT, "samples/custom")];
const notes = JSON.parse(await readFile(path.join(ROOT, "review-notes.json"), "utf8")) as Record<
  string,
  { corners?: Array<{ x: number; y: number }> | null; robots?: Record<string, { x: number; y: number } | null> | null }
>;

const files: Array<{ dir: string; file: string }> = [];
for (const dir of DIRS) for (const file of (await readdir(dir).catch(() => [])).toSorted()) files.push({ dir, file });
let checked = 0;
let newWrong = 0;
let newCells = 0;

for (const { dir, file } of files) {
  const entry = notes[file];
  if (!entry?.robots) continue;
  const { data, info } = await sharp(path.join(dir, file))
    .rotate()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const image = {
    width: info.width,
    height: info.height,
    data: new Uint8ClampedArray(data),
    colorSpace: "srgb",
  } as ImageData;
  const quad = entry.corners?.length === 4 ? entry.corners : detectBoardCorners(image);
  if (!quad) continue;
  const warped = warp(image, quad as never, 800);
  const even = rectify(warped, parseBoardWithQuarters(warped).grid);
  const newR = findRobots(even);
  checked += 1;

  for (const colour of ["red", "yellow", "green", "blue", "black"] as const) {
    const want = entry.robots[colour];
    const got = newR[colour];
    if (!want) continue;
    newCells += 1;
    if (!got) {
      newWrong += 1;
      console.log(`${file}: ${colour} missing, want ${want.x},${want.y}`);
      continue;
    }
    if (got.x !== want.x || got.y !== want.y) newWrong += 1;
    const dy = got.y - want.y;
    if (dy !== 0 || got.x !== want.x) console.log(`${file}: ERR ${colour} dy=${dy} dx=${got.x - want.x}`);
  }
}

console.log(`\nchecked ${checked} photos with saved robots`);
console.log(`new: ${newWrong}/${newCells} robot cells wrong`);
