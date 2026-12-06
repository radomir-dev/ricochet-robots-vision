import { addWall, type Board, type Direction, type RobotColor } from "../solver/boardState";

type QuarterColor = RobotColor;
export type QuadrantSlot = 0 | 1 | 2 | 3; // 0=TL, 1=TR, 2=BR, 3=BL

export function quadrantSlot(x: number, y: number): QuadrantSlot {
  const right = x >= 8;
  const bottom = y >= 8;
  if (!bottom) return right ? 1 : 0;
  return right ? 2 : 3;
}

interface Mirror {
  x: number;
  y: number;
  left: boolean;
  color: RobotColor;
}

export interface Quarter {
  id: string;
  color: QuarterColor;
  variant: number;
  v: readonly number[];
  h: readonly number[];
  mirrors: readonly Mirror[];
}

export interface EdgeList {
  h: Array<[number, number]>;
  v: Array<[number, number]>;
}

export const QUARTERS: readonly Quarter[] = [
  {
    id: "red-0",
    color: "red",
    variant: 0,
    v: [0b00001000, 0b00000000, 0b00000010, 0b00000000, 0b00100000, 0b00000000, 0b00001000, 0b00000011],
    h: [0b00100000, 0b00000000, 0b00010000, 0b00001000, 0b00000000, 0b00000100, 0b00100000, 0b00000011],
    mirrors: [
      { x: 4, y: 1, left: true, color: "blue" },
      { x: 6, y: 3, left: true, color: "yellow" },
    ],
  },
  {
    id: "red-1",
    color: "red",
    variant: 1,
    v: [0b01000000, 0b00001000, 0b00000000, 0b10000000, 0b00000000, 0b00001000, 0b00010000, 0b00000011],
    h: [0b00000100, 0b00010000, 0b00000000, 0b00000010, 0b10000000, 0b00001000, 0b00000000, 0b00000011],
    mirrors: [],
  },
  {
    id: "red-2",
    color: "red",
    variant: 2,
    v: [0b00010000, 0b10000000, 0b00000010, 0b00000000, 0b00100000, 0b00000010, 0b00000000, 0b00000011],
    h: [0b00000100, 0b01000000, 0b00001000, 0b00000000, 0b00000000, 0b00000000, 0b01000000, 0b00001011],
    mirrors: [],
  },
  {
    id: "red-3",
    color: "red",
    variant: 3,
    v: [0b00010000, 0b00000000, 0b00000100, 0b00000000, 0b00100000, 0b00000010, 0b10000000, 0b00000011],
    h: [0b00001000, 0b00000100, 0b00010000, 0b00000000, 0b00000000, 0b00100000, 0b00000000, 0b00000111],
    mirrors: [],
  },
  {
    id: "green-0",
    color: "green",
    variant: 0,
    v: [0b00000100, 0b00000000, 0b00000000, 0b10000000, 0b00000010, 0b00000000, 0b00100000, 0b00000011],
    h: [0b00000100, 0b00100000, 0b00000100, 0b00000010, 0b00000000, 0b00000000, 0b00001000, 0b00000011],
    mirrors: [
      { x: 4, y: 1, left: false, color: "green" },
      { x: 5, y: 7, left: true, color: "yellow" },
    ],
  },
  {
    id: "green-1",
    color: "green",
    variant: 1,
    v: [0b01000000, 0b00100000, 0b00000000, 0b00000010, 0b10000000, 0b00000000, 0b00001000, 0b00000011],
    h: [0b00000010, 0b00001000, 0b00000000, 0b10000000, 0b00000100, 0b00000000, 0b00010000, 0b00000011],
    mirrors: [],
  },
  {
    id: "green-2",
    color: "green",
    variant: 2,
    v: [0b00001000, 0b00000010, 0b10000000, 0b00000000, 0b00000000, 0b00000010, 0b00100000, 0b00000011],
    h: [0b00000100, 0b01000000, 0b00000000, 0b00000010, 0b00000000, 0b00000000, 0b01001000, 0b00000011],
    mirrors: [],
  },
  {
    id: "green-3",
    color: "green",
    variant: 3,
    v: [0b01000000, 0b00010000, 0b01000000, 0b00000010, 0b00000000, 0b00000000, 0b00100000, 0b00000011],
    h: [0b00000100, 0b01000000, 0b00000000, 0b00000010, 0b10000000, 0b00000000, 0b00010000, 0b00000011],
    mirrors: [],
  },
  {
    id: "yellow-0",
    color: "yellow",
    variant: 0,
    v: [0b00001000, 0b00000000, 0b00000100, 0b00100000, 0b00000000, 0b01000000, 0b00000000, 0b00000111],
    h: [0b00000010, 0b00000100, 0b00100000, 0b00010000, 0b00000000, 0b00000001, 0b01000000, 0b00000011],
    mirrors: [
      { x: 2, y: 1, left: true, color: "red" },
      { x: 3, y: 6, left: true, color: "green" },
    ],
  },
  {
    id: "yellow-1",
    color: "yellow",
    variant: 1,
    v: [0b00100000, 0b00001000, 0b00000001, 0b00000000, 0b00010000, 0b00000100, 0b01000000, 0b00000011],
    h: [0b00010000, 0b00000100, 0b00000000, 0b00001000, 0b00000000, 0b01000000, 0b00001000, 0b00100011],
    mirrors: [],
  },
  {
    id: "yellow-2",
    color: "yellow",
    variant: 2,
    v: [0b00001000, 0b00100000, 0b00000000, 0b10000000, 0b00000100, 0b00000000, 0b00000100, 0b00010011],
    h: [0b00001000, 0b00010000, 0b01000000, 0b00000001, 0b00000000, 0b00000100, 0b00010000, 0b00000011],
    mirrors: [],
  },
  {
    id: "yellow-3",
    color: "yellow",
    variant: 3,
    v: [0b00010000, 0b00000100, 0b00000000, 0b01000000, 0b00001000, 0b00100001, 0b00000000, 0b00000011],
    h: [0b00000010, 0b00100000, 0b00000100, 0b00000000, 0b00000000, 0b00010000, 0b01000000, 0b00000111],
    mirrors: [],
  },
  {
    id: "blue-0",
    color: "blue",
    variant: 0,
    v: [0b00100000, 0b00000000, 0b00000100, 0b00000000, 0b00000000, 0b10000000, 0b00000000, 0b00001011],
    h: [0b00000010, 0b00000100, 0b00000000, 0b00000000, 0b00000010, 0b00100000, 0b01000000, 0b00000011],
    mirrors: [
      { x: 2, y: 1, left: false, color: "blue" },
      { x: 7, y: 4, left: true, color: "red" },
    ],
  },
  {
    id: "blue-1",
    color: "blue",
    variant: 1,
    v: [0b00000100, 0b00000000, 0b00100000, 0b00001000, 0b00100000, 0b00001000, 0b00000000, 0b00000011],
    h: [0b00010000, 0b00000000, 0b00010000, 0b01000000, 0b00000100, 0b00010000, 0b00000000, 0b00000011],
    mirrors: [],
  },
  {
    id: "blue-2",
    color: "blue",
    variant: 2,
    v: [0b00001000, 0b01000000, 0b00000000, 0b00000100, 0b00000000, 0b00001000, 0b01000000, 0b00000011],
    h: [0b00001000, 0b00000010, 0b10000000, 0b00000000, 0b00001000, 0b00000000, 0b00010000, 0b00000011],
    mirrors: [],
  },
  {
    id: "blue-3",
    color: "blue",
    variant: 3,
    v: [0b00010000, 0b00000100, 0b10000000, 0b00000000, 0b00000100, 0b00000000, 0b00100000, 0b00000011],
    h: [0b00010000, 0b00100000, 0b00000100, 0b00000000, 0b00000000, 0b01000000, 0b00010000, 0b00000011],
    mirrors: [],
  },
];

