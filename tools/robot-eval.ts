import "../server/imageData";
import sharp from "sharp";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { detectBoardCorners } from "../src/cv/corners";
import { warp } from "../src/cv/homography";
import { rectify } from "../src/cv/rectify";
import { parseBoardWithQuarters } from "../src/cv/boardParser";
import { findRobots } from "../src/cv/robotDetect";
import { findRobotsOld } from "../src/cv/robotDetectOld";
import { ROOT } from "../server/store";

const DIR = path.join(ROOT, "samples/board-games");
const notes = JSON.parse(await readFile(path.join(ROOT, "review-notes.json"), "utf8")) as Record<
  string,
  { corners?: Array<{ x: number; y: number }> | null; robots?: Record<string, { x: number; y: number } | null> | null }
>;

const files = (await readdir(DIR)).toSorted();
let checked = 0;
let oldWrong = 0;
let newWrong = 0;
let oldCells = 0;
let newCells = 0;

for (const file of files) {
  const entry = notes[file];
  if (!entry?.robots) continue;
  const { data, info } = await sharp(path.join(DIR, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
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
  const oldR = findRobotsOld(even);
  const newR = findRobots(even);
  checked += 1;

  const diffs: string[] = [];
  for (const colour of ["red", "yellow", "green", "blue", "black"] as const) {
    const want = entry.robots[colour];
    if (!want) continue;
    oldCells += 1;
    newCells += 1;
    if (!oldR[colour] || oldR[colour]!.x !== want.x || oldR[colour]!.y !== want.y) oldWrong += 1;
    if (!newR[colour] || newR[colour]!.x !== want.x || newR[colour]!.y !== want.y) newWrong += 1;
    const o = oldR[colour];
    const n = newR[colour];
    if (o && n && (o.x !== n.x || o.y !== n.y))
      diffs.push(`${colour} ${o.x},${o.y} -> ${n.x},${n.y} (want ${want.x},${want.y})`);
  }
  for (const colour of ["red", "yellow", "green", "blue", "black"] as const) {
    const want = entry.robots[colour];
    const got = newR[colour];
    if (!want) continue;
    if (!got) { console.log(`${colour} missing, want ${want.x},${want.y}`); continue; }
    const dy = got.y - want.y;
    if (dy !== 0 || got.x !== want.x) console.log(`ERR ${colour} dy=${dy} dx=${got.x - want.x}`);
  }
}

console.log(`\nchecked ${checked} photos with saved robots`);
console.log(`old: ${oldWrong}/${oldCells} robot cells wrong`);
console.log(`new: ${newWrong}/${newCells} robot cells wrong`);
