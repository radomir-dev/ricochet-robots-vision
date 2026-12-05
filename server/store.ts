import "./imageData";
import { readFileSync } from "node:fs";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export const ROOT = process.cwd();
export const SAMPLE_DIR = path.join(ROOT, "samples/board-games");
export const CUSTOM_DIR = path.join(ROOT, "samples/custom");
const NOTES_FILE = path.join(ROOT, "review-notes.json");
const SHOTS_FILE = path.join(ROOT, "quarter-shots.json");
export const QUARTER_DIR =
  process.env.QUARTER_DIR || path.join(process.env.HOME ?? "", "Pictures/ricochet-quarters/aligned");

export interface Sample {
  file: string;
  created?: string;
  permalink?: string;
}

export interface Corner {
  x: number;
  y: number;
}

export function isImageName(name: string): boolean {
  return /^[A-Za-z0-9._-]+\.(jpe?g|png)$/i.test(name) && !name.startsWith(".");
}

export function samplePath(name: string): string {
  if (!isImageName(name)) throw new Error("bad image name");
  return path.join(SAMPLE_DIR, name);
}

export function uploadPath(name: string): string {
  if (!isImageName(name)) throw new Error("bad image name");
  return path.join(CUSTOM_DIR, name);
}

export async function imageFile(name: string): Promise<string | null> {
  for (const candidate of [samplePath(name), uploadPath(name)]) {
    try {
      await stat(candidate);
      return candidate;
    } catch {
      continue;
    }
  }
  return null;
}

export async function listSamples(): Promise<Sample[]> {
  const existing = new Set((await readdir(SAMPLE_DIR).catch(() => [])).filter(isImageName));
  let curated: Sample[] = [];
  try {
    const entries = JSON.parse(await readFile(path.join(SAMPLE_DIR, "manifest.json"), "utf8")) as Sample[];
    curated = entries.filter(({ file }) => existing.has(file));
  } catch {
    curated = [...existing].sort().map((file) => ({ file }));
  }
  return [...(await listUploads()), ...curated];
}

async function listUploads(): Promise<Sample[]> {
  const files = (await readdir(CUSTOM_DIR).catch(() => [])).filter(isImageName);
  const stamped = await Promise.all(
    files.map(async (file) => ({ file, created: (await stat(uploadPath(file))).mtime.toISOString() })),
  );
  return stamped.sort((a, b) => b.created.localeCompare(a.created));
}

export async function saveUpload(name: string, body: Buffer): Promise<void> {
  await mkdir(CUSTOM_DIR, { recursive: true });
  await writeFile(uploadPath(name), body);
}

export async function readNotes(): Promise<Record<string, unknown>> {
  try {
    return JSON.parse(await readFile(NOTES_FILE, "utf8")) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function writeNote(file: string, entry: unknown): Promise<void> {
  const notes = await readNotes();
  notes[file] = entry;
  await writeFile(NOTES_FILE, JSON.stringify(notes, null, 2) + "\n");
}

export async function readShots(): Promise<Record<string, unknown>> {
  try {
    return JSON.parse(await readFile(SHOTS_FILE, "utf8")) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function writeShots(shots: Record<string, unknown>): Promise<void> {
  await writeFile(SHOTS_FILE, JSON.stringify(shots, null, 2) + "\n");
}

export function quarterPhoto(name: string): string {
  if (!isImageName(name)) throw new Error("bad image name");
  return path.join(QUARTER_DIR, name);
}

export async function listQuarterPhotos(): Promise<string[]> {
  try {
    return (await readdir(QUARTER_DIR)).filter(isImageName).sort();
  } catch {
    return [];
  }
}

export function readLicense(): string {
  return readFileSync(path.join(ROOT, "vendor/ricochetrobots/LICENSE"), "utf8");
}