export function rotateCell(x: number, y: number, slot: QuadrantSlot): { x: number; y: number } {
  switch (slot) {
    case 0:
      return { x, y };
    case 1:
      return { x: 15 - y, y: x };
    case 2:
      return { x: 15 - x, y: 15 - y };
    case 3:
      return { x: y, y: 15 - x };
  }
}

export function quarterEdgesInSlot(quarter: Quarter, slot: QuadrantSlot): EdgeList {
  const hSeen = new Set<number>();
  const vSeen = new Set<number>();
  const h: Array<[number, number]> = [];
  const v: Array<[number, number]> = [];

  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      if (x === 7 && y === 7) continue;
      const walls = cellWalls(quarter, x, y);
      const dst = rotateCell(x, y, slot);
      for (let dir = 0; dir < 4; dir++) {
        if (!walls[dir]) continue;
        const rd = (dir + slot) & 3;
        if (rd === 0 && dst.y > 0) pushEdge(h, hSeen, dst.x, dst.y, true);
        if (rd === 2 && dst.y < 15) pushEdge(h, hSeen, dst.x, dst.y + 1, true);
        if (rd === 3 && dst.x > 0) pushEdge(v, vSeen, dst.x, dst.y, false);
        if (rd === 1 && dst.x < 15) pushEdge(v, vSeen, dst.x + 1, dst.y, false);
      }
    }
  }
  return { h, v };
}

export function applyQuarter(board: Board, quarter: Quarter, slot: QuadrantSlot): void {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const walls = cellWalls(quarter, x, y);
      const dst = rotateCell(x, y, slot);
      for (let dir = 0; dir < 4; dir++) {
        if (!walls[dir]) continue;
        addWall(board, dst, ((dir + slot) & 3) as Direction);
      }
    }
  }
}

function cellWalls(quarter: Quarter, x: number, y: number): [boolean, boolean, boolean, boolean] {
  return [
    y > 0 && (quarter.h[x] & (1 << (8 - y))) !== 0,
    (quarter.v[y] & (1 << (7 - x))) !== 0,
    (quarter.h[x] & (1 << (7 - y))) !== 0,
    x > 0 && (quarter.v[y] & (1 << (8 - x))) !== 0,
  ];
}

function pushEdge(list: Array<[number, number]>, seen: Set<number>, a: number, b: number, horizontal: boolean): void {
  if (isCenterEdge(a, b, horizontal)) return;
  const key = a * 32 + b;
  if (seen.has(key)) return;
  seen.add(key);
  list.push([a, b]);
}

function isCenterEdge(a: number, b: number, horizontal: boolean): boolean {
  return horizontal
    ? (a === 7 || a === 8) && (b === 7 || b === 8 || b === 9)
    : (a === 7 || a === 8 || a === 9) && (b === 7 || b === 8);
}
