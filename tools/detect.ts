import "../server/imageData";
import sharp from "sharp";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { detectBoardCorners } from "../src/cv/corners";
import { parseBoardWithQuarters } from "../src/cv/boardParser";
import { rectify } from "../src/cv/rectify";
import { warp } from "../src/cv/homography";
import { ROBOT_COLORS, type RobotColor } from "../src/solver/boardState";
import { ROOT } from "../server/store";

const DIRS = [path.join(ROOT, "samples/board-games"), path.join(ROOT, "samples/custom")];
const SHORT: Record<RobotColor, string> = { red: "R", yellow: "Y", green: "G", blue: "B", black: "K" };

interface Note {
  corners?: Array<{ x: number; y: number }> | null;
  robots?: Record<string, { x: number; y: number } | null> | null;
}

const notes = JSON.parse(await readFile(path.join(ROOT, "review-notes.json"), "utf8")) as Record<string, Note>;
const files: Array<{ dir: string; file: string }> = [];
for (const dir of DIRS) for (const file of (await readdir(dir).catch(() => [])).toSorted()) files.push({ dir, file });

const only = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const wanted = only.length ? files.filter(({ file }) => only.some((part) => file.includes(part))) : files;

let noCorners = 0;
let capped = 0;
const missing: Record<RobotColor, number> = { red: 0, yellow: 0, green: 0, blue: 0, black: 0 };

for (const { dir, file } of wanted) {
  if (!/\.(jpe?g|png)$/i.test(file)) continue;
  const fromNote = notes[file]?.corners;
  let quad = fromNote?.length === 4 ? fromNote : null;
  let image: ImageData;
  try {
    const { data, info } = await sharp(path.join(dir, file))
      .rotate()
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    image = {
      width: info.width,
      height: info.height,
      data: new Uint8ClampedArray(data),
      colorSpace: "srgb",
    } as ImageData;
  } catch (error) {
    console.log(`${file}  UNREADABLE ${String(error)}`);
    continue;
  }

  const how = quad ? "manual" : "detected";
  quad ??= detectBoardCorners(image);
  if (!quad) {
    noCorners += 1;
    console.log(`CROS ${file.padEnd(44)} not found`);
    continue;
  }
  const warped = warp(image, quad as never, 800);
  const even = rectify(warped, parseBoardWithQuarters(warped).grid);
  const parsed = parseBoardWithQuarters(even);

  const robots = ROBOT_COLORS.filter((colour) => parsed.board.robots[colour]);
  const absent = ROBOT_COLORS.filter((colour) => !parsed.board.robots[colour]);
  const cells = ROBOT_COLORS.map((colour) => {
    const cell = parsed.board.robots[colour];
    return cell ? `${SHORT[colour]}${cell.x},${cell.y}` : `${SHORT[colour]}--`;
  }).join(" ");
  const centre = parsed.centerSymbol ? `${parsed.centerSymbol.color} ${parsed.centerSymbol.shape}` : "none";
  const quarters = parsed.quarters.map(
    (quarter) => `${quarter.color[0]!.toUpperCase()}${quarter.id.split("-")[1] ?? ""}`,
  );

  if (robots.length < ROBOT_COLORS.length) capped += 1;
  for (const colour of absent) missing[colour] += 1;

  const flag = robots.length === ROBOT_COLORS.length ? "ok  " : "MISS";
  console.log(
    `${flag} ${file.padEnd(44)} ${how.padEnd(8)} robots ${robots.length}/5  ${cells}  centre ${centre.padEnd(16)} q ${quarters.join(" ")}`,
  );
}

console.log(
  `\n${wanted.length} photos · ${noCorners} without corners · ${capped} missing a robot` +
    ` (${(Object.entries(missing) as Array<[RobotColor, number]>)
      .filter(([, count]) => count > 0)
      .map(([colour, count]) => `${colour} ${count}`)
      .join(", ")})`,
);
