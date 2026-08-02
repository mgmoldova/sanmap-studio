import { describe, it, expect } from 'vitest';
import {
  argbToRgba,
  rgbaToArgb,
  argbToHex,
  hexToArgb,
  argbToThreeColor
} from '../utils/color-converter';

describe('SA-MP ARGB Color Converter (0xAARRGGBB)', () => {
  it('should convert Opaque White (0xFFFFFFFF) correctly', () => {
    const rgba = argbToRgba(0xffffffff);
    expect(rgba).toEqual({ r: 255, g: 255, b: 255, a: 255 });
    expect(argbToHex(0xffffffff)).toBe('0xFFFFFFFF');
    expect(hexToArgb('0xFFFFFFFF')).toBe(0xffffffff);
  });

  it('should convert Fully Transparent (0x00000000) correctly', () => {
    const rgba = argbToRgba(0x00000000);
    expect(rgba).toEqual({ r: 0, g: 0, b: 0, a: 0 });
    expect(argbToHex(0x00000000)).toBe('0x00000000');
    expect(hexToArgb('0x00000000')).toBe(0x00000000);
  });

  it('should convert Black (0xFF000000) correctly', () => {
    const rgba = argbToRgba(0xff000000);
    expect(rgba).toEqual({ r: 0, g: 0, b: 0, a: 255 });
    expect(argbToHex(0xff000000)).toBe('0xFF000000');
    expect(hexToArgb('0xFF000000')).toBe(0xff000000);
  });

  it('should convert Pure Red (0xFFFF0000) correctly', () => {
    const rgba = argbToRgba(0xffff0000);
    expect(rgba).toEqual({ r: 255, g: 0, b: 0, a: 255 });
    expect(argbToHex(0xffff0000)).toBe('0xFFFF0000');
    expect(hexToArgb('0xFFFF0000')).toBe(0xffff0000);
  });

  it('should handle boundary clamping (0 and 255)', () => {
    const argbClamped = rgbaToArgb(-50, 300, 128, 999);
    const rgba = argbToRgba(argbClamped);
    expect(rgba).toEqual({ r: 0, g: 255, b: 128, a: 255 });
  });

  it('should handle invalid string inputs gracefully with fallback to 0xFFFFFFFF', () => {
    expect(hexToArgb('invalid')).toBe(0xffffffff);
    expect(hexToArgb('')).toBe(0xffffffff);
    expect(hexToArgb('0xZZZZZZZZ')).toBe(0xffffffff);
    expect(hexToArgb('#123')).toBe(0xffffffff);
  });

  it('should parse various string format prefixes (#, 0x, plain hex, 6-char RRGGBB)', () => {
    expect(hexToArgb('#FF804020')).toBe(0xff804020);
    expect(hexToArgb('80FF0000')).toBe(0x80ff0000);
    // 6-char RRGGBB -> assume Alpha FF
    expect(hexToArgb('FF0000')).toBe(0xffff0000);
    expect(hexToArgb('0x00FF00')).toBe(0xff00ff00);
  });

  it('should preserve values during round-trip conversions', () => {
    const testColors = [0xffffffff, 0x80ff0000, 0x00000000, 0xff123456, 0x33aabbcc];

    for (const originalArgb of testColors) {
      const { r, g, b, a } = argbToRgba(originalArgb);
      const reconstructedArgb = rgbaToArgb(r, g, b, a);
      expect(reconstructedArgb).toBe(originalArgb);

      const hex = argbToHex(originalArgb);
      const parsedArgb = hexToArgb(hex);
      expect(parsedArgb).toBe(originalArgb);
    }
  });

  it('should convert ARGB to normalized Three.js values', () => {
    const threeColor = argbToThreeColor(0x80ff8000); // Semi-transparent Orange
    expect(threeColor.r).toBeCloseTo(1.0);
    expect(threeColor.g).toBeCloseTo(0.501, 2);
    expect(threeColor.b).toBeCloseTo(0.0);
    expect(threeColor.opacity).toBeCloseTo(0.501, 2);
    expect(threeColor.transparent).toBe(true);
  });
});
