import { describe, expect, it } from 'vitest';
import { formatTransformVectorForClipboard } from './ObjectTransformSection';

describe('Inspector transform clipboard formatting', () => {
  it('copies all three axes without rounding or labels', () => {
    expect(
      formatTransformVectorForClipboard({
        x: 1418.194,
        y: -1716.98,
        z: 1226.869
      })
    ).toBe('1418.194, -1716.98, 1226.869');
  });
});
