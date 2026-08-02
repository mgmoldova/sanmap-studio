import { ObjectMaterialOverride } from '../types/project';

export function normalizeMaterialOverrideForPawn(
  override: ObjectMaterialOverride,
  slot = override.slot
): ObjectMaterialOverride {
  const txdName = override.txdName.trim().replace(/\.txd$/i, '');
  const textureName = override.textureName.trim();

  if (!txdName || !textureName) {
    return {
      ...override,
      slot,
      sourceModelId: -1,
      txdName: 'none',
      textureName: 'none'
    };
  }

  return {
    ...override,
    slot,
    txdName,
    textureName
  };
}
