import { describe, it, expect } from 'vitest';
import { ThumbnailCache } from '../../../../src/renderer/src/utils/thumbnail-generator';

describe('Thumbnail Cache & Offscreen Queue System', () => {
  it('should store and retrieve model thumbnails from LRU cache', () => {
    const dummyDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    ThumbnailCache.set(1337, dummyDataUrl);

    expect(ThumbnailCache.has(1337)).toBe(true);
    expect(ThumbnailCache.get(1337)).toBe(dummyDataUrl);
    expect(ThumbnailCache.get(9999)).toBeUndefined();
  });
});
