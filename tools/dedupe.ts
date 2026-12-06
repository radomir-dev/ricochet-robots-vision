import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { ROOT, isImageName } from "../server/store";

interface NoteRow {
  file?: string;
  note?: string;
  remove?: boolean;
}

interface Entry {
  file: string;
  dir: string;
  curated: boolean;
}

const SAMPLE_DIR = path.join(ROOT, "samples/board-games");
const CUSTOM_DIR = path.join(ROOT, "samples/custom");
const NOTES_FILE = path.join(ROOT, "review-notes.json");
const MANIFEST = path.join(SAMPLE_DIR, "manifest.json");

const apply = process.argv.includes("--apply");

async function hash(file: string): Promise<string> {
  const digest = createHash("sha1");
  for await (const chunk of createReadStream(file)) digest.update(chunk as Buffer);
  return digest.digest("hex");
}

async function readNotes(): Promise<Record<string, NoteRow>> {
  try {
    return JSON.parse(await readFile(NOTES_FILE, "utf8")) as Record<string, NoteRow>;
  } catch {
    return {};
  }
}

/** The review list: newest uploads first, then the curated samples in manifest order. */
async function entries(): Promise<Entry[]> {
  const uploads = (await readdir(CUSTOM_DIR).catch(() => [])).filter(isImageName).toSorted().reverse();
  const existing = new Set((await readdir(SAMPLE_DIR).catch(() => [])).filter(isImageName));
  let curated: string[] = [];
  try {
    const manifest = JSON.parse(await readFile(MANIFEST, "utf8")) as Array<{ file: string }>;
    curated = manifest.map(({ file }) => file).filter((file) => existing.has(file));
  } catch {
    curated = [...existing].toSorted();
  }
  return [
    ...uploads.map((file) => ({ file, dir: CUSTOM_DIR, curated: false })),
    ...curated.map((file) => ({ file, dir: SAMPLE_DIR, curated: true })),
  ];
}

/** A curated photo stays over an upload of it; otherwise the newest reviewed copy wins. */
function keeperOf(group: Entry[], notes: Record<string, NoteRow>): Entry {
  const curated = group.filter((entry) => entry.curated);
  if (curated.length) return curated[0]!;
  const reviewed = group.filter((entry) => notes[entry.file] !== undefined);
  const pool = reviewed.length ? reviewed : group;
  return pool.reduce((a, b) => (b.file > a.file ? b : a));
}

async function groups(all: Entry[]): Promise<Entry[][]> {
  const bySize = new Map<number, Entry[]>();
  for (const entry of all) {
    const { size } = await stat(path.join(entry.dir, entry.file));
    bySize.set(size, [...(bySize.get(size) ?? []), entry]);
  }

  const found: Entry[][] = [];
  for (const sameSize of bySize.values()) {
    if (sameSize.length < 2) continue;
    const byHash = new Map<string, Entry[]>();
    for (const entry of sameSize) {
      const digest = await hash(path.join(entry.dir, entry.file));
      byHash.set(digest, [...(byHash.get(digest) ?? []), entry]);
    }
    for (const group of byHash.values()) if (group.length > 1) found.push(group);
  }
  return found;
}

async function main(): Promise<void> {
  const notes = await readNotes();
  const all = await entries();
  if (!all.length) {
    console.log("No review examples to check.");
    return;
  }

  const duplicates = await groups(all);
  if (!duplicates.length) {
    console.log(`No duplicate review examples among ${all.length}.`);
    return;
  }

  const removals: Array<{ keep: Entry; duplicate: Entry }> = [];
  for (const group of duplicates) {
    const keep = keeperOf(group, notes);
    for (const entry of group) if (entry !== keep) removals.push({ keep, duplicate: entry });
  }

  const count = removals.length;
  console.log(`${count} duplicate review example${count === 1 ? "" : "s"} of ${all.length}:`);
  for (const { keep, duplicate } of removals) console.log(`  ${duplicate.file}  =  ${keep.file}`);

  if (!apply) {
    console.log("\nDry run. Re-run with --apply to delete uploads and mark curated photos remove.");
    return;
  }

  for (const { keep, duplicate } of removals) {
    if (duplicate.curated) {
      notes[duplicate.file] = { ...notes[duplicate.file], remove: true };
      continue;
    }
    await unlink(path.join(duplicate.dir, duplicate.file));
    const carried = notes[duplicate.file];
    if (carried && notes[keep.file] === undefined) notes[keep.file] = { ...carried, file: keep.file };
    delete notes[duplicate.file];
  }
  await writeFile(NOTES_FILE, JSON.stringify(notes, null, 2) + "\n");
  console.log(`Removed ${count} duplicate review example${count === 1 ? "" : "s"}.`);
}

await main();
