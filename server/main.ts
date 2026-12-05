import "./imageData";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { scanImage } from "./scan";
import { solveBoard, type SolveRequest } from "./solve";
import {
  ROOT,
  imageFile,
  isImageName,
  listQuarterPhotos,
  listSamples,
  quarterPhoto,
  readNotes,
  readShots,
  saveUpload,
  writeNote,
  writeShots,
} from "./store";

const PORT = Number(process.env.PORT ?? 5175);
const MAX_JSON = 2_000_000;
const MAX_IMAGE = 25_000_000;

createServer((req, res) => {
  handle(req, res).catch((error: Error) => {
    res.statusCode = 500;
    res.end(String(error));
  });
}).listen(PORT, () => console.log(`api on http://localhost:${PORT}`));

async function handle(
  req: import("node:http").IncomingMessage,
  res: import("node:http").ServerResponse,
): Promise<void> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const route = url.pathname;

  if (route === "/api/samples" && req.method === "GET") return json(res, await listSamples());
  if (route === "/api/notes" && req.method === "GET") return json(res, await readNotes());
  if (route === "/api/notes" && req.method === "POST") return saveNote(req, res);
  if (route === "/api/upload" && req.method === "POST") return upload(req, res, url);
  if (route.startsWith("/api/image/")) return sendImage(decodeURIComponent(route.slice(11)), res);
  if (route === "/api/quarters" && req.method === "GET")
    return json(res, { shots: await readShots(), files: await listQuarterPhotos() });
  if (route === "/api/quarters" && req.method === "POST") return saveShots(req, res);
  if (route.startsWith("/api/quarters/image/")) return sendFile(quarterPhoto(decodeURIComponent(route.slice(21))), res);
  if (route === "/api/scan" && req.method === "POST") return scan(req, res);
  if (route === "/api/solve" && req.method === "POST") return solve(req, res);
  if (req.method === "GET") return sendStatic(route, res);

  res.statusCode = 404;
  res.end("Not found");
}

async function scan(req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse): Promise<void> {
  const body = JSON.parse(await text(req, MAX_JSON)) as {
    file?: string;
    corners?: Array<{ x: number; y: number }> | null;
  };
  if (!body.file || !isImageName(body.file)) return fail(res, 400, "bad file");
  const file = await imageFile(body.file);
  if (!file) return fail(res, 404, "missing image");
  json(res, await scanImage(file, body.corners ?? null));
}

async function solve(req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse): Promise<void> {
  const body = JSON.parse(await text(req, MAX_JSON)) as SolveRequest;
  json(res, await solveBoard(body));
}

async function saveNote(
  req: import("node:http").IncomingMessage,
  res: import("node:http").ServerResponse,
): Promise<void> {
  const body = JSON.parse(await text(req, MAX_JSON)) as { file?: string; entry?: unknown };
  if (!body.file || !isImageName(body.file)) return fail(res, 400, "bad file");
  await writeNote(body.file, body.entry);
  json(res, { saved: body.file });
}

async function saveShots(
  req: import("node:http").IncomingMessage,
  res: import("node:http").ServerResponse,
): Promise<void> {
  const body = JSON.parse(await text(req, MAX_JSON)) as Record<string, unknown> & { file?: string };
  if (typeof body.file !== "string") return fail(res, 400, "bad shot");
  const shots = await readShots();
  shots[body.file] = body;
  await writeShots(shots);
  json(res, { saved: body.file });
}

async function upload(
  req: import("node:http").IncomingMessage,
  res: import("node:http").ServerResponse,
  url: URL,
): Promise<void> {
  const name = url.searchParams.get("name") ?? "";
  if (!isImageName(name)) return fail(res, 400, "bad name");
  const body = await binary(req, MAX_IMAGE);
  if (!body.length) return fail(res, 400, "empty body");
  await saveUpload(name, body);
  json(res, { file: name });
}

async function sendImage(name: string, res: import("node:http").ServerResponse): Promise<void> {
  if (!isImageName(name)) return fail(res, 400, "bad name");
  const file = await imageFile(name);
  if (!file) return fail(res, 404, "missing image");
  sendFile(file, res);
}

async function sendFile(file: string, res: import("node:http").ServerResponse): Promise<void> {
  try {
    await stat(file);
  } catch {
    return fail(res, 404, "missing file");
  }
  res.setHeader("Content-Type", file.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg");
  res.setHeader("Cache-Control", "no-store");
  createReadStream(file).pipe(res);
}

async function sendStatic(route: string, res: import("node:http").ServerResponse): Promise<void> {
  const dist = path.join(ROOT, "dist");
  const target = path.join(dist, route === "/" ? "index.html" : route);
  if (!target.startsWith(dist)) return fail(res, 403, "forbidden");
  try {
    await stat(target);
  } catch {
    return fail(res, 404, "not built");
  }
  const type = target.endsWith(".html")
    ? "text/html"
    : target.endsWith(".js")
      ? "text/javascript"
      : target.endsWith(".wasm")
        ? "application/wasm"
        : "application/octet-stream";
  res.setHeader("Content-Type", type);
  createReadStream(target).pipe(res);
}

function json(res: import("node:http").ServerResponse, value: unknown): void {
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(value));
}

function fail(res: import("node:http").ServerResponse, status: number, message: string): void {
  res.statusCode = status;
  res.end(message);
}

function text(req: import("node:http").IncomingMessage, limit: number): Promise<string> {
  return binary(req, limit).then((body) => body.toString());
}

function binary(req: import("node:http").IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
