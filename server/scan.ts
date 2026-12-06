import "./imageData";
import sharp from "sharp";
import { detectBoardCorners } from "../src/cv/corners";
import { parseBoardWithQuarters } from "../src/cv/boardParser";
import { rectify } from "../src/cv/rectify";
import { boardMirrors } from "../src/cv/mirrorPath";
import { warp, type Point } from "../src/cv/homography";
import type { CenterSymbol } from "../src/cv/centerSymbol";
import type { RobotColor } from "../src/solver/boardState";
import { boardTargets, locateTarget, type BoardTarget } from "../src/cv/shareLink";
import { solveBoard } from "./solve";

const WORK_SIZE = 800;

function inset(width: number, height: number): Point[] {
  const margin = 0.06;
  return [
    { x: width * margin, y: height * margin },
    { x: width * (1 - margin), y: height * margin },
    { x: width * (1 - margin), y: height * (1 - margin) },
    { x: width * margin, y: height * (1 - margin) },
  ];
}

interface Rectangle {
  x: number;
  y: number;
}

export async function scanImage(imagePath: string, corners?: Point[] | null): Promise<ScanResult> {
  const source = await decode(imagePath);
  const autoCorners = detectBoardCorners(source);
  const quad = chooseQuad(corners, autoCorners, source);
  const warped = warp(source, quad, WORK_SIZE);
  const rough = parseBoardWithQuarters(warped);
  const even = rectify(warped, rough.grid);
  const parsed = parseBoardWithQuarters(even);

  const targets = boardTargets(parsed.quarters);
  const found = locateTarget(
    parsed.quarters,
    targetColour(parsed.centerSymbol),
    parsed.centerSymbol?.shape ?? "vortex",
  );
  const chosen = targetIndex(targets, found);

  const solved = (await solveBoard({
    board: parsed.board,
    quarters: parsed.quarters,
    target: targets[chosen],
  })) as { link: string | null; solution: unknown };

  return {
    mirrors: [...boardMirrors(parsed.quarters).values()].map((mirror) => ({
      x: mirror.cell.x,
      y: mirror.cell.y,
      left: mirror.left,
      colour: mirror.colour,
    })),
    link: solved.link,
    solution: solved.solution,
    corners: quad.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) })),
    autoCorners: autoCorners?.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) })) ?? null,
    board: {
      hWalls: Array.from(parsed.board.hWalls),
      vWalls: Array.from(parsed.board.vWalls),
      robots: parsed.board.robots,
    },
    quarters: parsed.quarters.map((quarter) => ({ id: quarter.id, color: quarter.color })),
    centerSymbol: parsed.centerSymbol,
    centerOffset: parsed.centerOffset,
    grid: parsed.grid,
    targets,
    chosen,
    warped: await toPng(even),
  };
}

export interface ScanResult {
  corners: Rectangle[];
  autoCorners: Rectangle[] | null;
  board: { hWalls: number[]; vWalls: number[]; robots: Record<string, Rectangle | null> };
  quarters: Array<{ id: string; color: string }>;
  centerSymbol: unknown;
  centerOffset: Rectangle;
  grid: { xs: number[]; ys: number[] };
  mirrors: Array<{ x: number; y: number; left: boolean; colour: string }>;
  link: string | null;
  solution: unknown;
  targets: BoardTarget[];
  chosen: number;
  warped: string;
}

function targetIndex(targets: BoardTarget[], found: BoardTarget | null): number {
  if (!found) return 0;
  const index = targets.findIndex(
    (target) => target.label === found.label && target.cell.x === found.cell.x && target.cell.y === found.cell.y,
  );
  return Math.max(0, index);
}

function targetColour(symbol: CenterSymbol | null): RobotColor | "any" {
  if (!symbol) return "any";
  return symbol.color === "vortex" ? "any" : symbol.color;
}

function chooseQuad(corners: Point[] | null | undefined, auto: Point[] | null, source: ImageData): Point[] {
  if (corners?.length === 4) return corners;
  return auto ?? inset(source.width, source.height);
}

async function decode(imagePath: string): Promise<ImageData> {
  const { data, info } = await sharp(imagePath).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data), colorSpace: "srgb" } as ImageData;
}

async function toPng(image: ImageData): Promise<string> {
  const buffer = await sharp(Buffer.from(image.data.buffer, image.data.byteOffset, image.data.byteLength), {
    raw: { width: image.width, height: image.height, channels: 4 },
  })
    .png()
    .toBuffer();
  return `data:image/png;base64,${buffer.toString("base64")}`;
}
