import { createReadStream } from "node:fs";
import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Plugin } from "vite";

const SHOTS_FILE = "quarter-shots.json";
const DEFAULT_DIR = path.join(process.env.HOME ?? "", "Pictures/ricochet-quarters/aligned");
const MAX_BODY = 1_000_000;

interface Shot {
  quarter: string;
  targets: Record<string, [number, number]>;
  verified: boolean;
}

export function quarterApi(): Plugin {
  let root = process.cwd();
  const dir = process.env.QUARTER_DIR || DEFAULT_DIR;

  return {
    name: "quarter-api",
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? "";
        if (!url.startsWith("/api/quarters")) return next();
        handle(req, res, root, dir).catch((error) => {
          res.statusCode = 500;
          res.end(String(error));
        });
      });
    },
  };
}

async function handle(req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse, root: string, dir: string): Promise<void> {
  const url = req.url ?? "";
  if (url === "/api/quarters" && req.method === "GET") {
    sendJson(res, { dir, shots: await readShots(root) });
    return;
  }
  if (url === "/api/quarters" && req.method === "POST") {
    const body = await readBody(req);
    const saved = await saveShot(root, body);
    if (!saved) {
      finish(res, 400, "Invalid shot");
      return;
    }
    sendJson(res, { saved });
    return;
  }
  if (url.startsWith("/api/quarters/image/") && req.method === "GET") {
    await sendImage(url, res, dir);
    return;
  }
  res.statusCode = 404;
  res.end("Not found");
}

async function readShots(root: string): Promise<Record<string, Shot>> {
  try {
    return JSON.parse(await readFile(path.join(root, SHOTS_FILE), "utf8")) as Record<string, Shot>;
  } catch {
    return {};
  }
}

async function saveShot(root: string, body: string): Promise<string | null> {
  let data: { file?: unknown; quarter?: unknown; targets?: unknown; verified?: unknown };
  try {
    data = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof data.file !== "string" || !isImageName(data.file)) return null;
  if (typeof data.quarter !== "string" || !/^[a-z]+-[0-3]$/.test(data.quarter)) return null;
  if (data.verified !== undefined && typeof data.verified !== "boolean") return null;

  const targets: Record<string, [number, number]> = {};
  if (data.targets !== null && typeof data.targets === "object") {
    for (const [colour, cell] of Object.entries(data.targets as Record<string, unknown>)) {
      if (!["red", "yellow", "green", "blue"].includes(colour)) return null;
      if (!Array.isArray(cell) || cell.length !== 2) return null;
      const [x, y] = cell.map(Number);
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > 7 || y < 0 || y > 7) return null;
      targets[colour] = [x, y];
    }
  }

  const shots = await readShots(root);
  shots[data.file] = { quarter: data.quarter, targets, verified: data.verified === true };
  await writeFile(path.join(root, SHOTS_FILE), JSON.stringify(sortKeys(shots), null, 2) + "\n");
  return data.file;
}

function sortKeys(shots: Record<string, Shot>): Record<string, Shot> {
  return Object.fromEntries(Object.entries(shots).sort(([a], [b]) => a.localeCompare(b)));
}

async function sendImage(url: string, res: import("node:http").ServerResponse, dir: string): Promise<void> {
  const name = decodeURIComponent(url.slice("/api/quarters/image/".length));
  if (!isImageName(name)) {
    finish(res, 400, "Bad name");
    return;
  }
  const file = path.join(dir, name);
  try {
    await stat(file);
  } catch {
    finish(res, 404, "Missing image");
    return;
  }
  res.setHeader("Content-Type", "image/png");
  res.setHeader("Cache-Control", "no-store");
  createReadStream(file).pipe(res);
}

function isImageName(name: string): boolean {
  return /^[\w.-]+\.png$/.test(name);
}

function readBody(req: import("node:http").IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) reject(new Error("Body too large"));
      else chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function sendJson(res: import("node:http").ServerResponse, value: unknown): void {
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(value));
}

function finish(res: import("node:http").ServerResponse, code: number, text: string): void {
  res.statusCode = code;
  res.end(text);
}

export async function listPhotos(dir: string): Promise<string[]> {
  return (await readdir(dir)).filter(isImageName).sort();
}
