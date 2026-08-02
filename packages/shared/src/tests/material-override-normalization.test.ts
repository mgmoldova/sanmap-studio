import { describe, expect, it } from 'vitest';
import { normalizeMaterialOverrideForPawn } from '../utils/material-override';

describe('Pawn material override normalization', () => {
  it('removes a file extension from a TXD library name', () => {
    expect(
      normalizeMaterialOverrideForPawn({
        slot: 0,
        sourceModelId: 2257,
        txdName: 'office.txd',
        textureName: 'office_wall',
        color: 0xffffffff
      })
    ).toEqual({
      slot: 0,
      sourceModelId: 2257,
      txdName: 'office',
      textureName: 'office_wall',
      color: 0xffffffff
    });
  });

  it('turns a viewport color-only sample into a valid Pawn material call', () => {
    expect(
      normalizeMaterialOverrideForPawn(
        {
          slot: 0,
          sourceModelId: 1337,
          txdName: '',
          textureName: '',
          color: 0xff336699
        },
        4
      )
    ).toEqual({
      slot: 4,
      sourceModelId: -1,
      txdName: 'none',
      textureName: 'none',
      color: 0xff336699
    });
  });
});
