import { describe, expect, it } from 'vitest';
import {
  adjustCrop,
  followFingers,
  FRAME_SIZE,
  MAX_ZOOM,
  sliderFromZoom,
  squareOf,
  startingCrop,
  zoomFromSlider,
  type Crop,
  type Size,
} from './crop';

const WIDE: Size = { width: 1200, height: 800 };
const TALL: Size = { width: 300, height: 2000 };
const TINY: Size = { width: 20, height: 10 };
const at = (x: number, y: number) => ({ x, y });
const CENTER = at(0, 0);

function expectFilled(picture: Size, crop: Crop) {
  const { x, y, side } = squareOf(picture, crop);
  expect(side).toBeGreaterThan(0);
  expect(x).toBeGreaterThanOrEqual(-1e-9);
  expect(y).toBeGreaterThanOrEqual(-1e-9);
  expect(x + side).toBeLessThanOrEqual(picture.width + 1e-9);
  expect(y + side).toBeLessThanOrEqual(picture.height + 1e-9);
}

describe('startingCrop', () => {
  it('keeps the largest square in the middle', () => {
    expect(squareOf(WIDE, startingCrop(WIDE))).toEqual({ x: 200, y: 0, side: 800 });
    expect(squareOf(TALL, startingCrop(TALL))).toEqual({ x: 0, y: 850, side: 300 });
  });
});

describe('adjustCrop', () => {
  const start = startingCrop(WIDE);

  it('moves the picture along with the mouse', () => {
    const moved = adjustCrop(WIDE, start, at(0, 0), at(FRAME_SIZE / 8, 0));
    expect(moved.middle).toEqual(at(500, 400)); // the picture went right, so what is kept is further left
  });

  it('keeps the same spot under the mouse while zooming', () => {
    const spot = at(50, -30);
    const under = (crop: Crop) => {
      const scale = squareOf(WIDE, crop).side / FRAME_SIZE;
      return [crop.middle.x + spot.x * scale, crop.middle.y + spot.y * scale];
    };
    const zoomed = adjustCrop(WIDE, start, spot, spot, 3);
    expect(zoomed.zoom).toBe(3);
    expect(under(zoomed)[0]).toBeCloseTo(under(start)[0]!);
    expect(under(zoomed)[1]).toBeCloseTo(under(start)[1]!);
  });

  it('always fills the circle, however far it is dragged or zoomed', () => {
    for (const picture of [WIDE, TALL, TINY, { width: 1, height: 1 }]) {
      for (const to of [at(9999, 9999), at(-9999, 9999), at(9999, -9999), at(-9999, -9999)]) {
        const corner = adjustCrop(picture, startingCrop(picture), CENTER, to, 4);
        expectFilled(picture, corner);
        // Zooming back out in a corner has to push the picture back in.
        const out = adjustCrop(picture, corner, CENTER, CENTER, 0.1);
        expect(out.zoom).toBe(1);
        expectFilled(picture, out);
      }
    }
  });

  it('can zoom in on a corner, to at least 4 times', () => {
    expect(MAX_ZOOM).toBeGreaterThanOrEqual(4);
    const corner = adjustCrop(WIDE, start, CENTER, at(9999, 9999), 99);
    expect(corner.zoom).toBe(MAX_ZOOM);
    const { x, y, side } = squareOf(WIDE, corner);
    expect([x, y, side]).toEqual([0, 0, 800 / MAX_ZOOM]);
  });
});

describe('followFingers', () => {
  const start = adjustCrop(WIDE, startingCrop(WIDE), CENTER, CENTER, 2);

  it('drags with one finger', () => {
    expect(followFingers(WIDE, start, [at(10, 10)], [at(30, 0)])).toEqual(adjustCrop(WIDE, start, at(10, 10), at(30, 0)));
  });

  it('zooms by how far two fingers spread', () => {
    const spread = followFingers(WIDE, start, [at(-20, 0), at(20, 0)], [at(-40, 0), at(40, 0)]);
    expect(spread.zoom).toBe(4);
    expect(spread.middle).toEqual(start.middle);
  });

  it('copes with fingers in the same spot, and with none', () => {
    expectFilled(WIDE, followFingers(WIDE, start, [CENTER, CENTER], [CENTER, at(5, 5)]));
    expect(followFingers(WIDE, start, [], [])).toBe(start);
  });
});

it('the slider covers every zoom', () => {
  expect(zoomFromSlider(0)).toBe(1);
  expect(zoomFromSlider(100)).toBe(MAX_ZOOM);
  for (const value of [0, 1, 37, 99, 100]) expect(sliderFromZoom(zoomFromSlider(value))).toBe(value);
});
