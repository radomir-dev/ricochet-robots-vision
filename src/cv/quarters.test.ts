import { describe, expect, it } from "vitest";
import { quadrantSlot } from "./quarters";

describe("quadrantSlot", () => {
  it("numbers the quadrants TL, TR, BR, BL", () => {
    expect(quadrantSlot(0, 0)).toBe(0);
    expect(quadrantSlot(7, 7)).toBe(0);
    expect(quadrantSlot(8, 7)).toBe(1);
    expect(quadrantSlot(15, 7)).toBe(1);
    expect(quadrantSlot(8, 8)).toBe(2);
    expect(quadrantSlot(15, 15)).toBe(2);
    expect(quadrantSlot(7, 8)).toBe(3);
    expect(quadrantSlot(0, 15)).toBe(3);
  });

  it("maps the four cells around the centre block to their own quadrant", () => {
    expect(quadrantSlot(7, 7)).toBe(0);
    expect(quadrantSlot(8, 7)).toBe(1);
    expect(quadrantSlot(8, 8)).toBe(2);
    expect(quadrantSlot(7, 8)).toBe(3);
  });
});
