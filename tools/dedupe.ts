import "../server/imageData";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { scanImage } from "../server/scan";
import { ROOT, isImageName } from "../server/store";

interface NoteRow {
  corners?: Array<{ x: number; y: number }> | null;
  remove?: boolean;
}

const apply = process.argv.includes("--apply");
const includeUploads = process.argv.includes("--all");
const SAMPLE_DIR = path.join(ROOT, "samples/board-games");
const CUSTOM_DIR = path.join(ROOT, "samples/custom");
const NOTES_FILE = path.join(ROOT, "review-notes.json");

async function notes(): Promise<Record<string, NoteRow>> {
  return JSON.parse(await readFile(NOTES_FILE, "utf8")) as Record<string, NoteRow>;
}

function signature(
  board: {
    hWalls: number[];
    vWalls: number[];
    robots: Record<string, { x: number; y: number } | null>;
  },
  target: { x: number; y: number },
): string {
  const walls = [...board.hWalls, ...board.vWalls].join(",");
  const robots = Object.keys(board.robots)
    .toSorted()
    .map((colour) => `${colour}:${board.robots[colour]?.x ?? "-"},${board.robots[colour]?.y ?? "-"}`)
    .join(";");
  return `${walls}|${robots}|${target.x},${target.y}`;
}

async function main(): Promise<void> {
  const saved = await notes();
  const dirs = includeUploads ? [SAMPLE_DIR, CUSTOM_DIR] : [SAMPLE_DIR];
  const files: Array<{ file: string; dir: string }> = [];

  for (const dir of dirs) {
    for (const file of (await readdir(dir).catch(() => [])).toSorted()) {
      if (!isImageName(file) || saved[file]?.remove) continue;
      files.push({ file, dir });
    }
  }

  const seen = new Map<string, string>();
  const duplicates: Array<{ keep: string; duplicate: string }> = [];

  for (const [index, { file, dir }] of files.entries()) {
    if (process.stderr.isTTY) process.stderr.write(`\r${index + 1}/${files.length} ${file}`.padEnd(60));
    try {
      const result = await scanImage(path.join(dir, file), saved[file]?.corners ?? null);
      const target = result.targets[result.chosen] ?? result.targets[0];
      if (!target) continue;
      const key = signature(result.board as never, target.cell);
      const keep = seen.get(key);
      if (keep) duplicates.push({ keep, duplicate: file });
      else seen.set(key, file);
    } catch (error) {
      console.error(`\nfailed to scan ${file}: ${String(error)}`);
    }
  }
  if (process.stderr.isTTY) process.stderr.write("\n");

  if (!duplicates.length) {
    console.log(`No duplicates among ${files.length} photos.`);
    return;
  }

  console.log(`${duplicates.length} duplicate photo${duplicates.length === 1 ? "" : "s"} of ${files.length}:`);
  for (const { keep, duplicate } of duplicates) console.log(`  ${duplicate}  =  ${keep}`);

  if (!apply) {
    console.log("\nDry run. Re-run with --apply to mark them remove in review-notes.json.");
    return;
  }

  for (const { duplicate } of duplicates) {
    saved[duplicate] = { ...saved[duplicate], remove: true };
  }
  const { writeFile } = await import("node:fs/promises");
  await writeFile(NOTES_FILE, JSON.stringify(saved, null, 2) + "\n");
  console.log(`Marked ${duplicates.length} photo${duplicates.length === 1 ? "" : "s"} as remove.`);
}

await main();
