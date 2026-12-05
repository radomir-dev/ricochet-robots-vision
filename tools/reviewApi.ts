import { createReadStream } from "node:fs";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Plugin } from "vite";

const SAMPLE_DIR = "samples/board-games";
const CUSTOM_DIR = "samples/custom";
const MAX_UPLOAD = 25_000_000;
const NOTES_FILE = "review-notes.json";
const MAX_BODY = 1_000_000;

interface Corner {
  x: number;
  y: number;
}

interface Detected {
  corners: Corner[] | null;
  robots: Record<string, Corner | null> | null;
}

interface NoteEntry {
  note: string;
  remove: boolean;
  verified: boolean;
  corners: Corner[] | null;
  robots: Record<string, Corner | null> | null;
  detected: Detected | null;
  updatedAt: string;
}

export function reviewApi(): Plugin {
  let root = process.cwd();

  return {
    name: "review-api",
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? "";
        if (!url.startsWith("/api/")) return next();
        handle(req, res, root).catch((error) => {
          res.statusCode = 500;
          res.end(String(error));
        });
      });
    },
  };
}

async function handle(req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse, root: string): Promise<void> {
  const url = req.url ?? "";
  if (url === "/api/samples" && req.method === "GET") return sendSamples(res, root);
  if (url === "/api/notes" && req.method === "GET") return sendJson(res, await readNotes(root));
  if (url === "/api/notes" && req.method === "POST") return saveNote(req, res, root);
  if (url.startsWith("/api/image/") && req.method === "GET") return sendImage(url, res, root);
  if (url.startsWith("/api/upload") && req.method === "POST") return receiveImage(req, res, root);

  res.statusCode = 404;
  res.end("Not found");
}

async function sendSamples(res: import("node:http").ServerResponse, root: string): Promise<void> {
  const dir = path.join(root, SAMPLE_DIR);
  const existing = new Set((await readdir(dir)).filter(isImageName));
  const uploaded = await listUploads(root);
  let curated: Array<{ file: string; created?: string; permalink?: string }>;
  try {
    const entries = JSON.parse(await readFile(path.join(dir, "manifest.json"), "utf8")) as Array<{ file: string; created?: string; permalink?: string }>;
    curated = entries.filter(({ file }) => existing.has(file)).map(({ file, created, permalink }) => ({ file, created, permalink }));
  } catch {
    curated = [...existing].sort().map((file) => ({ file }));
  }
  sendJson(res, [...uploaded, ...curated]);
}

async function listUploads(root: string): Promise<Array<{ file: string; created: string }>> {
  try {
    const files = (await readdir(path.join(root, CUSTOM_DIR))).filter(isImageName);
    const stamped = await Promise.all(
      files.map(async (file) => ({ file, created: (await stat(path.join(root, CUSTOM_DIR, file))).mtime.toISOString() })),
    );
    return stamped.sort((a, b) => b.created.localeCompare(a.created));
  } catch {
    return [];
  }
}

async function receiveImage(req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse, root: string): Promise<void> {
  const name = new URL(req.url ?? "", "http://localhost").searchParams.get("name") ?? "";
  if (!isImageName(name)) return finish(res, 400, "Bad name");

  const body = await readBinary(req, MAX_UPLOAD).catch((error: Error) => error);
  if (body instanceof Error) return finish(res, 413, body.message);
  if (body.length === 0) return finish(res, 400, "Empty body");

  const dir = path.join(root, CUSTOM_DIR);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), body);
  sendJson(res, { file: name });
}

async function sendImage(url: string, res: import("node:http").ServerResponse, root: string): Promise<void> {
  const name = decodeURIComponent(url.slice("/api/image/".length));
  if (!isImageName(name)) return finish(res, 400, "Bad name");

  let file = path.join(root, SAMPLE_DIR, name);
  try {
    await stat(file);
  } catch {
    file = path.join(root, CUSTOM_DIR, name);
    try {
      await stat(file);
    } catch {
      return finish(res, 404, "Missing image");
    }
  }
  res.setHeader("Content-Type", name.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg");
  res.setHeader("Cache-Control", "no-store");
  createReadStream(file).pipe(res);
}

async function saveNote(req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse, root: string): Promise<void> {
  const body = await readBody(req);
  const parsed = parseNote(body);
  if (!parsed) return finish(res, 400, "Invalid note");

  const notes = await readNotes(root);
  notes[parsed.file] = parsed.entry;
  await writeFile(notesPath(root), JSON.stringify(notes, null, 2) + "\n");
  sendJson(res, { saved: parsed.file });
}

function parseNote(body: string): { file: string; entry: NoteEntry } | null {
  try {
    const data = JSON.parse(body) as { file?: unknown; note?: unknown; remove?: unknown; verified?: unknown; corners?: unknown; robots?: unknown };
    if (typeof data.file !== "string" || !isImageName(data.file)) return null;
    if (typeof data.note !== "string" || data.note.length > 10_000) return null;
    if (data.remove !== undefined && typeof data.remove !== "boolean") return null;
    if (data.verified !== undefined && typeof data.verified !== "boolean") return null;

    let corners: Corner[] | null = null;
    if (data.corners !== null && data.corners !== undefined) {
      if (!Array.isArray(data.corners) || data.corners.length !== 4) return null;
      corners = data.corners.map((corner) => parseCell(corner));
    }

    const robots = parseRobots(data.robots);

    let detected: Detected | null = null;
    if (data.detected !== null && data.detected !== undefined) {
      const raw = data.detected as { corners?: unknown; robots?: unknown };
      detected = {
        corners: Array.isArray(raw.corners) && raw.corners.length === 4 ? raw.corners.map((corner) => parseCell(corner)) : null,
        robots: parseRobots(raw.robots),
      };
    }
    const entry = { note: data.note, remove: data.remove === true, verified: data.verified === true, corners, robots, detected, updatedAt: new Date().toISOString() };
    return { file: data.file, entry };
  } catch {
    return null;
  }
}

function parseRobots(value: unknown): Record<string, Corner | null> | null {
  if (value === null || value === undefined) return null;
  const source = value as Record<string, unknown>;
  const robots: Record<string, Corner | null> = {};
  for (const color of ["red", "yellow", "green", "blue", "black"]) {
    const cell = source[color];
    robots[color] = cell === null || cell === undefined ? null : parseCell(cell);
  }
  return robots;
}

function parseCell(value: unknown): Corner {
  const point = value as Partial<Corner>;
  if (typeof point?.x !== "number" || typeof point?.y !== "number") throw new Error("bad cell");
  return { x: Math.round(point.x), y: Math.round(point.y) };
}

async function readNotes(root: string): Promise<Record<string, NoteEntry>> {
  try {
    return JSON.parse(await readFile(notesPath(root), "utf8")) as Record<string, NoteEntry>;
  } catch {
    return {};
  }
}

function notesPath(root: string): string {
  return path.join(root, NOTES_FILE);
}

function readBody(req: import("node:http").IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk: Buffer) => {
      body += chunk.toString();
      if (body.length > MAX_BODY) {
        reject(new Error("Body too large"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function readBinary(req: import("node:http").IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("Body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function isImageName(name: string): boolean {
  return /^[A-Za-z0-9._-]+\.(jpe?g|png)$/i.test(name) && !name.startsWith(".");
}

function sendJson(res: import("node:http").ServerResponse, value: unknown): void {
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(value));
}

function finish(res: import("node:http").ServerResponse, status: number, message: string): void {
  res.statusCode = status;
  res.end(message);
}
