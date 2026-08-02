import { GtaModelDefinition, GtaTextureReference } from '@sanmap/shared';

export interface IndexedTextureReference extends GtaTextureReference {
  sourceModelIds: number[];
  sourceModelNames: string[];
}

export function indexTxdTextureReferences(
  txdName: string,
  textures: GtaTextureReference[],
  models: GtaModelDefinition[]
): IndexedTextureReference[] {
  const sourceModels = models
    .filter((model) => model.txdName.toLowerCase() === txdName.toLowerCase())
    .sort((left, right) => left.modelId - right.modelId);
  const sourceModelIds = sourceModels.map((model) => model.modelId);
  const sourceModelNames = sourceModels.map((model) => model.modelName);
  const sourceModelId = sourceModelIds[0];
  const uniqueTextures = new Map<string, GtaTextureReference>();

  for (const texture of textures) {
    const key = texture.textureName.toLowerCase();
    if (!uniqueTextures.has(key)) {
      uniqueTextures.set(key, texture);
    }
  }

  return Array.from(uniqueTextures.values()).map((texture) => ({
    ...texture,
    txdName,
    sourceModelId,
    sourceModelIds,
    sourceModelNames
  }));
}

export function searchIndexedTextures(
  catalog: IndexedTextureReference[],
  query: string,
  sourceModelId?: number,
  limit = 50,
  offset = 0
): { total: number; textures: GtaTextureReference[] } {
  const normalizedQuery = query.trim().toLowerCase();
  const boundedOffset = Math.max(0, offset);
  const boundedLimit = Math.max(0, limit);

  const matches = catalog
    .filter((entry) => {
      if (sourceModelId !== undefined && !entry.sourceModelIds.includes(sourceModelId)) {
        return false;
      }
      if (!normalizedQuery) return true;

      return (
        entry.textureName.toLowerCase().includes(normalizedQuery) ||
        entry.txdName.toLowerCase().includes(normalizedQuery) ||
        entry.sourceModelNames.some((name) => name.toLowerCase().includes(normalizedQuery)) ||
        entry.sourceModelIds.some((id) => id.toString().includes(normalizedQuery))
      );
    })
    .sort((left, right) => {
      const leftTextureMatch = left.textureName.toLowerCase().includes(normalizedQuery);
      const rightTextureMatch = right.textureName.toLowerCase().includes(normalizedQuery);
      if (leftTextureMatch !== rightTextureMatch) return leftTextureMatch ? -1 : 1;

      const textureOrder = left.textureName.localeCompare(right.textureName);
      return textureOrder || left.txdName.localeCompare(right.txdName);
    });

  const textures = matches
    .slice(boundedOffset, boundedOffset + boundedLimit)
    .map(({ sourceModelIds: _sourceModelIds, sourceModelNames: _sourceModelNames, ...reference }) => ({
      ...reference,
      sourceModelId: sourceModelId ?? reference.sourceModelId
    }));

  return { total: matches.length, textures };
}
