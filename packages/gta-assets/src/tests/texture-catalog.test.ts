import { describe, expect, it } from 'vitest';
import { GtaModelDefinition, GtaTextureReference } from '@sanmap/shared';
import { indexTxdTextureReferences, searchIndexedTextures } from '../texture-catalog';

const models: GtaModelDefinition[] = [
  {
    modelId: 100,
    modelName: 'white_building',
    txdName: 'city_shared',
    sourceIdePath: 'test.ide'
  },
  {
    modelId: 101,
    modelName: 'white_building_lod',
    txdName: 'city_shared',
    sourceIdePath: 'test.ide'
  }
];

const textures: GtaTextureReference[] = [
  {
    txdName: 'city_shared',
    textureName: 'wall_white',
    width: 128,
    height: 128,
    hasAlpha: false
  },
  {
    txdName: 'city_shared',
    textureName: 'window_dark',
    width: 64,
    height: 64,
    hasAlpha: true
  },
  {
    txdName: 'city_shared',
    textureName: 'WALL_WHITE',
    width: 128,
    height: 128,
    hasAlpha: false
  }
];

describe('texture catalog search', () => {
  it('indexes each real TXD texture once instead of creating one placeholder per model', () => {
    const catalog = indexTxdTextureReferences('city_shared', textures, models);

    expect(catalog).toHaveLength(2);
    expect(catalog.map((entry) => entry.textureName)).toEqual(['wall_white', 'window_dark']);
    expect(catalog[0].sourceModelIds).toEqual([100, 101]);
  });

  it('finds actual texture names and preserves an explicit model filter', () => {
    const catalog = indexTxdTextureReferences('city_shared', textures, models);

    expect(searchIndexedTextures(catalog, 'wall').textures).toEqual([
      expect.objectContaining({ textureName: 'wall_white', sourceModelId: 100 })
    ]);
    expect(searchIndexedTextures(catalog, 'white_building', 101).textures).toHaveLength(2);
    expect(searchIndexedTextures(catalog, 'white_building', 101).textures[0].sourceModelId).toBe(
      101
    );
  });
});
