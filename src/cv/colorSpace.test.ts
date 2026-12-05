import { describe, expect, it } from "vitest";
import { classifyRobotColor, rgbToHsv } from "./colorSpace";

describe("rgbToHsv", () => {
  it("reads the primary colours", () => {
    expect(rgbToHsv(255, 0, 0)).toEqual({ h: 0, s: 1, v: 1 });
    expect(rgbToHsv(0, 255, 0).h).toBeCloseTo(120, 5);
    expect(rgbToHsv(0, 0, 255).h).toBeCloseTo(240, 5);
  });

  it("reports no saturation for grey and black", () => {
    expect(rgbToHsv(128, 128, 128).s).toBe(0);
    expect(rgbToHsv(0, 0, 0)).toEqual({ h: 0, s: 0, v: 0 });
  });
});

describe("classifyRobotColor", () => {
  it("names a saturated colour by its hue", () => {
    expect(classifyRobotColor(rgbToHsv(220, 20, 20))).toBe("red");
    expect(classifyRobotColor(rgbToHsv(230, 200, 30))).toBe("yellow");
    expect(classifyRobotColor(rgbToHsv(30, 200, 60))).toBe("green");
    expect(classifyRobotColor(rgbToHsv(40, 90, 220))).toBe("blue");
  });

  it("refuses pale or dark pixels", () => {
    expect(classifyRobotColor({ h: 0, s: 0.2, v: 0.9 })).toBeNull();
    expect(classifyRobotColor({ h: 240, s: 0.9, v: 0.1 })).toBeNull();
  });

  it("refuses a hue outside every band", () => {
    expect(classifyRobotColor({ h: 300, s: 0.9, v: 0.9 })).toBeNull();
  });

  it("treats hue wrapped past 345 as red", () => {
    expect(classifyRobotColor({ h: 355, s: 0.8, v: 0.8 })).toBe("red");
  });
});
