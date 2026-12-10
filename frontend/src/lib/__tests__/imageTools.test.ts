import { describe, expect, it } from "vitest";

import { clampOffset, coverScale, INITIAL_CROP, outputSize, turned } from "../imageTools";

const img = { w: 3000, h: 2000 };
const frame = { w: 300, h: 300 };

describe("image crop maths", () => {
  it("swaps sides on a quarter turn", () => {
    expect(turned(img, 1)).toEqual({ w: 2000, h: 3000 });
    expect(turned(img, 2)).toEqual(img);
  });

  it("scales the image to just cover the frame", () => {
    expect(coverScale(img, frame, 0)).toBeCloseTo(0.15);
    expect(coverScale(img, { w: 600, h: 200 }, 0)).toBeCloseTo(0.2);
  });

  it("keeps the frame covered when panning", () => {
    // At zoom 1 the image is 450×300 on screen: 75 px of slack each side horizontally, none vertically.
    expect(clampOffset({ ...INITIAL_CROP, x: 500, y: 40 }, img, frame)).toMatchObject({ x: 75, y: 0 });
    expect(clampOffset({ ...INITIAL_CROP, zoom: 2, y: -500 }, img, frame).y).toBe(-150);
  });

  it("never upscales past the source and respects the longest side", () => {
    expect(outputSize(frame, img, INITIAL_CROP, 512)).toEqual({ w: 512, h: 512 });
    expect(outputSize(frame, { w: 400, h: 300 }, INITIAL_CROP, 512)).toEqual({ w: 300, h: 300 });
    expect(outputSize({ w: 450, h: 300 }, img, INITIAL_CROP, 1800)).toEqual({ w: 1800, h: 1200 });
  });
});
