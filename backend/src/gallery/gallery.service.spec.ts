import { describe, expect, it } from 'vitest';
import { calculateThumbnailDimensions } from './gallery.service.js';

describe('calculateThumbnailDimensions', () => {
  it('当宽高均未超过 400 时保持原尺寸且标记 resized=false', () => {
    expect(calculateThumbnailDimensions(300, 200)).toEqual({
      width: 300,
      height: 200,
      resized: false,
    });
    expect(calculateThumbnailDimensions(400, 400)).toEqual({
      width: 400,
      height: 400,
      resized: false,
    });
  });

  it('当横图宽超过 400 时保持比例将宽缩至 400', () => {
    expect(calculateThumbnailDimensions(1600, 800)).toEqual({
      width: 400,
      height: 200,
      resized: true,
    });
  });

  it('当竖图高超过 400 时保持比例将高缩至 400', () => {
    expect(calculateThumbnailDimensions(600, 1200)).toEqual({
      width: 200,
      height: 400,
      resized: true,
    });
  });

  it('当单边超长时保证另一边至少为 1 像素', () => {
    expect(calculateThumbnailDimensions(10000, 2)).toEqual({
      width: 400,
      height: 1,
      resized: true,
    });
  });
});
