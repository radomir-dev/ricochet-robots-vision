import "./imageData";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export const ROOT = process.cwd();
const SAMPLE_DIR = path.join(ROOT, "samples/board-games");
const CUSTOM_DIR = path.join(ROOT, "samples/custom");
const NOTES_FILE = path.join(ROOT, "review-notes.json");
const SHOTS_FILE = path.join(ROOT, "quarter-shots.json");
const QUARTER_DIR = process.env.QUARTER_DIR || path.join(process.env.HOME ?? "", "Pictures/ricochet-quarters/aligned");

export interface Sample {
  file: string;
  created?: string;
  permalink?: string;
}

export function isImageName(name: string): boolean {
  return /^[A-Za-z0-9._-]+\.(jpe?g|png)$/i.test(name) && !name.startsWith(".");
}

function samplePath(name: string): string {
  if (!isImageName(name)) throw new Error("bad image name");
  return path.join(SAMPLE_DIR, name);
}

function uploadPath(name: string): string {
  if (!isImageName(name)) throw new Error("bad image name");
  return path.join(CUSTOM_DIR, name);
}

export async function imageFile(name: string): Promise<string | null> {
  const candidates = [samplePath(name), uploadPath(name)];
  const found = await Promise.all(
    candidates.map((candidate) =>
      stat(candidate)
        .then(() => candidate)
        .catch(() => null),
    ),
  );
  return found.find((candidate) => candidate !== null) ?? null;
}

export async function listSamples(): Promise<Sample[]> {
  const existing = new Set((await readdir(SAMPLE_DIR).catch(() => [])).filter(isImageName));
  let curated: Sample[] = [];
  try {
    const entries = JSON.parse(await readFile(path.join(SAMPLE_DIR, "manifest.json"), "utf8")) as Sample[];
    curated = entries.filter(({ file }) => existing.has(file));
  } catch {
    curated = [...existing].toSorted().map((file) => ({ file }));
  }
  return [...(await listUploads()), ...curated];
}

async function listUploads(): Promise<Sample[]> {
  const files = (await readdir(CUSTOM_DIR).catch(() => [])).filter(isImageName);
  const stamped = await Promise.all(
    files.map(async (file) => ({ file, created: (await stat(uploadPath(file))).mtime.toISOString() })),
  );
  return stamped.toSorted((a, b) => b.created.localeCompare(a.created));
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
    return (await readdir(QUARTER_DIR)).filter(isImageName).toSorted();
  } catch {
    return [];
  }
}
