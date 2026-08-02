export interface RGBAColor {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
  a: number; // 0..255
}

/**
 * Converts a 32-bit integer in ARGB format (0xAARRGGBB) to an RGBA object (0..255).
 */
export function argbToRgba(argb: number): RGBAColor {
  const unsigned = argb >>> 0;
  const a = (unsigned >>> 24) & 0xff;
  const r = (unsigned >>> 16) & 0xff;
  const g = (unsigned >>> 8) & 0xff;
  const b = unsigned & 0xff;
  return { r, g, b, a };
}

/**
 * Converts RGBA component values (0..255) to a 32-bit unsigned integer in ARGB format (0xAARRGGBB).
 */
export function rgbaToArgb(r: number, g: number, b: number, a: number): number {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const cr = clamp(r);
  const cg = clamp(g);
  const cb = clamp(b);
  const ca = clamp(a);

  return ((ca << 24) | (cr << 16) | (cg << 8) | cb) >>> 0;
}

/**
 * Formats a 32-bit ARGB integer as a standard SA-MP hex string: "0xAARRGGBB".
 */
export function argbToHex(argb: number): string {
  const unsigned = argb >>> 0;
  const hexStr = unsigned.toString(16).toUpperCase().padStart(8, '0');
  return `0x${hexStr}`;
}

/**
 * Parses a hex string formatted as "0xAARRGGBB", "#AARRGGBB", "AARRGGBB", or "0xRRGGBB" into a 32-bit ARGB integer.
 * Fallbacks safely to 0xFFFFFFFF (Opaque White) on invalid input.
 */
export function hexToArgb(hexInput: string): number {
  if (!hexInput || typeof hexInput !== 'string') {
    return 0xffffffff;
  }

  let cleaned = hexInput.trim().toUpperCase();

  // Strip prefixes
  if (cleaned.startsWith('0X')) {
    cleaned = cleaned.substring(2);
  } else if (cleaned.startsWith('#')) {
    cleaned = cleaned.substring(1);
  }

  // Handle 6-character RRGGBB -> assume Alpha 0xFF
  if (cleaned.length === 6 && /^[0-9A-F]{6}$/.test(cleaned)) {
    cleaned = 'FF' + cleaned;
  }

  // Validate 8-character hex
  if (!/^[0-9A-F]{8}$/.test(cleaned)) {
    return 0xffffffff;
  }

  const parsed = parseInt(cleaned, 16);
  if (isNaN(parsed)) {
    return 0xffffffff;
  }

  return parsed >>> 0;
}

/**
 * Converts ARGB integer to normalized Three.js color values (0.0 .. 1.0).
 */
export function argbToThreeColor(argb: number): {
  r: number;
  g: number;
  b: number;
  opacity: number;
  transparent: boolean;
} {
  const { r, g, b, a } = argbToRgba(argb);
  return {
    r: r / 255,
    g: g / 255,
    b: b / 255,
    opacity: a / 255,
    transparent: a < 255
  };
}
