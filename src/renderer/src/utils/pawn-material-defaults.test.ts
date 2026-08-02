import { describe, expect, it } from 'vitest';
import { createMapObjectData } from '@sanmap/shared';
import { resolveDefaultMaterialTexturesForPawnExport } from './pawn-material-defaults';

describe('Pawn export default material textures', () => {
  it('hydrates legacy color-only overrides without mutating project state', () => {
    const object = createMapObjectData('gta_model', 19462);
    object.materials[0] = {
      slot: 0,
      sourceModelId: 19462,
      txdName: '',
      textureName: '',
      color: 0xff336699
    };

    const resolved = resolveDefaultMaterialTexturesForPawnExport([object], (modelId, slot) => ({
      slot,
      sourceModelId: modelId,
      txdName: 'mattextures',
      textureName: 'wall_white',
      color: 0xffffffff
    }));

    expect(resolved[0].materials[0]).toEqual({
      slot: 0,
      sourceModelId: 19462,
      txdName: 'mattextures',
      textureName: 'wall_white',
      color: 0xff336699
    });
    expect(object.materials[0].txdName).toBe('');
  });

  it('leaves explicit texture overrides unchanged', () => {
    const object = createMapObjectData('gta_model', 19462);
    object.materials[0] = {
      slot: 0,
      sourceModelId: 19462,
      txdName: 'custom',
      textureName: 'brick',
      color: 0xff336699
    };

    const resolved = resolveDefaultMaterialTexturesForPawnExport([object], () => undefined);

    expect(resolved[0]).toBe(object);
  });
});
